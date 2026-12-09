// Configuración de la tienda (store_settings, fila única): tipo de cambio fijo PEN → USD y apariencia
// (mascota navideña/normal e imagen de fondo global).
import { useEffect, useId, useState } from 'react'
import { parseRate, rateExample } from '../../shared/currency.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useAdminApi } from './adminApi.js'
import { useLocale } from '../../lib/locale.jsx'
import { BRAND } from '../../shared/brand.js'
import { DEFAULT_MASCOT_VARIANT, MASCOT_VARIANTS } from '../../shared/taxonomy.js'

/** Mascota (interruptor de dos opciones) e imagen de fondo global. */
function AppearanceSettings({ saved, onSaved }) {
  const api = useAdminApi()
  const { t } = useLocale()
  const id = useId()
  const [busy, setBusy] = useState(null) // 'mascot' | 'upload' | 'remove'
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const variant = MASCOT_VARIANTS.includes(saved.mascot_variant) ? saved.mascot_variant : DEFAULT_MASCOT_VARIANT
  const background = saved.background_image_url

  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== 'function') return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL?.(url)
  }, [file])

  async function run(kind, action, message) {
    setBusy(kind)
    setError(null)
    setNotice(null)
    try {
      onSaved(await action())
      setNotice(message)
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(null)
    }
  }

  const chooseMascot = (next) => {
    if (next === variant || busy) return
    run('mascot', () => api.updateMascotVariant(next), t('admin.appearance.mascotSaved', { name: t(`admin.appearance.mascot.${next}`) }))
  }

  async function upload(e) {
    e.preventDefault()
    if (!file) return
    if (await run('upload', () => api.uploadBackground(file, background), t('admin.appearance.backgroundSaved'))) setFile(null)
  }

  return (
    <section className="vv-box space-y-5 p-4" aria-label={t('admin.appearance.title')}>
      <div>
        <h2 className="font-title text-lg font-bold">{t('admin.appearance.title')}</h2>
        <p className="text-sm text-muted">{t('admin.appearance.intro')}</p>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-bold">{t('admin.appearance.mascot')}</legend>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          {MASCOT_VARIANTS.map((v) => {
            const on = variant === v
            return (
              <button
                key={v}
                type="button"
                aria-pressed={on}
                disabled={busy === 'mascot'}
                onClick={() => chooseMascot(v)}
                className={`flex min-h-[44px] flex-col items-center gap-2 rounded-brand p-3 text-sm font-bold ${on ? 'bg-navy text-card' : 'bg-card'}`}
                style={{ border: 'var(--border-hard)', boxShadow: on ? 'var(--shadow-hard-sm)' : 'var(--shadow-hard)' }}
              >
                <img src={BRAND.mascots[v]} alt="" width="96" height="96" loading="lazy" className="h-20 w-20 object-contain" />
                {t(`admin.appearance.mascot.${v}`)}
              </button>
            )
          })}
        </div>
      </fieldset>

      <form onSubmit={upload} className="space-y-3" aria-label={t('admin.appearance.background')}>
        <div>
          <h3 className="text-sm font-bold">{t('admin.appearance.background')}</h3>
          <p className="text-xs text-muted">{t('admin.appearance.backgroundHint')}</p>
        </div>
        {background || preview ? (
          <img
            src={preview ?? background}
            alt={t('admin.appearance.backgroundPreview')}
            className="h-32 w-full max-w-md rounded-brand object-cover"
            style={{ border: 'var(--border-hard)' }}
            data-testid="background-preview"
          />
        ) : (
          <p className="text-sm text-muted" data-testid="background-none">{t('admin.appearance.backgroundNone')}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`${id}-bg`} className="vv-btn vv-btn-ghost min-h-[44px] cursor-pointer text-sm">
            {t('admin.appearance.backgroundChoose')}
          </label>
          <input
            id={`${id}-bg`}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); setNotice(null) }}
          />
          <button type="submit" disabled={!file || !!busy} className="vv-btn vv-btn-primary">
            {busy === 'upload' ? t('admin.appearance.backgroundUploading') : t('admin.appearance.backgroundUpload')}
          </button>
          {background && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => run('remove', () => api.removeBackground(background), t('admin.appearance.backgroundRemoved'))}
              className="vv-btn vv-btn-ghost min-h-[44px] text-sm"
            >
              {t('admin.appearance.backgroundRemove')}
            </button>
          )}
          {file && <span className="font-mono text-xs text-muted">{file.name}</span>}
        </div>
      </form>

      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      {notice && <p role="status" className="text-sm font-bold text-primary-dark">{notice}</p>}
    </section>
  )
}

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
        <h1 className="font-display text-2xl">CONFIGURACIÓN</h1>
        <p className="text-sm text-muted">Ajustes que se aplican a toda la tienda.</p>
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

      <AppearanceSettings saved={saved} onSaved={(row) => setSaved((s) => ({ ...s, ...row }))} />
    </main>
  )
}
