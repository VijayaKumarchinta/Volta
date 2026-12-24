import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_QUANTITY,
  addCartItem,
  cartItemCount,
  cartItemFromProduct,
  cartItemSpecs,
  cartSubtotal,
  makeCartItemId,
  normalizeQuantity,
  removeCartItem,
  sanitizeCartItem,
  updateCartItemQuantity,
} from './cartHelpers.js'
import { CART_STORAGE_KEY, loadCart, saveCart } from './cartStorage.js'
import {
  addFavorite,
  favoriteItemCount,
  isFavorite,
  makeFavoriteId,
  removeFavorite,
  resolveFavorites,
  sanitizeFavorite,
  toggleFavorite,
} from './favoritesHelpers.js'
import { FAVORITES_STORAGE_KEY, loadFavorites, saveFavorites } from './favoritesStorage.js'

const product = (overrides = {}) => ({
  id: 'p1',
  slug: 'bracelet',
  name: 'Gold Bracelet',
  image: '/img/bracelet.jpg',
  price: 2000,
  ...overrides,
})

const fakeStorage = (initial = {}) => {
  const store = new Map(Object.entries(initial))
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
    _store: store,
  }
}

test('cart helpers: quantity is capped and non-positive values fall back', () => {
  assert.equal(normalizeQuantity(3), 3)
  assert.equal(normalizeQuantity(0), 1)
  assert.equal(normalizeQuantity(-4), 1)
  assert.equal(normalizeQuantity(1e6), MAX_QUANTITY)
  assert.equal(normalizeQuantity('7'), 7)
  assert.equal(normalizeQuantity(''), 1)
})

test('cart helpers: same product and options merges, different variant stays separate', () => {
  const first = cartItemFromProduct(product(), { variant: 'Gold', options: { Size: '18' } })
  const merged = addCartItem([first], product(), { variant: 'Gold', options: { Size: '18' }, quantity: 2 })
  assert.equal(merged.length, 1)
  assert.equal(merged[0].quantity, 3)

  const otherVariant = addCartItem([first], product(), { variant: 'Silver', options: { Size: '18' } })
  assert.equal(otherVariant.length, 2)

  const otherOptions = addCartItem([first], product(), { variant: 'Gold', options: { Size: '20' } })
  assert.equal(otherOptions.length, 2)
})

test('cart helpers: line id is stable and does not depend on option key order', () => {
  const a = makeCartItemId('p1', 'Gold', { Size: '18', Metal: 'Yellow' })
  const b = makeCartItemId('p1', 'Gold', { Metal: 'Yellow', Size: '18' })
  assert.equal(a, b)
  assert.equal(makeCartItemId('p1', 'Gold', { Size: '18' }), makeCartItemId('p1', 'Gold', { Size: '18' }))
  assert.notEqual(a, makeCartItemId('p2', 'Gold', { Size: '18', Metal: 'Yellow' }))
})

test('cart helpers: quantity is capped when incrementing past the maximum', () => {
  const item = cartItemFromProduct(product(), { variant: 'Gold', options: {} })
  const capped = addCartItem([item], product(), { variant: 'Gold', options: {} })
  assert.equal(capped[0].quantity, 2)
  const grown = Array.from({ length: MAX_QUANTITY }, (_, i) => (i === 0 ? { ...item, quantity: MAX_QUANTITY } : { ...item, id: `x${i}`, productId: `x${i}`, name: `x${i}` }))
  const full = addCartItem(grown, product(), { variant: 'Gold', options: {} })
  const same = full.find((entry) => entry.id === item.id)
  assert.equal(same.quantity, MAX_QUANTITY)
})

test('cart helpers: update ignores zero, negatives and non-numbers; remove drops one line', () => {
  const item = cartItemFromProduct(product())
  const list = [item]
  assert.equal(updateCartItemQuantity(list, item.id, 0), list)
  assert.equal(updateCartItemQuantity(list, item.id, -2), list)
  assert.equal(updateCartItemQuantity(list, item.id, 'x'), list)
  assert.equal(updateCartItemQuantity(list, item.id, 5)[0].quantity, 5)
  assert.equal(updateCartItemQuantity(list, item.id, 9999)[0].quantity, MAX_QUANTITY)
  assert.equal(removeCartItem(list, item.id).length, 0)
})

test('cart helpers: count sums units, subtotal uses price times quantity', () => {
  const a = cartItemFromProduct(product(), { variant: 'Gold', options: {} })
  const b = cartItemFromProduct(product({ price: 500 }), { variant: 'Silver', options: {} })
  const list = [{ ...a, quantity: 2 }, { ...b, quantity: 3 }]
  assert.equal(cartItemCount(list), 5)
  assert.equal(cartSubtotal(list), 2000 * 2 + 500 * 3)
})

test('cart helpers: restore drops bad lines, recomputes ids and clamps quantity', () => {
  const good = cartItemFromProduct(product(), { variant: 'Gold', options: { Size: '18' } })
  const bad = sanitizeCartItem({ productId: '', name: 'x', slug: 'y' })
  const noSlug = sanitizeCartItem({ productId: 'p', name: 'x', price: 1 })
  assert.equal(bad, null)
  assert.equal(noSlug, null)

  const restored = sanitizeCartItem({ ...good, quantity: 1000 })
  assert.equal(restored.quantity, MAX_QUANTITY)
  assert.equal(restored.id, good.id)
})

test('cart storage: round-trips under volta:cart and never throws', () => {
  const storage = fakeStorage()
  assert.deepEqual(loadCart(storage), [])
  const item = cartItemFromProduct(product(), { variant: 'Gold', options: { Size: '18' } })
  assert.equal(saveCart([item], storage), true)
  const loaded = loadCart(storage)
  assert.equal(loaded.length, 1)
  assert.equal(loaded[0].id, item.id)
  assert.equal(storage._store.get(CART_STORAGE_KEY).includes('"version":1'), true)

  storage.setItem(CART_STORAGE_KEY, 'not json')
  assert.deepEqual(loadCart(storage), [])
  storage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: 99, items: [item] }))
  assert.deepEqual(loadCart(storage), [])
  storage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: 1, items: [null, { productId: 'p' }] }))
  assert.deepEqual(loadCart(storage), [])
})

test('cart storage: a failed write returns false instead of throwing', () => {
  const broken = {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota')
    },
  }
  assert.equal(saveCart([cartItemFromProduct(product())], broken), false)
  assert.deepEqual(loadCart(broken), [])
})

test('cart storage: blocked reads do not break storefront initialization', () => {
  const blocked = {
    getItem: () => { throw new Error('storage is unavailable') },
    setItem: () => { throw new Error('storage is unavailable') },
  }
  assert.deepEqual(loadCart(blocked), [])
})

test('favorites: add is idempotent, toggle flips, remove drops one entry', () => {
  assert.equal(makeFavoriteId('p1'), 'p1')
  assert.equal(makeFavoriteId('  '), null)
  assert.equal(makeFavoriteId(null), null)

  const a = { id: 'p1' }
  const one = addFavorite([], a)
  assert.equal(one.length, 1)
  assert.equal(addFavorite(one, a).length, 1, 'duplicate is not added')
  assert.equal(addFavorite([], 'p1').length, 1, 'card controls may pass a product id')
  assert.equal(toggleFavorite(one, a).length, 0)
  assert.equal(toggleFavorite(one, 'p1').length, 0)
  assert.equal(toggleFavorite([], a).length, 1)

  const b = { id: 'p2' }
  const two = addFavorite(one, b)
  assert.equal(two.length, 2)
  assert.equal(removeFavorite(two, 'p1').length, 1)
})

test('favorites: storage round-trips under volta:favorites and drops bad entries', () => {
  const storage = fakeStorage()
  assert.deepEqual(loadFavorites(storage), [])
  // The save path is idempotent: it keeps one entry per id.
  saveFavorites([{ id: 'p1' }, { id: 'p1' }, { id: '' }, { id: 'p2' }], storage)
  assert.equal(loadFavorites(storage).length, 2)
  assert.equal(favoriteItemCount(loadFavorites(storage)), 2)
  assert.equal(isFavorite(loadFavorites(storage), 'p1'), true)
  assert.equal(isFavorite(loadFavorites(storage), 'p3'), false)

  storage.setItem(FAVORITES_STORAGE_KEY, '{bad json')
  assert.deepEqual(loadFavorites(storage), [])
  storage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify({ version: 1, items: 'nope' }))
  assert.deepEqual(loadFavorites(storage), [])
})

test('favorites resolve: keeps saved order and marks missing ids unavailable', () => {
  const items = [{ id: 'p3' }, { id: 'missing' }, { id: 'p1' }]
  const products = [{ id: 'p1', name: 'A' }, { id: 'p3', name: 'C' }]
  const { favoriteProducts, unavailable } = resolveFavorites(items, products)
  assert.deepEqual(favoriteProducts.map((p) => p.id), ['p3', 'p1'])
  assert.deepEqual(unavailable.map((i) => i.id), ['missing'])
})

test('favorites sanitize: rejects empty ids and keeps addedAt numeric', () => {
  assert.equal(sanitizeFavorite(null), null)
  assert.equal(sanitizeFavorite({}), null)
  assert.equal(sanitizeFavorite({ id: '' }), null)
  assert.equal(sanitizeFavorite({ id: ' p1 ', addedAt: '5' }).id, 'p1')
  assert.equal(sanitizeFavorite({ id: 'p1', addedAt: '5' }).addedAt, 5)
})

test('favorites: specs and price resolution are not needed for ids', () => {
  assert.deepEqual(cartItemSpecs(cartItemFromProduct(product(), { variant: 'Gold', options: { Size: '18' } })), [
    'Variant: Gold',
    'Size: 18',
  ])
})