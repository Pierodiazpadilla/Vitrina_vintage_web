// Listado del panel: búsqueda (incluye borradores y ocultos), vendido, stock, destacar, editar y fotos.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { searchProducts } from '../../shared/search.js'
import { STATUSES, useAdminApi } from './adminApi.js'
import { appendUnique, removedImages } from '../../shared/imageList.js'
import PhotoEditor from './PhotoEditor.jsx'
import { formFromOcr } from './NewProduct.jsx'
import { ocrOfUploaded, uploadExtra } from './photoActions.js'
import { useLocale } from '../../lib/locale.jsx'
import ProductForm from './ProductForm.jsx'
import { Sticker } from '../catalog/Badges.jsx'
import { courtesyForm } from '../../shared/courtesies.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { cleanProductCode, isProductCode } from '../../shared/productCode.js'
import { money } from '../catalog/productActions.js'

const STATUS = { draft: 'Borrador', published: 'Publicado', sold: 'Vendido', hidden: 'Oculto' }

function Row({ row, api, onUpdated, onDeleted, onCreated }) {
  const { t } = useLocale()
  const [editing, setEditing] = useState(null)
  const [notice, setNotice] = useState(null)
  const [restock, setRestock] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const run = async (fn) => {
    setBusy(true)
    setError(null)
    try {
      const updated = await fn()
      if (updated) onUpdated(updated)
      if (updated?.courtesy_error) setNotice(updated.courtesy_error)
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const [uploading, setUploading] = useState(null)
  const [photoError, setPhotoError] = useState(null)
  const [adding, setAdding] = useState(false)
  // Fotos subidas en esta edición: si no terminan guardadas, se borran de Storage.
  const sessionUploads = useRef([])

  /** Agregar fotos: estado visible mientras sube y error junto al botón (nunca falla en silencio). */
  async function addPhotos(files) {
    const list = Array.from(files ?? [])
    setPhotoError(null)
    setNotice(null)
    setUploading(list.length > 1 ? `Preparando ${list.length} fotos…` : 'Preparando foto…')
    setAdding(true)
    setBusy(true)
    try {
      const { images, md5s } = await uploadExtra(api, row.code, list, (i, n) => setUploading(`Subiendo foto ${i + 1} de ${n}…`))
      sessionUploads.current = [...sessionUploads.current, ...images]
      setEditing((e) => ({
        ...e,
        images: appendUnique(e.images ?? [], images),
        file_hashes: [...new Set([...(e.file_hashes ?? []), ...md5s])],
      }))
      setNotice(images.length > 1 ? `${images.length} fotos agregadas. Guarda los cambios para publicarlas.` : 'Foto agregada. Guarda los cambios para publicarla.')
    } catch (e) {
      console.error('Agregar fotos falló:', e)
      setPhotoError(e?.message || 'No se pudo subir la foto. Inténtalo de nuevo.')
    } finally {
      setUploading(null)
      setAdding(false)
      setBusy(false)
    }
  }

  /** "Separar": la foto pasa a un borrador nuevo (con OCR) y sale de este producto; no se borra de Storage. */
  async function splitPhoto(i) {
    const image = editing.images[i]
    if (!image || !window.confirm(t('admin.split.confirm', { n: i + 1 }))) return
    setNotice(null)
    setUploading(t('admin.split.reading'))
    await run(async () => {
      const prefix = String(image.path).split('/').pop()
      const form = formFromOcr(await ocrOfUploaded(image), [prefix])
      let result
      try {
        result = await api.splitImage(row, image, form)
      } catch (e) {
        throw new Error(t('admin.split.error', { message: e.message }))
      }
      const { original, created } = result
      setEditing((e) => ({
        ...e,
        images: (e.images ?? []).filter((x) => x.path !== image.path),
        file_hashes: original.file_hashes ?? e.file_hashes,
      }))
      onCreated?.(created)
      setNotice(t('admin.split.done', { code: created.code }))
      return original
    })
    setUploading(null)
  }

  /** Cerrar sin guardar: las fotos subidas en esta edición no quedan huérfanas en Storage. */
  async function closeEditor() {
    const orphans = removedImages(sessionUploads.current, row.images ?? [])
    sessionUploads.current = []
    setPhotoError(null)
    setEditing(null)
    if (orphans.length) await run(() => api.removeImageFiles(orphans))
  }

  async function save() {
    setNotice(null)
    // con el producto ya publicado, su enlace /p/código puede estar compartido
    const code = cleanProductCode(editing.code)
    if (row.status !== 'draft' && editing.code !== row.code && isProductCode(code)
      && !window.confirm(t('admin.code.confirmChange', { from: row.code, to: code }))) return
    if (!(await run(() => api.saveProduct(row.id, editing, row)))) return
    const orphans = removedImages(sessionUploads.current, editing.images ?? [])
    sessionUploads.current = []
    setEditing(null)
    if (orphans.length) await run(() => api.removeImageFiles(orphans))
  }

  const stock = Number(row.stock ?? 1)
  const sold = row.status === 'sold'
  // Vendido o sin stock: solo "Reponer" (sin campo vacío ni "Marcar vendido").
  const outOfStock = sold || stock <= 0

  return (
    <li className="vv-box p-3" data-testid={`row-${row.code}`}>
      <div className="flex flex-wrap items-start gap-3">
        {row.images?.[0] ? (
          <img src={row.images[0].thumb} alt="" className="h-16 w-16 shrink-0 rounded-[3px] bg-card object-cover" />
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center bg-[var(--color-navy-tint)] font-display text-sm">^ ^</span>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs text-muted">
            {row.code} · {STATUS[row.status] ?? row.status}
            {row.featured_rank != null && ` · destacado #${row.featured_rank}`}
            {row.courtesy?.enabled && <Sticker className="ml-2">{t('admin.courtesies.badge')}</Sticker>}
          </p>
          <p className="font-title font-semibold leading-snug">{row.title}</p>
          <p className="font-mono text-sm">
            {row.price != null ? money(row.price) : 'Sin precio'}
            {Number(row.discount_percent) > 0 && ` (-${row.discount_percent}%)`} · stock {stock}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {!outOfStock && stock === 1 && (
          <button type="button" disabled={busy} onClick={() => run(() => api.markSold(row.id))} className="vv-btn vv-btn-ghost min-h-[40px] text-sm">Marcar como vendido</button>
        )}
        {!outOfStock && stock > 1 && (
          <button type="button" disabled={busy} onClick={() => run(() => api.decrementStock(row.id, stock))} className="vv-btn vv-btn-ghost min-h-[40px] text-sm">−1 vendido</button>
        )}
        {outOfStock && (
          <button type="button" disabled={busy} onClick={() => run(() => api.restock(row))} className="vv-btn vv-btn-primary min-h-[44px] text-sm">Reponer</button>
        )}
        {!outOfStock && stock > 1 && (
          <span className="flex items-center gap-1">
            <input aria-label={`Reponer stock de ${row.code}`} type="number" min="1" value={restock} onChange={(e) => setRestock(e.target.value)} className="vv-input min-h-[40px] w-20 font-mono text-sm" />
            <button type="button" disabled={busy || !restock} onClick={async () => { if (await run(() => api.restock(row, restock))) setRestock('') }} className="vv-btn vv-btn-ghost min-h-[40px] text-sm">Reponer</button>
          </span>
        )}
        {row.featured_rank == null ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const pos = window.prompt('¿En qué posición del inicio? (1 = primero)', '1')
              if (pos != null && pos !== '') run(() => api.setFeatured(row.id, Number(pos)))
            }}
            className="vv-btn vv-btn-ghost min-h-[40px] text-sm"
          >
            Destacar
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => run(() => api.setFeatured(row.id, null))} className="vv-btn vv-btn-ghost min-h-[40px] text-sm">Quitar destacado</button>
        )}
        {row.status === 'published' || sold ? (
          <button type="button" disabled={busy} onClick={() => run(() => api.hide(row.id))} className="vv-btn vv-btn-ghost min-h-[40px] text-sm">Ocultar</button>
        ) : (
          <button type="button" disabled={busy} onClick={() => run(() => api.publish(row.id, row))} className="vv-btn vv-btn-ghost min-h-[40px] text-sm">Publicar</button>
        )}
        <button type="button" disabled={busy} onClick={() => (editing ? closeEditor() : setEditing({ ...row, price: row.price ?? '', year: row.year ?? '', weight: row.weight ?? '' }))} className="vv-btn vv-btn-ghost min-h-[40px] text-sm" aria-expanded={!!editing}>
          {editing ? 'Cerrar' : 'Editar'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (!window.confirm(`¿Eliminar ${row.code} y sus fotos? No se puede deshacer.`)) return
            if (await run(() => api.deleteProduct(row))) onDeleted(row.id)
          }}
          className="ml-auto min-h-[40px] px-2 text-sm font-bold underline"
        >
          Eliminar
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-bold">{error}</p>}
      {notice && <p role="status" className="mt-2 text-sm font-bold">{notice}</p>}

      {editing && (
        <div className="mt-4 space-y-4 pt-4" style={{ borderTop: 'var(--border-hard)' }}>
          <PhotoEditor
            items={editing.images ?? []}
            srcOf={(img) => img.thumb ?? img.full}
            keyOf={(img) => img.path}
            onChange={(images) => setEditing((e) => ({ ...e, images }))}
            onAdd={addPhotos}
            onSplit={splitPhoto}
            busy={busy}
            uploading={adding}
            error={photoError}
            note={uploading ?? 'La primera foto es la portada. Las fotos quitadas se borran al guardar.'}
          />
          <label className="block max-w-xs">
            <span className="mb-1 block text-sm font-bold">Estado</span>
            <select
              aria-label={`Estado de ${row.code}`}
              value={editing.status ?? row.status}
              onChange={(e) => setEditing({ ...editing, status: e.target.value })}
              className="vv-input min-h-[44px]"
            >
              {STATUSES.map((k) => <option key={k} value={k}>{STATUS[k]}</option>)}
            </select>
          </label>
          <ProductForm value={editing} onChange={setEditing} savedCode={row.code} onCodeChange={(code) => setEditing((e) => ({ ...e, code }))} />
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="vv-btn vv-btn-primary"
          >
            Guardar cambios
          </button>
        </div>
      )}
    </li>
  )
}

export default function ProductsAdmin() {
  const api = useAdminApi()
  const { t } = useLocale()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    api.listAll().then(setRows, (e) => setError(e.message))
  }, [api])

  const shown = useMemo(() => {
    const base = searchProducts(rows ?? [], q)
    return status ? base.filter((r) => r.status === status) : base
  }, [rows, q, status])

  if (error) return <p role="alert" className="p-6 font-bold">No se pudieron cargar los productos: {error}</p>
  if (!rows) return <LoadingFace label="Cargando productos" />

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[220px] flex-1">
          <span className="mb-1 block text-sm font-bold">Buscar</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código, título, editorial…" className="vv-input" />
        </label>
        <label>
          <span className="mb-1 block text-sm font-bold">Estado</span>
          <select aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)} className="vv-input w-auto">
            <option value="">Todos</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <p className="font-mono text-sm text-muted">{shown.length} de {rows.length}</p>
        <Link to="/admin/catalogo/nuevo" className="vv-btn vv-btn-primary">{t('admin.nav.newProduct')}</Link>
      </div>
      <ul className="space-y-3">
        {shown.map((row) => (
          <Row
            key={row.id}
            row={row}
            api={api}
            onUpdated={(u) => setRows((list) => list.map((r) => (r.id === u.id ? { courtesy: r.courtesy, ...u } : r)))}
            onDeleted={(id) => setRows((list) => list.filter((r) => r.id !== id))}
            onCreated={(c) => setRows((list) => [{ courtesy: courtesyForm(null), ...c }, ...list])}
          />
        ))}
      </ul>
    </main>
  )
}
