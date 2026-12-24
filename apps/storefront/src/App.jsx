import { useEffect } from 'react'
import { Routes, Route, useLocation, Navigate } from 'react-router-dom'
import Lenis from 'lenis'
import { MotionConfig } from 'framer-motion'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Navbar from './components/Navbar.jsx'
import Footer from './components/Footer.jsx'
import Preloader from './components/Preloader.jsx'
import RouteCurtain from './components/RouteCurtain.jsx'
import { SiteProvider, useSite } from './api/SiteContext.jsx'
import { CartProvider } from './context/CartContext.jsx'
import { FavoritesProvider } from './context/FavoritesContext.jsx'
import { Home } from './pages/Home.jsx'
import Collections from './pages/Collections.jsx'
import Product from './pages/Product.jsx'
import { Cart } from './pages/Cart.jsx'
import { Favorites } from './pages/Favorites.jsx'
import { Search } from './pages/Search.jsx'
import { ContentPage } from './pages/ContentPage.jsx'
import { NotFound } from './pages/NotFound.jsx'
import { setLenis, getLenis } from './lenis.js'
import { reducedNow } from './hooks.js'

gsap.registerPlugin(ScrollTrigger)
if (import.meta.env.DEV) window.__ST = ScrollTrigger // dev-only: lets tests confirm triggers are cleaned up

function ScrollManager() {
  const { pathname, hash, search } = useLocation()
  useEffect(() => {
    const l = getLenis()
    // Use the real window scroll (Lenis' cached value goes stale after ScrollTrigger.refresh)
    const to = (target, opts) => {
      const y = typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY + (opts?.offset || 0)
      if (l) { l.resize(); l.scrollTo(y, { immediate: true }) } // resize: page height just changed with the route
      else window.scrollTo(0, y)
    }
    to(0)
    const jump = () => {
      ScrollTrigger.refresh()
      if (hash) {
        const el = document.querySelector(hash)
        if (el) to(el, { offset: -20 })
      }
    }
    // second pass once lazy images / fonts have settled the layout
    const t1 = setTimeout(jump, 150)
    const t2 = hash ? setTimeout(jump, 900) : null
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [pathname, hash, search])
  return null
}

function AppRoutes() {
  const { site } = useSite()
  const { pathname } = useLocation()
  const redir = site?.redirects?.find((r) => r.from === pathname)
  if (redir) return <Navigate to={redir.to} replace />

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/collections" element={<Collections />} />
      <Route path="/collections/:slug" element={<Collections />} />
      <Route path="/product/:slug" element={<Product />} />
      <Route path="/basket" element={<Navigate to="/cart" replace />} />
      <Route path="/cart" element={<Cart />} />
      <Route path="/favorites" element={<Favorites />} />
      <Route path="/search" element={<Search />} />
      <Route path="/:pageSlug" element={<ContentPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default function App() {
  useEffect(() => {
    if (reducedNow()) return
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true })
    setLenis(lenis)
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (t) => lenis.raf(t * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
    const onLoad = () => ScrollTrigger.refresh()
    window.addEventListener('load', onLoad)
    // lazy images and web fonts change layout after first paint: re-measure the pinned sections (debounced)
    let rt
    const later = () => { clearTimeout(rt); rt = setTimeout(() => { lenis.resize(); ScrollTrigger.refresh() }, 250) }
    const onImg = (e) => { if (e.target.tagName === 'IMG') later() }
    document.addEventListener('load', onImg, true)
    document.fonts?.ready.then(later)
    return () => {
      window.removeEventListener('load', onLoad)
      document.removeEventListener('load', onImg, true)
      clearTimeout(rt)
      gsap.ticker.remove(tick)
      lenis.destroy()
      setLenis(null)
    }
  }, [])

  return (
    <SiteProvider>
      <CartProvider>
        <FavoritesProvider>
          <MotionConfig reducedMotion="user">
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[130] focus:bg-ink focus:px-5 focus:py-3 focus:text-sm focus:text-ivory">Skip to content</a>
            <Preloader />
            <div className="grain" aria-hidden />
            <Navbar />
            <ScrollManager />
            <RouteCurtain />
            <AppRoutes />
            <Footer />
          </MotionConfig>
        </FavoritesProvider>
      </CartProvider>
    </SiteProvider>
  )
}