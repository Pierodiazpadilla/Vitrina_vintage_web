// Portada (Fase 2), de arriba abajo:
//  1. Header (Layout)  2. Banners de preventas/campañas a todo el ancho  3. Consola "Nuevos ingresos" en paralelo
//  con "Explora tu vitrina"  · Destacados (featured_rank)  4. Catálogo (16 por página, con filtros)  · la campaña
//  ("Ofertas" o su nombre)  5. Los más solicitados  6. Álbumes  7. Tazos  8. Cartas  9. Otros productos
//  10. Colecciones licenciadas. Los estantes vacíos no se muestran.
// Todo a ancho completo con margen lateral chico (px-4 · md:px-6 · lg:px-8).
// Con una búsqueda activa (?q=) la portada se limpia: sin banners, consola ni estantes; arriba el encabezado
// "Resultados de búsqueda para: …" y debajo el catálogo filtrado con todos sus filtros.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useCatalog } from '../lib/catalogContext.jsx'
import { subcategoryIndex, useCategoryList, withSubcategorySlugs } from '../lib/categories.js'
import { useBannerList } from '../lib/banners.js'
import { filterProducts, filtersFromParams, filtersToParams, sortProducts } from '../shared/search.js'
import { featuredShelf, homeShelves, paginate, promoShelf } from '../shared/homeSections.js'
import { promoTitle } from '../shared/promo.js'
import { generalMessage, waLink } from '../shared/whatsapp.js'
import { IconArrow } from '../features/layout/icons.jsx'
import { useLocale } from '../lib/locale.jsx'
import { useSettings } from '../lib/storeSettings.js'
import { safeSession } from '../lib/storage.js'
import Hero from '../features/catalog/Hero.jsx'
import BannerCarousel from '../features/catalog/BannerCarousel.jsx'
import CategoryTiles from '../features/catalog/CategoryTiles.jsx'
import CourtesyStrip from '../features/catalog/CourtesyStrip.jsx'
import ProductGrid from '../features/catalog/ProductGrid.jsx'
import ProductShelf from '../features/catalog/ProductShelf.jsx'
import Pagination from '../features/catalog/Pagination.jsx'
import LoadingFace from '../features/catalog/LoadingFace.jsx'
import { FilterAsideHeader, FilterFields, FilterSheet, FilterToolbar } from '../features/catalog/Filters.jsx'

/** Margen lateral de todas las secciones de ancho completo. */
export const PAGE_X = 'w-full px-4 md:px-6 lg:px-8'

/** Panel de filtros de PC oculto (preferencia de la pestaña). */
export const FILTERS_HIDDEN_KEY = 'vv:filters-hidden'
const ASIDE_ID = 'filtros-catalogo'
/** "Ocultar" y "Mostrar filtros" nunca están a la vez: comparten id para devolverles el foco. */
const ASIDE_TOGGLE_ID = 'filtros-catalogo-boton'

/** Con búsqueda y sin orden elegido se respeta la relevancia (código exacto primero). */
export function visibleProducts(products, filters, promo) {
  const filtered = filterProducts(products, filters, promo)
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

/** Encabezado compacto de la vista de resultados, con salida visible de vuelta a la portada. */
function SearchHeader({ query, onClear }) {
  const { t } = useLocale()
  return (
    <div className={`${PAGE_X} pt-5`}>
      <div
        className="vv-box flex flex-col gap-3 bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
        data-testid="search-results-header"
      >
        <h2 className="min-w-0 font-title text-lg font-bold leading-snug sm:text-xl">
          {t('search.resultsFor')}{' '}
          <span className="break-words text-primary-dark">“{query}”</span>
        </h2>
        <button type="button" onClick={onClear} className="vv-btn vv-btn-primary shrink-0">
          <IconArrow dir="left" width="16" height="16" /> {t('search.back')}
        </button>
      </div>
    </div>
  )
}

export default function Home() {
  const { products: catalogProducts, loading, error } = useCatalog()
  const categories = useCategoryList()
  // cada producto lleva el slug de su subcategoría: filtro "Variados → Musicales", etc.
  const products = useMemo(
    () => withSubcategorySlugs(catalogProducts, subcategoryIndex(categories)),
    [catalogProducts, categories],
  )
  const banners = useBannerList()
  const { t, lang } = useLocale()
  const settings = useSettings()
  const promoOn = settings.promo_section_enabled
  const [params, setParams] = useSearchParams()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [asideOpen, setAsideOpen] = useState(() => safeSession.get(FILTERS_HIDDEN_KEY, false) !== true)
  const asideToggled = useRef(false)
  const toggleAside = () => {
    safeSession.set(FILTERS_HIDDEN_KEY, asideOpen)
    asideToggled.current = true
    setAsideOpen(!asideOpen)
  }
  // El botón pulsado desaparece: el foco pasa al que lo reemplaza (teclado y lectores de pantalla)
  useEffect(() => {
    if (!asideToggled.current) return
    asideToggled.current = false
    document.getElementById(ASIDE_TOGGLE_ID)?.focus({ preventScroll: true })
  }, [asideOpen])
  // Con la campaña oculta, un enlace viejo con ?discount=1 muestra el catálogo completo
  const filters = useMemo(() => {
    const { discount, ...rest } = filtersFromParams(params)
    return discount && promoOn ? { ...rest, discount } : rest
  }, [params, promoOn])
  const results = useMemo(() => visibleProducts(products, filters, settings), [products, filters, settings])
  const { page, pages, items } = paginate(results, params.get('page'))
  const featured = useMemo(() => featuredShelf(products), [products])
  const shelves = useMemo(
    // con la campaña ya filtrada en el catálogo, su estante la repetiría
    () => [!filters.discount && promoShelf(products, settings, lang), ...homeShelves(products)].filter(Boolean),
    [products, settings, lang, filters.discount],
  )

  // Cambiar filtros vuelve a la página 1 (filtersToParams no lleva "page")
  const onChange = useCallback(
    (next) => setParams(filtersToParams(next), { replace: true, preventScrollReset: true }),
    [setParams],
  )
  const onPage = useCallback((n) => {
    const next = filtersToParams(filters)
    if (n > 1) next.set('page', String(n))
    setParams(next, { preventScrollReset: true })
    document.getElementById('catalogo')?.scrollIntoView?.({ block: 'start' })
  }, [filters, setParams])
  const closeSheet = useCallback(() => setSheetOpen(false), [])
  const loadingFirst = loading && !products.length
  const searching = Boolean(filters.q)
  const leaveSearch = useCallback(() => {
    setParams({}, { preventScrollReset: true })
    window.scrollTo?.(0, 0)
  }, [setParams])

  return (
    <>
      <h1 className="sr-only">{t('home.h1')}</h1>

      {searching && <SearchHeader query={filters.q.trim()} onClear={leaveSearch} />}

      {/* 2. Banners de preventas y campañas (desde /admin/banners), a todo el ancho */}
      {!searching && banners.length > 0 && (
        <div className={`${PAGE_X} pt-4 lg:pt-5`} data-testid="home-banners">
          <BannerCarousel banners={banners} wide />
        </div>
      )}

      {/* 3. Consola de minijuegos + "Explora tu vitrina": en PC una fila nivelada (items-stretch: la grilla de
          categorías toma el alto de la consola); en celular, apiladas */}
      {!searching && <div className={`${PAGE_X} grid grid-cols-1 items-start gap-6 py-6 lg:grid-cols-[minmax(252px,3fr)_9fr] lg:items-stretch lg:gap-6 xl:gap-8`} data-testid="home-intro">
        <Hero products={products} />
        <CategoryTiles products={products} />
      </div>}

      {/* Franja de cortesías (solo si hay alguna activa), justo debajo de "Explora tu vitrina" */}
      {!searching && <CourtesyStrip className={`${PAGE_X} pb-2`} />}

      {/* Destacados (products.featured_rank); sin ninguno, la sección no existe */}
      {!searching && featured && <ProductShelf shelf={featured} />}

      {/* 4. Catálogo general; con la campaña filtrada lleva su nombre */}
      <section id="catalogo" aria-labelledby="catalogo-title" className={`${PAGE_X} scroll-mt-36 py-8`}>
        <h2 id="catalogo-title" className="vv-section-title">{filters.discount ? promoTitle(settings, lang) : t('home.catalog')}</h2>
        <hr className="vv-divider mb-5 mt-3" />

        <div className={asideOpen ? 'vv-catalog' : ''}>
          {asideOpen && (
            <aside id={ASIDE_ID} className="hidden min-w-0 lg:block" aria-label={t('home.filters')}>
              <div className="sticky top-28">
                <FilterAsideHeader buttonId={ASIDE_TOGGLE_ID} asideId={ASIDE_ID} onHide={toggleAside} />
                <FilterFields filters={filters} onChange={onChange} products={products} />
              </div>
            </aside>
          )}

          <div className="min-w-0 space-y-5">
            <FilterToolbar
              filters={filters}
              onChange={onChange}
              resultCount={results.length}
              onOpenSheet={() => setSheetOpen(true)}
              asideOpen={asideOpen}
              onShowAside={toggleAside}
              showButtonId={ASIDE_TOGGLE_ID}
            />
            <div className="min-h-[60vh] space-y-6" data-testid="catalog-results">
            {loadingFirst ? (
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
              <>
                <ProductGrid products={items} besideFilters={asideOpen} />
                <Pagination page={page} pages={pages} onPage={onPage} />
              </>
            ) : (
              <EmptyState onClear={() => onChange({})} />
            )}
            </div>
          </div>
        </div>
      </section>

      {/* 5–10. Estantes: campaña, más solicitados, álbumes, tazos, cartas, otros y colecciones licenciadas */}
      {!searching && shelves.map((shelf) => <ProductShelf key={shelf.id} shelf={shelf} />)}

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
