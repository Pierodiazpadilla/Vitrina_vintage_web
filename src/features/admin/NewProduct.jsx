// Alta de producto desde el celular o la PC: fotos → OCR en el navegador → formulario prellenado.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { parseBanner } from '../../shared/parseBanner.js'
import { licenseFromText } from '../../shared/catalogRules.js'
import { mergeParsed, needsMoreOcr } from '../../shared/ocrMerge.js'
import { validateForPublish } from '../../shared/validation.js'
import { useAdminApi, ValidationError } from './adminApi.js'
import { md5OfFile } from './browserImages.js'
import * as browserOcr from './browserOcr.js'
import ProductForm, { CodeField } from './ProductForm.jsx'
import PhotoEditor from './PhotoEditor.jsx'
import { licenseFromBool } from '../../shared/license.js'
import { cleanProductCode, isProductCode } from '../../shared/productCode.js'
import { useLocale } from '../../lib/locale.jsx'
import { isBadVideoUrl } from '../../shared/video.js'
import { courtesyForm } from '../../shared/courtesies.js'

// El código ya no sale del banner: estos avisos del OCR no aplican a un producto nuevo.
const CODE_WARNINGS = new Set(['code_missing', 'code_suspicious'])

const isImage = (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name)

export function formFromOcr(reads, md5s) {
  const parsed = mergeParsed(reads.map((r) => parseBanner(r.text, { confidence: r.confidence })))
  const raw = reads.map((r) => r.text).join('\n\n')
  return {
    banner_code: parsed.code ?? null, // solo para avisar si ya existe un producto con ese código; no se guarda
    title: parsed.title ?? '',
    price: parsed.price ?? '',
    variants: parsed.variants ?? [],
    discount_percent: 0,
    category: '',
    subcategory_id: null,
    product_type: 'album',
    filter_ids: [],
    is_most_requested: false,
    is_in_promo: false,
    is_original: parsed.isOriginalHint ?? licenseFromText(raw),
    license_type: licenseFromBool(parsed.isOriginalHint ?? licenseFromText(raw)),
    era: null,
    condition: '', // se elige a mano; lo que lee el OCR ("Sellado", "Set a pegar"…) ya va en las etiquetas
    tags: parsed.tags ?? [],
    editorial: parsed.editorial ?? '',
    publisher_label: 'editorial',
    origin_country: null,
    year: parsed.year ?? '',
    weight: '',
    video_url: '',
    extras: parsed.extras ?? '',
    stock: 1,
    is_preorder: false,
    preorder_eta: '',
    custom_badges: [],
    show_auto_badge: true,
    auto_badge_variant: null,
    courtesy: courtesyForm(null),
    raw_ocr_text: raw,
    ocr_warnings: (parsed.warnings ?? []).filter((w) => !CODE_WARNINGS.has(w)),
    file_hashes: md5s,
    images: [],
  }
}

export default function NewProduct() {
  const api = useAdminApi()
  const { t } = useLocale()
  const [items, setItems] = useState([]) // { file, md5, url }
  const [progress, setProgress] = useState(null)
  const [form, setForm] = useState(null)
  const [duplicates, setDuplicates] = useState([])
  const [errors, setErrors] = useState([])
  const [busy, setBusy] = useState(null)
  const [message, setMessage] = useState(null)
  const [done, setDone] = useState(null)
  const [code, setCode] = useState(null) // el generado o el que escriba el dueño; null mientras llega o si falló
  const generated = useRef(null)
  const [codeError, setCodeError] = useState(null)

  const loadCode = useCallback(async () => {
    setCode(null)
    setCodeError(null)
    try {
      const fresh = await api.generateProductCode()
      generated.current = fresh
      setCode((c) => c ?? fresh) // si ya escribió uno mientras llegaba, se respeta
    } catch (e) {
      setCodeError(e.message)
    }
  }, [api])
  useEffect(() => { loadCode() }, [loadCode])
  // Vacío solo vale si no se pudo generar: entonces lo asigna la base al guardar
  const changeCode = (v) => setCode(v === '' && codeError ? null : v)

  // Vistas previas locales: se liberan al quitar la foto o al salir (no al reordenar).
  const previews = useRef(new Set())
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL?.(u)), [])
  const release = (list) => list.forEach((i) => {
    if (i.url) URL.revokeObjectURL?.(i.url)
    previews.current.delete(i.url)
  })

  async function toItems(files, skip = new Set()) {
    const loaded = []
    for (const file of files) {
      const md5 = await md5OfFile(file)
      if (skip.has(md5)) continue
      skip.add(md5)
      const url = URL.createObjectURL?.(file) ?? ''
      if (url) previews.current.add(url)
      loaded.push({ file, md5, url })
    }
    return loaded
  }

  /** Reordenar / portada / quitar antes de subir. La primera es la portada y la que se subió primero al OCR. */
  function changeItems(next) {
    release(items.filter((i) => !next.includes(i)))
    if (!next.length) return reset()
    setItems(next)
    setForm((f) => f && { ...f, file_hashes: next.map((i) => i.md5) })
  }

  /** Fotos extra con el formulario ya prellenado: no se vuelve a leer el OCR. */
  async function addMore(fileList) {
    const extra = await toItems([...fileList].filter(isImage), new Set(items.map((i) => i.md5)))
    if (!extra.length) return
    const next = [...items, ...extra]
    setItems(next)
    setForm((f) => f && { ...f, file_hashes: next.map((i) => i.md5) })
  }

  async function onFiles(fileList) {
    const files = [...fileList].filter(isImage)
    if (!files.length) return
    release(items)
    setMessage(null)
    setDone(null)
    setForm(null)
    setDuplicates([])
    setErrors([])
    const loaded = await toItems(files)
    setItems(loaded)
    const reads = []
    try {
      for (const [i, item] of loaded.entries()) {
        setProgress(`Leyendo el texto de la foto ${i + 1} de ${loaded.length}…`)
        reads.push(await browserOcr.read(item.file))
        if (!needsMoreOcr(mergeParsed(reads.map((r) => parseBanner(r.text, { confidence: r.confidence }))))) break
      }
    } catch (e) {
      setMessage(`No se pudo leer el texto (${e.message}). Completa los datos a mano.`)
    }
    setProgress(null)
    const next = formFromOcr(reads.length ? reads : [{ text: '', confidence: 0 }], loaded.map((i) => i.md5))
    setForm(next)
    try {
      setDuplicates(await api.findDuplicates({ code: next.banner_code, md5s: next.file_hashes }))
    } catch {
      setDuplicates([])
    }
  }

  async function save(status) {
    if (!form) return
    if (isBadVideoUrl(form.video_url)) {
      setErrors([])
      setMessage(t('admin.video.invalid'))
      return
    }
    if (code != null && !isProductCode(code)) {
      setErrors([])
      setMessage(t('admin.code.invalid'))
      return
    }
    if (status === 'published') {
      const errs = validateForPublish(form)
      setErrors(errs)
      if (errs.length) return
    }
    setBusy(status === 'published' ? 'Publicando…' : 'Guardando…')
    setMessage(null)
    try {
      const finalCode = code == null ? null : cleanProductCode(code)
      // Escrito a mano: se comprueba antes de subir fotos (la base igual lo asegura con UNIQUE)
      if (finalCode && finalCode !== generated.current) {
        const same = await api.findDuplicates({ code: finalCode })
        if (same.some((p) => p.code === finalCode)) throw new Error(t('admin.code.duplicate', { code: finalCode }))
      }
      // sin código (falló la red), las fotos van a una carpeta propia y la base asigna el código al insertar
      const folder = finalCode ?? `nuevo-${globalThis.crypto.randomUUID().slice(0, 8)}`
      const images = await api.uploadImages(folder, items, (i, n) => setBusy(`Subiendo foto ${i + 1} de ${n}…`))
      const row = await api.createProduct({ ...form, code: finalCode, images }, status)
      setDone({ code: row.code, status, warning: row.courtesy_error })
      loadCode() // el anterior ya se usó: deja listo el del siguiente producto
    } catch (e) {
      if (e instanceof ValidationError) setErrors(e.errors)
      else setMessage(e.message)
    } finally {
      setBusy(null)
    }
  }

  async function appendTo(row) {
    setBusy('Agregando fotos…')
    try {
      const images = await api.uploadImages(row.code, items)
      await api.appendImages(row, images, items.map((i) => i.md5))
      setDone({ code: row.code, status: 'appended' })
    } catch (e) {
      setMessage(e.message)
    } finally {
      setBusy(null)
    }
  }

  function reset() {
    release(items)
    setItems([])
    setForm(null)
    setDone(null)
    setDuplicates([])
    setErrors([])
  }

  if (done) {
    const text = { published: 'Publicado', draft: 'Guardado como borrador', appended: 'Fotos agregadas a' }[done.status]
    return (
      <main className="mx-auto max-w-md px-4 py-12 text-center">
        <p className="font-display text-4xl" aria-hidden="true">^ ^</p>
        <h1 className="mt-3 font-title text-2xl font-bold">{text} {done.code}</h1>
        {done.warning && <p role="alert" className="mt-3 font-bold">{done.warning}</p>}
        <div className="mt-6 flex flex-col gap-2">
          <button type="button" onClick={reset} className="vv-btn vv-btn-primary">Subir otro producto</button>
          <Link to="/admin/catalogo/productos" className="vv-btn vv-btn-ghost">Ver productos</Link>
        </div>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 pb-28 pt-6 lg:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-2xl">NUEVO PRODUCTO</h1>
        <Link to="/admin/catalogo/productos" className="vv-btn vv-btn-ghost text-sm">{t('admin.nav.backToProducts')}</Link>
      </div>

      <div className="flex flex-wrap gap-2">
        <label className="vv-btn vv-btn-primary cursor-pointer">
          Tomar foto
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onFiles(e.target.files)} />
        </label>
        <label className="vv-btn vv-btn-ghost cursor-pointer">
          Elegir fotos
          <input data-testid="file-input" type="file" accept="image/*" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
        </label>
      </div>
      <p className="text-sm text-muted">La primera foto es la portada. Leemos el banner (precio, título, editorial) y prellenamos los datos.</p>
      {codeError && <p role="alert" className="font-bold" data-testid="code-error">{t('admin.code.error', { message: codeError })}</p>}
      {!form && <div className="max-w-xs"><CodeField value={code} isNew onChange={changeCode} /></div>}

      {items.length > 0 && form && (
        <PhotoEditor
          items={items}
          srcOf={(i) => i.url}
          keyOf={(i) => i.md5}
          onChange={changeItems}
          onAdd={addMore}
          busy={!!busy}
          note="★ elige la portada. El texto ya se leyó de la primera foto; agregar o reordenar no cambia los datos."
        />
      )}

      {items.length > 0 && !form && (
        <ul className="flex flex-wrap gap-2" aria-label="Fotos elegidas">
          {items.map((i) => (
            <li key={i.md5}><img src={i.url} alt={i.file.name} className="h-20 w-20 rounded-brand bg-card object-cover" style={{ border: 'var(--border-hard)' }} /></li>
          ))}
        </ul>
      )}

      {progress && <p role="status" className="font-mono text-sm">{progress}</p>}
      {message && <p role="alert" className="font-bold">{message}</p>}

      {duplicates.length > 0 && (
        <div className="vv-box space-y-2 bg-[var(--color-accent-tint)] p-4" data-testid="duplicates">
          <p className="font-bold">Esto se parece a un producto que ya existe:</p>
          {duplicates.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
              <span><span className="font-mono">{d.code}</span> — {d.title} <span className="text-sm text-muted">({d.status})</span></span>
              <button type="button" disabled={!!busy} onClick={() => appendTo(d)} className="vv-btn vv-btn-ghost text-sm">
                Agregar fotos al producto existente
              </button>
            </div>
          ))}
        </div>
      )}

      {form && (
        <>
          <ProductForm value={{ ...form, code }} onChange={setForm} onCodeChange={changeCode} errors={errors} />
          <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t-4 border-navy bg-surface p-3 lg:static lg:border-t-0 lg:bg-transparent lg:p-0">
            <button type="button" disabled={!!busy} onClick={() => save('draft')} className="vv-btn vv-btn-ghost flex-1">Guardar borrador</button>
            <button type="button" disabled={!!busy} onClick={() => save('published')} className="vv-btn vv-btn-primary flex-1">{busy ?? 'Publicar'}</button>
          </div>
        </>
      )}
    </main>
  )
}
