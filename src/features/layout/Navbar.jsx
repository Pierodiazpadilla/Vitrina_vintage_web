// Cabecera de PC: logo (= Inicio) · buscador · insignia de envíos · Preventas · Colecciones ▾ · Ofertas ·
// idioma-moneda · tema · cuenta · favoritos · carrito, en una sola línea desde 1700 px. Por debajo (laptops de
// 1024–1699 px) la navegación y la insignia bajan a una segunda franja para que el buscador nunca se aplaste. WhatsApp va junto a la mascota flotante
// y las Políticas en el footer. En móvil la navegación vive en un menú (☰), el buscador baja a su propia fila y
// la insignia de envíos ocupa el hueco entre el logo y los botones (header de 2 filas).
// La altura real del header se publica en --header-height (el fondo global empieza justo debajo).
// Las colecciones salen de public.categories (activas, en su orden).
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { OFFERS_ITEM, PREORDERS_ITEM, categoryNavItem } from '../../shared/navigation.js'
import { filtersToParams } from '../../shared/search.js'
import BrandLogo from './BrandLogo.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import { navLabel } from '../../shared/labels.js'
import { useLocale } from '../../lib/locale.jsx'
import { useCart } from '../cart/cartStore.js'
import { useCustomer } from '../../lib/customer.jsx'
import { useCategoryList } from '../../lib/categories.js'
import { taxonName } from '../../shared/taxonomy.js'
import SearchBox from '../catalog/SearchBox.jsx'
import { IconBag, IconChevron, IconClose, IconMenu, IconStar, IconUser } from './icons.jsx'
import { useCatalog } from '../../lib/catalogContext.jsx'
import { useFavoriteCount } from '../../lib/wishlist.jsx'
import PrefsSwitch from './PrefsSwitch.jsx'

export const navHref = (item) => `/?${filtersToParams(item.filters).toString()}#catalogo`

function isActive(item, location) {
  if (location.pathname !== '/') return false
  const current = new URLSearchParams(location.search)
  const wanted = filtersToParams(item.filters)
  const keys = [...current.keys()].filter((k) => k !== 'sort' && k !== 'sold')
  return keys.length === [...wanted.keys()].length && [...wanted].every(([k, v]) => current.get(k) === v)
}

const isHome = (location) => location.pathname === '/' && !location.search

/** Ítems "Colecciones" a partir de las categorías de la base, con su nombre en el idioma activo. */
function useCollections() {
  const { lang } = useLocale()
  const categories = useCategoryList()
  return categories.map((c) => ({ ...categoryNavItem(c.slug), label: taxonName(c, lang) }))
}

/** Ingresar / Mi cuenta. compact = solo ícono (fila del buscador en móvil). */
function AccountLink({ testId, compact = false, className = '' }) {
  const { t } = useLocale()
  const { status } = useCustomer()
  const label = status === 'signed-in' ? t('nav.account') : t('nav.signIn')
  return (
    <Link
      to="/cuenta"
      data-testid={testId}
      aria-label={label}
      title={label}
      className={`vv-btn vv-btn-ghost relative shrink-0 ${compact ? 'w-11 p-0' : 'px-3'} ${className}`}
    >
      <IconUser />
      {!compact && <span className="hidden 2xl:inline" aria-hidden="true">{label}</span>}
      {status === 'signed-in' && (
        <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-[2px] bg-[var(--color-primary)]" style={{ border: 'var(--border-hard)' }} />
      )}
    </Link>
  )
}

/** ⭐ + contador → "Revisar favoritos". compact = fila del buscador en móvil (contador como globito). */
function FavoritesLink({ testId, compact = false, className = '' }) {
  const { t } = useLocale()
  const { products } = useCatalog()
  const count = useFavoriteCount(products)
  const label = t('fav.nav', { n: count })
  return (
    <Link
      to="/favoritos"
      data-testid={testId}
      aria-label={label}
      title={t('fav.title')}
      className={`vv-btn vv-btn-ghost relative shrink-0 ${compact ? 'w-11 p-0' : 'gap-1.5 px-2.5'} ${className}`}
    >
      <IconStar filled={count > 0} width="20" height="20" className={count > 0 ? 'text-[var(--color-accent-warm)] [stroke:var(--color-brand-navy)]' : ''} />
      {compact ? (
        count > 0 && (
          <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 min-w-[1.25rem] rounded-[3px] bg-navy px-1 font-mono text-[11px] font-bold leading-[18px] text-card">
            {count}
          </span>
        )
      ) : (
        <span aria-hidden="true" className="min-w-[1.5rem] rounded-[3px] bg-navy px-1 font-mono text-sm font-bold text-card">{count}</span>
      )}
    </Link>
  )
}

export const SHIPPING_BADGE = '/images/Recurso%20154.webp'

/** Insignia "envíos nacionales e internacionales" (imagen de la marca; el texto queda como alt). */
function ShippingBadge({ className = '', imgClassName = '' }) {
  const { t } = useLocale()
  return (
    <div data-testid="shipping-note" className={`items-center ${className}`}>
      <img src={SHIPPING_BADGE} alt={t('nav.shipping')} width="1529" height="595" decoding="async" className={`block w-auto object-contain ${imgClassName}`} />
    </div>
  )
}

/** Publica la altura del header en --header-height (en <html>) y la mantiene al día. */
function useHeaderHeight(ref) {
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const root = document.documentElement
    const publish = () => root.style.setProperty('--header-height', `${Math.round(el.getBoundingClientRect().height)}px`)
    publish()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', publish)
      return () => window.removeEventListener('resize', publish)
    }
    const ro = new ResizeObserver(publish)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
}

/** Ítems de la navegación: bloques azul marino sobre el turquesa; el activo se invierte a blanco (ver .vv-navlink). */
const NAV_LINK =
  'vv-press vv-navlink inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-brand border-2 border-navy px-3 text-sm font-bold uppercase'

/** "Colecciones ▾": se abre con clic/toque; se cierra al elegir, al tocar fuera o con Escape. */
function CollectionsMenu() {
  const { t } = useLocale()
  const location = useLocation()
  const collections = useCollections()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const active = collections.some((item) => isActive(item, location))

  useEffect(() => setOpen(false), [location])
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <li ref={ref} className="relative">
      <button type="button" aria-expanded={open} aria-controls="nav-collections" onClick={() => setOpen((o) => !o)} data-active={active} className={NAV_LINK}>
        {t('nav.collections')}
        <IconChevron className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul id="nav-collections" className="absolute left-0 top-full z-40 mt-2 min-w-[240px] rounded-brand bg-card p-1.5" style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard)' }}>
          {collections.map((item) => (
            <li key={item.id}>
              <Link
                to={navHref(item)}
                aria-current={isActive(item, location) ? 'page' : undefined}
                className="flex min-h-[44px] items-center rounded-[3px] px-3 text-[15px] font-bold text-navy hover:bg-[var(--color-primary-tint)] aria-[current=page]:bg-navy aria-[current=page]:text-card"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

/** Menú de móvil: los mismos destinos en una lista amplia, con las colecciones a la vista. */
function MobileMenu({ onClose }) {
  const { t } = useLocale()
  const location = useLocation()
  const collections = useCollections()
  const row = 'flex min-h-[48px] items-center rounded-[3px] px-3 text-base font-bold uppercase text-navy hover:bg-[var(--color-primary-tint)] aria-[current=page]:bg-navy aria-[current=page]:text-card'
  const item = (to, label, active) => (
    <li key={to}><Link to={to} onClick={onClose} aria-current={active ? 'page' : undefined} className={row}>{label}</Link></li>
  )
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <nav id="mobile-menu" aria-label={t('nav.main')} className="pointer-events-auto max-h-[calc(100dvh-7rem)] overflow-y-auto bg-card px-4 pb-4 pt-2 lg:hidden" style={{ borderBottom: 'var(--divider)', boxShadow: 'var(--shadow-hard)' }}>
      <ul className="space-y-0.5">
        {item(navHref(PREORDERS_ITEM), navLabel(t, PREORDERS_ITEM), isActive(PREORDERS_ITEM, location))}
      </ul>
      <p className="mt-3 px-3 font-display text-[11px] text-muted">{t('nav.collections')}</p>
      <ul className="mt-1 grid grid-cols-2 gap-0.5">
        {collections.map((c) => item(navHref(c), c.label, isActive(c, location)))}
      </ul>
      <ul className="mt-3 space-y-0.5 pt-3" style={{ borderTop: 'var(--border-hard)' }}>
        {item(navHref(OFFERS_ITEM), navLabel(t, OFFERS_ITEM), isActive(OFFERS_ITEM, location))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 pt-3 sm:hidden" style={{ borderTop: 'var(--border-hard)' }}>
        <PrefsSwitch inline className="justify-end" />
      </div>
    </nav>
  )
}

export default function Navbar() {
  const { count, openPanel } = useCart()
  const { t } = useLocale()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useRef(() => setMenuOpen(false)).current
  const barRef = useRef(null)
  useHeaderHeight(barRef)

  useEffect(() => setMenuOpen(false), [location])

  return (
    <header className="pointer-events-none sticky top-0 z-30">
      {/* Barra turquesa: tokens claros fijos (vv-theme-light) para verse igual en modo claro y oscuro */}
      <div ref={barRef} className="vv-theme-light vv-header pointer-events-auto relative z-10" style={{ borderBottom: 'var(--divider)' }}>
        <div className="flex w-full flex-wrap items-center gap-1.5 px-3 py-2 min-[400px]:gap-2 min-[400px]:px-4 sm:gap-3 md:px-6 lg:gap-x-2 lg:gap-y-1.5 lg:px-8 xl:gap-x-4">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            className="vv-btn vv-btn-ghost w-11 shrink-0 p-0 lg:hidden"
          >
            {menuOpen ? <IconClose /> : <IconMenu />}
          </button>

          {/* El logo es el enlace a Inicio */}
          <Link to="/" className="notranslate shrink-0" translate="no" aria-label={t('nav.home')} aria-current={isHome(location) ? 'page' : undefined}>
            <BrandLogo onColor className="h-10 w-auto min-[400px]:h-12 lg:h-10 xl:h-14" />
          </Link>

          {/* Móvil / tablet: la insignia llena el hueco entre el logo y los botones */}
          <ShippingBadge className="flex min-w-0 flex-1 justify-center lg:hidden" imgClassName="max-h-9 max-w-full" />

          {/* PC: el buscador tiene prioridad de ancho; la insignia no crece ni se encoge */}
          <SearchBox className="hidden min-w-[220px] flex-1 lg:block" />

          {/* Insignia + navegación. ≥1700 px: en la misma línea (display: contents). 1024–1699 px: segunda franja
              a todo el ancho, navegación a la izquierda e insignia a la derecha. */}
          <div data-testid="nav-strip" className="order-last hidden w-full items-center justify-between gap-4 lg:flex min-[1700px]:order-none min-[1700px]:contents">
            <ShippingBadge className="order-last flex shrink-0 min-[1700px]:order-none" imgClassName="h-11 min-[1700px]:h-9 min-[1800px]:h-11" />
            <nav aria-label={t('nav.main')}>
              <ul className="flex items-center gap-2 xl:gap-3">
                <li><Link to={navHref(PREORDERS_ITEM)} aria-current={isActive(PREORDERS_ITEM, location) ? 'page' : undefined} className={NAV_LINK}>{navLabel(t, PREORDERS_ITEM)}</Link></li>
                <CollectionsMenu />
                <li><Link to={navHref(OFFERS_ITEM)} aria-current={isActive(OFFERS_ITEM, location) ? 'page' : undefined} className={NAV_LINK}>{navLabel(t, OFFERS_ITEM)}</Link></li>
              </ul>
            </nav>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 lg:ml-0">
            <PrefsSwitch className="hidden sm:flex" />
            <ThemeToggle />
            <AccountLink testId="account-link" className="hidden lg:inline-flex" />
            <FavoritesLink testId="favorites-link" className="hidden lg:inline-flex" />
            <button
              type="button"
              onClick={openPanel}
              className="vv-btn vv-btn-navy relative w-11 shrink-0 gap-1.5 p-0 sm:w-auto sm:px-2.5"
              aria-label={t('nav.cart', { n: count })}
            >
              <IconBag />
              {/* Móvil: contador como globito en la esquina (deja sitio a la insignia de envíos) */}
              <span data-testid="cart-count" className="absolute -right-1.5 -top-1.5 min-w-[1.25rem] rounded-[3px] bg-card px-1 font-mono text-[11px] font-bold leading-[18px] text-navy shadow-hard-sm sm:static sm:min-w-[1.5rem] sm:text-sm sm:leading-normal sm:shadow-none">
                {count}
              </span>
            </button>
          </div>
        </div>

        <div className="flex w-full items-center gap-2 px-4 pb-2 md:px-6 lg:hidden">
          <SearchBox className="min-w-0 flex-1" />
          <FavoritesLink testId="favorites-link-mobile" compact />
          <AccountLink testId="account-link-mobile" compact />
        </div>
      </div>

      {menuOpen && <MobileMenu onClose={closeMenu} />}
    </header>
  )
}
