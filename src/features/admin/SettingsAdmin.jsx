// Tipo de cambio fijo PEN → USD (store_settings, fila única).
import { useEffect, useId, useState } from 'react'
import { parseRate, rateExample } from '../../shared/currency.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useAdminApi } from './adminApi.js'

const fmtRate = (n) => Number(n).toFixed(4).replace(/0{1,2}$/, '')

function formatDate(iso) {
  if (!iso) return null
  try {
    return new Date(iso).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' })
  } catch {
    return iso
  }
}

export default function SettingsAdmin() {
  const api = useAdminApi()
  const id = useId()
  const [saved, setSaved] = useState(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let cancelled = false
    api.getSettings().then(
      (row) => {
        if (cancelled) return
        setSaved(row)
        setDraft(fmtRate(row.usd_exchange_rate))
      },
      (e) => !cancelled && setError(e.message),
    )
    return () => {
      cancelled = true
    }
  }, [api])

  if (!saved && error) return <p role="alert" className="p-6 font-bold">No se pudo cargar la configuración: {error}</p>
  if (!saved) return <LoadingFace label="Cargando la configuración" />

  const parsed = parseRate(draft)
  const current = Number(saved.usd_exchange_rate)
  const unchanged = parsed.ok && parsed.value === current

  async function submit(e) {
    e.preventDefault()
    setNotice(null)
    if (!parsed.ok) return setError(parsed.error)
    setError(null)
    setBusy(true)
    try {
      const row = await api.updateExchangeRate(parsed.value)
      setSaved(row)
      setDraft(fmtRate(row.usd_exchange_rate))
      setNotice('Tipo de cambio guardado. La tienda lo usa en la próxima carga de cada visitante.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">TIPO DE CAMBIO</h1>
        <p className="text-sm text-muted">Se aplica a toda la tienda.</p>
      </div>

      <form onSubmit={submit} className="vv-box space-y-4 p-4" aria-label="Tipo de cambio">
        <div>
          <h2 className="font-title text-lg font-bold">Tipo de cambio fijo PEN → USD</h2>
          <p className="text-sm text-muted">
            Los precios se guardan en soles. Cuando un cliente elige <span className="font-mono">USD</span>, la tienda divide entre
            este valor (con 2 decimales). No se actualiza solo: cámbialo cuando quieras.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,220px)_1fr] sm:items-end">
          <label htmlFor={`${id}-rate`} className="block">
            <span className="mb-1 block text-sm font-bold">Soles por 1 dólar</span>
            <input
              id={`${id}-rate`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                setError(null)
                setNotice(null)
              }}
              aria-invalid={!parsed.ok || undefined}
              aria-describedby={`${id}-example`}
              className="vv-input font-mono text-lg"
            />
          </label>
          <p
            id={`${id}-example`}
            data-testid="rate-example"
            aria-live="polite"
            className="rounded-brand bg-[var(--color-primary-tint)] px-3 py-2 font-mono text-base font-bold"
            style={{ border: 'var(--border-hard)' }}
          >
            {parsed.ok ? rateExample(parsed.value) : '—'}
          </p>
        </div>

        {!parsed.ok && draft.trim() !== '' && <p className="text-sm font-bold">{parsed.error}</p>}
        {error && <p role="alert" className="text-sm font-bold">{error}</p>}
        {notice && <p role="status" className="text-sm font-bold text-primary-dark">{notice}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy || !parsed.ok || unchanged} className="vv-btn vv-btn-primary">
            {busy ? 'Guardando…' : 'Guardar tipo de cambio'}
          </button>
          <p className="text-xs text-muted">
            Actual: <span className="font-mono">{fmtRate(current)}</span>
            {saved.updated_at && <> · actualizado {formatDate(saved.updated_at)}</>}
          </p>
        </div>
      </form>
    </main>
  )
}
