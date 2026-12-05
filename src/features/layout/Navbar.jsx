// Cabecera: logo · buscador · Contactar / idioma-moneda / cuenta / carrito; debajo, navegación de texto.
// En móvil la navegación vive en un menú (☰) y el buscador baja a su propia fila.
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { COLLECTIONS, OFFERS_ITEM, PREORDERS_ITEM } from '../../shared/navigation.js'
import { filtersToParams } from '../../shared/search.js'
import { generalMessage, waLink } from '../../shared/whatsapp.js'
import BrandLogo from './BrandLogo.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import { navLabel } from '../../shared/labels.js'
import { useLocale } from '../../lib/locale.jsx'
import { useCart } from '../cart/cartStore.js'
import { useCustomer } from '../../lib/customer.jsx'
import SearchBox from '../catalog/SearchBox.jsx'
import { IconBag, IconChevron, IconClose, IconMenu, IconUser, IconWhatsApp } from './icons.jsx'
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
      {!compact && <span className="hidden xl:inline" aria-hidden="true">{label}</span>}
      {status === 'signed-in' && (
        <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-[2px] bg-[var(--color-primary)]" style={{ border: 'var(--border-hard)' }} />
      )}
    </Link>
  )
}

function ContactLink({ className = '' }) {
  const { t, lang } = useLocale()
  return (
    <a
      href={waLink(generalMessage(lang))}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('nav.contactAria')}
      data-testid="contact-link"
      className={`vv-btn vv-btn-ghost px-3 ${className}`}
    >
      <IconWhatsApp width="18" height="18" /> {t('nav.contact')}
    </a>
  )
}

/** Ítems de la navegación: marco azul marino compacto (como los chips de antes), el activo relleno. */
const linkClass = (active) =>
  `vv-press inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-brand border-2 border-navy px-3 text-sm font-bold ${
    active ? 'bg-navy text-card' : 'bg-card text-navy hover:bg-[var(--color-primary-tint)]'
  }`

/** "Colecciones ▾": se abre con clic/toque; se cierra al elegir, al tocar fuera o con Escape. */
function CollectionsMenu() {
  const { t } = useLocale()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const active = COLLECTIONS.some((item) => isActive(item, location))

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
      <button type="button" aria-expanded={open} aria-controls="nav-collections" onClick={() => setOpen((o) => !o)} className={linkClass(active)}>
        {t('nav.collections')}
        <IconChevron className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul id="nav-collections" className="absolute left-0 top-full z-40 mt-2 min-w-[240px] rounded-brand bg-card p-1.5" style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard)' }}>
          {COLLECTIONS.map((item) => (
            <li key={item.id}>
              <Link
                to={navHref(item)}
                aria-current={isActive(item, location) ? 'page' : undefined}
                className="flex min-h-[44px] items-center rounded-[3px] px-3 text-[15px] font-bold text-navy hover:bg-[var(--color-primary-tint)] aria-[current=page]:bg-navy aria-[current=page]:text-card"
              >
                {navLabel(t, item)}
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
  const row = 'flex min-h-[48px] items-center rounded-[3px] px-3 text-base font-bold text-navy hover:bg-[var(--color-primary-tint)] aria-[current=page]:bg-navy aria-[current=page]:text-card'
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
        {item('/', t('nav.homeLink'), isHome(location))}
        {item(navHref(PREORDERS_ITEM), navLabel(t, PREORDERS_ITEM), isActive(PREORDERS_ITEM, location))}
      </ul>
      <p className="mt-3 px-3 font-display text-[11px] text-muted">{t('nav.collections')}</p>
      <ul className="mt-1 grid grid-cols-2 gap-0.5">
        {COLLECTIONS.map((c) => item(navHref(c), navLabel(t, c), isActive(c, location)))}
      </ul>
      <ul className="mt-3 space-y-0.5 pt-3" style={{ borderTop: 'var(--border-hard)' }}>
        {item(navHref(OFFERS_ITEM), navLabel(t, OFFERS_ITEM), isActive(OFFERS_ITEM, location))}
        {item('/politicas', t('nav.policies'), location.pathname === '/politicas')}
      </ul>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3" style={{ borderTop: 'var(--border-hard)' }}>
        <ContactLink className="vv-btn-ghost" />
        <PrefsSwitch />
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

  useEffect(() => setMenuOpen(false), [location])

  return (
    <header className="pointer-events-none sticky top-0 z-30">
      <div className="pointer-events-auto relative z-10 bg-surface" style={{ borderBottom: 'var(--divider)' }}>
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 sm:gap-3 lg:gap-6 lg:py-3">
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

          <Link to="/" className="shrink-0" aria-label={t('nav.home')}>
            <BrandLogo className="h-11 w-auto min-[400px]:h-12 lg:h-[68px]" />
          </Link>

          <SearchBox className="mx-auto hidden w-full max-w-xl flex-1 lg:block" />

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2 lg:ml-0">
            <ContactLink className="hidden lg:inline-flex" />
            <PrefsSwitch className="hidden sm:flex" />
            <ThemeToggle />
            <AccountLink testId="account-link" className="hidden lg:inline-flex" />
            <button
              type="button"
              onClick={openPanel}
              className="vv-btn vv-btn-navy relative px-2.5 sm:px-3"
              aria-label={t('nav.cart', { n: count })}
            >
              <IconBag />
              <span className="hidden sm:inline">{t('nav.myList')}</span>
              <span data-testid="cart-count" className="min-w-[1.5rem] rounded-[3px] bg-card px-1 font-mono text-sm font-bold text-navy">
                {count}
              </span>
            </button>
          </div>
        </div>

        <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 pb-2 lg:hidden">
          <SearchBox className="min-w-0 flex-1" />
          <AccountLink testId="account-link-mobile" compact />
        </div>

        <nav aria-label={t('nav.main')} className="hidden lg:block">
          <ul className="mx-auto flex max-w-6xl items-center gap-3 px-4 pb-3">
            <li><Link to="/" aria-current={isHome(location) ? 'page' : undefined} className={linkClass(isHome(location))}>{t('nav.homeLink')}</Link></li>
            <li><Link to={navHref(PREORDERS_ITEM)} aria-current={isActive(PREORDERS_ITEM, location) ? 'page' : undefined} className={linkClass(isActive(PREORDERS_ITEM, location))}>{navLabel(t, PREORDERS_ITEM)}</Link></li>
            <CollectionsMenu />
            <li><Link to={navHref(OFFERS_ITEM)} aria-current={isActive(OFFERS_ITEM, location) ? 'page' : undefined} className={linkClass(isActive(OFFERS_ITEM, location))}>{navLabel(t, OFFERS_ITEM)}</Link></li>
            <li><Link to="/politicas" aria-current={location.pathname === '/politicas' ? 'page' : undefined} className={linkClass(location.pathname === '/politicas')}>{t('nav.policies')}</Link></li>
          </ul>
        </nav>
      </div>

      {menuOpen && <MobileMenu onClose={closeMenu} />}
    </header>
  )
}
