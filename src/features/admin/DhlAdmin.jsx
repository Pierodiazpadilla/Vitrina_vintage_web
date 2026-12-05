// Tarifario de envíos DHL: listar, buscar, agregar, editar precios, activar/desactivar y eliminar destinos.
import { useEffect, useId, useMemo, useState } from 'react'
import { filterRates, parseDhlForm, parsePrice } from '../../shared/dhl.js'
import { DEFAULT_USD_RATE, formatUsd, safeRate, toUsd } from '../../shared/currency.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useAdminApi } from './adminApi.js'

const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'
const EMPTY = { country_code: '', country_name_es: '', country_name_en: '', zone: '', price_pen: '' }

const usdOf = (input, rate) => {
  const p = parsePrice(input)
  return p.ok ? formatUsd(toUsd(p.value, rate)) : '—'
}
const byName = (a, b) => a.country_name_es.localeCompare(b.country_name_es, 'es')

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

function NewRateForm({ api, rate, zones, onCreated }) {
  const listId = useId()
  const [form, setForm] = useState(EMPTY)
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
      setForm(EMPTY)
    } catch (err) {
      setErrors(err.errors ?? [err.message])
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="vv-box space-y-4 p-4" aria-label="Nuevo destino" noValidate>
      <h2 className="font-title text-lg font-bold">Nuevo destino</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Código" hint="Código del país (PT) o de la zona (UE-ESTE).">
          <input className="vv-input font-mono uppercase" maxLength={12} autoComplete="off" value={form.country_code} onChange={set('country_code')} />
        </Field>
        <Field label="País (español)"><input className="vv-input" maxLength={80} value={form.country_name_es} onChange={set('country_name_es')} /></Field>
        <Field label="País (inglés)"><input className="vv-input" maxLength={80} value={form.country_name_en} onChange={set('country_name_en')} /></Field>
        <Field label="Zona (opcional)">
          <input className="vv-input" maxLength={60} list={listId} value={form.zone} onChange={set('zone')} />
        </Field>
        <Field label="Precio (S/)"><input className="vv-input font-mono" inputMode="decimal" value={form.price_pen} onChange={set('price_pen')} /></Field>
        <p className="self-end pb-2 font-mono text-sm text-muted">≈ {usdOf(form.price_pen, rate)}</p>
      </div>
      <datalist id={listId}>{zones.map((z) => <option key={z} value={z} />)}</datalist>
      {errors.length > 0 && (
        <ul role="alert" className="list-disc space-y-1 pl-5 text-sm font-bold">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
      )}
      <button type="submit" disabled={busy} className="vv-btn vv-btn-primary">{busy ? 'Agregando…' : 'Agregar destino'}</button>
    </form>
  )
}

function RateRow({ row, api, rate, onChange, onDelete }) {
  const initial = Number(row.price_pen).toFixed(2)
  const [draft, setDraft] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const name = row.country_name_es
  const parsed = parsePrice(draft)
  const dirty = !parsed.ok || parsed.value !== Number(row.price_pen)

  async function run(fn) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function save(e) {
    e.preventDefault()
    if (busy) return
    if (!parsed.ok) return setError(parsed.error)
    if (!dirty) return
    const ok = await run(async () => {
      const next = await api.updateDhlRate(row.id, { price_pen: parsed.value })
      onChange(next)
      setDraft(Number(next.price_pen).toFixed(2))
    })
    setSaved(ok)
  }

  return (
    <li className="vv-box p-3" data-testid={`dhl-${row.country_code}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-[180px] flex-1">
          <p className={`font-title font-bold ${row.is_active ? '' : 'text-muted'}`}>
            {name} <span className="font-mono text-xs text-muted">{row.country_code}</span>
          </p>
          <p className="text-xs text-muted">{row.country_name_en}{row.zone ? ` · ${row.zone}` : ''}</p>
        </div>
        <span className={`vv-sticker ${row.is_active ? 'vv-sticker-cyan' : ''}`}>{row.is_active ? 'Activo' : 'Inactivo'}</span>
        <form onSubmit={save} className="flex items-center gap-2" noValidate>
          <span className="font-mono text-sm" aria-hidden="true">S/</span>
          <input
            aria-label={`Precio de ${name} en soles`}
            className="vv-input w-28 font-mono"
            inputMode="decimal"
            autoComplete="off"
            value={draft}
            aria-invalid={!parsed.ok || undefined}
            onChange={(e) => {
              setDraft(e.target.value)
              setError(null)
              setSaved(false)
            }}
          />
          <span className="min-w-[7.5rem] font-mono text-xs text-muted">≈ {usdOf(draft, rate)}</span>
          <button type="submit" disabled={busy || !dirty} className="vv-btn vv-btn-primary px-3 text-sm" aria-label={`Guardar precio de ${name}`}>Guardar</button>
        </form>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            className={small}
            aria-label={`${row.is_active ? 'Desactivar' : 'Activar'} ${name}`}
            onClick={() => run(async () => onChange(await api.updateDhlRate(row.id, { is_active: !row.is_active })))}
          >
            {row.is_active ? 'Desactivar' : 'Activar'}
          </button>
          <button
            type="button"
            disabled={busy}
            className={small}
            aria-label={`Eliminar ${name}`}
            onClick={() => {
              if (!globalThis.confirm?.(`¿Eliminar ${name} del tarifario? No se puede deshacer.`)) return
              run(async () => {
                await api.deleteDhlRate(row.id)
                onDelete(row.id)
              })
            }}
          >
            Eliminar
          </button>
        </div>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-bold">{error}</p>}
      {saved && !error && <p role="status" className="mt-2 text-sm font-bold text-primary-dark">Precio guardado.</p>}
    </li>
  )
}

export default function DhlAdmin() {
  const api = useAdminApi()
  const id = useId()
  const [rows, setRows] = useState(null)
  const [rate, setRate] = useState(DEFAULT_USD_RATE)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let alive = true
    api.listDhlRates().then((r) => alive && setRows([...r].sort(byName)), (e) => alive && setError(e.message))
    api.getSettings().then((s) => alive && setRate(safeRate(s?.usd_exchange_rate)), () => {})
    return () => {
      alive = false
    }
  }, [api])

  const visible = useMemo(() => filterRates(rows ?? [], query), [rows, query])
  const zones = useMemo(() => [...new Set((rows ?? []).map((r) => r.zone).filter(Boolean))].sort(), [rows])

  if (error && !rows) return <p role="alert" className="p-6 font-bold">No se pudo cargar el tarifario: {error}</p>
  if (!rows) return <LoadingFace label="Cargando el tarifario" />

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">ENVÍOS DHL</h1>
        <p className="text-sm text-muted">
          Los precios se guardan en soles. El equivalente en dólares usa el tipo de cambio de Configuración (<span className="font-mono">{rate}</span>).
        </p>
      </div>
      <NewRateForm api={api} rate={rate} zones={zones} onCreated={(r) => setRows((all) => [...all, r].sort(byName))} />
      <section aria-label="Destinos" className="space-y-3">
        <Field label="Buscar destino">
          <input id={`${id}-q`} type="search" className="vv-input" placeholder="País, código o zona" value={query} onChange={(e) => setQuery(e.target.value)} />
        </Field>
        <p className="font-mono text-sm text-muted" aria-live="polite">{visible.length} de {rows.length} destinos</p>
        {visible.length === 0 ? (
          <p className="py-6 text-center text-muted"><span className="font-display text-2xl" aria-hidden="true">^ ^</span><br />{rows.length ? 'Sin resultados para esa búsqueda.' : 'Aún no hay destinos.'}</p>
        ) : (
          <ul className="space-y-3">
            {visible.map((r) => (
              <RateRow
                key={r.id}
                row={r}
                api={api}
                rate={rate}
                onChange={(next) => setRows((all) => all.map((x) => (x.id === next.id ? next : x)))}
                onDelete={(gone) => setRows((all) => all.filter((x) => x.id !== gone))}
              />
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
