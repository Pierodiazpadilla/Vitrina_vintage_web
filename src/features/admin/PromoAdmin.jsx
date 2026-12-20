// Campaña de la tienda ("Ofertas", "Fiestas Patrias"…): mostrarla u ocultarla, su nombre en cada idioma y qué
// productos entran. Agregar o quitar aquí solo cambia products.is_in_promo: ni precios ni descuentos.
import { useEffect, useId, useMemo, useState } from 'react'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useAdminApi } from './adminApi.js'
import { useLocale } from '../../lib/locale.jsx'
import { searchProducts } from '../../shared/search.js'
import { PROMO_TITLE_MAX, isAutoPromo, normalizePromo, parsePromoForm } from '../../shared/promo.js'

const MAX_RESULTS = 10

function Switch({ label, hint, checked, onChange }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-brand bg-card px-3 py-2.5" style={{ border: 'var(--border-hard)' }}>
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-primary-dark)]"
      />
      <span>
        <span className="block font-bold">{label}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
    </label>
  )
}

function PromoSettings({ saved, onSaved }) {
  const api = useAdminApi()
  const { t } = useLocale()
  const [form, setForm] = useState(saved)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const parsed = parsePromoForm(form)
  const unchanged = Object.keys(saved).every((key) => saved[key] === parsed.value[key])
  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
    setNotice(null)
  }

  async function submit(e) {
    e.preventDefault()
    if (!parsed.ok) return setError(t('admin.promo.titleRequired', { max: PROMO_TITLE_MAX }))
    setBusy(true)
    setError(null)
    try {
      const next = normalizePromo(await api.updatePromoSettings(parsed.value))
      onSaved(next)
      setForm(next)
      setNotice(t('admin.promo.saved'))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const title = (key, label, placeholder) => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      <input className="vv-input" maxLength={PROMO_TITLE_MAX} autoComplete="off" value={form[key]} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value })} />
    </label>
  )

  return (
    <form onSubmit={submit} className="vv-box space-y-4 p-4" aria-label={t('admin.promo.title')}>
      <Switch
        label={t('admin.promo.enabled')}
        hint={t(form.promo_section_enabled ? 'admin.promo.enabledHint' : 'admin.promo.disabledHint')}
        checked={form.promo_section_enabled}
        onChange={(on) => set({ promo_section_enabled: on })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {title('promo_section_title_es', t('admin.promo.titleEs'), 'Ofertas de Navidad')}
        {title('promo_section_title_en', t('admin.promo.titleEn'), 'Christmas Deals')}
      </div>
      <Switch
        label={t('admin.promo.includeDiscounted')}
        hint={t('admin.promo.includeDiscountedHint')}
        checked={form.promo_include_discounted}
        onChange={(on) => set({ promo_include_discounted: on })}
      />
      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      {notice && <p role="status" className="text-sm font-bold text-primary-dark">{notice}</p>}
      <button type="submit" disabled={busy || unchanged} className="vv-btn vv-btn-primary">
        {t(busy ? 'admin.promo.saving' : 'admin.promo.save')}
      </button>
    </form>
  )
}

/** Fila de producto con su acción de un clic. */
function Row({ row, note, children }) {
  const { t } = useLocale()
  const thumb = row.images?.[0]?.thumb
  return (
    <li className="flex min-h-[56px] items-center gap-3 py-1.5" data-testid={`promo-${row.code}`}>
      {thumb
        ? <img src={thumb} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-[3px] bg-surface object-cover" />
        : <span aria-hidden="true" className="h-11 w-11 shrink-0 rounded-[3px] bg-[var(--color-navy-tint)]" />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-title font-semibold leading-snug">{row.title}</p>
        <p className="font-mono text-xs text-muted">
          {[row.code, note, row.status !== 'published' && t('admin.promo.notPublished')].filter(Boolean).join(' · ')}
        </p>
      </div>
      {children}
    </li>
  )
}

function PromoProducts({ settings, rows, onRow }) {
  const api = useAdminApi()
  const { t } = useLocale()
  const id = useId()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(null) // id del producto que se está guardando
  const [error, setError] = useState(null)
  const results = useMemo(() => (q.trim() ? searchProducts(rows, q).slice(0, MAX_RESULTS) : []), [rows, q])
  const chosen = rows.filter((r) => r.is_in_promo)
  const auto = rows.filter((r) => r.status === 'published' && isAutoPromo(r, settings))

  async function toggle(row) {
    setBusy(row.id)
    setError(null)
    try {
      onRow(await api.setInPromo(row.id, !row.is_in_promo))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(null)
    }
  }

  const button = (row) => (
    <button
      type="button"
      disabled={busy === row.id}
      onClick={() => toggle(row)}
      aria-label={t(row.is_in_promo ? 'admin.promo.removeProduct' : 'admin.promo.addProduct', { code: row.code })}
      className={`vv-btn shrink-0 px-3 text-sm ${row.is_in_promo ? 'vv-btn-ghost' : 'vv-btn-primary'}`}
    >
      {t(row.is_in_promo ? 'admin.promo.remove' : 'admin.promo.add')}
    </button>
  )
  const off = (row) => (Number(row.discount_percent) > 0 ? `-${Number(row.discount_percent)}%` : null)

  return (
    <section className="vv-box space-y-4 p-4" aria-labelledby={`${id}-title`}>
      <div>
        <h2 id={`${id}-title`} className="font-title text-lg font-bold">{t('admin.promo.products')}</h2>
        <p className="text-sm text-muted">{t('admin.promo.productsHint')}</p>
      </div>
      <input
        type="search"
        className="vv-input"
        autoComplete="off"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label={t('admin.promo.search')}
        placeholder={t('admin.promo.search')}
      />
      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      {q.trim() && (
        results.length
          ? <ul aria-label={t('admin.promo.results')}>{results.map((r) => <Row key={r.id} row={r} note={off(r)}>{button(r)}</Row>)}</ul>
          : <p className="text-sm text-muted">{t('admin.promo.noResults')}</p>
      )}

      <div className="pt-4" style={{ borderTop: 'var(--border-hard)' }}>
        <h3 id={`${id}-chosen`} className="font-bold">{t('admin.promo.chosen')} <span className="font-mono text-muted">({chosen.length})</span></h3>
        {chosen.length
          ? <ul aria-labelledby={`${id}-chosen`}>{chosen.map((r) => <Row key={r.id} row={r} note={off(r)}>{button(r)}</Row>)}</ul>
          : <p className="mt-1 text-sm text-muted">{t('admin.promo.chosenEmpty')}</p>}
      </div>

      {auto.length > 0 && (
        <div className="pt-4" style={{ borderTop: 'var(--border-hard)' }}>
          <h3 id={`${id}-auto`} className="font-bold">{t('admin.promo.auto')} <span className="font-mono text-muted">({auto.length})</span></h3>
          <ul aria-labelledby={`${id}-auto`}>{auto.map((r) => <Row key={r.id} row={r} note={off(r)} />)}</ul>
        </div>
      )}
    </section>
  )
}

export default function PromoAdmin() {
  const api = useAdminApi()
  const { t } = useLocale()
  const [settings, setSettings] = useState(null)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    Promise.all([api.getSettings(), api.listAll()]).then(
      ([row, list]) => {
        if (!alive) return
        setSettings(normalizePromo(row))
        setRows(list)
      },
      (e) => alive && setError(e.message),
    )
    return () => {
      alive = false
    }
  }, [api])

  if (error) return <p role="alert" className="p-6 font-bold">{t('admin.promo.loadError', { message: error })}</p>
  if (!settings || !rows) return <LoadingFace label={t('admin.promo.loading')} />
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-title text-lg font-bold">{t('admin.promo.title')}</h1>
        <p className="text-sm text-muted">{t('admin.promo.intro')}</p>
      </div>
      <PromoSettings saved={settings} onSaved={setSettings} />
      <PromoProducts settings={settings} rows={rows} onRow={(saved) => setRows((list) => list.map((r) => (r.id === saved.id ? { ...r, is_in_promo: saved.is_in_promo } : r)))} />
    </main>
  )
}
