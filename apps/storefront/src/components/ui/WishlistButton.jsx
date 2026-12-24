import { useId, useState } from 'react'
import { useLabel } from '../../api/SiteContext.jsx'

const HEART = 'M12 20.5C5.5 16.2 2.8 12.6 2.8 9c0-2.6 1.9-4.5 4.3-4.5 2 0 3.9 1.2 4.9 3 1-1.8 2.9-3 4.9-3 2.4 0 4.3 1.9 4.3 4.5 0 3.6-2.7 7.2-9.2 11.5z'

/** Heart split into two halves that swing open like a locket (revealing a small gold heart) when saved. */
function LocketHeart({ filled, size = 19, strokeWidth = 1.25, burst }) {
  const id = useId()
  const half = (side) => (
    <g clipPath={`url(#${id}-${side})`} className={`lk-half lk-${side}${burst ? ' is-open' : ''}`}>
      <path d={HEART} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" />
    </g>
  )
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="lk">
      <defs>
        <clipPath id={`${id}-l`}><rect x="0" y="0" width="12" height="24" /></clipPath>
        <clipPath id={`${id}-r`}><rect x="12" y="0" width="12" height="24" /></clipPath>
      </defs>
      <path className={`lk-gem${burst ? ' is-open' : ''}`} d={HEART} transform="translate(12 12.5) scale(.42) translate(-12 -12.5)" />
      {half('l')}{half('r')}
    </svg>
  )
}

/** Toggle button. Controlled via `isWishlisted`, or uncontrolled (local state) when it is omitted. */
export default function WishlistButton({ productId, name, isWishlisted, onToggle = () => {}, className = '', iconSize }) {
  const [local, setLocal] = useState(false)
  const [burst, setBurst] = useState(0) // bumps each time the heart is saved, to replay the locket animation
  const pressed = isWishlisted ?? local
  const addLabel = useLabel('addToFavorites')
  const removeLabel = useLabel('removeFromFavorites')
  return (
    <button
      type="button"
      className={`wishlist-btn ${className}`.trim()}
      aria-pressed={pressed}
      aria-label={`${pressed ? removeLabel : addLabel}${name ? `: ${name}` : ''}`}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (!pressed) setBurst((b) => b + 1)
        setLocal(!pressed)
        onToggle(productId)
      }}
    >
      <LocketHeart key={burst} filled={pressed} burst={burst > 0 && pressed} {...(iconSize ? { size: iconSize } : {})} />
    </button>
  )
}
