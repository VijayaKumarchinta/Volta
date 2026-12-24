

/** Stable id for a product on its own. Favorites store the product id only. */
export function makeFavoriteId(productId) {
  const id = String(productId ?? '').trim()
  return id || null
}

/**
 * A favorite is one product id. The prompt asks for product ids only, so prices and
 * images are resolved from the catalogue when a page renders, not stored here.
 */
export function favoriteItemFromProduct(product) {
  const id = makeFavoriteId(typeof product === 'string' ? product : product?.productId ?? product?.id)
  if (!id) return null
  return { id, productId: id, addedAt: Date.now() }
}

/** Keeps valid ids, drops duplicates and caps the list at a generous size. */
export function sanitizeFavorite(raw) {
  if (!raw) return null
  const id = typeof raw === 'string' ? raw.trim() : typeof raw?.id === 'string' ? raw.id.trim() : ''
  if (!id) return null
  return { id, addedAt: Number.isFinite(Number(raw?.addedAt)) ? Number(raw.addedAt) : 0 }
}

/** Adds a product or keeps one entry, so a repeated favorite does not duplicate. */
export function addFavorite(items, product) {
  const entry = favoriteItemFromProduct(product)
  if (!entry) return items
  if (items.some((item) => item.id === entry.id)) return items
  return [...items, entry]
}

export function removeFavorite(items, id) {
  return items.filter((entry) => entry.id !== id)
}

/** Toggling is idempotent: calling it twice restores the original list. */
export function toggleFavorite(items, product) {
  const entry = favoriteItemFromProduct(product)
  if (!entry) return items
  return items.some((item) => item.id === entry.id) ? removeFavorite(items, entry.id) : addFavorite(items, product)
}

export function isFavorite(items, productId) {
  const id = makeFavoriteId(productId)
  return !!id && items.some((entry) => entry.id === id)
}


/** Splits saved entries into available products (in saved order) and unavailable entries. */
export function resolveFavorites(items = [], products = []) {
  const byId = new Map(products.map((product) => [String(product.id), product]))
  const favoriteProducts = []
  const unavailable = []
  for (const item of items) {
    const product = byId.get(String(item.id))
    if (product) favoriteProducts.push(product)
    else unavailable.push(item)
  }
  return { favoriteProducts, unavailable }
}

/** Number of saved products. Used by the header badge. */
export function favoriteItemCount(items = []) {
  return items.length
}

