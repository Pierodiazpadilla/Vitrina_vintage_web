// Banners de la portada: subir, editar (textos, enlace y encuadre), activar/desactivar, reordenar y eliminar.
import { useEffect, useState } from 'react'
import {
  BANNER_SAFE, BANNER_SIZE, changedOrder, DEFAULT_EDGE_STYLE, edgeStyleOf, linkHint, normalizeLink, safeZoneIn, showsText, withSortOrder,
} from '../../shared/banners.js'
import { moveItem } from '../../shared/imageList.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import BannerImage from '../catalog/BannerImage.jsx'
import { BannerCaption } from '../catalog/BannerCarousel.jsx'
import { useAdminApi } from './adminApi.js'

const EMPTY = { title: '', subtitle: '', link_url: '', is_active: true, edge_style: DEFAULT_EDGE_STYLE, show_text: true }
const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'
const EDGE_OPTIONS = [
  { value: 'blur', label: 'Desenfoque del flyer' },
  { value: 'solid', label: 'Borde sólido azul marino' },
  { value: 'cover', label: 'Llenar el marco' },
]

/** Elección del encuadre: botones con aria-pressed (táctiles, 44 px). */
function EdgeStylePicker({ value, onChange, disabled = false, label = 'Encuadre' }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-bold">{label}:</span>
      {EDGE_OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          disabled={disabled}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`${small} ${value === o.value ? '!bg-navy !text-card' : ''}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Un marco con la imagen tal como la encuadra la portada. */
function BannerPreview({ banner, alt, className = '', children }) {
  return (
    <div
      data-testid="banner-preview"
      className={`relative w-full overflow-hidden rounded-brand bg-[var(--color-brand-navy)] ${className}`}
      style={{ border: 'var(--border-hard)' }}
    >
      <BannerImage banner={banner} alt={alt} eager />
      {children}
    </div>
  )
}

/** Marcos reales de la portada (con su borde de 2 px): PC de 1440 px y celular de 360 px. */
const PREVIEW_FRAMES = [
  { id: 'pc', label: 'PC (1440 px)', className: 'aspect-[957/568] max-w-[957px]', ratio: 953 / 564 },
  { id: 'phone', label: 'Celular (360 px)', className: 'aspect-[328/240] max-w-[328px]', ratio: 324 / 236 },
]

/** Cómo se verá en PC y en celular, con su texto; en "Llenar el marco", guía opcional de la zona segura. */
function BannerPreviews({ banner }) {
  const [guide, setGuide] = useState(false)
  const cover = edgeStyleOf(banner) === 'cover'
  return (
    <div className="space-y-2">
      {cover && (
        <label className="flex min-h-[44px] items-center gap-3 text-sm font-bold">
          <input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
          Ver zona segura ({BANNER_SAFE.w} × {BANNER_SAFE.h})
        </label>
      )}
      <div className="flex flex-wrap gap-4">
        {PREVIEW_FRAMES.map((f) => {
          const safe = safeZoneIn(f.ratio)
          return (
            <figure key={f.id} data-testid={`preview-${f.id}`} className="w-full min-w-0">
              <figcaption className="mb-1 text-xs text-muted">{f.label}</figcaption>
              <BannerPreview banner={banner} alt={`Vista previa en ${f.label}`} className={f.className}>
                <BannerCaption banner={banner} />
                {cover && guide && (
                  <span
                    data-testid="safe-zone"
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 border-2 border-dashed border-[var(--color-brand-white)] outline outline-2 outline-[var(--color-brand-navy)]"
                    style={{ width: `${safe.width}%`, height: `${safe.height}%` }}
                  />
                )}
              </BannerPreview>
            </figure>
          )
        })}
      </div>
    </div>
  )
}

/** Aviso que no impide guardar: enlace a una copia vieja de la tienda o con nuestro dominio escrito. */
export function LinkHint({ url, onUse }) {
  const hint = linkHint(url)
  if (!hint) return null
  return (
    <div role="status" className="mt-1 flex flex-wrap items-center gap-2 text-sm">
      <span>
        {hint.kind === 'old'
          ? '⚠ Este enlace lleva a una dirección antigua, no a vitrinavintage.com.'
          : 'Para que abra en la misma pestaña, usa solo la ruta de la tienda.'}
      </span>
      <button type="button" onClick={() => onUse(hint.path)} className={small}>Usar <span className="ml-1 break-all font-mono">{hint.path}</span></button>
    </div>
  )
}

/** Campos comunes de crear y editar. */
function BannerFields({ form, set }) {
  return (
    <>
      <EdgeStylePicker value={form.edge_style} onChange={(edge_style) => set({ edge_style })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Título (opcional)</span>
          <input value={form.title} onChange={(e) => set({ title: e.target.value })} className="vv-input" placeholder="Preventa Mundial 2026" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Subtítulo (opcional)</span>
          <input value={form.subtitle} onChange={(e) => set({ subtitle: e.target.value })} className="vv-input" placeholder="Reserva el tuyo con 50 %" />
        </label>
        <div className="sm:col-span-2">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">Enlace (opcional)</span>
            <input value={form.link_url} onChange={(e) => set({ link_url: e.target.value })} className="vv-input font-mono" placeholder="/p/CODIGO  o  https://…" />
          </label>
          <LinkHint url={form.link_url} onUse={(link_url) => set({ link_url })} />
        </div>
      </div>
      <div>
        <label className="flex min-h-[44px] items-center gap-3 font-bold">
          <input type="checkbox" checked={form.show_text} onChange={(e) => set({ show_text: e.target.checked })} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
          Mostrar texto sobre el banner
        </label>
        {!form.show_text && <p className="text-xs text-muted">No se ven el título, el subtítulo ni la sombra. Escribe igual el título: lo usan los lectores de pantalla.</p>}
      </div>
    </>
  )
}

/** Medida para el diseñador. */
function SizeGuide() {
  return (
    <p className="text-xs text-muted">
      Medida recomendada: <span className="font-mono">{BANNER_SIZE.w} × {BANNER_SIZE.h} px</span> (16:9), con títulos, logos y productos dentro de la{' '}
      <strong>zona segura central de <span className="font-mono">{BANNER_SAFE.w} × {BANNER_SAFE.h} px</span></strong>. Con “Llenar el marco” los bordes se recortan
      según la pantalla: fuera de esa zona, solo fondo. Con los otros encuadres la imagen se muestra <strong>entera</strong> y se rellena lo que sobra.
    </p>
  )
}

const EDIT_FIELDS = ['title', 'subtitle', 'link_url', 'edge_style', 'show_text']
const toForm = (b) => ({ title: b.title ?? '', subtitle: b.subtitle ?? '', link_url: b.link_url ?? '', edge_style: edgeStyleOf(b), show_text: showsText(b) })

/** Edita un banner ya subido, sin tocar su imagen. Manda solo lo que cambió. */
function EditBannerForm({ banner, label, onSave, onClose }) {
  const [form, setForm] = useState(() => toForm(banner))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  async function submit(e) {
    e.preventDefault()
    setError(null)
    const before = toForm(banner)
    const patch = Object.fromEntries(EDIT_FIELDS.filter((k) => form[k] !== before[k]).map((k) => [k, form[k]]))
    if (!Object.keys(patch).length) return onClose()
    setBusy(true)
    try {
      if ('link_url' in patch) normalizeLink(patch.link_url)
      await onSave(patch)
      onClose()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} aria-label={label} className="mt-3 space-y-3 pt-3" style={{ borderTop: 'var(--border-hard)' }}>
      <BannerFields form={form} set={set} />
      <SizeGuide />
      <BannerPreviews banner={{ ...form, image_url: banner.image_url }} />
      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="vv-btn vv-btn-primary">{busy ? 'Guardando…' : 'Guardar cambios'}</button>
        <button type="button" disabled={busy} onClick={onClose} className="vv-btn vv-btn-ghost">Cancelar</button>
      </div>
    </form>
  )
}

function NewBannerForm({ api, nextOrder, onCreated }) {
  const [form, setForm] = useState(EMPTY)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => () => preview && URL.revokeObjectURL?.(preview), [preview])

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  async function submit(e) {
    e.preventDefault()
    setError(null)
    if (!file) return setError('Elige una imagen para el banner.')
    try {
      normalizeLink(form.link_url)
    } catch (err) {
      return setError(err.message)
    }
    setBusy(true)
    try {
      const created = await api.createBanner({ ...form, sort_order: nextOrder }, file)
      onCreated(created)
      setForm(EMPTY)
      setFile(null)
      setPreview(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="vv-box space-y-3 p-4" aria-label="Nuevo banner">
      <h2 className="font-title text-lg font-bold">Nuevo banner</h2>
      <label className="vv-btn vv-btn-primary cursor-pointer">
        {file ? 'Cambiar imagen' : 'Elegir imagen'}
        <input
          data-testid="banner-file"
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null
            setFile(f)
            setPreview(f ? URL.createObjectURL?.(f) ?? null : null)
          }}
        />
      </label>
      <SizeGuide />
      <BannerFields form={form} set={set} />
      {preview && <BannerPreviews banner={{ ...form, image_url: preview }} />}
      <label className="flex min-h-[44px] items-center gap-3 font-bold">
        <input type="checkbox" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
        Mostrar en la tienda
      </label>
      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      <button type="submit" disabled={busy} className="vv-btn vv-btn-primary">{busy ? 'Subiendo…' : 'Subir banner'}</button>
    </form>
  )
}

export default function BannersAdmin() {
  const api = useAdminApi()
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    api.listBanners().then(setList, (e) => setError(e.message))
  }, [api])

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

  const move = (i, d) => run(async () => {
    const next = withSortOrder(moveItem(list, i, d))
    await api.reorderBanners(changedOrder(list, next))
    setList(next)
  })

  const setEdge = (b, edge_style) => run(async () => {
    const updated = await api.updateBanner(b.id, { edge_style })
    setList((l) => l.map((x) => (x.id === b.id ? updated : x)))
  })

  const toggle = (b) => run(async () => {
    const updated = await api.updateBanner(b.id, { is_active: !b.is_active })
    setList((l) => l.map((x) => (x.id === b.id ? updated : x)))
  })

  const saveEdit = async (b, patch) => {
    const updated = await api.updateBanner(b.id, patch)
    setList((l) => l.map((x) => (x.id === b.id ? { ...x, ...updated } : x)))
  }

  const remove = (b) => {
    if (!window.confirm(`¿Eliminar el banner "${b.title || 'sin título'}"? No se puede deshacer.`)) return
    run(async () => {
      await api.deleteBanner(b)
      setList((l) => l.filter((x) => x.id !== b.id))
    })
  }

  if (!list && error) return <p role="alert" className="p-6 font-bold">No se pudieron cargar los banners: {error}</p>
  if (!list) return <LoadingFace label="Cargando banners" />

  const nextOrder = list.reduce((m, b) => Math.max(m, (b.sort_order ?? 0) + 1), 0)
  const active = list.filter((b) => b.is_active).length

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">BANNERS</h1>
        <p className="text-sm text-muted">Se muestran arriba del catálogo, en este orden. Activos: <span className="font-mono">{active}</span></p>
      </div>

      <NewBannerForm api={api} nextOrder={nextOrder} onCreated={(b) => setList((l) => [...l, b])} />

      {error && <p role="alert" className="font-bold">{error}</p>}

      {list.length === 0 ? (
        <div className="vv-box p-6 text-center">
          <p className="font-display text-3xl" aria-hidden="true">^ ^</p>
          <p className="mt-2 text-muted">Aún no hay banners. Sin banners activos la portada no muestra el espacio.</p>
        </div>
      ) : (
        <ol className="space-y-3" aria-label="Banners (en orden)">
          {list.map((b, i) => (
            <li key={b.id} className="vv-box p-3" data-testid={`banner-row-${i}`}>
              <div className="flex flex-wrap items-start gap-3">
                <div className={`w-full shrink-0 sm:w-72 ${b.is_active ? '' : 'opacity-50 grayscale'}`}>
                  <BannerPreview banner={b} alt="" className="aspect-[957/568]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-muted">#{i + 1} · {b.is_active ? 'Activo' : 'Inactivo'}{!showsText(b) && ' · Texto oculto'}</p>
                  <p className="font-title font-semibold leading-snug">{b.title || 'Sin título'}</p>
                  {b.subtitle && <p className="text-sm text-muted">{b.subtitle}</p>}
                  {b.link_url && <p className="truncate font-mono text-xs">{b.link_url}</p>}
                </div>
              </div>
              {editing === b.id ? (
                <EditBannerForm banner={b} label={`Editar banner ${i + 1}`} onSave={(patch) => saveEdit(b, patch)} onClose={() => setEditing(null)} />
              ) : (
                <div className="mt-3">
                  <EdgeStylePicker
                    value={edgeStyleOf(b)}
                    disabled={busy}
                    onChange={(edge) => edge !== edgeStyleOf(b) && setEdge(b, edge)}
                    label={`Encuadre del banner ${i + 1}`}
                  />
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Mover banner ${i + 1} antes`} className={small}>↑</button>
                <button type="button" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Mover banner ${i + 1} después`} className={small}>↓</button>
                {editing !== b.id && <button type="button" disabled={busy} onClick={() => setEditing(b.id)} aria-label={`Editar banner ${i + 1}`} className={small}>Editar</button>}
                <button type="button" disabled={busy} onClick={() => toggle(b)} className={small}>{b.is_active ? 'Desactivar' : 'Activar'}</button>
                <button type="button" disabled={busy} onClick={() => remove(b)} className="ml-auto min-h-[44px] px-2 text-sm font-bold underline">Eliminar</button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </main>
  )
}
