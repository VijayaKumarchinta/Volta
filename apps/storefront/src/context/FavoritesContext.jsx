import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { addFavorite, favoriteItemCount, isFavorite, removeFavorite, toggleFavorite } from '../lib/favoritesHelpers.js'
import { loadFavorites, saveFavorites } from '../lib/favoritesStorage.js'

const FavoritesContext = createContext(null)

export function FavoritesProvider({ children }) {
  const [items, setItems] = useState(loadFavorites)
  const loaded = useRef(false)

  // Persist on every change after the first render; restoring is not a change.
  useEffect(() => {
    if (!loaded.current) {
      loaded.current = true
      return
    }
    saveFavorites(items)
  }, [items])

  const addToFavorites = useCallback((product) => {
    setItems((current) => addFavorite(current, product))
  }, [])
  const removeFromFavorites = useCallback((id) => {
    setItems((current) => removeFavorite(current, id))
  }, [])
  const toggleFavoriteState = useCallback((product) => {
    setItems((current) => toggleFavorite(current, product))
  }, [])
  const clearFavorites = useCallback(() => setItems([]), [])

  const value = useMemo(() => {
    const ids = new Set(items.map((entry) => entry.id))
    return {
      items,
      itemCount: favoriteItemCount(items),
      addToFavorites,
      removeFromFavorites,
      toggleFavorite: toggleFavoriteState,
      clearFavorites,
      isFavorite: (productId) => isFavorite(items, productId),
      isFavoriteById: (id) => ids.has(String(id ?? '')),
    }
  }, [items, addToFavorites, removeFromFavorites, toggleFavoriteState, clearFavorites])

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}

export function useFavorites() {
  const context = useContext(FavoritesContext)
  if (!context) throw new Error('useFavorites must be used inside FavoritesProvider')
  return context
}