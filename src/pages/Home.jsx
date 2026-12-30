// Portada, de arriba abajo:
//  1. Header (Layout)  2. Banner principal de preventas/campañas y, a su derecha en PC, la consola JUGAR (mismo alto;
//  en celular, apilados)  3. "Explora tu vitrina" (título, barra de cortesías y 6 tarjetas verticales)  · Destacados (featured_rank)
//  4. Catálogo (20 por página, con filtros)  · la campaña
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
import { useFilterPanel } from '../lib/filterPanel.js'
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
import QuickNav from '../features/catalog/QuickNav.jsx'
import CourtesyStrip from '../features/catalog/CourtesyStrip.jsx'
import ProductGrid from '../features/catalog/ProductGrid.jsx'
import ProductShelf from '../features/catalog/ProductShelf.jsx'
import Pagination from '../features/catalog/Pagination.jsx'
import LoadingFace from '../features/catalog/LoadingFace.jsx'
import { FilterAsideHeader, FilterFields, FilterSheet, FilterToolbar } from '../features/catalog/Filters.jsx'

/** Margen lateral de todas las secciones de ancho completo. */
export const PAGE_X = 'w-full px-4 md:px-6 lg:px-8'

/**
 * Banner + consola en PC: el banner toma el ancho mayor y la consola una columna fija; items-stretch deja a los dos
 * con el alto de la consola (el banner, en modo fill, no aporta alto propio). En celular y tablet, apilados.
 */
export const TOP_GRID = 'lg:grid-cols-[minmax(0,1fr)_340px] lg:items-stretch xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_420px]'

/** Sin banners activos, el lugar del banner en PC: marca, lema y acceso al catálogo (al alto de la consola). */
function TopFallback() {
  const { t } = useLocale()
  return (
    <div
      data-testid="home-top-fallback"
      className="vv-theme-light hidden min-h-0 flex-col items-center justify-center gap-3 rounded-brand bg-[var(--color-brand-navy)] p-8 text-center text-[var(--color-brand-white)] lg:flex"
      style={{ border: 'var(--border-hard)', boxShadow: '6px 6px 0 var(--color-shadow)' }}
    >
      <p aria-hidden="true" className="font-display text-5xl">^ ^</p>
      <p className="font-display text-3xl leading-tight text-[var(--color-header)] xl:text-4xl">VITRINA VINTAGE</p>
      <span aria-hidden="true" className="block h-1 w-40 rounded-full bg-[var(--color-brand-white)]" />
      <p className="font-title text-lg font-bold tracking-wide">{t('footer.tagline')}</p>
      <a href="#catalogo" className="vv-btn vv-btn-primary mt-2">{t('cart.seeCatalog')}</a>
    </div>
  )
}

/** Panel de filtros de PC oculto (preferencia de la pestaña). */
export const FILTERS_HIDDEN_KEY = 'vv:filters-hidden'
const ASIDE_ID = 'filtros-catalogo'
/** "Ocultar" y "Mostrar filtros" nunca están a la vez: comparten id para devolverles el foco. */
const ASIDE_TOGGLE_ID = 'filtros-catalogo-boton'

/** Con búsqueda y sin orden elegido se respeta la relevancia (código exacto primero). */
export function visibleProducts(products, filters, promo, panel, lang = 'es') {
  const filtered = filterProducts(products, filters, promo, panel)
  if (filters.q && !filters.sort) {
    return [...filtered].sort((a, b) => (a.status === 'sold') - (b.status === 'sold'))
  }
  return sortProducts(filtered, filters.sort ?? 'new', lang)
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
  const panel = useFilterPanel()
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
  const results = useMemo(() => visibleProducts(products, filters, settings, panel, lang), [products, filters, settings, panel, lang])
  const { page, pages, items } = paginate(results, params.get('page'))
  const featured = useMemo(() => featuredShelf(products), [products])
  const shelves = useMemo(
    // con la campaña ya filtrada en el catálogo, su estante la repetiría
    () => [!filters.discount && promoShelf(products, settings, lang), ...homeShelves(products)].filter(Boolean),
    [products, settings, lang, filters.discount],
  )

  // Accesos rápidos: solo las secciones que la portada muestra ahora, en su orden
  const quickItems = useMemo(() => [
    categories.length > 0 && { target: 'explora', label: t('quicknav.explore') },
    featured && { target: 'estante-featured', label: t('quicknav.featured') },
    { target: 'catalogo-title', label: filters.discount ? promoTitle(settings, lang) : t('quicknav.catalog') },
    ...shelves.map((s) => ({ target: `estante-${s.id}`, label: s.title ?? t(`quicknav.${s.id}`) })),
    { target: 'pie-de-pagina', label: t('quicknav.footer') },
  ].filter(Boolean), [categories.length, featured, shelves, filters.discount, settings, lang, t])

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

      {/* 2. Banner principal (desde /admin/banners) + consola JUGAR: en PC lado a lado y al mismo alto */}
      {!searching && (
        <div className={`${PAGE_X} grid grid-cols-1 gap-6 pt-4 lg:pt-5 ${TOP_GRID}`} data-testid="home-top">
          {banners.length > 0 ? (
            <div className="flex min-w-0 flex-col" data-testid="home-banners">
              <BannerCarousel banners={banners} wide fill className="min-h-0 flex-1" />
            </div>
          ) : <TopFallback />}
          <Hero products={products} />
        </div>
      )}

      {/* Zona de la barra de cortesías fija: desde "Explora tu vitrina" hasta justo antes del Catálogo */}
      {!searching && (
      <div className="vv-courtesy-zone" data-testid="courtesy-zone">
      {/* 3. "Explora tu vitrina": título horizontal, barra de cortesías (solo si hay alguna activa)
          y 6 tarjetas verticales iguales (2 · 3 · 6 columnas) */}
      <div className="contents" data-testid="home-intro">
        <CategoryTiles products={products} blockClass={PAGE_X}>
          <CourtesyStrip className={`${PAGE_X} mb-4`} />
        </CategoryTiles>
      </div>

      {/* Destacados (products.featured_rank); sin ninguno, la sección no existe */}
      {featured && <ProductShelf shelf={featured} />}
      </div>
      )}

      {/* 4. Catálogo general; con la campaña filtrada lleva su nombre */}
      <section id="catalogo" aria-labelledby="catalogo-title" className={`${PAGE_X} scroll-mt-36 py-8`}>
        <h2 id="catalogo-title" className="vv-section-title vv-anchor">{filters.discount ? promoTitle(settings, lang) : t('home.catalog')}</h2>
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

      {!searching && <QuickNav items={quickItems} />}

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
