import { memo, useRef } from 'react'
import { Link } from 'react-router-dom'
import WishlistButton from '../../ui/WishlistButton.jsx'
import AddToBagButton from '../../ui/AddToBagButton.jsx'
import { useCart } from '../../../context/CartContext.jsx'
import { useFavorites } from '../../../context/FavoritesContext.jsx'
import Price from '../../ui/Price.jsx'

/**
 * Same card as Best Sellers (5:6 rounded image, heart, Add to Cart, name, price). On hover / focus the studio shot cross-fades to the on-model photo (pointer devices only).
 */
function ShowcaseCard({ product, addToBagVisibility = 'hover', isWishlisted, onToggleWishlist, onAddToBag }) {
  const { id, name, href, price, priceFrom, studioImage, onModelImage } = product
  const { addToCart } = useCart()
  const { toggleFavorite, isFavorite } = useFavorites()
  const handleAdd = onAddToBag ?? (() => addToCart(product))
  const wishlisted = isWishlisted ?? isFavorite(id)
  const handleWishlist = onToggleWishlist ?? (() => toggleFavorite(id))
  const warmed = useRef(false)
  const warm = () => {
    if (warmed.current || !onModelImage) return
    warmed.current = true
    const i = new Image(); i.src = onModelImage.src // preload so the first hover does not flash
  }
  const sizes = '(min-width: 1024px) 15vw, (min-width: 768px) 25vw, 42vw'
  return (
    <li className="pcard scard" data-bag={addToBagVisibility} onPointerEnter={warm} onFocus={warm}>
      <div className="pcard__media">
        <img className="pcard__img is-active scard__studio" src={studioImage.src} srcSet={studioImage.srcSet} sizes={sizes} alt={studioImage.alt} width="400" height="400" loading="lazy" decoding="async" draggable="false" />
        {onModelImage && <img className="scard__model" src={onModelImage.src} srcSet={onModelImage.srcSet} sizes={sizes} alt="" aria-hidden="true" width="600" height="1000" loading="lazy" decoding="async" draggable="false" />}
        <WishlistButton productId={id} name={name} isWishlisted={wishlisted} onToggle={handleWishlist} />
        <AddToBagButton productId={id} name={name} onAddToBag={handleAdd} />
      </div>
      <h3 className="pcard__name"><Link to={href} className="pcard__link">{name}</Link></h3>
      <Price price={price} from={priceFrom} />
    </li>
  )
}
export default memo(ShowcaseCard)
