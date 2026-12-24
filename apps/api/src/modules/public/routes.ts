import type { FastifyInstance } from 'fastify'
import { eq, isNotNull } from 'drizzle-orm'
import { z } from 'zod'
import { categories, collections, pages, products } from '../../db/schema'
import * as svc from './service'

const slugParam = z.object({ slug: z.string().min(1) })
const pageQuery = z.object({ preview: z.string().optional() })
const csv = z.string().max(500).transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 20))
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Saved-favorites lookup: invalid ids are dropped, duplicates removed and the list capped.
const productIds = z.string().max(8000).transform((s) => [...new Set(s.split(',').map((x) => x.trim()).filter((x) => UUID_RE.test(x)))].slice(0, 200)).optional()
// z.coerce.boolean() would read the text "false" as true, so spell the two values out.
const flag = z.enum(['true', 'false']).transform((v) => v === 'true')
const attributeFilters = z.record(z.string().regex(/^[a-z0-9-]{1,40}$/), z.array(z.string().min(1).max(60)).max(30)).refine((o) => Object.keys(o).length <= 10, 'Too many filters')
/** `filters` arrives as JSON text, e.g. {"colour":["Red","Blue"]}. */
const filtersParam = z.string().max(2000).transform((text, ctx) => {
  try {
    const parsed = attributeFilters.safeParse(JSON.parse(text))
    if (parsed.success) return parsed.data
  } catch { /* falls through to the issue below */ }
  ctx.addIssue({ code: 'custom', message: 'filters must be JSON like {"colour":["Red"]}' })
  return z.NEVER
})
const productsQuery = z
  .object({
    category: csv.optional(),
    collection: csv.optional(),
    q: z.string().trim().max(80).optional(),
    ids: productIds,
    featured: flag.optional(),
    filters: filtersParam.optional(),
    sort: z.enum(['featured', 'price-asc', 'price-desc', 'newest']).default('featured'),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).max(100_000).default(0),
  })
  .transform(({ category, collection, filters, ...rest }) => ({ ...rest, categories: category, collections: collection, attributes: filters }))
const searchQuery = z.object({
  q: z.string().default(''),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
})
const reviewsQuery = z.object({ product: z.string().optional() })

// Short on purpose: an owner who saves a change in the admin should see it on the shop within about a minute.
const CACHE_HEADER = 'public, max-age=30, stale-while-revalidate=30'

export async function publicRoutes(app: FastifyInstance) {
  app.addHook('onSend', async (req, reply, payload) => {
    if (req.method === 'GET' && reply.statusCode === 200 && !reply.hasHeader('Cache-Control')) {
      reply.header('Cache-Control', CACHE_HEADER)
    }
    return payload
  })

  app.get('/site', async () => svc.getSiteBootstrap(app.db, app.storage))

  app.get('/pages/:slug', async (req, reply) => {
    const { slug } = slugParam.parse(req.params)
    const { preview } = pageQuery.parse(req.query)
    if (preview) reply.header('Cache-Control', 'no-store')
    return svc.getPublicPage(app.db, app.storage, slug, preview, app.config.SESSION_SECRET)
  })

  app.get('/products', async (req) => {
    const q = productsQuery.parse(req.query)
    return svc.listPublicProducts(app.db, app.storage, q)
  })

  app.get('/products/:slug', async (req) => {
    const { slug } = slugParam.parse(req.params)
    return svc.getPublicProduct(app.db, app.storage, slug)
  })

  app.get('/products/:slug/related', async (req) => {
    const { slug } = slugParam.parse(req.params)
    return svc.getRelatedProducts(app.db, app.storage, slug)
  })

  app.get('/collections', async () => ({ items: await svc.listPublicCollections(app.db, app.storage) }))

  app.get('/collections/:slug', async (req) => {
    const { slug } = slugParam.parse(req.params)
    return svc.getPublicCollection(app.db, app.storage, slug)
  })

  app.get('/categories', async () => ({ items: await svc.listPublicCategories(app.db, app.storage) }))

  app.get('/filters', async () => svc.getPublicFilters(app.db))

  app.get('/search', async (req) => {
    const q = searchQuery.parse(req.query)
    return svc.listPublicProducts(app.db, app.storage, { q: q.q, limit: q.limit, offset: q.offset })
  })

  app.get('/reviews', async (req) => {
    const { product } = reviewsQuery.parse(req.query)
    return { items: await svc.listPublicReviews(app.db, product) }
  })

  app.post('/subscribe', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req) =>
    svc.subscribeEmail(app.db, req.body),
  )

  app.post('/pincode-check', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req) => svc.checkPincode(app.db, req.body))
}

export async function seoRootRoutes(app: FastifyInstance) {
  app.get('/robots.txt', async (_req, reply) => {
    const base = app.config.SITE_URL
    return reply.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${base}/sitemap.xml\n`)
  })

  // ~11,000 product URLs make this a 1 MB read of the whole catalogue, and crawlers ask often: build it at most every 10 minutes.
  let sitemap: { xml: string; builtAt: number } | null = null
  app.get('/sitemap.xml', async (_req, reply) => {
    reply.type('application/xml').header('Cache-Control', 'public, max-age=3600')
    if (sitemap && Date.now() - sitemap.builtAt < 10 * 60_000) return reply.send(sitemap.xml)
    const base = app.config.SITE_URL
    const [activeProds, activeCats, activeCols, pubPages] = await Promise.all([
      app.db.select({ slug: products.slug }).from(products).where(eq(products.status, 'active')),
      app.db.select({ slug: categories.slug }).from(categories).where(eq(categories.status, 'active')),
      app.db.select({ slug: collections.slug }).from(collections).where(eq(collections.status, 'active')),
      app.db.select({ slug: pages.slug }).from(pages).where(isNotNull(pages.publishedVersionId)),
    ])

    const urls = [
      ...new Set([
        '/',
        ...pubPages.filter((p) => p.slug !== 'home').map((p) => (p.slug === 'collections' ? '/collections' : `/${p.slug}`)),
        ...activeCats.map((c) => `/collections/${c.slug}`),
        ...activeCols.map((c) => `/collections/${c.slug}`),
        ...activeProds.map((p) => `/product/${p.slug}`),
      ]),
    ]
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${base}${u}</loc></url>`)
      .join('\n')}\n</urlset>`
    sitemap = { xml, builtAt: Date.now() }
    return reply.send(xml)
  })
}
