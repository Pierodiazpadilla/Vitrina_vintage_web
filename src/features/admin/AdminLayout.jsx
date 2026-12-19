import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAdminSession } from './auth.js'
import { useAdminApi } from './adminApi.js'
import { SECTIONS, sectionOf, tabActive } from './navigation.js'
import BrandLogo from '../layout/BrandLogo.jsx'
import { TaxonomyProvider } from './taxonomy.jsx'
import { useLocale } from '../../lib/locale.jsx'

/** Borradores pendientes: se cuentan al entrar a Catálogo o cambiar de subpestaña; la revisión avisa el número exacto. */
function useDraftCount(path, enabled) {
  const api = useAdminApi()
  const [count, setCount] = useState(null)
  useEffect(() => {
    if (!enabled) return undefined
    let alive = true
    // es solo un contador: si falla, la subpestaña sale sin número
    api.countDrafts().then((n) => alive && setCount(n), () => {})
    return () => {
      alive = false
    }
  }, [api, path, enabled])
  return [count, setCount]
}

export default function AdminLayout() {
  const { user, signOut } = useAdminSession()
  const { t } = useLocale()
  const { pathname } = useLocation()
  const section = sectionOf(pathname)
  const [drafts, setDrafts] = useDraftCount(pathname, section?.id === 'catalog')
  return (
    <TaxonomyProvider>
    <div className="min-h-screen bg-surface">
      <header className="sticky top-0 z-30 bg-surface" style={{ borderBottom: 'var(--divider)' }}>
        {/* Escritorio: todo en una fila. Celular: logo y cuenta arriba, secciones debajo (se deslizan) */}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 lg:flex-nowrap">
          <BrandLogo className="h-9 w-auto shrink-0" />
          <nav aria-label="Panel" className="vv-scroll-x order-last flex w-full gap-2 overflow-x-auto lg:order-none lg:w-auto">
            {SECTIONS.map((s) => {
              const on = s === section
              return (
                <Link
                  key={s.id}
                  to={s.tabs[0]?.to ?? s.base}
                  aria-current={on ? (s.tabs.length ? 'true' : 'page') : undefined}
                  className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-brand px-3 text-sm font-bold ${on ? 'bg-navy text-card' : 'bg-card'}`}
                  style={{ border: 'var(--border-hard)' }}
                >
                  {t(s.labelKey)}
                </Link>
              )
            })}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-3 text-sm">
            <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] shrink-0 items-center font-bold text-primary-dark underline">{t('admin.nav.viewStore')}</a>
            <span className="hidden min-w-0 max-w-[200px] truncate text-xs text-muted md:inline" title={user?.email}>{user?.email}</span>
            <button type="button" onClick={signOut} className="vv-btn vv-btn-ghost shrink-0 px-3 text-sm">{t('admin.nav.signOut')}</button>
          </div>
        </div>
      </header>
      {section?.tabs.length > 0 && (
        <nav aria-label={t('admin.nav.sectionTabs', { name: t(section.labelKey) })} className="mx-auto max-w-7xl px-4 pt-3">
          <div className="vv-scroll-x flex gap-5 overflow-x-auto" style={{ borderBottom: 'var(--border-hard)' }}>
            {section.tabs.map((tab) => {
              const on = tabActive(pathname, tab)
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  aria-current={on ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-4 text-sm font-bold ${on ? 'border-[var(--color-primary)] text-navy' : 'border-transparent text-muted hover:text-navy'}`}
                >
                  {t(tab.labelKey)}
                  {tab.drafts && drafts > 0 && (
                    <span className="rounded-[3px] bg-navy px-1.5 py-0.5 font-mono text-xs text-card" data-testid="draft-count" title={t('admin.nav.draftCount', { n: drafts })}>{drafts}</span>
                  )}
                </Link>
              )
            })}
          </div>
        </nav>
      )}
      <Outlet context={{ setDraftCount: setDrafts }} />
    </div>
    </TaxonomyProvider>
  )
}
