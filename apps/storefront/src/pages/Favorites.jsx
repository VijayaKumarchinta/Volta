import { useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useProducts } from '../api/client.js'
import { useSite } from '../api/SiteContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { useFavorites } from '../context/FavoritesContext.jsx'
import ProductCard from '../components/ui/ProductCard.jsx'
import { toCard } from '../lib/toCard.js'
import '../components/cart/cart.css'

export function Favorites() {
  const { site } = useSite()
  const { items, itemCount, removeFromFavorites, toggleFavorite } = useFavorites()
  const { addToCart } = useCart()
  const { data, loading, error } = useProducts(items.length ? { limit: 100 } : null)
  const products = data?.items || []
  const productsById = useMemo(() => new Map(products.map((product) => [String(product.id), product])), [products])
  const favoriteProducts = useMemo(() => items.map((item) => productsById.get(item.id)).filter(Boolean), [items, productsById])
  const unavailable = useMemo(() => items.filter((item) => !productsById.has(item.id)), [items, productsById])

  useEffect(() => {
    const previousTitle = document.title
    document.title = `Favorites ${site?.settings?.seo?.titleSuffix || ''}`.trim()
    return () => { document.title = previousTitle }
  }, [site])

  return (
    <main id="main" tabIndex={-1} className="basket-page outline-none">
      <div className="basket-page__inner">
        <header className="basket-page__head">
          <p className="basket-page__eyebrow">Your collection</p>
          <h1 className="basket-page__title">Favorites</h1>
          <p className="basket-page__count" aria-live="polite">
            {itemCount} {itemCount === 1 ? 'saved piece' : 'saved pieces'}
          </p>
        </header>

        {loading && <p role="status" aria-busy="true">Loading favorites…</p>}
        {error && (
          <div className="basket-empty" role="alert">
            <p>We couldn’t load your saved pieces. Please try again.</p>
            <Link to="/collections" className="cart-btn cart-btn--primary">Browse the collection</Link>
          </div>
        )}
        {!loading && !error && favoriteProducts.length === 0 && unavailable.length === 0 && (
          <div className="basket-empty">
            <p>No favorites yet. Save pieces from the collection and they’ll appear here.</p>
            <Link to="/collections" className="cart-btn cart-btn--primary">Browse the collection</Link>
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
            <h2>Unavailable saved pieces</h2>
            <ul>
              {unavailable.map((item) => (
                <li key={item.id}>
                  <span>This saved piece is no longer available.</span>
                  <button type="button" className="basket-clear" onClick={() => removeFromFavorites(item.id)}>Remove</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  )
}
