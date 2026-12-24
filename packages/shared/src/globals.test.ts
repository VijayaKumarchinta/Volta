import { describe, expect, it } from 'vitest'
import type { ZodObject, ZodRawShape } from 'zod'
import { labelsDefinition, labelSpecs, siteSettings, settingsDefinition } from './globals'

describe.each([['settingsDefinition', settingsDefinition], ['labelsDefinition', labelsDefinition]])('%s', (_name, definition) => {
  const shape = siteSettings.shape as ZodRawShape

  it('only edits settings that exist, and every field it lists is a real setting', () => {
    for (const group of definition.fields) {
      expect(Object.keys(shape), group.key).toContain(group.key)
      if (group.type !== 'group') throw new Error(`${group.key} should be a group`)
      const inner = Object.keys(((shape[group.key] as unknown as { _def: { innerType: ZodObject<ZodRawShape> } })._def.innerType).shape)
      for (const f of group.fields) expect(inner, `${group.key}.${f.key}`).toContain(f.key)
    }
  })

  it('accepts an empty settings object (every setting has a default)', () => {
    expect(siteSettings.safeParse({}).success).toBe(true)
  })
})

describe('labels', () => {
  it('fall back to the standard wording when empty or missing, and keep what the owner wrote', () => {
    expect(siteSettings.parse({}).labels.notFoundTitle).toBe('Page not found')
    expect(siteSettings.parse({ labels: { notFoundTitle: '  ' } }).labels.notFoundTitle).toBe('Page not found')
    expect(siteSettings.parse({ labels: { notFoundTitle: 'Lost?' } }).labels).toMatchObject({ notFoundTitle: 'Lost?', taxNote: 'Inclusive of all taxes' })
  })

  it('have a unique key each', () => {
    expect(new Set(labelSpecs.map((l) => l.key)).size).toBe(labelSpecs.length)
  })

  it('provide defaults for cart and favorites wording', () => {
    expect(siteSettings.parse({}).labels).toMatchObject({
      addToCart: 'Add to Cart',
      addedToCart: 'Added',
      soldOut: 'Sold Out',
      addToFavorites: 'Add to Favorites',
      addedToFavorites: 'Added to Favorites',
      removeFromFavorites: 'Remove from Favorites',
      buyNow: 'Buy Now',
      browseCollection: 'Browse the collection',
      noFavoritesYet: 'No favorites yet. Tap the heart on any piece to add it to Favorites.',
      unavailableSaved: 'This saved piece is no longer available.',
      loadingFavorites: 'Loading favorites…',
      favoritesTitle: 'Favorites',
      cartTitle: 'Your cart',
      viewFavorites: 'View favorites',
      checkoutNote: 'Checkout and payment are not available in this preview.',
    })
  })
})
