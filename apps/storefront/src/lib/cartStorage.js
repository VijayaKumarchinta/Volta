import { mergeCartItems, sanitizeCartItem } from './cartHelpers.js'

export const CART_STORAGE_KEY = 'volta:cart'
export const CART_VERSION = 1

function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function loadLegacyCart(storage) {
  try {
    const raw = storage.getItem('volta:enquiry-cart')
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.items)) return []

    const items = mergeCartItems(parsed.items.map(sanitizeCartItem).filter(Boolean))
    try {
      storage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: CART_VERSION, items }))
      storage.removeItem('volta:enquiry-cart')
    } catch {
      // Keep the readable legacy cart available even if this browser blocks writes.
    }
    return items
  } catch {
    return []
  }
}

/** Restores the basket and drops anything malformed. Never throws, so a broken value cannot stop the app. */
export function loadCart(storage = defaultStorage()) {
  if (!storage) return []
  try {
    const raw = storage.getItem(CART_STORAGE_KEY)
    if (!raw) return loadLegacyCart(storage)
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || parsed.version !== CART_VERSION || !Array.isArray(parsed.items)) {
      return loadLegacyCart(storage)
    }
    return mergeCartItems(parsed.items.map(sanitizeCartItem).filter(Boolean))
  } catch {
    return loadLegacyCart(storage)
  }
}

/** Writes only the cart key; other browser storage entries are left alone. */
export function saveCart(items, storage = defaultStorage()) {
  if (!storage) return false
  try {
    const clean = mergeCartItems((items || []).map(sanitizeCartItem).filter(Boolean))
    storage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: CART_VERSION, items: clean }))
    return true
  } catch {
    return false
  }
}