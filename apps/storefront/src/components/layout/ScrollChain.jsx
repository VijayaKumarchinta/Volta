import { useEffect, useRef } from 'react'
import { useMedia, usePrefersReduced } from '../../hooks.js'
import { getLenis } from '../../lenis.js'
import './ScrollChain.css'

const PENDANT_H = 34
const BOTTOM_GAP = 24
const DOCK_GAP = 96

/**
 * Decorative gold chain in the left margin: its length follows scroll progress and the pendant swings with scroll speed.
 * Click/tap the pendant to return to the top. Left margin on desktop; right edge, smaller and 50% opacity below 1100px. Static under reduced motion. `pendant`: 'bolt' | 'v'.
 */
export default function ScrollChain({ pendant = 'bolt' }) {
  const desktop = useMedia('(min-width: 1100px)')
  const reduced = usePrefersReduced()
  const root = useRef(null), line = useRef(null), pend = useRef(null)
  const sim = useRef({ y: 0, target: 0, angle: 0, vel: 0, raf: 0, range: 0 })

  useEffect(() => {
    const s = sim.current
    const render = () => {
      if (!line.current || !pend.current) return
      line.current.style.height = `${s.y}px`
      pend.current.style.transform = `translateY(${s.y}px) rotate(${s.angle}deg)`
    }
    const step = () => {
      s.raf = 0
      const dy = s.target - s.y
      if (reduced) { s.y = s.target; s.angle = 0; s.vel = 0 }
      else {
        s.y += dy * 0.18 // the chain pays out with a little lag
        s.vel += dy * 0.012 // scroll speed kicks the pendant sideways
        s.vel += -s.angle * 0.06 // spring back to vertical
        s.vel *= 0.92 // damping
        s.angle = Math.max(-28, Math.min(28, s.angle + s.vel))
      }
      render()
      if (Math.abs(dy) > 0.05 || Math.abs(s.angle) > 0.05 || Math.abs(s.vel) > 0.02) s.raf = requestAnimationFrame(step)
    }
    const kick = () => { if (!s.raf) s.raf = requestAnimationFrame(step) }
    s.kick = kick
    const measure = () => {
      if (!root.current || !pend.current) return
      const h = document.querySelector('.site-header')?.offsetHeight || 0
      root.current.style.top = `${h}px`
      const gap = window.innerWidth < 900 ? DOCK_GAP : BOTTOM_GAP // keep the pendant above the mobile bottom bar
      s.range = Math.max(0, window.innerHeight - h - (pend.current.offsetHeight || PENDANT_H) - gap)
    }
    const read = () => {
      if (!root.current) return
      const max = document.documentElement.scrollHeight - window.innerHeight
      s.target = (max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0) * s.range
      root.current.classList.toggle('is-shown', window.scrollY > window.innerHeight * 0.5) // appears after the hero
      kick()
    }
    const onResize = () => { measure(); read() }
    measure(); read(); s.y = s.target; render()
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', onResize)
    return () => { window.removeEventListener('scroll', read); window.removeEventListener('resize', onResize); if (s.raf) cancelAnimationFrame(s.raf); s.raf = 0 }
  }, [reduced])

  const toTop = () => {
    const l = getLenis()
    if (l && !reduced) l.scrollTo(0, { duration: 1.4 })
    else window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
  }
  const nudge = () => { const s = sim.current; if (!reduced) { s.vel += 1.4; s.kick?.() } }

  return (
    <div ref={root} className={`chain${desktop ? '' : ' chain--right'}`}>
      <div ref={line} className="chain__line" aria-hidden="true" />
      <button ref={pend} type="button" className="chain__pendant" aria-label="Back to top" onClick={toTop} onPointerEnter={nudge}>
        <svg width="24" height={PENDANT_H} viewBox="0 0 24 34" aria-hidden="true" focusable="false">
          <circle cx="12" cy="3" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
          {pendant === 'v' ? (
            <path d="M5 9 12 29 19 9" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <>
              <path d="M13.5 6 6 18.5h5L9.5 31 18 15.5h-5.5Z" fill="currentColor" />
              <path d="M13.5 6 9 14h3.5Z" style={{ fill: 'var(--color-on-media)', fillOpacity: 0.35 }} />
            </>
          )}
        </svg>
      </button>
    </div>
  )
}
