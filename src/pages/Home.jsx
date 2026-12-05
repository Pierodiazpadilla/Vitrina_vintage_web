import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useCatalog } from '../lib/catalogContext.jsx'
import { useBannerList } from '../lib/banners.js'
import BannerCarousel from '../features/catalog/BannerCarousel.jsx'
import { filterProducts, filtersFromParams, filtersToParams, sortProducts } from '../shared/search.js'
import { generalMessage, waLink } from '../shared/whatsapp.js'
import { useLocale } from '../lib/locale.jsx'
import Hero, { HeroSkeleton } from '../features/catalog/Hero.jsx'
import CategoryTiles from '../features/catalog/CategoryTiles.jsx'
import ProductGrid from '../features/catalog/ProductGrid.jsx'
import TrustSection from '../features/catalog/TrustSection.jsx'
import LoadingFace from '../features/catalog/LoadingFace.jsx'
import { FilterFields, FilterSheet, FilterToolbar } from '../features/catalog/Filters.jsx'

/** Con búsqueda y sin orden elegido se respeta la relevancia (código exacto primero). */
export function visibleProducts(products, filters) {
  const filtered = filterProducts(products, filters)
  if (filters.q && !filters.sort) {
    return [...filtered].sort((a, b) => (a.status === 'sold') - (b.status === 'sold'))
  }
  return sortProducts(filtered, filters.sort ?? 'new')
}

function EmptyState({ onClear }) {
  const { t, lang } = useLocale()
  return (
    <div className="vv-box mx-auto max-w-md p-8 text-center">
      <p className="font-display text-4xl" aria-hidden="true">^ ^</p>
      <h3 className="mt-3 font-title text-xl font-bold">{t('empty.title')}</h3>
      <p className="mt-1 text-muted">{t('empty.text')}</p>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <button type="button" onClick={onClear} className="vv-btn vv-btn-ghost">{t('empty.clear')}</button>
        <a href={waLink(generalMessage(lang))} target="_blank" rel="noopener noreferrer" className="vv-btn vv-btn-primary">
          {t('empty.ask')}
        </a>
      </div>
    </div>
  )
}

export default function Home() {
  const { products, loading, error } = useCatalog()
  const banners = useBannerList()
  const { t } = useLocale()
  const [params, setParams] = useSearchParams()
  const [sheetOpen, setSheetOpen] = useState(false)
  const filters = useMemo(() => filtersFromParams(params), [params])
  const results = useMemo(() => visibleProducts(products, filters), [products, filters])

  const onChange = useCallback(
    (next) => setParams(filtersToParams(next), { replace: true, preventScrollReset: true }),
    [setParams],
  )
  const closeSheet = useCallback(() => setSheetOpen(false), [])

  return (
    <>
      {loading && !products.length ? <HeroSkeleton /> : <Hero products={products} />}
      <CategoryTiles products={products} />
      <BannerCarousel banners={banners} />

      <section id="catalogo" aria-labelledby="catalogo-title" className="mx-auto max-w-6xl scroll-mt-36 px-4 py-8">
        <h2 id="catalogo-title" className="vv-section-title">{t('home.catalog')}</h2>
        <hr className="vv-divider mb-5 mt-3" />

        <div className="lg:grid lg:grid-cols-[240px_1fr] lg:gap-8">
          <aside className="hidden lg:block" aria-label={t('home.filters')}>
            <div className="sticky top-40">
              <FilterFields filters={filters} onChange={onChange} products={products} />
            </div>
          </aside>

          <div className="space-y-5">
            <FilterToolbar
              filters={filters}
              onChange={onChange}
              resultCount={results.length}
              onOpenSheet={() => setSheetOpen(true)}
            />
            <div className="min-h-screen" data-testid="catalog-results">
            {loading && !products.length ? (
              <LoadingFace label={t('home.loadingCatalog')} />
            ) : error && !products.length ? (
              <div className="vv-box p-6 text-center" role="alert">
                <h3 className="font-title text-xl font-bold">{t('home.errorTitle')}</h3>
                <p className="mt-1 text-muted">{t('home.errorText')}</p>
                <button type="button" onClick={() => window.location.reload()} className="vv-btn vv-btn-primary mt-4">
                  {t('home.retry')}
                </button>
              </div>
            ) : results.length ? (
              <ProductGrid products={results} />
            ) : (
              <EmptyState onClear={() => onChange({})} />
            )}
            </div>
          </div>
        </div>
      </section>

      <TrustSection />

      <FilterSheet
        open={sheetOpen}
        onClose={closeSheet}
        resultCount={results.length}
        filters={filters}
        onChange={onChange}
        products={products}
      />
    </>
  )
}
