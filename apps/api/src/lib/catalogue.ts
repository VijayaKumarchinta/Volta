import { and, asc, count, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm'
import { toPaise, toRupees, type CollectionRule } from '@volta/shared'
import type { Executor } from '../db/client'
import {
  categories,
  collectionProducts,
  collections,
  productMedia,
  productVariants,
  products,
  reviews,
} from '../db/schema'
import { likePattern } from './sql'
import type { Storage } from './storage'
import { loadMedia, toResolvedImage } from '../modules/media/service'

export type ResolvedImage = ReturnType<typeof toResolvedImage>

export interface ProductSummary {
  id: string
  slug: string
  name: string
  href: string
  category: { slug: string; name: string }
  price: number
  compareAt: number | null
  priceFrom: boolean
  badge: 'new' | null
  rating: { avg: number; count: number } | null
  image: ResolvedImage | null
  images: ResolvedImage[]
  onModelImage: ResolvedImage | null
  attributes: Record<string, string[]>
  inStock: boolean
}

export type ProductRow = typeof products.$inferSelect

export async function buildProductSummaries(db: Executor, storage: Storage, rows: ProductRow[]): Promise<ProductSummary[]> {
  if (!rows.length) return []
  const ids = rows.map((r) => r.id)
  const catIds = [...new Set(rows.map((r) => r.categoryId))]

  const [variants, mediaLinks, cats, approvedReviews] = await Promise.all([
    db.select().from(productVariants).where(inArray(productVariants.productId, ids)).orderBy(asc(productVariants.sortOrder)),
    db.select().from(productMedia).where(inArray(productMedia.productId, ids)).orderBy(asc(productMedia.sortOrder)),
    db.select().from(categories).where(inArray(categories.id, catIds)),
    db
      .select({ productId: reviews.productId, rating: reviews.rating })
      .from(reviews)
      .where(and(inArray(reviews.productId, ids), eq(reviews.status, 'approved'))),
  ])

  const mediaMap = await loadMedia(db, mediaLinks.map((m) => m.mediaId))
  const catMap = new Map(cats.map((c) => [c.id, c]))

  return rows.map((p) => {
    const pVars = variants.filter((v) => v.productId === p.id)
    const cheapest = pVars.length
      ? pVars.reduce((min, v) => (v.pricePaise < min.pricePaise ? v : min), pVars[0]!)
      : null
    const price = cheapest ? toRupees(cheapest.pricePaise) : 0
    const compareAt = cheapest?.compareAtPaise != null ? toRupees(cheapest.compareAtPaise) : null
    const priceFrom = pVars.length > 1 && new Set(pVars.map((v) => v.pricePaise)).size > 1
    const inStock = pVars.length === 0 ? true : pVars.some((v) => v.stockQty === null || v.stockQty > 0)

    const pMedia = mediaLinks.filter((m) => m.productId === p.id)
    const resolvedImages = pMedia
      .map((m) => {
        const row = mediaMap.get(m.mediaId)
        return row ? toResolvedImage(storage, row, m.alt || p.name) : null
      })
      .filter((x): x is ResolvedImage => x !== null)

    const onModelLink = pMedia.find((m) => m.role === 'on_model')
    const onModelRow = onModelLink ? mediaMap.get(onModelLink.mediaId) : undefined
    const onModelImage = onModelRow ? toResolvedImage(storage, onModelRow, onModelLink?.alt || p.name) : null

    const pRevs = approvedReviews.filter((r) => r.productId === p.id)
    const rating = pRevs.length
      ? { avg: Math.round((pRevs.reduce((s, r) => s + r.rating, 0) / pRevs.length) * 10) / 10, count: pRevs.length }
      : null

    const cat = catMap.get(p.categoryId)
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      href: `/product/${p.slug}`,
      category: { slug: cat?.slug ?? '', name: cat?.name ?? '' },
      price,
      compareAt,
      priceFrom,
      badge: p.badge ?? null,
      rating,
      image: resolvedImages[0] ?? null,
      images: resolvedImages,
      onModelImage,
      attributes: p.attributes,
      inStock,
    }
  })
}

export type ProductSort = 'featured' | 'price-asc' | 'price-desc' | 'newest'

export interface ProductQuery {
  /** Category slugs; a product matches if it is in any of them. */
  categories?: string[]
  /** Collection slugs; a product matches if it is in any of them (hand-picked or by rule). */
  collections?: string[]
  /** Product ids; used to resolve saved favorites without scanning the catalogue. */
  ids?: string[]
  /** Attribute filters (e.g. colour); different keys must all match, values within a key are alternatives. */
  attributes?: Record<string, string[]>
  q?: string
  featured?: boolean
  sort?: ProductSort
  limit: number
  offset: number
}

/** The lowest variant price in paise, as an SQL expression, so price filters and sorting happen in the database. */
export const cheapest = sql<number>`coalesce((select min(${productVariants.pricePaise}) from ${productVariants} where ${productVariants.productId} = ${products.id}), 0)`

const anyOf = (values: string[]) => sql`array[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::text[]`
const hasAttribute = (key: string, values: string[]) => sql`jsonb_exists_any(${products.attributes} -> ${key}::text, ${anyOf(values)})`

function inCategories(db: Executor, slugs: string[]) {
  return inArray(products.categoryId, db.select({ id: categories.id }).from(categories).where(and(inArray(categories.slug, slugs), eq(categories.status, 'active'))))
}

/** A smart collection's rule as an SQL condition. An empty rule matches every product. */
function ruleCondition(db: Executor, rule: CollectionRule): SQL {
  const parts: SQL[] = []
  if (rule.categorySlugs?.length) parts.push(inCategories(db, rule.categorySlugs))
  if (rule.badge) parts.push(eq(products.badge, rule.badge))
  for (const [key, values] of Object.entries(rule.attributes ?? {})) if (values?.length) parts.push(hasAttribute(key, values))
  if (rule.minPrice != null) parts.push(gte(cheapest, toPaise(rule.minPrice)))
  if (rule.maxPrice != null) parts.push(lte(cheapest, toPaise(rule.maxPrice)))
  return parts.length ? and(...parts)! : sql`true`
}

/** Active products that match the query, one page of them, and the total number of matches. */
export async function queryProducts(db: Executor, query: ProductQuery): Promise<{ rows: ProductRow[]; total: number }> {
  const where: SQL[] = [eq(products.status, 'active')]
  let curated: SQL | null = null // order set by the owner inside a single hand-picked collection

  if (query.featured !== undefined) where.push(eq(products.featured, query.featured))
  if (query.ids) where.push(query.ids.length ? inArray(products.id, query.ids) : sql`false`)
  if (query.categories?.length) where.push(inCategories(db, query.categories))
  if (query.q) {
    const pattern = likePattern(query.q)
    where.push(or(ilike(products.name, pattern), ilike(products.description, pattern), ilike(products.material, pattern))!)
  }
  for (const [key, values] of Object.entries(query.attributes ?? {})) if (values.length) where.push(hasAttribute(key, values))

  if (query.collections?.length) {
    const cols = await db.select().from(collections).where(and(inArray(collections.slug, query.collections), eq(collections.status, 'active')))
    if (!cols.length) return { rows: [], total: 0 }
    where.push(or(...cols.map((c) => (c.type === 'manual'
      ? inArray(products.id, db.select({ id: collectionProducts.productId }).from(collectionProducts).where(eq(collectionProducts.collectionId, c.id)))
      : ruleCondition(db, c.rule))))!)
    const only = cols.length === 1 ? cols[0]! : null
    if (only?.type === 'manual') curated = sql`coalesce((select ${collectionProducts.sortOrder} from ${collectionProducts} where ${collectionProducts.collectionId} = ${only.id} and ${collectionProducts.productId} = ${products.id}), 0)`
  }

  const order: SQL[] =
    query.sort === 'price-asc' ? [asc(cheapest), asc(products.id)]
    : query.sort === 'price-desc' ? [desc(cheapest), asc(products.id)]
    : query.sort === 'newest' ? [desc(products.createdAt), asc(products.id)]
    : [...(curated ? [asc(curated)] : []), desc(products.featured), asc(products.sortOrder), asc(products.name), asc(products.id)] // id last keeps pages stable

  const condition = and(...where)
  const [rows, [{ n }]] = await Promise.all([
    db.select().from(products).where(condition).orderBy(...order).limit(query.limit).offset(query.offset),
    db.select({ n: count() }).from(products).where(condition),
  ])
  return { rows, total: Number(n) }
}
