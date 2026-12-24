import { memo, useEffect, useRef, useState } from 'react'
import { usePrefersReduced } from '../../hooks.js'
import { useCart } from '../../context/CartContext.jsx'
import { useFavorites } from '../../context/FavoritesContext.jsx'
import { Link } from 'react-router-dom'
import NewBadge from './NewBadge.jsx'
import WishlistButton from './WishlistButton.jsx'
import AddToBagButton from './AddToBagButton.jsx'
import Price from './Price.jsx'

const CYCLE_MS = 1000 // how long each extra photo shows while the card is being pointed at
const HOLD_MS = 350 // a finger has to rest this long before the photos start to swap, so scrolling and taps do not trigger it

/**
 * Compact product card. One link per card (stretched over the whole card via ::after);
 * the favorites and cart buttons are siblings of the link, never nested inside it.
 * Only the first photo is loaded and shown. The others are fetched and swapped through while the card is hovered,
 * keyboard-focused or held by a finger, and it returns to the first photo afterwards.
 * addToBagVisibility: 'hover' (revealed on hover/focus, always on touch) | 'always'
 */
function ProductCard({ product, addToBagVisibility = 'hover', isWishlisted, onToggleWishlist, onAddToBag, imageSizes, eager = false }) {
  const { id, name, href, image, images, price, priceFrom, compareAtPrice, badge } = product
  const { addToCart } = useCart()
  const { toggleFavorite, isFavorite } = useFavorites()
  const handleAdd = onAddToBag ?? (() => addToCart(product))
  const wishlisted = isWishlisted ?? isFavorite(id)
  const handleWishlist = onToggleWishlist ?? (() => toggleFavorite(id))
  const photos = images?.length ? images : [image]
  const reduced = usePrefersReduced()
  const [active, setActive] = useState(0)
  const [engaged, setEngaged] = useState(false)
  const [fetched, setFetched] = useState(false) // once engaged, the extra photos stay mounted so a second visit swaps instantly
  const hold = useRef(0)
  const touching = useRef(false)
  const canSwap = !reduced && photos.length > 1

  useEffect(() => {
    if (!engaged) { setActive(0); return undefined }
    setFetched(true)
    const t = setInterval(() => setActive((a) => (a + 1) % photos.length), CYCLE_MS)
    return () => clearInterval(t)
  }, [engaged, photos.length])
  useEffect(() => () => clearTimeout(hold.current), [])

  const swap = canSwap ? {
    onPointerEnter: (e) => { if (e.pointerType === 'mouse') setEngaged(true) },
    onPointerLeave: (e) => { if (e.pointerType === 'mouse') setEngaged(false) },
    onPointerDown: (e) => { if (e.pointerType !== 'mouse') hold.current = setTimeout(() => { touching.current = true; setEngaged(true) }, HOLD_MS) },
    onPointerUp: (e) => { if (e.pointerType !== 'mouse') { clearTimeout(hold.current); touching.current = false; setEngaged(false) } },
    onPointerCancel: () => { clearTimeout(hold.current); touching.current = false; setEngaged(false) }, // fires when the finger starts a scroll
    onFocus: () => setEngaged(true),
    onBlur: () => setEngaged(false),
    onContextMenu: (e) => { if (touching.current) e.preventDefault() }, // a held finger on a link would open the browser's link menu
  } : {}
  const shown = fetched ? photos : photos.slice(0, 1)
  return (
    <li className="pcard" data-bag={addToBagVisibility} {...swap}>
      <div className="pcard__media">
        {shown.map((img, i) => (
          <img key={img.src} className={`pcard__img${i === active ? ' is-active' : ''}`} src={img.src} srcSet={img.srcSet} sizes={img.srcSet ? imageSizes : undefined} alt={i === active ? img.alt : ''} aria-hidden={i === active ? undefined : true} width="500" height="500" loading={eager ? 'eager' : 'lazy'} decoding="async" draggable="false" />
        ))}
        {badge === 'new' && <NewBadge />}
        <WishlistButton productId={id} name={name} isWishlisted={wishlisted} onToggle={handleWishlist} />
        <AddToBagButton productId={id} name={name} onAddToBag={handleAdd} soldOut={product.inStock === false} />
      </div>
      <h3 className="pcard__name"><Link to={href} className="pcard__link">{name}</Link></h3>
      <Price price={price} compareAtPrice={compareAtPrice} from={priceFrom} />
    </li>
  )
}
export default memo(ProductCard)
