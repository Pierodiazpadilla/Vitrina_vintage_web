// Banners de la portada: subir, activar/desactivar, reordenar y eliminar.
import { useEffect, useState } from 'react'
import { changedOrder, normalizeLink, withSortOrder } from '../../shared/banners.js'
import { moveItem } from '../../shared/imageList.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useAdminApi } from './adminApi.js'

const EMPTY = { title: '', subtitle: '', link_url: '', is_active: true }
const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'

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
      <p className="text-xs text-muted">Formato horizontal 16:9 (recomendado 1280 × 720 px). Va en la portada junto a la consola de preventas; deja el texto lejos de los bordes.</p>
      {preview && <img src={preview} alt="Vista previa del banner" className="aspect-video w-full rounded-brand bg-card object-cover" style={{ border: 'var(--border-hard)' }} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Título (opcional)</span>
          <input value={form.title} onChange={(e) => set({ title: e.target.value })} className="vv-input" placeholder="Preventa Mundial 2026" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Subtítulo (opcional)</span>
          <input value={form.subtitle} onChange={(e) => set({ subtitle: e.target.value })} className="vv-input" placeholder="Reserva el tuyo con 50 %" />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-sm font-bold">Enlace (opcional)</span>
          <input value={form.link_url} onChange={(e) => set({ link_url: e.target.value })} className="vv-input font-mono" placeholder="/?cat=mundiales  o  https://…" />
        </label>
      </div>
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

  const toggle = (b) => run(async () => {
    const updated = await api.updateBanner(b.id, { is_active: !b.is_active })
    setList((l) => l.map((x) => (x.id === b.id ? updated : x)))
  })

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
                <img src={b.image_url} alt="" className={`aspect-video w-40 shrink-0 rounded-[3px] bg-card object-cover ${b.is_active ? '' : 'opacity-50 grayscale'}`} />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-muted">#{i + 1} · {b.is_active ? 'Activo' : 'Inactivo'}</p>
                  <p className="font-title font-semibold leading-snug">{b.title || 'Sin título'}</p>
                  {b.subtitle && <p className="text-sm text-muted">{b.subtitle}</p>}
                  {b.link_url && <p className="truncate font-mono text-xs">{b.link_url}</p>}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Mover banner ${i + 1} antes`} className={small}>↑</button>
                <button type="button" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Mover banner ${i + 1} después`} className={small}>↓</button>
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
