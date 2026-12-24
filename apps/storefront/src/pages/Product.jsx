import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { apiFetch, useApi, useProduct } from '../api/client.js'
import { useLabel, useSite } from '../api/SiteContext.jsx'
import { TRUST_ICONS } from '../components/home/trust-bar/TrustBar.jsx'
import ProductCard from '../components/ui/ProductCard.jsx'
import ProductCarousel from '../components/ui/ProductCarousel.jsx'
import AddToBagButton from '../components/ui/AddToBagButton.jsx'
import { useCart } from '../context/CartContext.jsx'
import { useFavorites } from '../context/FavoritesContext.jsx'
import { usePrefersReduced, useMedia } from '../hooks.js'
import { formatPrice } from '../lib/formatPrice.js'
import { toCard } from '../lib/toCard.js'
import { NotFound } from './NotFound.jsx'
import { PageSkeleton } from './PageSkeleton.jsx'
import Accordion from './product/Accordion.jsx'
import Gallery from './product/Gallery.jsx'
import Options from './product/Options.jsx'
import PincodeChecker from './product/PincodeChecker.jsx'

const MODEL_CATEGORIES = ['rings', 'necklaces', 'bracelets'] // categories ProductModel can draw
const DEFAULT_METAL = '#E6C27E'

const fillTokens = (text, p, v) =>
  String(text || '')
    .replaceAll('{name}', p.name)
    .replaceAll('{purity}', p.purity ?? '')
    .replaceAll('{weight}', v?.weightG ?? '')
    .replaceAll('{height}', v?.heightIn ?? '')

const Stars = ({ avg }) => (
  <div className="flex gap-0.5 text-gold" aria-label={`${avg} of 5 stars`}>
    {[0, 1, 2, 3, 4].map((i) => (
      <svg key={i} width="16" height="16" viewBox="0 0 24 24" fill={i < Math.round(avg) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z" /></svg>
    ))}
  </div>
)

function Shelf({ title, accent, label, items }) {
  if (!items?.length) return null
  return (
    <section className="mt-20 md:mt-28" aria-label={label}>
      <div className="mx-auto max-w-[1380px] px-5 md:px-10 mb-8">
        <h2 className="font-display text-4xl md:text-6xl">{title} <span className="accent text-gold">{accent}</span></h2>
      </div>
      <div className="mx-auto max-w-[1380px] px-5 md:px-10">
        <ProductCarousel label={label}>{items.map((p) => <ProductCard key={p.id} product={toCard(p)} imageSizes="(min-width: 768px) 25vw, 60vw" />)}</ProductCarousel>
      </div>
    </section>
  )
}

function ProductView({ product: p, related }) {
  const taxNote = useLabel('taxNote')
  const enquireButton = useLabel('enquireButton')
  const enquireShort = useLabel('enquireShort')
  const { site } = useSite()
  const { addToCart } = useCart()
  const { toggleFavorite, isFavorite } = useFavorites()
  const addToFavoritesLabel = useLabel('addToFavorites')
  const addedToFavLabel = useLabel('addedToFavorites')
  const removeFromFavLabel = useLabel('removeFromFavorites')
  const buyNowLabel = useLabel('buyNow')
  const navigate = useNavigate()
  const reduced = usePrefersReduced()
  const mobile = useMedia('(max-width: 767px)')
  const ctaRow = useRef(null)
  const [showBar, setShowBar] = useState(false)
  const [variantIdx, setVariantIdx] = useState(0)
  const [picks, setPicks] = useState({})

  const variants = useMemo(() => [...p.variants].sort((a, b) => a.price - b.price), [p.variants])
  const variant = variants[variantIdx]
  const price = variant?.price ?? p.price
  const was = variant?.compareAt ?? p.compareAt
  const off = was && was > price ? Math.round(((was - price) / was) * 100) : 0
  const groups = p.optionGroups.filter((g) => g.values.length)
  const finish = groups.flatMap((g) => g.values.filter((v) => v.label === (picks[g.label] ?? g.values[0].label) && v.swatch)).at(0) // the chosen option that has a colour
  const metal = finish?.swatch || DEFAULT_METAL

  const modelCategory = MODEL_CATEGORIES.includes(p.category.slug) ? p.category.slug : null
  const mode3d = modelCategory ? 'model' : p.purity ? 'turn' : null
  const settings = site?.settings
  const whatsapp = (settings?.contact?.whatsapp || '').replace(/\D/g, '')
  const selectedOptions = Object.fromEntries(groups.map((g) => [g.label, picks[g.label] ?? g.values[0].label]))
  const variantLabel = variants.length > 1 ? variant.label : null
  const choice = [variantLabel || '', ...Object.values(selectedOptions)].filter(Boolean).join(', ')
  const enquiry = (settings?.commerce?.enquiryMessage || '').replace('{product}', choice ? `${p.name} (${choice})` : p.name).replace('{price}', formatPrice(price))
  const enquiryUrl = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(enquiry)}` : null
  const addToBag = () => addToCart(
    { id: p.id, slug: p.slug, name: p.name, href: `/product/${p.slug}`, image: p.images?.[0] || p.image, price, compareAt: was ?? null, inStock: p.inStock ?? true },
    { variant: variantLabel ?? '', options: selectedOptions },
  )
  const buyNow = () => navigate('/cart')
  const isFav = isFavorite(p.id)
  // Promises that only hold for silver (hallmarking) stay off other products.
  const isSilver = !!p.purity || /silver/i.test(p.material || '')
  const trust = (site?.trust?.items || []).filter((t) => !t.silverOnly || isSilver)

  useEffect(() => {
    const prev = document.title
    document.title = p.seo?.title || `${p.name} ${settings?.seo?.titleSuffix || ''}`.trim()
    return () => { document.title = prev }
  }, [p, settings])

  // The sticky bar slides up once the main enquiry button has scrolled above the viewport.
  useEffect(() => {
    if (!ctaRow.current) return undefined
    const io = new IntersectionObserver(([e]) => setShowBar(!e.isIntersecting && e.boundingClientRect.top < 0))
    io.observe(ctaRow.current)
    return () => io.disconnect()
  }, [enquiryUrl])

  const sections = [
    ['Description', p.description, true],
    ['Material & Care', [p.material && `${p.material}.`, fillTokens(p.careText, p, variant)].filter(Boolean).join(' ')],
    ['Certificate', fillTokens(p.certificateText, p, variant)],
    ['Shipping', settings?.delivery?.shippingText],
  ].filter(([, body]) => body)

  return (
    <main id="main" tabIndex={-1} className="bg-ivory pt-28 md:pt-32 outline-none">
      <div className="mx-auto max-w-[1380px] px-5 md:px-10">
        <nav className="mb-6" aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center text-[11px] tracking-[0.2em] uppercase text-ink/50">
            <li><Link to="/" className="hover:text-ink">Home</Link></li>
            <li aria-hidden className="mx-2">/</li>
            <li><Link to={`/collections/${p.category.slug}`} className="hover:text-ink">{p.category.name}</Link></li>
            <li aria-hidden className="mx-2">/</li>
            <li aria-current="page" className="text-ink">{p.name}</li>
          </ol>
        </nav>

        <div className="grid lg:grid-cols-[1.15fr_1fr] gap-8 lg:gap-16 items-start">
          <Gallery images={p.images} name={p.name} mode3d={mode3d} category={modelCategory} color={metal} badge={p.purity ? `${p.purity} silver` : finish?.label || ''} mobile={mobile} reduced={reduced} />

          <motion.div initial={reduced ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.25, ease: [0.22, 1, 0.36, 1] }} className="lg:sticky lg:top-28">
            <h1 className="font-display text-4xl md:text-6xl leading-[1.02]">{p.name}</h1>
            {p.rating && (
              <div className="mt-4 flex items-center gap-3">
                <Stars avg={p.rating.avg} />
                <span className="text-sm text-ink/60">{p.rating.avg} · {p.rating.count} {p.rating.count === 1 ? 'review' : 'reviews'}</span>
              </div>
            )}
            <div className="mt-5 flex items-baseline gap-3 flex-wrap">
              <span className="num text-5xl">{formatPrice(price)}</span>
              {off > 0 && <><span className="text-lg text-ink/45 line-through">{formatPrice(was)}</span><span className="text-sm text-gold tracking-wide">{off}% off</span></>}
            </div>
            <p className="text-xs text-ink/50 mt-1">{taxNote}</p>

            {p.purity && (
              <p className="mt-7 inline-flex items-center gap-2 rounded-full border border-gold/60 bg-cream px-4 py-2 text-sm">
                <span className="w-2 h-2 rounded-full bg-sand ring-1 ring-ink/30" />{p.purity} {p.purity === 999 ? 'pure silver' : 'sterling silver'} · Hallmarked
              </p>
            )}

            <Options variants={variants} variantIdx={variantIdx} onVariant={setVariantIdx} groups={groups} picks={picks} onPick={(g, v) => setPicks((s) => ({ ...s, [g]: v }))} />

            <div ref={ctaRow} className="mt-8 grid gap-3">
              <button type="button" onClick={() => toggleFavorite({ id: p.id, name: p.name, slug: p.slug, image: p.images?.[0] || p.image, price })} className="flex items-center justify-center gap-2 rounded-full border border-ink/20 py-3 text-sm tracking-wide hover:border-ink/40 transition-colors" aria-pressed={isFav} aria-label={`${isFav ? removeFromFavLabel : addToFavoritesLabel}: ${p.name}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill={isFav ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 21s-7-4.5-9.5-9C.8 8.8 2.5 4.5 6.5 4.5c2 0 3.5 1 5.5 3 2-2 3.5-3 5.5-3 4 0 5.7 4.3 4 7.5C19 16.5 12 21 12 21Z" /></svg>
                {isFav ? addedToFavLabel : addToFavoritesLabel}
              </button>
              <AddToBagButton variant="inline" productId={p.id} name={p.name} onAddToBag={addToBag} soldOut={!p.inStock} />
              <button type="button" onClick={buyNow} className="block w-full rounded-full bg-gold text-ivory py-4 text-center text-sm tracking-wide hover:bg-ink transition-colors" disabled={!p.inStock} aria-label={`${buyNowLabel}: ${p.name}`}>
                {buyNowLabel}
              </button>
              {enquiryUrl && (
                <a href={enquiryUrl} target="_blank" rel="noopener noreferrer" className="block w-full rounded-full bg-ink text-ivory py-4 text-center text-sm tracking-wide hover:bg-gold transition-colors">{enquireButton}</a>
              )}
            </div>

            <PincodeChecker />

            {trust.length > 0 && (
              <ul className="mt-7 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-ink/10 pt-6">
                {trust.map((t) => (
                  <li key={t.title} className="flex items-center gap-3 text-[13px] text-ink/75">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-gold/50 text-gold">
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{TRUST_ICONS[t.icon]}</svg>
                    </span>
                    {t.title}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-10 border-t border-ink/15">
              {sections.map(([title, body, open]) => <Accordion key={title} title={title} open={open}>{body}</Accordion>)}
            </div>
          </motion.div>
        </div>
      </div>

      <Shelf title="Complete the" accent="Look" label="Complete the look" items={related?.lookWith} />
      <Shelf title="You May" accent="Also Like" label="You may also like" items={related?.youMayLike} />
      <div className="pb-24 md:pb-32" />

      <AnimatePresence>
        {showBar && enquiryUrl && (
          <motion.div key="bar" role="region" aria-label="Quick enquiry" initial={{ y: '110%' }} animate={{ y: 0 }} exit={{ y: '110%' }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-0 bottom-0 z-[60] border-t border-ink/10 bg-ivory/90 backdrop-blur-xl shadow-[0_-12px_40px_-20px_rgba(20,18,16,0.35)]">
            <div className="mx-auto flex max-w-[1380px] items-center gap-3 md:gap-5 px-5 md:px-10 py-3">
              <img src={p.images[0].src} alt="" className="h-14 w-11 shrink-0 rounded-xl border border-ink/10 object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg md:text-xl leading-tight">{p.name}</p>
                {choice && <p className="hidden truncate text-xs text-ink/55 sm:block">{choice}</p>}
              </div>
              <p className="num text-2xl md:text-3xl">{formatPrice(price)}</p>
              <a href={enquiryUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-full bg-ink px-6 md:px-8 py-3 text-sm tracking-wide text-ivory transition-colors hover:bg-gold">{enquireShort}</a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  )
}

export default function Product() {
  const { slug } = useParams()
  const { data: product, loading, error } = useProduct(slug)
  const { data: related } = useApi(`related:${slug}`, () => apiFetch(`/products/${encodeURIComponent(slug)}/related`))
  if (loading) return <PageSkeleton />
  if (error || !product) return <NotFound />
  return <ProductView key={product.slug} product={product} related={related} />
}
