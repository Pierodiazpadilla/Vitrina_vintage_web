// Envíos DHL Emprende (/admin/envios): parámetros Fuel / IGV / peso por defecto con calculadora en vivo,
// tarifas por peso y zona (USD, 50 tramos × 4 zonas) y países con su zona. El cálculo es el mismo del carrito
// y de izipay-create-payment (calculateDhlShipping en src/shared/orderTotals.js).
import { useEffect, useId, useMemo, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { DHL_WEIGHT_STEPS, filterRates, normalizeZoneRates, parseDhlForm, parseDhlParams, parseKg, parseUsd } from '../../shared/dhl.js'
import { DHL_MAX_KG, DHL_ZONES, calculateDhlShipping, dhlParams } from '../../shared/orderTotals.js'
import { formatPen, formatUsd, safeRate } from '../../shared/currency.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useAdminApi } from './adminApi.js'

const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'
const EMPTY_COUNTRY = { country_code: '', country_name_es: '', country_name_en: '', zone: '1' }
const TABS = ['params', 'rates', 'countries']
const byName = (a, b) => a.country_name_es.localeCompare(b.country_name_es, 'es')
const kgKey = (kg) => Number(kg).toFixed(1)

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

function ZoneSelect({ value, onChange, label, includeAll = false }) {
  const { t } = useLocale()
  return (
    <select className="vv-input" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {includeAll && <option value="all">{t('admin.dhl.zoneAll')}</option>}
      {DHL_ZONES.map((z) => <option key={z} value={String(z)}>{t('admin.dhl.zoneOption', { zone: z })}</option>)}
    </select>
  )
}

// ───────────── Parámetros globales + calculadora ─────────────

function ParamsPanel({ api, settings, onSaved, rates, zoneRates }) {
  const { t } = useLocale()
  const id = useId()
  const saved = dhlParams(settings)
  const [form, setForm] = useState({
    dhl_fuel_surcharge_pct: String(saved.fuelPct),
    dhl_igv_pct: String(saved.igvPct),
    dhl_default_item_weight_kg: String(saved.defaultItemKg),
  })
  const [errors, setErrors] = useState([])
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [calc, setCalc] = useState({ country: '', weight: '1' })
  const exchangeRate = safeRate(settings?.usd_exchange_rate)
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setErrors([])
    setNotice(null)
  }

  async function submit(e) {
    e.preventDefault()
    const parsed = parseDhlParams(form)
    if (!parsed.ok) return setErrors(parsed.errors)
    setBusy(true)
    try {
      onSaved(await api.updateDhlParams(form))
      setNotice(t('admin.dhl.paramsSaved'))
    } catch (err) {
      setErrors(err.errors ?? [err.message])
    } finally {
      setBusy(false)
    }
  }

  // la calculadora usa lo que está escrito (si es válido), para ver el efecto antes de guardar
  const live = parseDhlParams(form)
  const params = live.ok ? live.value : settings
  const weight = parseKg(calc.weight)
  const country = rates.find((r) => r.country_code === calc.country) ?? null
  const result = country && weight.ok
    ? calculateDhlShipping({ items: [{ weight_kg: weight.value, qty: 1 }], country, zoneRates, settings: params, exchangeRate })
    : null
  const row = 'flex items-baseline justify-between gap-3'

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={submit} className="vv-box space-y-3 p-4" aria-labelledby={`${id}-params`} noValidate>
        <h2 id={`${id}-params`} className="font-title text-lg font-bold">{t('admin.dhl.paramsTitle')}</h2>
        <p className="text-sm text-muted">{t('admin.dhl.paramsHint')}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('admin.dhl.fuel')}>
            <input className="vv-input font-mono" inputMode="decimal" value={form.dhl_fuel_surcharge_pct} onChange={set('dhl_fuel_surcharge_pct')} />
          </Field>
          <Field label={t('admin.dhl.igv')}>
            <input className="vv-input font-mono" inputMode="decimal" value={form.dhl_igv_pct} onChange={set('dhl_igv_pct')} />
          </Field>
          <Field label={t('admin.dhl.defaultWeight')}>
            <input className="vv-input font-mono" inputMode="decimal" value={form.dhl_default_item_weight_kg} onChange={set('dhl_default_item_weight_kg')} />
          </Field>
        </div>
        <p className="font-mono text-xs text-muted">{t('admin.dhl.exchange', { rate: exchangeRate })}</p>
        {errors.length > 0 && (
          <ul role="alert" className="list-disc pl-5 text-sm font-bold">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        )}
        {notice && <p role="status" className="text-sm font-bold">{notice}</p>}
        <button type="submit" className="vv-btn vv-btn-primary" disabled={busy}>{busy ? t('admin.dhl.saving') : t('admin.dhl.saveParams')}</button>
      </form>

      <section className="vv-box space-y-3 p-4" aria-labelledby={`${id}-calc`} data-testid="dhl-calculator">
        <h2 id={`${id}-calc`} className="font-title text-lg font-bold">{t('admin.dhl.calcTitle')}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('admin.dhl.calcCountry')}>
            <select className="vv-input" value={calc.country} onChange={(e) => setCalc((c) => ({ ...c, country: e.target.value }))}>
              <option value="">{t('checkout.chooseCountry')}</option>
              {[...rates].sort(byName).map((r) => (
                <option key={r.country_code} value={r.country_code}>{r.country_name_es} — {t('dhl.zoneShort', { zone: r.zone })}</option>
              ))}
            </select>
          </Field>
          <Field label={t('admin.dhl.calcWeight')}>
            <input className="vv-input font-mono" inputMode="decimal" value={calc.weight} onChange={(e) => setCalc((c) => ({ ...c, weight: e.target.value }))} />
          </Field>
        </div>
        {!weight.ok && calc.weight !== '' && <p role="alert" className="text-sm font-bold">{weight.error}</p>}
        {result?.exceedsMaxWeight && <p className="text-sm font-bold">{t('dhl.heavy', { weight: `${result.totalWeightKg.toFixed(2)} kg` })}</p>}
        {result && !result.exceedsMaxWeight && (
          <div className="space-y-1 text-sm" data-testid="dhl-calc-result">
            <div className={row}><span>{t('admin.dhl.calcBilled')}</span><span className="font-mono">{result.billedWeightKg.toFixed(1)} kg · {t('dhl.zoneShort', { zone: result.zone })}</span></div>
            <div className={row}><span>{t('admin.dhl.calcBase')}</span><span className="font-mono">{formatUsd(result.baseUsd)}</span></div>
            <div className={row}><span>{t('admin.dhl.calcFuel', { pct: result.fuelPct })}</span><span className="font-mono">{formatUsd(result.fuelUsd)}</span></div>
            <div className={row}><span>{t('admin.dhl.calcIgv', { pct: result.igvPct })}</span><span className="font-mono">{formatUsd(result.igvUsd)}</span></div>
            <div className={`${row} pt-1 font-bold`} style={{ borderTop: 'var(--border-hard)' }}>
              <span>{t('admin.dhl.calcTotalUsd')}</span><span className="font-mono text-base" data-testid="dhl-calc-usd">{formatUsd(result.totalUsd)}</span>
            </div>
            <div className={`${row} font-bold`}>
              <span>{t('admin.dhl.calcTotalPen')}</span><span className="font-mono text-base" data-testid="dhl-calc-pen">{formatPen(result.totalPen)}</span>
            </div>
          </div>
        )}
        {!result && country && weight.ok && <p className="text-sm text-muted">{t('admin.dhl.calcNoRate')}</p>}
      </section>
    </div>
  )
}

// ───────────── Tarifas por peso y zona (USD) ─────────────

function RateCell({ api, row, zone, onChange }) {
  const { t } = useLocale()
  const value = row[`zone_${zone}_usd`]
  const [draft, setDraft] = useState(Number(value).toFixed(2))
  const [state, setState] = useState(null) // null | 'saving' | 'error'
  useEffect(() => setDraft(Number(value).toFixed(2)), [value])

  async function save() {
    const parsed = parseUsd(draft)
    if (!parsed.ok) return setState('error')
    if (parsed.value === Number(value)) return setState(null)
    setState('saving')
    try {
      onChange(await api.updateZoneRate(row.weight_kg, zone, draft))
      setState(null)
    } catch {
      setState('error')
    }
  }

  return (
    <td className="p-1">
      <input
        className={`vv-input min-h-[40px] w-full px-2 text-right font-mono text-sm ${state === 'error' ? 'font-bold' : ''}`}
        inputMode="decimal"
        aria-label={t('admin.dhl.cellLabel', { zone, kg: kgKey(row.weight_kg) })}
        aria-invalid={state === 'error' || undefined}
        value={draft}
        disabled={state === 'saving'}
        onChange={(e) => { setDraft(e.target.value); setState(null) }}
        onBlur={save}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </td>
  )
}

function ZoneRatesPanel({ api, zoneRates, onChange }) {
  const { t } = useLocale()
  const missing = DHL_WEIGHT_STEPS.filter((kg) => !zoneRates.some((r) => kgKey(r.weight_kg) === kgKey(kg)))
  return (
    <section className="space-y-3" aria-label={t('admin.dhl.tab.rates')}>
      <p className="text-sm text-muted">{t('admin.dhl.ratesHint')}</p>
      {missing.length > 0 && <p role="alert" className="text-sm font-bold">{t('admin.dhl.ratesMissing', { list: missing.map(kgKey).join(', ') })}</p>}
      <div className="vv-box overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm" data-testid="dhl-zone-table">
          <thead>
            <tr className="bg-[var(--color-navy-tint)] text-left">
              <th scope="col" className="p-2 font-bold">{t('admin.dhl.weight')}</th>
              {DHL_ZONES.map((z) => <th key={z} scope="col" className="p-2 text-right font-bold">{t('admin.dhl.zoneOption', { zone: z })}</th>)}
            </tr>
          </thead>
          <tbody>
            {zoneRates.map((r) => (
              <tr key={kgKey(r.weight_kg)} style={{ borderTop: '1px solid var(--color-navy-tint)' }}>
                <th scope="row" className="whitespace-nowrap p-2 text-left font-mono">{kgKey(r.weight_kg)} kg</th>
                {DHL_ZONES.map((z) => <RateCell key={z} api={api} row={r} zone={z} onChange={onChange} />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// ───────────── Países y zonas ─────────────

function CountryRow({ api, row, onChange, onDelete }) {
  const { t } = useLocale()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  async function run(task) {
    setBusy(true)
    setError(null)
    try {
      await task()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className="vv-box flex flex-wrap items-center gap-3 p-3" data-testid={`dhl-${row.country_code}`}>
      <div className="min-w-[10rem] flex-1">
        <p className="font-bold">{row.country_name_es} <span className="font-mono text-sm text-muted">{row.country_code}</span></p>
        <p className="text-xs text-muted">{row.country_name_en}{row.is_active ? '' : ` · ${t('admin.dhl.inactive')}`}</p>
      </div>
      <div className="w-36">
        <ZoneSelect
          label={t('admin.dhl.zoneOf', { name: row.country_name_es })}
          value={String(row.zone ?? '')}
          onChange={(z) => run(async () => onChange(await api.updateDhlRate(row.id, { zone: Number(z) })))}
        />
      </div>
      <button
        type="button"
        className={small}
        disabled={busy}
        onClick={() => run(async () => onChange(await api.updateDhlRate(row.id, { is_active: !row.is_active })))}
      >
        {row.is_active ? t('admin.dhl.deactivate', { name: row.country_name_es }) : t('admin.dhl.activate', { name: row.country_name_es })}
      </button>
      <button
        type="button"
        className={small}
        disabled={busy}
        onClick={() => {
          if (!window.confirm(t('admin.dhl.confirmDelete', { name: row.country_name_es }))) return
          run(async () => {
            await api.deleteDhlRate(row.id)
            onDelete(row.id)
          })
        }}
      >
        {t('admin.dhl.delete', { name: row.country_name_es })}
      </button>
      {error && <p role="alert" className="w-full text-sm font-bold">{error}</p>}
    </li>
  )
}

function NewCountryForm({ api, onCreated }) {
  const { t } = useLocale()
  const id = useId()
  const [form, setForm] = useState(EMPTY_COUNTRY)
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setErrors([])
  }
  async function submit(e) {
    e.preventDefault()
    const parsed = parseDhlForm(form)
    if (!parsed.ok) return setErrors(parsed.errors)
    setBusy(true)
    try {
      onCreated(await api.createDhlRate(parsed.value))
      setForm(EMPTY_COUNTRY)
    } catch (err) {
      setErrors(err.errors ?? [err.message])
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} aria-labelledby={`${id}-t`} className="vv-box space-y-3 p-4" noValidate>
      <h3 id={`${id}-t`} className="font-title text-base font-bold">{t('admin.dhl.newCountry')}</h3>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label={t('admin.dhl.code')}><input className="vv-input font-mono uppercase" maxLength={12} value={form.country_code} onChange={set('country_code')} /></Field>
        <Field label={t('admin.dhl.nameEs')}><input className="vv-input" maxLength={80} value={form.country_name_es} onChange={set('country_name_es')} /></Field>
        <Field label={t('admin.dhl.nameEn')}><input className="vv-input" maxLength={80} value={form.country_name_en} onChange={set('country_name_en')} /></Field>
        <Field label={t('admin.dhl.zone')}><ZoneSelect label={t('admin.dhl.zone')} value={form.zone} onChange={(z) => setForm((f) => ({ ...f, zone: z }))} /></Field>
      </div>
      {errors.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm font-bold">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <button type="submit" className="vv-btn vv-btn-primary" disabled={busy}>{t('admin.dhl.add')}</button>
    </form>
  )
}

function CountriesPanel({ api, rows, setRows }) {
  const { t } = useLocale()
  const [query, setQuery] = useState('')
  const [zone, setZone] = useState('all')
  const visible = useMemo(() => filterRates(rows, query, zone), [rows, query, zone])
  return (
    <section className="space-y-3" aria-label={t('admin.dhl.tab.countries')}>
      <NewCountryForm api={api} onCreated={(r) => setRows((all) => [...all, r].sort(byName))} />
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <Field label={t('admin.dhl.search')}>
          <input type="search" className="vv-input" placeholder={t('admin.dhl.searchPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </Field>
        <Field label={t('admin.dhl.zoneFilter')}>
          <ZoneSelect label={t('admin.dhl.zoneFilter')} includeAll value={zone} onChange={setZone} />
        </Field>
      </div>
      <p className="font-mono text-sm text-muted" aria-live="polite">{t('admin.dhl.count', { n: visible.length, total: rows.length })}</p>
      {visible.length === 0 ? (
        <p className="py-6 text-center text-muted"><span className="font-display text-2xl" aria-hidden="true">^ ^</span><br />{t('admin.dhl.noResults')}</p>
      ) : (
        <ul className="space-y-2">
          {visible.map((r) => (
            <CountryRow
              key={r.id}
              row={r}
              api={api}
              onChange={(next) => setRows((all) => all.map((x) => (x.id === next.id ? next : x)))}
              onDelete={(gone) => setRows((all) => all.filter((x) => x.id !== gone))}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

export default function DhlAdmin() {
  const api = useAdminApi()
  const { t } = useLocale()
  const id = useId()
  const [rows, setRows] = useState(null)
  const [zoneRows, setZoneRows] = useState(null)
  const [settings, setSettings] = useState(null)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('params')

  useEffect(() => {
    let alive = true
    Promise.all([api.listDhlRates(), api.listZoneRates(), api.getSettings()]).then(
      ([r, z, s]) => {
        if (!alive) return
        setRows([...r].sort(byName))
        setZoneRows(z)
        setSettings(s ?? {})
      },
      (e) => alive && setError(e.message),
    )
    return () => {
      alive = false
    }
  }, [api])

  const zoneRates = useMemo(() => normalizeZoneRates(zoneRows ?? []), [zoneRows])
  const activeRates = useMemo(() => (rows ?? []).filter((r) => r.is_active && DHL_ZONES.includes(Number(r.zone))), [rows])

  if (error && !rows) return <p role="alert" className="p-6 font-bold">{t('admin.dhl.loadError', { message: error })}</p>
  if (!rows || !zoneRows || !settings) return <LoadingFace label={t('admin.dhl.loading')} />

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">{t('admin.dhl.title')}</h1>
        <p className="text-sm text-muted">{t('admin.dhl.hint', { max: DHL_MAX_KG })}</p>
      </div>
      <div role="tablist" aria-label={t('admin.dhl.title')} className="flex flex-wrap gap-2">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`${id}-${k}`}
            aria-selected={tab === k}
            aria-controls={`${id}-${k}-panel`}
            onClick={() => setTab(k)}
            className={`inline-flex min-h-[44px] items-center rounded-brand px-3 text-sm font-bold ${tab === k ? 'bg-navy text-card' : 'bg-card'}`}
            style={{ border: 'var(--border-hard)' }}
          >
            {t(`admin.dhl.tab.${k}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-${tab}-panel`} aria-labelledby={`${id}-${tab}`}>
        {tab === 'params' && <ParamsPanel api={api} settings={settings} onSaved={setSettings} rates={activeRates} zoneRates={zoneRates} />}
        {tab === 'rates' && (
          <ZoneRatesPanel
            api={api}
            zoneRates={zoneRates}
            onChange={(next) => setZoneRows((all) => all.map((r) => (kgKey(r.weight_kg) === kgKey(next.weight_kg) ? next : r)))}
          />
        )}
        {tab === 'countries' && <CountriesPanel api={api} rows={rows} setRows={setRows} />}
      </div>
    </main>
  )
}
