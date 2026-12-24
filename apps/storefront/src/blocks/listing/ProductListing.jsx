import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import ProductCard from '../../components/ui/ProductCard.jsx'
import Pager from '../../components/ui/Pager'
import { toCard } from '../../lib/toCard.js'
import { useLabel } from '../../api/SiteContext.jsx'
import { useListing } from './ListingProvider.jsx'
import { useCart } from '../../context/CartContext.jsx'
import { useFavorites } from '../../context/FavoritesContext.jsx'

const SORTS = [
  { value: 'featured', label: 'Sort: Featured' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
]

// Past this many categories a row of pills stops being usable, so they become a drop-down.
const MAX_PILLS = 12

const GROUP_PREVIEW = 8

/** One group of categories (Necklaces…) in the sidebar, it opens by itself when it holds a ticked category or is the group being shown. */
function CategorySection({ group, chosen, toggle, current }) {
  const wanted = current || group.categories.some((c) => chosen.includes(c.slug))
  const [open, setOpen] = useState(wanted)
  useEffect(() => { if (wanted) setOpen(true) }, [wanted])
  return (
    <details className="col-cat" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="col-cat__head">{group.name}<span className="col-cat__count">{group.categories.length}</span></summary>
      <ul className="col-group__list">
        {group.categories.map((c) => (
          <li key={c.slug}>
            <label className="col-check">
              <input type="checkbox" checked={chosen.includes(c.slug)} onChange={() => toggle('category', c.slug)} />
              <span>{c.name}</span>
            </label>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** The category filter: one collapsible section per group, so a hundred categories stay easy to scan. */
function CategoryFilter({ title, groups, chosen, toggle, activeCategory }) {
  return (
    <div className="col-group">
      <h2 className="col-group__title">{title}</h2>
      {groups.map((g) => <CategorySection key={g.slug} group={g} chosen={chosen} toggle={toggle} current={activeCategory === `group:${g.slug}`} />)}
    </div>
  )
}

/** One filter group. A long list (the supplier catalogue has ~100 types) shows a short preview, with ticked options always visible. */
function FilterGroup({ group, chosen, toggle }) {
  const [all, setAll] = useState(false)
  const long = group.options.length > GROUP_PREVIEW + 2
  const shown = !long || all ? group.options : group.options.filter((o, i) => i < GROUP_PREVIEW || chosen.includes(o.value))
  return (
    <div className="col-group">
      <h2 className="col-group__title">{group.title}</h2>
      <ul className="col-group__list">
        {shown.map((opt) => (
          <li key={opt.value}>
            <label className="col-check">
              <input type="checkbox" checked={chosen.includes(opt.value)} onChange={() => toggle(group.key, opt.value)} />
              <span>{opt.label}</span>
            </label>
          </li>
        ))}
      </ul>
      {long && <button type="button" className="col-group__more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${group.options.length}`}</button>}
    </div>
  )
}

/** Filter sidebar, category pills, sort and the product grid, with editorial tiles slotted between products. */
export default function ProductListing({ props }) {
  const { categories, categoryGroups, groups, loading, products, activeCategory, setActiveCategory, selected, toggle, clearAll, sortBy, setSortBy, hasFilters, page, setPage, total, totalPages } = useListing()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const clearLabel = useLabel('clearFilters')
  const noMatches = useLabel('noMatches')
  const resetLabel = useLabel('resetFilters')
  // Editorial tiles belong to the first page only; repeating them on every page of a large catalogue would be noise.
  const tiles = page === 1 ? props.tiles || [] : []
  // A tile appears after its Nth product, but only when enough products follow it to keep the grid balanced.
  const entries = useMemo(() => {
    const out = []
    products.forEach((product, i) => {
      out.push({ type: 'product', key: product.id, product })
      const tile = tiles.find((t) => t.afterIndex === i + 1)
      if (tile && products.length >= i + 3) out.push({ type: 'tile', key: `tile-${tile.afterIndex}`, tile })
    })
    return out
  }, [products, tiles])

  const { addToCart } = useCart()
  const { toggleFavorite, isFavorite } = useFavorites()

  return (
    <div className="col-body">
      <aside className={`col-sidebar${filtersOpen ? ' is-open' : ''}`} aria-label="Filter products">
        {hasFilters && (
          <div className="col-sidebar__head">
            <span className="text-xs font-medium">{total} pieces</span>
            <button type="button" className="col-sidebar__clear" onClick={clearAll}>{clearLabel}</button>
          </div>
        )}
        {groups.map((group) => group.key === 'category' && categoryGroups.length
          ? <CategoryFilter key={group.key} title={group.title} groups={categoryGroups} chosen={selected.category || []} toggle={toggle} activeCategory={activeCategory} />
          : <FilterGroup key={group.key} group={group} chosen={selected[group.key] || []} toggle={toggle} />)}
      </aside>

      <section aria-label="Product catalog">
        <div className="col-topbar">
          {categories.length > MAX_PILLS ? (
            <label className="col-sort">
              <span className="sr-only">Category</span>
              <select value={activeCategory} onChange={(e) => setActiveCategory(e.target.value)} aria-label="Category">
                <option value="all">All categories</option>
                {categoryGroups.length > 1
                  ? categoryGroups.map((g) => (
                    <optgroup key={g.slug} label={g.name}>
                      {g.slug !== 'more' && <option value={`group:${g.slug}`}>All {g.name}</option>}
                      {g.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                    </optgroup>
                  ))
                  : categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </label>
          ) : (
            <div className="col-pills" role="tablist" aria-label="Category filter">
              {[{ slug: 'all', name: 'All' }, ...categories].map((c) => (
                <button key={c.slug} type="button" role="tab" aria-selected={activeCategory === c.slug} className={`col-pill${activeCategory === c.slug ? ' is-active' : ''}`} onClick={() => setActiveCategory(c.slug)}>
                  {c.name}
                </button>
              ))}
            </div>
          )}
          <div className="col-actions">
            <button type="button" className="col-filter-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
              {filtersOpen ? 'Hide Filters' : 'Filters'}
            </button>
            <label className="col-sort">
              <span className="sr-only">Sort products</span>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort products">
                {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <div className="col-empty" aria-busy="true"><p>Loading pieces…</p></div>
        ) : entries.length === 0 ? (
          <div className="col-empty">
            <p>{noMatches}</p>
            <button type="button" className="col-pill mt-4" onClick={clearAll}>{resetLabel}</button>
          </div>
        ) : (
          <ul className="col-grid">
            {entries.map((e) =>
              e.type === 'product' ? (
                <ProductCard key={e.key} product={toCard(e.product)} imageSizes="(min-width: 1024px) 25vw, 50vw" onAddToBag={() => addToCart(e.product)} isWishlisted={isFavorite(e.product.productId ?? e.product.id)} onToggleWishlist={() => toggleFavorite(e.product.productId ?? e.product.id)} />
              ) : (
                <li key={e.key} className="col-feature">
                  {e.tile.image && <img src={e.tile.image.src} srcSet={e.tile.image.srcSet} sizes="50vw" alt={e.tile.image.alt} className="col-feature__img" loading="lazy" />}
                  <div className="col-feature__scrim" aria-hidden="true" />
                  <div className="col-feature__content">
                    <h3 className="col-feature__title">{e.tile.title} <em>{e.tile.italic}</em></h3>
                    <p className="col-feature__body">{e.tile.body}</p>
                  </div>
                  {e.tile.link && <Link to={e.tile.link} className="col-feature__link" aria-label={`${e.tile.title} ${e.tile.italic}`} />}
                </li>
              )
            )}
          </ul>
        )}
        {!loading && <Pager page={page} totalPages={totalPages} onPage={setPage} />}
      </section>
    </div>
  )
}