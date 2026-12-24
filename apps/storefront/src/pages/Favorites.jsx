import { useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, useApi } from '../api/client.js'
import { useLabel, useSite } from '../api/SiteContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { useFavorites } from '../context/FavoritesContext.jsx'
import ProductCard from '../components/ui/ProductCard.jsx'
import { resolveFavorites } from '../lib/favoritesHelpers.js'
import { toCard } from '../lib/toCard.js'
import '../components/cart/cart.css'

// The public products API accepts at most 200 ids per request; 100 keeps each URL short.
const ID_BATCH_SIZE = 100

async function fetchFavoriteProducts(ids) {
  const items = []
  for (let i = 0; i < ids.length; i += ID_BATCH_SIZE) {
    const batch = ids.slice(i, i + ID_BATCH_SIZE)
    const qs = new URLSearchParams({ ids: batch.join(','), limit: String(batch.length) })
    const data = await apiFetch(`/products?${qs.toString()}`)
    items.push(...(data?.items || []))
  }
  return { items }
}

export function Favorites() {
  const { site } = useSite()
  const { items, itemCount, removeFromFavorites, toggleFavorite } = useFavorites()
  const { addToCart } = useCart()
  const ids = useMemo(() => items.map((item) => item.id), [items])
  const { data, loading, error } = useApi(
    ids.length ? `favorites:${ids.join(',')}` : null,
    () => fetchFavoriteProducts(ids),
  )
  const products = data?.items || []
  const { favoriteProducts, unavailable } = useMemo(() => resolveFavorites(items, products), [items, products])
  const favoritesTitle = useLabel('favoritesTitle')
  const loadingFavoritesLabel = useLabel('loadingFavorites')
  const noFavoritesLabel = useLabel('noFavoritesYet')
  const unavailableSavedLabel = useLabel('unavailableSaved')
  const browseCollectionLabel = useLabel('browseCollection')
  const unavailableHeading = 'Unavailable saved pieces'
  const removeLabel = 'Remove'

  useEffect(() => {
    const previousTitle = document.title
    document.title = `${favoritesTitle} ${site?.settings?.seo?.titleSuffix || ''}`.trim()
    return () => { document.title = previousTitle }
  }, [site, favoritesTitle])

  return (
    <main id="main" tabIndex={-1} className="basket-page outline-none">
      <div className="basket-page__inner">
        <header className="basket-page__head">
          <p className="basket-page__eyebrow">Your collection</p>
          <h1 className="basket-page__title">{favoritesTitle}</h1>
          <p className="basket-page__count" aria-live="polite">
            {itemCount} {itemCount === 1 ? 'saved piece' : 'saved pieces'}
          </p>
        </header>

        {loading && <p role="status" aria-busy="true">{loadingFavoritesLabel}</p>}
        {error && (
          <div className="basket-empty" role="alert">
            <p>We couldn’t load your saved pieces. Please try again.</p>
            <Link to="/collections" className="cart-btn cart-btn--primary">{browseCollectionLabel}</Link>
          </div>
        )}
        {!loading && !error && favoriteProducts.length === 0 && unavailable.length === 0 && (
          <div className="basket-empty">
            <p>{noFavoritesLabel}</p>
            <Link to="/collections" className="cart-btn cart-btn--primary">{browseCollectionLabel}</Link>
          </div>
        )}
        {!loading && !error && favoriteProducts.length > 0 && (
          <ul className="col-grid">
            {favoriteProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={toCard(product)}
                imageSizes="(min-width: 1024px) 25vw, 50vw"
                onAddToBag={() => addToCart(product)}
                isWishlisted
                onToggleWishlist={() => toggleFavorite(product.id)}
              />
            ))}
          </ul>
        )}
        {!loading && !error && unavailable.length > 0 && (
          <section className="favorites-unavailable" aria-label="Unavailable saved products">
            <h2>{unavailableHeading}</h2>
            <ul>
              {unavailable.map((item) => (
                <li key={item.id}>
                  <span>{unavailableSavedLabel}</span>
                  <button type="button" className="basket-clear" onClick={() => removeFromFavorites(item.id)}>{removeLabel}</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  )
}
