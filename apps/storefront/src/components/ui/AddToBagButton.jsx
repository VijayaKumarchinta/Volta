import { useEffect, useRef, useState } from 'react'
import { useLabel } from '../../api/SiteContext.jsx'

/** Calls `onAddToBag(productId)`. No cart logic lives here. A small clasp snaps shut on press (visual feedback only). */
export default function AddToBagButton({ productId, name, onAddToBag = () => {}, loading = false, disabled = false, soldOut = false, variant = 'card' }) {
  const off = disabled || soldOut || loading
  const [done, setDone] = useState(false)
  const timer = useRef(0)
  const addLabel = useLabel('addToCart')
  const addedLabel = useLabel('addedToCart')
  const soldOutLabel = useLabel('soldOut')
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      type="button"
      className={`bag-btn${variant === 'inline' ? ' bag-btn--inline' : ''}${done ? ' is-clasped' : ''}`}
      disabled={off}
      aria-busy={loading || undefined}
      aria-label={`${soldOut ? soldOutLabel : done ? addedLabel : addLabel}${name ? `: ${name}` : ''}`}
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onAddToBag(productId)
        setDone(false)
        requestAnimationFrame(() => setDone(true)) // restart the animation on rapid taps
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setDone(false), 1300)
      }}
    >
      <svg className="bag-clasp" width="16" height="14" viewBox="0 0 16 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true" focusable="false">
        <circle cx="4.5" cy="7" r="3" />
        <path className="bag-clasp__latch" d="M7.5 7h6.5" />
      </svg>
      <span aria-live="polite">{soldOut ? soldOutLabel : done ? addedLabel : addLabel}</span>
      <span className="sr-only"> {name}</span>
    </button>
  )
}
