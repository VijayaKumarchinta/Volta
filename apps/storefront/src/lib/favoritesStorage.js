import { sanitizeFavorite } from './favoritesHelpers.js'

/** Keeps the first entry per id, so one product can never be saved twice. */
function dedupeById(items) {
  const seen = new Set()
  const out = []
  for (const entry of items) {
    if (seen.has(entry.id)) continue
    seen.add(entry.id)
    out.push(entry)
  }
  return out
}

export const FAVORITES_STORAGE_KEY = 'volta:favorites'
export const FAVORITES_VERSION = 1

function defaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

/** Restores favorites and drops anything malformed. Never throws. */
export function loadFavorites(storage = defaultStorage()) {
  if (!storage) return []
  try {
    const raw = storage.getItem(FAVORITES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || parsed.version !== FAVORITES_VERSION || !Array.isArray(parsed.items)) return []
    return parsed.items.map(sanitizeFavorite).filter(Boolean)
  } catch {
    return []
  }
}

/** Writes only the favorites key. Writes are capped so a hand-edited huge value cannot lock the tab. */
export function saveFavorites(items, storage = defaultStorage()) {
  if (!storage) return false
  try {
    const clean = dedupeById((items || []).map(sanitizeFavorite).filter(Boolean))
      .map(sanitizeFavorite)
      .filter(Boolean)
      .slice(0, 500)
    storage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify({ version: FAVORITES_VERSION, items: clean }))
    return true
  } catch {
    return false
  }
}

