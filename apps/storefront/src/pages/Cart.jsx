import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useLabel, useSite } from '../api/SiteContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { cartItemCount, cartItemSpecs, cartSubtotal, MAX_QUANTITY } from '../lib/cartHelpers.js'
import { formatPrice } from '../lib/formatPrice.js'
import '../components/cart/cart.css'

export function Cart() {
  const { site } = useSite()
  const { items, increaseQuantity, decreaseQuantity, removeFromCart, clearCart } = useCart()
  const cartTitle = useLabel('cartTitle')
  const browseCollectionLabel = useLabel('browseCollection')
  const viewFavoritesLabel = useLabel('viewFavorites')
  const checkoutNoteLabel = useLabel('checkoutNote')

  useEffect(() => {
    const previousTitle = document.title
    document.title = `${cartTitle} ${site?.settings?.seo?.titleSuffix || ''}`.trim()
    return () => { document.title = previousTitle }
  }, [site, cartTitle])

  const count = cartItemCount(items)
  const subtotal = cartSubtotal(items)

  return (
    <main id="main" tabIndex={-1} className="basket-page outline-none">
      <div className="basket-page__inner">
        <header className="basket-page__head">
          <p className="basket-page__eyebrow">Cart</p>
          <h1 className="basket-page__title">{cartTitle}</h1>
          <p className="basket-page__count" aria-live="polite">
            {count} {count === 1 ? 'item' : 'items'}
          </p>
        </header>

        {items.length === 0 ? (
          <div className="basket-empty">
            <p>Your cart is empty. Find something you love and it will be waiting here.</p>
            <Link to="/collections" className="cart-btn cart-btn--primary">{browseCollectionLabel}</Link>
          </div>
        ) : (
          <div className="basket-layout">
            <section className="basket-items" aria-label="Items in your cart">
              <div className="basket-items__head">
                <span>{count} {count === 1 ? 'item' : 'items'}</span>
                <button type="button" className="basket-clear" onClick={clearCart}>Clear cart</button>
              </div>
              <ul className="basket-list">
                {items.map((item) => (
                  <li key={item.id} className="cart-item">
                    <Link to={`/product/${item.slug}`} className="cart-item__media" aria-label={`View ${item.name}`}>
                      {item.image
                        ? <img src={item.image} alt="" loading="lazy" />
                        : <span aria-hidden="true">{item.name.slice(0, 1)}</span>}
                    </Link>
                    <div className="cart-item__body">
                      <Link to={`/product/${item.slug}`} className="cart-item__name">{item.name}</Link>
                      {cartItemSpecs(item).length > 0 && (
                        <ul className="cart-item__specs">
                          {cartItemSpecs(item).map((spec) => <li key={spec}>{spec}</li>)}
                        </ul>
                      )}
                    </div>
                    <div className="cart-item__row">
                      <div className="cart-item__qty" aria-label={`Quantity for ${item.name}`}>
                        <button type="button" onClick={() => decreaseQuantity(item.id)} disabled={item.quantity <= 1} aria-label={`Decrease ${item.name} quantity`}>−</button>
                        <span aria-live="polite">{item.quantity}</span>
                        <button type="button" onClick={() => increaseQuantity(item.id)} disabled={item.quantity >= MAX_QUANTITY} aria-label={`Increase ${item.name} quantity`}>+</button>
                      </div>
                      <span className="cart-item__price">{formatPrice(item.price)}</span>
                      <button
                        type="button"
                        className="cart-item__remove"
                        onClick={() => removeFromCart(item.id)}
                        aria-label={`Remove ${item.name} from cart`}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <aside className="basket-summary" aria-label="Cart summary">
              <h2 className="basket-summary__title">Order summary</h2>
              <dl className="basket-summary__rows">
                <div><dt>Items</dt><dd>{count}</dd></div>
                <div><dt>Subtotal</dt><dd>{formatPrice(subtotal)}</dd></div>
              </dl>
              <p className="basket-summary__note">{checkoutNoteLabel}</p>
              <Link to="/collections" className="cart-btn cart-btn--primary">{browseCollectionLabel}</Link>
              <Link to="/favorites" className="cart-btn cart-btn--ghost">{viewFavoritesLabel}</Link>
            </aside>
          </div>
        )}
      </div>
    </main>
  )
}
