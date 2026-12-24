export const MAX_QUANTITY = 99

/** Positive whole number, capped at the maximum line quantity. */
export function normalizeQuantity(value, fallback = 1) {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n) || n < 1) return fallback
  return Math.min(n, MAX_QUANTITY)
}

/** Keeps only non-empty text option values, so a missing variant or option is safe. */
export function normalizeOptions(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return {}
  const out = {}
  for (const [key, value] of Object.entries(options)) {
    const label = String(key ?? '').trim()
    const picked = String(value ?? '').trim()
    if (label && picked) out[label] = picked
  }
  return out
}

export function slugFromHref(href) {
  if (typeof href !== 'string') return ''
  const match = href.match(/\/product\/([^/?#]+)/)
  return match ? match[1] : ''
}

/** Stable line id: one per product + chosen variant + chosen options. */
export function makeCartItemId(productId, variant = '', options = {}) {
  const opts = normalizeOptions(options)
  const pairs = Object.keys(opts).sort().map((key) => [key, opts[key]])
  return JSON.stringify([String(productId), variant || '', pairs])
}

function imageSrc(product) {
  const src = (value) => (typeof value === 'string' ? value : value?.src || '')
  return src(product.image) || src(product.images?.[0]) || src(product.studioImage) || ''
}

/** Maps an API product summary/detail (or a cart-specific product object) to a basket line. */
export function cartItemFromProduct(product, config = {}) {
  if (!product || typeof product !== 'object') return null
  const productId = product.productId ?? product.id
  if (!productId || !product.name) return null

  const variant = typeof config.variant === 'string' ? config.variant.trim() : config.variant?.label?.trim() || ''
  const options = normalizeOptions(config.options)
  const href = typeof product.href === 'string' ? product.href.trim() : ''
  const slug = (typeof product.slug === 'string' && product.slug.trim()) || slugFromHref(href)
  const image = imageSrc(product)
  const price = Number(product.price)
  const compareRaw = product.compareAt ?? product.compareAtPrice ?? null

  return {
    id: makeCartItemId(productId, variant, options),
    productId: String(productId),
    name: String(product.name).trim(),
    slug,
    href: slug ? `/product/${slug}` : href,
    image,
    variant: variant || null,
    options,
    price: Number.isFinite(price) && price >= 0 ? price : null,
    compareAt: compareRaw != null && Number.isFinite(Number(compareRaw)) ? Number(compareRaw) : null,
    quantity: normalizeQuantity(config.quantity, 1),
    addedAt: Date.now(),
  }
}

/** Validates one restored line and recomputes its id, so stale or hand-edited data cannot break the basket. */
export function sanitizeCartItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const productId = typeof raw.productId === 'string' ? raw.productId.trim() : ''
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  if (!productId || !name) return null

  const rawSlug = typeof raw.slug === 'string' ? raw.slug.trim() : ''
  const slug = /^[a-z0-9][a-z0-9-]*$/i.test(rawSlug) ? rawSlug : slugFromHref(String(raw.href || ''))
  if (!slug) return null

  const quantity = Number(raw.quantity)
  if (!Number.isInteger(quantity) || quantity < 1) return null

  const variant = typeof raw.variant === 'string' && raw.variant.trim() ? raw.variant.trim() : null
  const options = normalizeOptions(raw.options)
  const price = raw.price != null && Number.isFinite(Number(raw.price)) && Number(raw.price) >= 0 ? Number(raw.price) : null
  const compareAt = raw.compareAt != null && Number.isFinite(Number(raw.compareAt)) ? Number(raw.compareAt) : null

  return {
    id: makeCartItemId(productId, variant || '', options),
    productId,
    name,
    slug,
    href: `/product/${slug}`,
    image: typeof raw.image === 'string' ? raw.image : '',
    variant,
    options,
    price,
    compareAt,
    quantity: Math.min(quantity, MAX_QUANTITY),
    addedAt: Number.isFinite(Number(raw.addedAt)) ? Number(raw.addedAt) : 0,
  }
}

/** Adds a product line or increments the quantity of the same product + configuration. */
export function addCartItem(items, product, config = {}) {
  const item = cartItemFromProduct(product, config)
  if (!item) return items
  const index = items.findIndex((entry) => entry.id === item.id)
  if (index === -1) return [...items, item]
  return items.map((entry, i) =>
    i === index
      ? { ...entry, ...item, quantity: Math.min(MAX_QUANTITY, entry.quantity + item.quantity), addedAt: entry.addedAt || item.addedAt }
      : entry,
  )
}

export function removeCartItem(items, itemId) {
  return items.filter((entry) => entry.id !== itemId)
}

/** Ignores non-positive or non-numeric values; keeps every quantity a positive whole number. */
export function updateCartItemQuantity(items, itemId, quantity) {
  const next = Math.floor(Number(quantity))
  if (!Number.isFinite(next) || next < 1) return items
  const capped = Math.min(next, MAX_QUANTITY)
  return items.map((entry) => (entry.id === itemId ? { ...entry, quantity: capped } : entry))
}

/** Combines repeated configurations after a restore, keeping the first-seen order. */
export function mergeCartItems(items = []) {
  const order = []
  const byId = new Map()
  for (const entry of items) {
    if (!entry) continue
    const existing = byId.get(entry.id)
    if (existing) {
      byId.set(entry.id, { ...existing, quantity: Math.min(MAX_QUANTITY, existing.quantity + entry.quantity) })
    } else {
      byId.set(entry.id, entry)
      order.push(entry.id)
    }
  }
  return order.map((id) => byId.get(id))
}

export function cartItemCount(items = []) {
  return items.reduce((sum, entry) => sum + (Number.isInteger(entry.quantity) ? entry.quantity : 0), 0)
}

export function cartSubtotal(items = []) {
  return items.reduce((sum, entry) => sum + (Number.isFinite(entry.price) ? entry.price * entry.quantity : 0), 0)
}

/** Human-readable variant and option lines, e.g. ["Variant: Gold", "Size: 18"]. */
export function cartItemSpecs(item) {
  const lines = []
  if (item.variant) lines.push(`Variant: ${item.variant}`)
  for (const [label, value] of Object.entries(item.options || {})) lines.push(`${label}: ${value}`)
  return lines
}
