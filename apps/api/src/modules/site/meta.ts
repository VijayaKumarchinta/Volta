import { and, eq, isNotNull } from 'drizzle-orm'
import type { Executor } from '../../db/client'
import { categories, collections, pages, pageVersions } from '../../db/schema'
import { loadMedia, toResolvedImage } from '../media/service'
import type { Storage } from '../../lib/storage'
import { HttpError } from '../../lib/http'
import { getSettings } from '../globals/service'
import { getPublicProduct } from '../public/service'

export interface PageMeta {
  status: 200 | 404
  brand: string
  title: string
  description: string
  image?: string
  jsonLd: unknown
}

/** Routes that exist in the storefront without a CMS page behind them. */
const APP_ROUTES: Record<string, string> = { '/search': 'Search', '/cart': 'Cart', '/basket': 'Cart', '/favorites': 'Favorites' }

const absolute = (base: string, url: string) => (/^https?:\/\//.test(url) ? url : `${base}${url}`)

async function imageUrl(db: Executor, storage: Storage, mediaId: string | null) {
  if (!mediaId) return undefined
  const row = (await loadMedia(db, [mediaId])).get(mediaId)
  return row ? toResolvedImage(storage, row, '').src : undefined
}

/** Works out the title, description, image and structured data for a storefront URL, from the database. */
export async function resolvePageMeta(db: Executor, storage: Storage, siteUrl: string, urlPath: string): Promise<PageMeta> {
  const settings = await getSettings(db)
  const brand = settings.brand.name
  const suffix = settings.seo.titleSuffix ? ` ${settings.seo.titleSuffix}` : ''
  const fallbackDescription = settings.seo.defaultDescription || settings.brand.tagline
  const organization = { '@context': 'https://schema.org', '@type': 'Organization', name: brand, url: siteUrl }
  const base: PageMeta = { status: 200, brand, title: brand, description: fallbackDescription, jsonLd: organization }

  const fromPage = async (slug: string): Promise<PageMeta | null> => {
    const [row] = await db
      .select({ title: pages.title, seo: pageVersions.seo, versionTitle: pageVersions.title })
      .from(pages)
      .innerJoin(pageVersions, eq(pageVersions.id, pages.publishedVersionId))
      .where(and(eq(pages.slug, slug), isNotNull(pages.publishedVersionId)))
      .limit(1)
    if (!row) return null
    const image = await imageUrl(db, storage, row.seo.imageId)
    const title = row.seo.title || (slug === 'home' ? brand : `${row.versionTitle}${suffix}`)
    return { ...base, title, description: row.seo.description || fallbackDescription, image: image && absolute(siteUrl, image), jsonLd: organization }
  }

  if (urlPath === '/') return (await fromPage('home')) ?? base
  if (urlPath === '/collections') return (await fromPage('collections')) ?? base
  if (APP_ROUTES[urlPath]) return { ...base, title: `${APP_ROUTES[urlPath]}${suffix}` }

  const [, first, second, ...rest] = urlPath.split('/')
  if (rest.length === 0 && first === 'product' && second) return productMeta(db, storage, siteUrl, second, suffix, base)

  if (rest.length === 0 && first === 'collections' && second) {
    const [cat] = await db.select().from(categories).where(and(eq(categories.slug, second), eq(categories.status, 'active'))).limit(1)
    const [col] = cat ? [] : await db.select().from(collections).where(and(eq(collections.slug, second), eq(collections.status, 'active'))).limit(1)
    if (cat) return { ...base, title: `${cat.name}${suffix}`, description: cat.description || fallbackDescription }
    if (col) return { ...base, title: col.seoTitle || `${col.title}${suffix}`, description: col.seoDescription || col.description.slice(0, 160) || fallbackDescription }
    return { ...base, status: 404, title: `Not found${suffix}` }
  }

  if (first && second === undefined) return (await fromPage(first)) ?? { ...base, status: 404, title: `Not found${suffix}` }
  return { ...base, status: 404, title: `Not found${suffix}` }
}

async function productMeta(db: Executor, storage: Storage, siteUrl: string, slug: string, suffix: string, base: PageMeta): Promise<PageMeta> {
  try {
    const p = await getPublicProduct(db, storage, slug)
    const images = p.images.map((i) => absolute(siteUrl, i.src))
    const inStock = p.variants.some((v) => v.inStock)
    const description = p.seo.description
    return {
      ...base,
      title: p.seo.title === p.name ? `${p.name}${suffix}` : p.seo.title,
      description,
      image: images[0],
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: p.name,
        description,
        image: images,
        category: p.category.name,
        url: `${siteUrl}${p.href}`,
        ...(p.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating.avg, reviewCount: p.rating.count } } : {}),
        offers: {
          '@type': 'Offer',
          priceCurrency: 'INR',
          price: p.price,
          availability: `https://schema.org/${inStock ? 'InStock' : 'OutOfStock'}`,
          url: `${siteUrl}${p.href}`,
        },
      },
    }
  } catch (e) {
    if (e instanceof HttpError && e.statusCode === 404) return { ...base, status: 404, title: `Not found${suffix}` }
    throw e
  }
}
