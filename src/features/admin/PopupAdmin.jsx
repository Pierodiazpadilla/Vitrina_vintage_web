// Anuncio emergente de la portada: subir, editar (enlace, texto alternativo, frecuencia y vigencia), encender/apagar y eliminar.
// Como mucho uno activo: la base apaga el anterior al activar otro.
import { useEffect, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import {
  DEFAULT_POPUP_FREQUENCY, POPUP_ALT_MAX, POPUP_CLOSE_ZONE, POPUP_FREQUENCIES, POPUP_SIZE, popupStatus, toLocalInput, toPopupPatch,
} from '../../shared/popup.js'
import { loadPopupImage } from '../../lib/sitePopup.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import PopupCard from '../popup/PopupCard.jsx'
import { LinkHint } from './BannersAdmin.jsx'
import { useAdminApi } from './adminApi.js'

const EMPTY = { alt_text: '', link_url: '', frequency: DEFAULT_POPUP_FREQUENCY, starts_at: '', ends_at: '' }
const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'
const toForm = (p) => ({ alt_text: p.alt_text ?? '', link_url: p.link_url ?? '', frequency: p.frequency, starts_at: toLocalInput(p.starts_at), ends_at: toLocalInput(p.ends_at) })

/** Pantallas de la vista previa: todo se mide en píxeles de esa pantalla (--px) y el marco lo escala. */
const SCREENS = [
  { id: 'pc', w: 1366, h: 768, className: 'max-w-[640px]' },
  { id: 'phone', w: 360, h: 640, className: 'max-w-[270px]' },
]

/** Cómo se verá, con la × real y, punteada, la esquina que el diseño debe dejar libre. */
function PopupPreviews({ popup }) {
  const { t } = useLocale()
  const [ratio, setRatio] = useState(null)
  useEffect(() => {
    let live = true
    setRatio(null)
    loadPopupImage(popup.image_url).then((r) => live && setRatio(r), () => live && setRatio(0))
    return () => { live = false }
  }, [popup.image_url])
  if (ratio === 0) return <p role="alert" className="text-sm font-bold">{t('admin.popup.imageError')}</p>
  if (!ratio) return null
  return (
    <div className="space-y-2">
      {Math.abs(ratio - POPUP_SIZE.w / POPUP_SIZE.h) > 0.02 && <p role="note" className="text-sm">{t('admin.popup.otherRatio')}</p>}
      <div className="flex flex-wrap items-start gap-4">
        {SCREENS.map((s) => (
          <figure key={s.id} data-testid={`popup-preview-${s.id}`} className={`w-full min-w-0 ${s.className}`}>
            <figcaption className="mb-1 text-xs text-muted">{t(`admin.popup.preview.${s.id}`)}</figcaption>
            <div
              className="vv-popup-screen rounded-brand bg-surface"
              style={{ border: 'var(--border-hard)', aspectRatio: `${s.w} / ${s.h}`, '--screen-w': s.w, '--screen-h': s.h }}
            >
              <div className="absolute inset-0 flex items-center justify-center bg-[var(--color-scrim)]">
                <PopupCard popup={popup} ratio={ratio}>
                  <span
                    data-testid="popup-close-zone"
                    aria-hidden="true"
                    className="absolute right-0 top-0 aspect-square border-2 border-dashed border-[var(--color-brand-white)] outline outline-1 outline-[var(--color-brand-navy)]"
                    style={{ width: `${(POPUP_CLOSE_ZONE / POPUP_SIZE.w) * 100}%` }}
                  />
                </PopupCard>
              </div>
            </div>
          </figure>
        ))}
      </div>
    </div>
  )
}

function SizeGuide() {
  const { t } = useLocale()
  return (
    <p className="rounded-brand bg-[var(--color-primary-tint)] p-3 text-sm" style={{ border: 'var(--border-hard)' }}>
      {t('admin.popup.size')} <strong className="font-mono">{POPUP_SIZE.w} × {POPUP_SIZE.h} px</strong> {t('admin.popup.sizeRatio')}{' '}
      {t('admin.popup.corner')} <strong className="font-mono">{POPUP_CLOSE_ZONE} × {POPUP_CLOSE_ZONE} px</strong> {t('admin.popup.cornerWhere')}
    </p>
  )
}

function PopupFields({ form, set }) {
  const { t } = useLocale()
  const field = (key, props, hint) => (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{t(`admin.popup.field.${key}`)}</span>
      <input value={form[key]} onChange={(e) => set({ [key]: e.target.value })} {...props} className={`vv-input ${props?.className ?? ''}`} />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        {field('link_url', { type: 'text', inputMode: 'url', autoComplete: 'off', className: 'font-mono', placeholder: '/p/CODIGO  ·  /#catalogo  ·  https://…' })}
        <LinkHint url={form.link_url} onUse={(link_url) => set({ link_url })} />
      </div>
      {field('alt_text', { type: 'text', maxLength: POPUP_ALT_MAX, placeholder: t('admin.popup.altPlaceholder') }, t('admin.popup.altHint'))}
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{t('admin.popup.field.frequency')}</span>
        <select value={form.frequency} onChange={(e) => set({ frequency: e.target.value })} className="vv-input">
          {POPUP_FREQUENCIES.map((f) => <option key={f} value={f}>{t(`admin.popup.frequency.${f}`)}</option>)}
        </select>
      </label>
      {field('starts_at', { type: 'datetime-local' })}
      {field('ends_at', { type: 'datetime-local' })}
      <p className="text-xs text-muted sm:col-span-2">{t('admin.popup.datesHint')}</p>
    </div>
  )
}

/** Alta (con imagen) o edición (sin volver a subirla). `onSubmit` recibe el formulario ya validado. */
function PopupForm({ popup, label, onSubmit, onCancel }) {
  const { t } = useLocale()
  const [form, setForm] = useState(() => (popup ? toForm(popup) : { ...EMPTY, is_active: true }))
  const [file, setFile] = useState(null)
  const [url, setUrl] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  useEffect(() => () => url && URL.revokeObjectURL?.(url), [url])
  const image_url = popup?.image_url ?? url

  async function submit(e) {
    e.preventDefault()
    setError(null)
    if (!popup && !file) return setError('admin.popup.err.image')
    setBusy(true)
    try {
      toPopupPatch(form)
      await onSubmit(form, file)
      if (!popup) {
        setForm({ ...EMPTY, is_active: true })
        setFile(null)
        setUrl(null)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} aria-label={label} className={popup ? 'mt-3 space-y-3 pt-3' : 'vv-box space-y-3 p-4'} style={popup && { borderTop: 'var(--border-hard)' }}>
      {!popup && <h2 className="font-title text-lg font-bold">{label}</h2>}
      <SizeGuide />
      {!popup && (
        <label className="vv-btn vv-btn-primary cursor-pointer">
          {t(file ? 'admin.popup.changeImage' : 'admin.popup.pickImage')}
          <input
            data-testid="popup-file"
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (!f) return
              setFile(f)
              setUrl(URL.createObjectURL?.(f) ?? null)
            }}
          />
        </label>
      )}
      <PopupFields form={form} set={set} />
      {image_url && <PopupPreviews popup={{ image_url, alt_text: form.alt_text }} />}
      {!popup && (
        <label className="flex min-h-[44px] items-center gap-3 font-bold">
          <input type="checkbox" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
          {t('admin.popup.activateNow')}
        </label>
      )}
      {error && <p role="alert" className="text-sm font-bold">{t(error, null, error)}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="vv-btn vv-btn-primary">{t(busy ? 'admin.popup.saving' : popup ? 'admin.popup.save' : 'admin.popup.upload')}</button>
        {onCancel && <button type="button" disabled={busy} onClick={onCancel} className="vv-btn vv-btn-ghost">{t('admin.popup.cancel')}</button>}
      </div>
    </form>
  )
}

export default function PopupAdmin() {
  const api = useAdminApi()
  const { t, lang } = useLocale()
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    api.listPopups().then(setList, (e) => setError(e.message))
  }, [api])

  /** Lo guardado reemplaza a su fila; si quedó activo, los demás se apagaron en la base. */
  const merge = (saved) => setList((l) => {
    const rest = l.map((p) => (p.id === saved.id ? saved : saved.is_active ? { ...p, is_active: false } : p))
    return rest.some((p) => p.id === saved.id) ? rest : [saved, ...rest]
  })

  const run = async (fn) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const toggle = (p) => run(async () => merge(await api.updatePopup(p.id, { is_active: !p.is_active })))
  const remove = (p) => {
    if (!window.confirm(t('admin.popup.confirmDelete'))) return
    run(async () => {
      await api.deletePopup(p)
      setList((l) => l.filter((x) => x.id !== p.id))
    })
  }

  if (!list && error) return <p role="alert" className="p-6 font-bold">{t('admin.popup.loadError', { message: error })}</p>
  if (!list) return <LoadingFace label={t('admin.popup.loading')} />

  const date = (iso) => new Date(iso).toLocaleString(lang === 'en' ? 'en-US' : 'es-PE', { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">{t('admin.popup.title')}</h1>
        <p className="text-sm text-muted">{t('admin.popup.intro')}</p>
      </div>

      <PopupForm label={t('admin.popup.new')} onSubmit={async (form, file) => merge(await api.createPopup(form, file))} />
      {error && <p role="alert" className="font-bold">{error}</p>}

      {list.length === 0 ? (
        <div className="vv-box p-6 text-center">
          <p className="font-display text-3xl" aria-hidden="true">^ ^</p>
          <p className="mt-2 text-muted">{t('admin.popup.empty')}</p>
        </div>
      ) : (
        <ul className="space-y-3" aria-label={t('admin.popup.list')}>
          {list.map((p, i) => (
            <li key={p.id} className="vv-box p-3" data-testid={`popup-row-${i}`}>
              <div className="flex items-start gap-3">
                <img src={p.image_url} alt="" className={`h-32 w-[102px] shrink-0 rounded-brand object-contain ${p.is_active ? '' : 'opacity-50 grayscale'}`} style={{ border: 'var(--border-hard)' }} />
                <div className="min-w-0 flex-1 space-y-1">
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3 font-bold">
                    <input type="checkbox" role="switch" aria-checked={p.is_active} checked={p.is_active} disabled={busy} onChange={() => toggle(p)} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
                    {t(`admin.popup.status.${popupStatus(p)}`)}
                  </label>
                  <p className="font-title font-semibold leading-snug">{p.alt_text || t('admin.popup.noAlt')}</p>
                  <p className="truncate font-mono text-xs">{p.link_url || t('admin.popup.noLink')}</p>
                  <p className="text-xs text-muted">
                    {t(`admin.popup.frequency.${p.frequency}`)}
                    {p.starts_at && ` · ${t('admin.popup.from', { date: date(p.starts_at) })}`}
                    {p.ends_at && ` · ${t('admin.popup.until', { date: date(p.ends_at) })}`}
                  </p>
                </div>
              </div>
              {editing === p.id ? (
                <PopupForm
                  popup={p}
                  label={t('admin.popup.editLabel', { n: i + 1 })}
                  onSubmit={async (form) => {
                    merge(await api.updatePopup(p.id, form))
                    setEditing(null)
                  }}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => setEditing(p.id)} aria-label={t('admin.popup.editLabel', { n: i + 1 })} className={small}>{t('admin.popup.edit')}</button>
                  <button type="button" disabled={busy} onClick={() => remove(p)} className="ml-auto min-h-[44px] px-2 text-sm font-bold underline">{t('admin.popup.delete')}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
