// Revisión rápida de borradores: foto + formulario prellenado, "Aprobar y siguiente" y atajos.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { validateForPublish } from '../../shared/validation.js'
import { folderOf, useAdminApi } from './adminApi.js'
import ProductForm from './ProductForm.jsx'
import PhotoEditor from './PhotoEditor.jsx'
import { formFromOcr } from './NewProduct.jsx'
import { ocrOfUploaded, sameImages, uploadExtra } from './photoActions.js'
import { appendUnique, removedImages } from '../../shared/imageList.js'
import { useLocale } from '../../lib/locale.jsx'
import { useReviewShortcuts } from './useReviewShortcuts.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { IconArrow } from '../layout/icons.jsx'
import { useTaxonomy } from './taxonomy.jsx'
import { courtesyForm } from '../../shared/courtesies.js'
import { categoryOptions, taxonName } from '../../shared/taxonomy.js'

const toForm = (row) => ({
  ...row,
  price: row.price ?? '',
  year: row.year ?? '',
  weight: row.weight ?? '',
  variants: row.variants ?? [],
  tags: row.tags ?? [],
  images: row.images ?? [],
  complementary_product_ids: row.complementary_product_ids ?? [],
  filter_ids: row.filter_ids ?? [],
  product_type: row.product_type ?? 'album',
  is_most_requested: !!row.is_most_requested,
  is_in_promo: !!row.is_in_promo,
})

/** "Falta el precio", "Falta la categoría" → "el precio, la categoría" */
const shortMissing = (errors) => errors.map((e) => e.replace(/^Falta /, '').replace(/^Indica la licencia.*$/, 'la licencia')).join(', ')

export default function ReviewQueue() {
  const api = useAdminApi()
  const { t } = useLocale()
  const taxonomy = useTaxonomy()
  const [drafts, setDrafts] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [filters, setFilters] = useState({ category: '', folder: '', warn: 'all' })
  const [index, setIndex] = useState(0)
  const [form, setForm] = useState(null)
  const [photo, setPhoto] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [notice, setNotice] = useState(null)
  const [warning, setWarning] = useState(null) // sigue a la vista al pasar al siguiente borrador
  // Fotos subidas en este borrador que todavía no están guardadas en la base: si se sale sin
  // guardarlas (ocultar, filtro, salir del panel), se borran de Storage para no dejar huérfanas.
  const sessionUploads = useRef([])

  useEffect(() => {
    api.listDrafts().then(setDrafts, (e) => setLoadError(e.message))
  }, [api])

  // El contador de la subpestaña baja al aprobar u ocultar, sin volver a preguntar a la base.
  const { setDraftCount } = useOutletContext()
  useEffect(() => {
    if (drafts) setDraftCount(drafts.length)
  }, [drafts, setDraftCount])

  const folders = useMemo(() => [...new Set((drafts ?? []).map(folderOf))].sort(), [drafts])
  const queue = useMemo(() => (drafts ?? []).filter((r) => {
    if (filters.category && r.category !== filters.category) return false
    if (filters.folder && folderOf(r) !== filters.folder) return false
    const warned = (r.ocr_warnings ?? []).length > 0
    if (filters.warn === 'with' && !warned) return false
    if (filters.warn === 'without' && warned) return false
    return true
  }), [drafts, filters])

  const safeIndex = Math.min(index, Math.max(0, queue.length - 1))
  const current = queue[safeIndex]
  const next = queue[safeIndex + 1]

  const dropUnsavedUploads = useCallback((kept = []) => {
    const orphans = removedImages(sessionUploads.current, kept)
    sessionUploads.current = []
    if (orphans.length) {
      api.removeImageFiles(orphans).catch((e) => console.warn('No se pudieron borrar fotos sin guardar:', e.message))
    }
  }, [api])

  // Solo al cambiar de borrador (no cuando se actualiza la fila del mismo, p. ej. tras "Separar").
  const currentId = current?.id
  useEffect(() => {
    setForm(current ? toForm(current) : null)
    setPhoto(0)
    setMessage(null)
    setNotice(null)
    return () => dropUnsavedUploads(current?.images)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId])

  // Precarga la foto del siguiente para que el cambio sea instantáneo.
  useEffect(() => {
    const src = next?.images?.[0]?.full
    if (src && typeof Image !== 'undefined') new Image().src = src
  }, [next])

  const errors = form ? validateForPublish(form) : []
  const images = form?.images ?? []

  const removeCurrent = useCallback((id) => setDrafts((list) => list.filter((r) => r.id !== id)), [])
  const replaceRow = useCallback((row) => setDrafts((list) => list.map((r) => (r.id === row.id ? { ...r, ...row } : r))), [])

  const approve = useCallback(async () => {
    if (!form || busy) return
    if (validateForPublish(form).length) {
      setMessage('Completa lo que falta para publicar.')
      return
    }
    setBusy(true)
    try {
      // publish borra de Storage las fotos que se quitaron respecto de la fila guardada
      const saved = await api.publish(form.id, form, current)
      dropUnsavedUploads(form.images)
      removeCurrent(form.id)
      setWarning(saved?.courtesy_error ? `${form.code}: ${saved.courtesy_error}` : null)
    } catch (e) {
      setMessage(e.message)
    } finally {
      setBusy(false)
    }
  }, [api, form, busy, current, removeCurrent, dropUnsavedUploads])

  /** Al saltar o volver, los cambios de fotos del borrador se guardan (el resto del formulario no). */
  const savePhotos = useCallback(async () => {
    if (!form || !current) return true
    const unchanged = sameImages(form.images, current.images ?? [])
      && (form.file_hashes ?? []).join() === (current.file_hashes ?? []).join()
    if (unchanged) return true
    setBusy(true)
    setNotice(t('admin.photos.saving'))
    try {
      // saveProduct borra de Storage las fotos quitadas después de guardar bien
      const saved = await api.saveProduct(form.id, { images: form.images, file_hashes: form.file_hashes ?? [] }, current)
      dropUnsavedUploads(form.images)
      replaceRow({ ...saved, images: saved?.images ?? form.images, file_hashes: saved?.file_hashes ?? form.file_hashes })
      setNotice(null)
      return true
    } catch (e) {
      setNotice(null)
      setMessage(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }, [api, form, current, t, dropUnsavedUploads, replaceRow])

  async function addPhotos(fileList) {
    if (!form) return
    setBusy(true)
    setMessage(null)
    try {
      const { images: added, md5s } = await uploadExtra(api, current.code, fileList, (i, n) => setNotice(t('admin.photos.uploading', { i: i + 1, n })))
      sessionUploads.current = [...sessionUploads.current, ...added]
      setForm((f) => ({
        ...f,
        images: appendUnique(f.images ?? [], added),
        file_hashes: [...new Set([...(f.file_hashes ?? []), ...md5s])],
      }))
    } catch (e) {
      setMessage(e.message)
    } finally {
      setNotice(null)
      setBusy(false)
    }
  }

  /** "Separar": la foto pasa a un borrador nuevo (con OCR) que se suma al final de la cola. */
  async function splitPhoto(i) {
    const image = form?.images?.[i]
    if (!image || !window.confirm(t('admin.split.confirm', { n: i + 1 }))) return
    setBusy(true)
    setMessage(null)
    setNotice(t('admin.split.reading'))
    try {
      const prefix = String(image.path).split('/').pop()
      const ocrForm = formFromOcr(await ocrOfUploaded(image), [prefix])
      const { original, created } = await api.splitImage(current, image, ocrForm)
      setDrafts((list) => [...list.map((r) => (r.id === original.id ? { ...r, ...original } : r)), { courtesy: courtesyForm(null), ...created }])
      setForm((f) => ({
        ...f,
        images: (f.images ?? []).filter((x) => x.path !== image.path),
        file_hashes: original.file_hashes ?? f.file_hashes,
      }))
      setPhoto(0)
      setNotice(t('admin.split.done', { code: created.code }))
    } catch (e) {
      setNotice(null)
      setMessage(t('admin.split.error', { message: e.message }))
    } finally {
      setBusy(false)
    }
  }

  const hide = useCallback(async () => {
    if (!form || busy) return
    setBusy(true)
    try {
      await api.hide(form.id)
      removeCurrent(form.id)
    } catch (e) {
      setMessage(e.message)
    } finally {
      setBusy(false)
    }
  }, [api, form, busy, removeCurrent])

  const skip = useCallback(async () => {
    if (busy || !(await savePhotos())) return
    setIndex((i) => Math.min(i + 1, Math.max(0, queue.length - 1)))
  }, [busy, savePhotos, queue.length])
  const prev = useCallback(async () => {
    if (busy || !(await savePhotos())) return
    setIndex((i) => Math.max(0, i - 1))
  }, [busy, savePhotos])

  useReviewShortcuts({
    onApprove: approve,
    onSkip: skip,
    onPrev: prev,
    onHide: hide,
    onPhoto: (n) => n < images.length && setPhoto(n),
  }, { enabled: !!form })

  if (loadError) return <p role="alert" className="p-6 font-bold">No se pudieron cargar los borradores: {loadError}</p>
  if (!drafts) return <LoadingFace label="Cargando borradores" />

  const filterBar = (
    <div className="flex flex-wrap items-end gap-2">
      {warning && <p role="alert" className="w-full font-bold">{warning}</p>}
      <label className="text-sm">
        <span className="mb-1 block font-bold">Carpeta</span>
        <select aria-label="Carpeta" value={filters.folder} onChange={(e) => { setFilters({ ...filters, folder: e.target.value }); setIndex(0) }} className="vv-input w-auto text-sm">
          <option value="">Todas</option>
          {folders.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-bold">Categoría</span>
        <select aria-label="Categoría" value={filters.category} onChange={(e) => { setFilters({ ...filters, category: e.target.value }); setIndex(0) }} className="vv-input w-auto text-sm">
          <option value="">Todas</option>
          {categoryOptions(taxonomy.categories).map((c) => <option key={c.id} value={c.slug}>{taxonName(c)}</option>)}
        </select>
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-bold">Avisos</span>
        <select aria-label="Avisos" value={filters.warn} onChange={(e) => { setFilters({ ...filters, warn: e.target.value }); setIndex(0) }} className="vv-input w-auto text-sm">
          <option value="all">Todos</option>
          <option value="with">Solo con avisos</option>
          <option value="without">Solo sin avisos</option>
        </select>
      </label>
      <p className="ml-auto font-mono text-sm" data-testid="counter">{queue.length ? `${safeIndex + 1} / ${queue.length}` : '0 / 0'}</p>
    </div>
  )

  if (!current || !form) {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {filterBar}
        <div className="vv-box mx-auto max-w-md p-8 text-center">
          <p className="font-display text-4xl" aria-hidden="true">^ ^</p>
          <h1 className="mt-3 font-title text-xl font-bold">No hay borradores por revisar</h1>
          <p className="mt-1 text-muted">Importa más fotos o sube un producto nuevo.</p>
          <Link to="/admin/catalogo/nuevo" className="vv-btn vv-btn-primary mt-4">Nuevo producto</Link>
        </div>
      </main>
    )
  }

  const img = images[Math.min(photo, Math.max(0, images.length - 1))]

  return (
    <main className="mx-auto max-w-7xl space-y-4 px-4 pb-28 pt-4 lg:pb-8">
      {filterBar}
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Fotos" className="space-y-3">
          <div className="vv-box relative overflow-hidden">
            {img ? (
              <a href={img.full} target="_blank" rel="noopener noreferrer" title="Abrir en grande">
                <img src={img.full} alt={`Foto ${photo + 1} de ${images.length}`} className="max-h-[58vh] w-full bg-card object-contain" />
              </a>
            ) : (
              <p className="p-10 text-center text-muted">Sin fotos</p>
            )}
            {images.length > 1 && (
              <span className="absolute bottom-2 right-2 rounded-[3px] bg-navy px-2 py-1 font-mono text-xs text-card">{photo + 1}/{images.length}</span>
            )}
          </div>
          <PhotoEditor
            compact
            items={images}
            srcOf={(im) => im.thumb ?? im.full}
            keyOf={(im) => im.path}
            selected={Math.min(photo, Math.max(0, images.length - 1))}
            onSelect={setPhoto}
            onChange={(list) => {
              setForm((f) => ({ ...f, images: list }))
              setPhoto(0)
            }}
            onAdd={addPhotos}
            onSplit={splitPhoto}
            busy={busy}
            note={notice ?? t('admin.photos.note')}
          />
          <p className="text-xs text-muted">{(form.source_files ?? []).join(' · ')}</p>
          {form.raw_ocr_text && (
            <details className="vv-box p-3">
              <summary className="cursor-pointer text-sm font-bold">Texto leído por OCR</summary>
              <pre className="mt-2 whitespace-pre-wrap font-mono text-xs" data-testid="raw-ocr">{form.raw_ocr_text}</pre>
            </details>
          )}
          <p className="hidden text-xs text-muted lg:block">
            Atajos: Enter o Ctrl+Enter aprueba · S o → salta · ← vuelve · H oculta · 1–9 cambia de foto
          </p>
        </section>

        <section aria-label="Datos del producto">
          <ProductForm compact value={form} onChange={setForm} savedCode={current?.code} onCodeChange={(code) => setForm((f) => ({ ...f, code }))} errors={message ? errors : []} />
          {message && !errors.length && <p role="alert" className="mt-3 font-bold">{message}</p>}
          {/* Acciones siempre a mano: fija abajo en móvil, pegada al pie de la columna en escritorio */}
          <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t-4 border-navy bg-surface p-3 lg:sticky lg:inset-x-auto lg:mt-3 lg:px-0" data-testid="review-actions">
            <button type="button" onClick={prev} disabled={safeIndex === 0} className="vv-btn vv-btn-ghost px-3" aria-label="Anterior">
              <IconArrow dir="left" width="16" height="16" />
            </button>
            <button type="button" onClick={skip} className="vv-btn vv-btn-ghost">Saltar</button>
            <button type="button" onClick={hide} disabled={busy} className="vv-btn vv-btn-ghost">Ocultar</button>
            <button
              type="button"
              onClick={approve}
              disabled={busy}
              aria-disabled={errors.length > 0}
              className="vv-btn vv-btn-primary flex-1"
            >
              {errors.length ? `Falta: ${shortMissing(errors)}` : busy ? 'Publicando…' : 'Aprobar y siguiente'}
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}
