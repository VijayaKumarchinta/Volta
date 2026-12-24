import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import Pager from '../components/ui/Pager'
import { useProducts } from '../api/client'
import { useLabel } from '../api/SiteContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { useFavorites } from '../context/FavoritesContext.jsx'
import ProductCard from '../components/ui/ProductCard'
import { toCard } from '../lib/toCard'

const PAGE_SIZE = 24

export function Search() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const page = Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1)
  const { data, loading } = useProducts({ q, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
  const { addToCart } = useCart()
  const { toggleFavorite, isFavorite } = useFavorites()
  const noResults = useLabel('noSearchResults')
  const items = data?.items || []
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))
  const setPage = (n) => { const next = new URLSearchParams(params); if (n > 1) next.set('page', String(n)); else next.delete('page'); setParams(next) }

  useEffect(() => { document.title = q ? `Search: ${q}` : 'Search' }, [q])

  return (
    <main id="main" tabIndex={-1} className="cms-section outline-none" style={{ minHeight: '60vh' }}>
      <div className="cms-container">
        <h1 className="cms-heading">{q ? `Results for \"${q}\"` : 'All pieces'}</h1>
        {loading ? (
          <p aria-busy="true">Searching…</p>
        ) : items.length === 0 ? (
          <p>{noResults}</p>
        ) : (
          <>
            <ul className="col-grid">{items.map((p) => <ProductCard key={p.id} product={toCard(p)} onAddToBag={() => addToCart(p)} isWishlisted={isFavorite(p.productId ?? p.id)} onToggleWishlist={() => toggleFavorite(p.productId ?? p.id)} />)}</ul>
            <Pager page={page} totalPages={totalPages} onPage={setPage} />
          </>
        )}
      </div>
    </main>
  )
}
