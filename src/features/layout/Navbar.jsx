import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { visibleNavItems } from '../../shared/navigation.js'
import { filtersToParams } from '../../shared/search.js'
import { generalMessage, waLink } from '../../shared/whatsapp.js'
import { BRAND } from '../../shared/brand.js'
import { navLabel } from '../../shared/labels.js'
import { useLocale } from '../../lib/locale.jsx'
import { useCatalog } from '../../lib/catalogContext.jsx'
import { useCart } from '../cart/cartStore.js'
import { useCustomer } from '../../lib/customer.jsx'
import SearchBox from '../catalog/SearchBox.jsx'
import { IconBag, IconUser, IconWhatsApp } from './icons.jsx'
import PrefsSwitch from './PrefsSwitch.jsx'

export const navHref = (item) => `/?${filtersToParams(item.filters).toString()}#catalogo`

function isActive(item, location) {
  if (location.pathname !== '/') return false
  const current = new URLSearchParams(location.search)
  const wanted = filtersToParams(item.filters)
  const keys = [...current.keys()].filter((k) => k !== 'sort' && k !== 'sold')
  return keys.length === [...wanted.keys()].length && [...wanted].every(([k, v]) => current.get(k) === v)
}

/** Ingresar / Mi cuenta. compact = solo ícono (fila del buscador en móvil). */
function AccountLink({ compact = false, className = '' }) {
  const { t } = useLocale()
  const { status } = useCustomer()
  const label = status === 'signed-in' ? t('nav.account') : t('nav.signIn')
  return (
    <Link
      to="/cuenta"
      data-testid={compact ? 'account-link-mobile' : 'account-link'}
      aria-label={compact ? label : undefined}
      className={`vv-btn vv-btn-ghost relative shrink-0 ${compact ? 'w-11 p-0' : 'px-3'} ${className}`}
    >
      <IconUser />
      {!compact && <span>{label}</span>}
      {status === 'signed-in' && (
        <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-[2px] bg-[var(--color-primary)]" style={{ border: 'var(--border-hard)' }} />
      )}
    </Link>
  )
}

export default function Navbar() {
  const { products, loading } = useCatalog()
  const { count, openPanel } = useCart()
  const { t, lang } = useLocale()
  const location = useLocation()
  const items = visibleNavItems(products)
  const hasNav = items.length > 0 || loading
  const [compact, setCompact] = useState(false)

  // En móvil, al bajar se esconde la fila de chips y queda logo + buscador. Se desliza detrás de la fila superior
  // sin cambiar la altura del header: si cambiara, la página saltaría y volvería a disparar el scroll (temblor).
  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (Math.abs(y - last) < 8) return
      setCompact(y > 160 && y > last)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className="pointer-events-none sticky top-0 z-30">
      <div className="pointer-events-auto relative z-10 bg-surface" style={hasNav ? undefined : { borderBottom: 'var(--divider)' }}>
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 pb-2 pt-2 sm:gap-3 lg:gap-6 lg:pb-3 lg:pt-3">
        <Link to="/" className="shrink-0" aria-label={t('nav.home')}>
          <img
            src={BRAND.logo}
            alt="Vitrina Vintage"
            width="460"
            height="182"
            className="h-9 w-auto min-[400px]:h-11 lg:h-14"
          />
        </Link>

        <SearchBox className="hidden flex-1 lg:block lg:max-w-md" />

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <PrefsSwitch />
          <AccountLink className="hidden lg:inline-flex" />
          <a
            href={waLink(generalMessage(lang))}
            target="_blank"
            rel="noopener noreferrer"
            className="vv-btn vv-btn-ghost hidden lg:inline-flex"
          >
            <IconWhatsApp /> WhatsApp
          </a>
          <button
            type="button"
            onClick={openPanel}
            className="vv-btn vv-btn-navy relative px-2 sm:px-3"
            aria-label={t('nav.cart', { n: count })}
          >
            <IconBag />
            <span className="hidden sm:inline">{t('nav.myList')}</span>
            <span
              data-testid="cart-count"
              className="min-w-[1.5rem] rounded-[3px] bg-card px-1 font-mono text-sm font-bold text-navy"
            >
              {count}
            </span>
          </button>
        </div>
      </div>

      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 pb-2 lg:hidden">
        <SearchBox className="min-w-0 flex-1" />
        <AccountLink compact />
      </div>
      </div>

      {hasNav && (
        <nav
          aria-label={t('nav.categories')}
          style={{ borderBottom: 'var(--divider)' }}
          className={`pointer-events-auto bg-surface transition-transform duration-150 ${compact ? 'max-lg:-translate-y-[calc(100%-4px)] max-lg:[&_a]:invisible' : ''}`}
        >
          <ul className="vv-scroll-x mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pb-3">
            {/* mientras carga, reserva la altura de la fila (evita el salto de layout) */}
            {!items.length && <li aria-hidden="true" className="h-[44px] w-px" />}
            {items.map((item) => {
              const active = isActive(item, location)
              return (
                <li key={item.id} className="shrink-0">
                  <Link
                    to={navHref(item)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-[44px] items-center whitespace-nowrap rounded-brand px-3 text-sm font-bold lg:px-2.5 ${
                      active ? 'bg-navy text-card' : 'bg-card text-navy hover:bg-[var(--color-primary-tint)]'
                    }`}
                    style={{ border: 'var(--border-hard)' }}
                  >
                    {navLabel(t, item)}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      )}
    </header>
  )
}
