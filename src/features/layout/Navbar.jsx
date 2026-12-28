// Header de una línea desde 768 px: [≡] logo · buscador + insignia de envíos (siempre pegada a su derecha) ·
// Preventas · Colecciones ▾ · Ofertas (solo desde 1340 px, donde todo cabe sin apretarse) · idioma-moneda · tema ·
// cuenta · favoritos · carrito. Entre 768 y 1339 px la navegación vive en el menú ☰ en vez de bajar a otra fila.
// En móvil (< 768 px) son dos filas: [≡] logo … controles / buscador + insignia a todo el ancho.
// Idioma y moneda pasan al menú ☰ por debajo de 640 px y entre 768 y 1023 px: con áreas táctiles de 44 px no caben
// sin aplastar el buscador (mínimo 180 px).
// WhatsApp va junto a la mascota flotante y las Políticas en el footer.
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
import { useSettings } from '../../lib/storeSettings.js'
import { promoTitle } from '../../shared/promo.js'
import { getAccountLabel } from '../../shared/customers.js'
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

/** Nombre de la campaña ("Ofertas" por defecto) en el idioma activo, o null si está oculta en la tienda. */
function usePromoLabel() {
  const { lang } = useLocale()
  const settings = useSettings()
  return settings.promo_section_enabled ? promoTitle(settings, lang) : null
}

/**
 * Cuenta: persona + "Invitado", o el alias / primer nombre con sesión. El texto va a la derecha del ícono donde
 * sobra ancho (1024–1339 px y desde 1536 px) y en pequeño debajo de él donde no: móvil, tablet y 1340–1535 px, que ya
 * lleva la navegación en línea. Un nombre largo se corta en vez de empujar a los vecinos; el completo queda en title.
 */
function AccountLink({ testId, className = '' }) {
  const { t } = useLocale()
  const { status, user, profile, profileReady } = useCustomer()
  // mientras se revisa la sesión el texto no se ve: así quien ya entró no lee "Invitado" por un instante
  const pending = status === 'loading' || Boolean(user && !profileReady)
  const name = getAccountLabel({ user, profile, t })
  const label = pending ? t('nav.account') : user ? t('nav.accountLabel', { name }) : t('nav.guestLabel')
  return (
    <Link
      to="/cuenta"
      data-testid={testId}
      aria-label={label}
      title={pending ? label : name}
      className={`vv-btn vv-btn-ghost relative w-11 shrink-0 flex-col gap-0 p-0 min-[350px]:w-[54px] sm:w-[60px] lg:w-auto lg:flex-row lg:gap-1.5 lg:px-2.5 min-[1340px]:w-[68px] min-[1340px]:flex-col min-[1340px]:gap-0 min-[1340px]:p-0 2xl:w-auto 2xl:flex-row 2xl:gap-1.5 2xl:px-2.5 ${className}`}
    >
      <IconUser className="h-5 w-5 shrink-0" />
      {/* key: al entrar o salir se monta otro nodo, por si el traductor del navegador tocó el texto anterior */}
      <span
        key={user ? 'user' : 'guest'}
        data-testid="account-label"
        aria-hidden="true"
        translate={user ? 'no' : undefined}
        className={`block max-w-full truncate text-[9px] leading-[14px] min-[350px]:px-0.5 min-[350px]:text-[10px] sm:text-[11px] lg:max-w-[84px] lg:px-0 lg:text-sm lg:leading-normal min-[1340px]:max-w-full min-[1340px]:px-0.5 min-[1340px]:text-[11px] min-[1340px]:leading-[14px] 2xl:max-w-[110px] 2xl:px-0 2xl:text-sm 2xl:leading-normal ${user ? 'notranslate' : ''} ${pending ? 'invisible' : ''}`}
      >
        {name}
      </span>
      {status === 'signed-in' && (
        <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-[2px] bg-[var(--color-primary)]" style={{ border: 'var(--border-hard)' }} />
      )}
    </Link>
  )
}

/** ⭐ + contador → "Revisar favoritos". Por debajo de 1536 px (2xl) solo el ícono, con el contador como globito. */
function FavoritesLink({ testId, className = '' }) {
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
      className={`vv-btn vv-btn-ghost relative w-11 shrink-0 p-0 2xl:w-auto 2xl:gap-1.5 2xl:px-2.5 ${className}`}
    >
      <IconStar filled={count > 0} width="20" height="20" className={count > 0 ? 'text-[var(--color-accent-warm)] [stroke:var(--color-brand-navy)]' : ''} />
      <span
        aria-hidden="true"
        data-testid="favorites-count"
        className={`absolute -right-1.5 -top-1.5 min-w-[1.25rem] rounded-[3px] bg-navy px-1 text-center font-mono text-[11px] font-bold leading-[18px] text-card 2xl:static 2xl:min-w-[1.5rem] 2xl:text-sm 2xl:leading-normal ${count > 0 ? '' : 'hidden 2xl:inline'}`}
      >
        {count}
      </span>
    </Link>
  )
}

/** ?v: súbela si se reemplaza el archivo, para que ningún navegador ni CDN reutilice la copia anterior. */
export const SHIPPING_BADGE = '/images/Recurso%20154.webp?v=2'

/** Solo ampliada: fondo y contorno para despegarla de lo que tapa. Son sombras, así que no ocupan lugar. */
const BADGE_ZOOMED = {
  background: 'var(--color-header)',
  boxShadow: '0 0 0 3px var(--color-header), 0 0 0 5px var(--color-brand-navy)',
}

/**
 * Insignia "envíos nacionales e internacionales" (imagen de la marca) con lupa: un clic la amplía 30 % y vuelve sola al
 * salir el cursor, con otro clic, con Escape, al perder el foco o al tocar fuera. Solo cambia transform: el header no
 * crece ni empuja al buscador. En móvil está pegada al borde derecho y crece hacia la izquierda; desde 768 px, hacia
 * abajo, porque arriba no hay lugar.
 */
function ShippingBadge({ className = '', imgClassName = '' }) {
  const { t } = useLocale()
  const [zoomed, setZoomed] = useState(false)
  const ref = useRef(null)
  const reset = () => setZoomed(false)

  // en táctil no hay mouseleave, y Safari no enfoca los botones al tocarlos: onBlur solo no alcanza
  useEffect(() => {
    if (!zoomed) return undefined
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setZoomed(false) }
    const onKey = (e) => { if (e.key === 'Escape') setZoomed(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [zoomed])

  return (
    <div data-testid="shipping-note" className={`items-center ${className}`}>
      {/* before: área táctil de 44 px sin agrandar la fila */}
      <button
        ref={ref}
        type="button"
        onClick={() => setZoomed((z) => !z)}
        onMouseLeave={reset}
        onBlur={reset}
        aria-expanded={zoomed}
        aria-label={t('nav.shippingZoom')}
        className={`relative block origin-right rounded-[3px] transition-transform duration-200 ease-out before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] md:origin-top ${zoomed ? 'z-20 scale-[1.3] cursor-zoom-out' : 'cursor-zoom-in'}`}
        style={zoomed ? BADGE_ZOOMED : undefined}
      >
        <img src={SHIPPING_BADGE} alt={t('nav.shipping')} width="617" height="240" decoding="async" className={`block w-auto object-contain ${imgClassName}`} />
      </button>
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
  const promo = usePromoLabel()
  const row = 'flex min-h-[48px] items-center rounded-[3px] px-3 text-base font-bold text-navy hover:bg-[var(--color-primary-tint)] aria-[current=page]:bg-navy aria-[current=page]:text-card'
  // las colecciones se muestran como las escribió el dueño en el gestor, sin forzar mayúsculas
  const item = (to, label, active, caps = 'uppercase') => (
    <li key={to}><Link to={to} onClick={onClose} aria-current={active ? 'page' : undefined} className={`${row} ${caps}`}>{label}</Link></li>
  )
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <nav id="mobile-menu" aria-label={t('nav.main')} className="pointer-events-auto max-h-[calc(100dvh-7rem)] overflow-y-auto bg-card px-4 pb-4 pt-2 min-[1340px]:hidden" style={{ borderBottom: 'var(--divider)', boxShadow: 'var(--shadow-hard)' }}>
      <ul className="space-y-0.5">
        {item(navHref(PREORDERS_ITEM), navLabel(t, PREORDERS_ITEM), isActive(PREORDERS_ITEM, location))}
      </ul>
      <p className="mt-3 px-3 font-display text-[11px] text-muted">{t('nav.collections')}</p>
      <ul className="mt-1 grid grid-cols-2 gap-0.5">
        {collections.map((c) => item(navHref(c), c.label, isActive(c, location), ''))}
      </ul>
      {promo && (
        <ul className="mt-3 space-y-0.5 pt-3" style={{ borderTop: 'var(--border-hard)' }}>
          {item(navHref(OFFERS_ITEM), promo, isActive(OFFERS_ITEM, location))}
        </ul>
      )}
      <div data-testid="menu-prefs" className="mt-3 flex flex-wrap items-center justify-end gap-2 pt-3 sm:hidden md:flex lg:hidden" style={{ borderTop: 'var(--border-hard)' }}>
        <PrefsSwitch inline className="justify-end" />
      </div>
    </nav>
  )
}

export default function Navbar() {
  const { count, openPanel } = useCart()
  const { t } = useLocale()
  const promo = usePromoLabel()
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
        <div className="flex w-full flex-wrap items-center gap-x-1 gap-y-2 px-3 py-2 min-[400px]:gap-x-1.5 min-[400px]:px-4 sm:gap-x-2 md:flex-nowrap md:px-6 lg:px-8 xl:gap-x-3">
          {/* ≡ hasta 1339 px: Preventas, Colecciones y Ofertas viven en el menú */}
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            className="vv-btn vv-btn-ghost w-11 shrink-0 p-0 min-[1340px]:hidden"
          >
            {menuOpen ? <IconClose /> : <IconMenu />}
          </button>

          {/* El logo es el enlace a Inicio */}
          <Link to="/" className="notranslate shrink-0" translate="no" aria-label={t('nav.home')} aria-current={isHome(location) ? 'page' : undefined}>
            <BrandLogo onColor className="h-9 w-auto min-[400px]:h-10 md:h-9 lg:h-10 2xl:h-12" />
          </Link>

          {/* Buscador + insignia de envíos, siempre juntos. Móvil: segunda fila a todo el ancho; desde 768 px: en la
              misma línea, con el buscador tomando el ancho libre */}
          <div data-testid="search-group" className="order-last flex w-full min-w-0 items-center gap-2 md:order-none md:w-auto md:min-w-[180px] md:flex-1">
            <SearchBox className="min-w-0 flex-1" />
            <ShippingBadge className="flex shrink-0" imgClassName="h-8 sm:h-9 xl:h-10" />
          </div>

          {/* Navegación en línea solo desde 1340 px */}
          <nav aria-label={t('nav.main')} className="hidden shrink-0 min-[1340px]:block">
            <ul className="flex items-center gap-2">
              <li><Link to={navHref(PREORDERS_ITEM)} aria-current={isActive(PREORDERS_ITEM, location) ? 'page' : undefined} className={NAV_LINK}>{navLabel(t, PREORDERS_ITEM)}</Link></li>
              <CollectionsMenu />
              {promo && (
                <li>
                  <Link to={navHref(OFFERS_ITEM)} title={promo} aria-current={isActive(OFFERS_ITEM, location) ? 'page' : undefined} className={NAV_LINK}>
                    {/* el nombre lo elige el dueño: uno largo se corta en vez de aplastar el buscador */}
                    <span className="max-w-[170px] truncate">{promo}</span>
                  </Link>
                </li>
              )}
            </ul>
          </nav>

          <div data-testid="header-controls" className="ml-auto flex shrink-0 items-center gap-1 min-[400px]:gap-1.5 sm:gap-2 md:ml-0">
            <PrefsSwitch className="hidden sm:flex md:hidden lg:flex" />
            <ThemeToggle />
            <AccountLink testId="account-link" />
            <FavoritesLink testId="favorites-link" />
            <button
              type="button"
              onClick={openPanel}
              className="vv-btn vv-btn-navy relative w-11 shrink-0 gap-1.5 p-0 2xl:w-auto 2xl:px-2.5"
              aria-label={t('nav.cart', { n: count })}
            >
              <IconBag />
              {/* Contador como globito en la esquina; en línea desde 1536 px (2xl), con espacio de sobra */}
              <span data-testid="cart-count" className="absolute -right-1.5 -top-1.5 min-w-[1.25rem] rounded-[3px] bg-card px-1 font-mono text-[11px] font-bold leading-[18px] text-navy shadow-hard-sm 2xl:static 2xl:min-w-[1.5rem] 2xl:text-sm 2xl:leading-normal 2xl:shadow-none">
                {count}
              </span>
            </button>
          </div>
        </div>
      </div>

      {menuOpen && <MobileMenu onClose={closeMenu} />}
    </header>
  )
}
