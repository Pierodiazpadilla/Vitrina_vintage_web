// Escrituras del panel. Todas pasan por la RLS (is_admin()); aquí solo se arman los cambios correctos.
import { createContext, useContext } from 'react'
import { supabase } from '../../lib/supabase.js'
import { validateForPublish } from '../../shared/validation.js'
import { removedImages, storagePathsOf } from '../../shared/imageList.js'
import { BANNER_EDGE_STYLES, DEFAULT_EDGE_STYLE, normalizeLink, storagePathFromUrl } from '../../shared/banners.js'
import { toPopupPatch } from '../../shared/popup.js'
import { parseRate } from '../../shared/currency.js'
import { parseDhlForm, parseUsd } from '../../shared/dhl.js'
import { parseDhlParams } from '../../shared/dhlMargin.js'
import { DHL_ZONES } from '../../shared/orderTotals.js'
import { publisherLabel } from '../../shared/publisherLabel.js'
import { originCode } from '../../shared/originCountries.js'
import { categoryImageError, categoryImagePath } from '../../shared/categoryImage.js'
import { readHead } from './imageProbe.js'
import { courtesyForm, courtesyPatch, isOwnCourtesyImage, parseCourtesyMin, toCourtesyPatch } from '../../shared/courtesies.js'
import { BADGE_MODES, badgeVariant, cleanBadges } from '../../shared/priceBadge.js'
import { toPolicyImagePatch } from '../../shared/policyImages.js'
import { parseCouponForm } from '../../shared/coupons.js'
import { licenseFromBool } from '../../shared/license.js'
import { PRODUCT_CODE_ERROR, cleanProductCode, isProductCode } from '../../shared/productCode.js'
import { parsePromoForm } from '../../shared/promo.js'
import { VIDEO_URL_ERROR, cleanVideoUrl, isBadVideoUrl } from '../../shared/video.js'
import { DEFAULT_PRODUCT_TYPE, MASCOT_VARIANTS, PRODUCT_TYPES, TAXON_TABLES, parseTaxonForm } from '../../shared/taxonomy.js'

export const BUCKET = 'catalog'
/** Pedidos que el dueño puede borrar (mismo filtro que la política orders_admin_delete_closed). */
export const CLOSED_ORDER_STATUSES = ['cancelled', 'failed', 'expired']
/** Lado mayor de la imagen de banner: el de la medida recomendada (1920×1080). */
export const BANNER_MAX = 1920
/** Lado mayor del anuncio emergente: el doble de lo que se muestra (420 px de ancho), para pantallas de alta densidad. */
export const POPUP_MAX = 1200
/** Lado mayor de la imagen de fondo global (se muestra con background-size: cover). */
export const BACKGROUND_MAX = 1920
/** Lado mayor de la foto propia de una cortesía (se muestra en una tarjeta). */
export const COURTESY_MAX = 1000

/** Lado mayor y calidad de las láminas de /politicas: tienen texto fino y se leen con zoom. */
export const POLICY_IMAGE_MAX = 2000
export const POLICY_IMAGE_QUALITY = 0.92

/** Estados válidos (mismo check que supabase/schema.sql). */
export const STATUSES = ['published', 'draft', 'sold', 'hidden']

export class ValidationError extends Error {
  constructor(errors) {
    super(errors.join(' · '))
    this.errors = errors
  }
}

/** Carpeta de origen (sin el archivo) de la primera foto importada. */
export function folderOf(row) {
  const first = row?.source_files?.[0]
  if (!first) return 'Cargados a mano'
  const parts = first.split('/')
  return parts.length > 1 ? parts.slice(0, -1).join('/') : 'Raíz'
}

const union = (a = [], b = []) => [...new Set([...(a ?? []), ...(b ?? [])])]

/** Columnas editables (lo que el formulario puede mandar). El código va aparte (codePatch). */
export const EDITABLE = [
  'title', 'price', 'discount_percent', 'category', 'is_original', 'license_type', 'era', 'condition',
  'tags', 'variants', 'editorial', 'year', 'weight', 'extras', 'stock', 'is_preorder', 'preorder_eta', 'images', 'image_url',
  'featured_rank', 'file_hashes', 'title_en', 'extras_en', 'condition_en', 'complementary_product_ids',
  'subcategory_id', 'filter_ids', 'product_type', 'is_most_requested', 'badge_mode', 'badge_label', 'badge_label_en',
  'custom_badges', 'show_auto_badge', 'auto_badge_variant', 'is_in_promo', 'video_url', 'publisher_label', 'origin_country',
]

/** Columnas editables de un banner. */
export const BANNER_EDITABLE = ['title', 'subtitle', 'link_url', 'is_active', 'sort_order', 'edge_style', 'show_text']

/** Limpia y valida lo que viene del formulario de banners (lanza Error si el enlace no es válido). */
export function toBannerPatch(form) {
  const patch = {}
  for (const k of BANNER_EDITABLE) if (k in form) patch[k] = form[k]
  for (const k of ['title', 'subtitle']) {
    if (k in patch) patch[k] = String(patch[k] ?? '').trim() || null
  }
  if ('link_url' in patch) patch.link_url = normalizeLink(patch.link_url)
  if ('is_active' in patch) patch.is_active = !!patch.is_active
  if ('show_text' in patch) patch.show_text = !!patch.show_text
  if ('sort_order' in patch) patch.sort_order = Math.max(0, Math.floor(Number(patch.sort_order) || 0))
  if ('edge_style' in patch && !BANNER_EDGE_STYLES.includes(patch.edge_style)) patch.edge_style = DEFAULT_EDGE_STYLE
  return patch
}

/** { code } solo si el formulario lo cambió: un código antiguo con otro formato se conserva mientras no se toque. */
function codePatch(form, current) {
  if (!current?.code || !('code' in form) || form.code === current.code) return {}
  if (!isProductCode(form.code)) throw new Error(PRODUCT_CODE_ERROR)
  const code = cleanProductCode(form.code)
  return code === current.code ? {} : { code }
}

/** Limpia y tipa lo que viene del formulario. */
export function toPatch(form) {
  const patch = {}
  for (const k of EDITABLE) if (k in form) patch[k] = form[k]
  const num = (v) => (v === '' || v == null ? null : Number(v))
  if ('price' in patch) patch.price = num(patch.price)
  if ('year' in patch) patch.year = num(patch.year)
  if ('discount_percent' in patch) patch.discount_percent = num(patch.discount_percent) ?? 0
  if ('stock' in patch) patch.stock = num(patch.stock) ?? 1
  if ('variants' in patch) {
    patch.variants = (patch.variants ?? [])
      .map((v) => ({ label: String(v.label ?? '').trim(), price: Number(v.price) }))
      .filter((v) => v.label || v.price)
    const prices = patch.variants.map((v) => v.price).filter((n) => n > 0)
    if (prices.length) patch.price = Math.min(...prices)
  }
  for (const k of ['title', 'condition', 'editorial', 'weight', 'extras', 'preorder_eta', 'era', 'title_en', 'extras_en', 'condition_en', 'badge_label', 'badge_label_en']) {
    if (k in patch && typeof patch[k] === 'string') patch[k] = patch[k].trim() || null
  }
  if ('video_url' in patch) {
    if (isBadVideoUrl(patch.video_url)) throw new Error(VIDEO_URL_ERROR)
    patch.video_url = cleanVideoUrl(patch.video_url)
  }
  if ('images' in patch) patch.image_url = patch.images?.[0]?.full ?? null
  if ('complementary_product_ids' in patch) {
    patch.complementary_product_ids = [...new Set((patch.complementary_product_ids ?? []).filter(Boolean))]
  }
  if ('subcategory_id' in patch) patch.subcategory_id = patch.subcategory_id || null
  if ('filter_ids' in patch) patch.filter_ids = [...new Set((patch.filter_ids ?? []).filter(Boolean))]
  if ('product_type' in patch) patch.product_type = PRODUCT_TYPES.includes(patch.product_type) ? patch.product_type : DEFAULT_PRODUCT_TYPE
  if ('is_most_requested' in patch) patch.is_most_requested = !!patch.is_most_requested
  if ('is_in_promo' in patch) patch.is_in_promo = !!patch.is_in_promo
  if ('publisher_label' in patch) patch.publisher_label = publisherLabel(patch.publisher_label)
  if ('origin_country' in patch) patch.origin_country = originCode(patch.origin_country)
  if ('badge_mode' in patch) {
    patch.badge_mode = BADGE_MODES.includes(patch.badge_mode) ? patch.badge_mode : 'auto'
  }
  if ('custom_badges' in patch) patch.custom_badges = cleanBadges(patch.custom_badges)
  if ('show_auto_badge' in patch) patch.show_auto_badge = patch.show_auto_badge !== false
  if ('auto_badge_variant' in patch) patch.auto_badge_variant = badgeVariant(patch.auto_badge_variant, null)
  return patch
}

function must({ data, error }) {
  if (error) {
    if (error.code === '23505') throw new Error('Ya existe otro producto con ese código.')
    if (error.code === '23503' && /products_license_type_fkey/.test(error.message)) {
      throw new Error('Esa licencia ya no existe en el gestor de filtros: elige otra. No se guardó ningún cambio.')
    }
    throw new Error(error.message)
  }
  return data
}

/** Errores de la taxonomía en palabras del panel. */
function mustTaxon({ data, error }, kind) {
  if (error) {
    if (error.code === '23505') throw new Error(kind === 'condition' ? 'Ya existe un estado con ese nombre.' : 'Ya existe otro registro con ese slug.')
    // los triggers de la base ya explican qué está en uso, dónde y qué hacer («Navarrete» está en uso en 7 producto(s)…)
    if (error.code === '23503' && error.message?.includes('«')) throw new Error(error.message)
    if (error.code === '23503') {
      throw new Error(kind === 'category'
        ? 'Esta categoría tiene productos: muévelos a otra categoría (o desactívala) antes de borrarla.'
        : 'Hay productos que lo usan: cámbialos antes de borrarlo (o desactívalo).')
    }
    throw new Error(error.message)
  }
  return data
}

/**
 * @param {object} client  cliente de Supabase (sesión del admin)
 * @param {{ toWebpVariants?: Function }} deps  conversión a webp (inyectable en pruebas)
 */
export function createAdminApi(client = supabase, deps = {}) {
  const table = () => client.from('products')

  const backgrounds = () => client.from('site_backgrounds')

  async function listRows(build) {
    const rows = []
    for (let from = 0; ; from += 1000) {
      const data = must(await build(table().select('*')).range(from, from + 999))
      rows.push(...data)
      if (data.length < 1000) return rows
    }
  }

  const policyImages = () => client.from('policy_images')

  /** Sube una lámina a catalog/politicas/ (webp). */
  async function uploadPolicyImage(file) {
    const convert = deps.toWebpVariants ?? (await import('./browserImages.js')).toWebpVariants
    const { full } = await convert(file, {}, { fullMax: POLICY_IMAGE_MAX, fullQuality: POLICY_IMAGE_QUALITY })
    const path = `politicas/${deps.randomId?.() ?? globalThis.crypto.randomUUID()}.webp`
    const up = await client.storage.from(BUCKET).upload(path, full, { contentType: full?.type || 'image/webp', upsert: false })
    if (up.error) throw new Error(`No se pudo subir la imagen: ${up.error.message}`)
    return { path, image_url: client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl }
  }

  /** Borra una lámina subida (catalog/politicas/); las locales de public/images/politicas/ nunca se tocan. */
  async function removePolicyFile(url) {
    const path = storagePathFromUrl(url, BUCKET)
    if (!path?.startsWith('politicas/')) return
    const { error } = await client.storage.from(BUCKET).remove([path])
    if (error) console.warn('No se pudo borrar la imagen de la lámina:', error.message)
  }

  const courtesies = () => client.from('courtesies')

  const mustCourtesy = ({ data, error }) => {
    if (error) throw new Error(error.code === '23505' ? 'Ese producto ya tiene una cortesía.' : error.message)
    return data
  }

  /** Suma a cada producto su cortesía (`courtesy`). Si no se pueden leer, quedan sin ella y el formulario no la ofrece. */
  async function withCourtesies(rows) {
    if (!rows.length) return rows
    const { data, error } = await courtesies().select('*').not('product_id', 'is', null)
    if (error) {
      console.warn('No se pudieron leer las cortesías:', error.message)
      return rows
    }
    const byProduct = new Map((data ?? []).map((c) => [c.product_id, c]))
    return rows.map((r) => ({ ...r, courtesy: courtesyForm(byProduct.get(r.id)) }))
  }

  async function nextCourtesyOrder() {
    const last = mustCourtesy(await courtesies().select('sort_order').order('sort_order', { ascending: false }).limit(1))
    return (last?.[0]?.sort_order ?? -1) + 1
  }

  /**
   * Después de guardar el producto, deja su cortesía como pide el formulario (`form.courtesy`).
   * El producto ya está guardado: si esto falla, no se lanza; vuelve con `courtesy_error` para avisar.
   */
  async function syncCourtesy(saved, form, before) {
    const wanted = form.courtesy ?? before?.courtesy
    if (!wanted) return saved
    if (!wanted.enabled && !before?.courtesy?.enabled) return { ...saved, courtesy: wanted }
    try {
      const row = mustCourtesy(await courtesies().select('*').eq('product_id', saved.id).maybeSingle())
      const patch = courtesyPatch(saved, wanted, row, before)
      let result = row
      if (patch && row) result = mustCourtesy(await courtesies().update(patch).eq('id', row.id).select('*').single())
      else if (patch) result = mustCourtesy(await courtesies().insert({ ...patch, product_id: saved.id, sort_order: await nextCourtesyOrder() }).select('*').single())
      return { ...saved, courtesy: courtesyForm(result) }
    } catch (e) {
      return { ...saved, courtesy: before?.courtesy ?? courtesyForm(null), courtesy_error: `El producto se guardó, pero su cortesía no: ${e.message}` }
    }
  }

  /** Borra una imagen de categoría subida por /admin (catalog/categories/); una URL externa nunca se toca. */
  async function removeOwnCategoryImage(url) {
    const path = url ? storagePathFromUrl(url, BUCKET) : null
    if (!path?.startsWith('categories/')) return
    const { error } = await client.storage.from(BUCKET).remove([path])
    if (error) console.warn('No se pudo borrar la imagen anterior de la categoría:', error.message)
  }

  /** Sube la foto propia de una cortesía a catalog/courtesies/. */
  async function uploadCourtesyImage(file) {
    const convert = deps.toWebpVariants ?? (await import('./browserImages.js')).toWebpVariants
    const { full } = await convert(file, {}, { fullMax: COURTESY_MAX })
    const path = `courtesies/${deps.randomId?.() ?? globalThis.crypto.randomUUID()}.webp`
    const up = await client.storage.from(BUCKET).upload(path, full, { contentType: full?.type || 'image/webp', upsert: false })
    if (up.error) throw new Error(`No se pudo subir la imagen: ${up.error.message}`)
    return { path, image_url: client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl }
  }

  /** Borra una foto propia (catalog/courtesies/); las del producto nunca se tocan desde aquí. */
  async function removeCourtesyImage(url) {
    const path = isOwnCourtesyImage(url) ? storagePathFromUrl(url, BUCKET) : null
    if (!path?.startsWith('courtesies/')) return
    const { error } = await client.storage.from(BUCKET).remove([path])
    if (error) console.warn('No se pudo borrar la imagen de la cortesía:', error.message)
  }

  const api = {
    async listDrafts({ category, folder, warningsOnly, cleanOnly } = {}) {
      const rows = await withCourtesies(await listRows((q) => q.eq('status', 'draft').order('created_at', { ascending: true })))
      return rows.filter((r) => {
        if (category && r.category !== category) return false
        if (folder && folderOf(r) !== folder) return false
        const warned = (r.ocr_warnings ?? []).length > 0
        if (warningsOnly && !warned) return false
        if (cleanOnly && warned) return false
        return true
      })
    },

    /** Cuántos borradores quedan por revisar (contador de la subpestaña). */
    async countDrafts() {
      const { count, error } = await table().select('id', { count: 'exact', head: true }).eq('status', 'draft')
      if (error) throw new Error(error.message)
      return count ?? 0
    },

    async listAll() {
      return withCourtesies(await listRows((q) => q.order('updated_at', { ascending: false })))
    },

    /**
     * Guarda la edición. Si trae `status`, también lo cambia: pasar a Publicado valida como `publish`
     * y asegura stock ≥ 1; pasar a Vendido deja el stock en 0.
     * @param {object} current  fila tal como está en la base (para saber desde qué estado se cambia)
     */
    async saveProduct(id, patch, current = {}) {
      const row = { ...toPatch(patch), ...codePatch(patch, current), admin_edited: true }
      const status = patch.status
      if (status && STATUSES.includes(status)) {
        row.status = status
        if (status === 'published') {
          if (!(Number(row.stock ?? current.stock) >= 1)) row.stock = 1
          if (current.status !== 'published') {
            const errors = validateForPublish({ ...patch, ...row })
            if (errors.length) throw new ValidationError(errors)
          }
          if (!(patch.published_at ?? current.published_at)) row.published_at = new Date().toISOString()
        }
        if (status === 'sold') row.stock = 0
      }
      const saved = must(await table().update(row).eq('id', id).select('*').single())
      // Fotos quitadas en el editor: se borran de Storage solo después de guardar bien.
      if ('images' in patch && current.images) {
        await api.removeImageFiles(removedImages(current.images, saved?.images ?? row.images)).catch((e) => {
          console.warn('No se pudieron borrar fotos quitadas de Storage:', e.message)
        })
      }
      return syncCourtesy(saved, patch, current)
    },

    /** Borra de Storage los archivos (full + thumb) de estas fotos. */
    async removeImageFiles(images) {
      const paths = storagePathsOf(images)
      if (!paths.length) return
      const { error } = await client.storage.from(BUCKET).remove(paths)
      if (error) throw new Error(error.message)
    },

    /** Siguiente código libre de 8 dígitos (RPC solo para administradores). */
    async generateProductCode() {
      const code = must(await client.rpc('generate_product_code'))
      if (!code) throw new Error('la base no devolvió un código')
      return String(code)
    },

    /** Con `form.code` (de generateProductCode) lo usa; sin él, lo asigna la base al insertar. */
    async createProduct(form, status = 'draft') {
      const patch = toPatch(form)
      if (status === 'published') {
        const errors = validateForPublish({ ...form, ...patch })
        if (errors.length) throw new ValidationError(errors)
      }
      const code = cleanProductCode(form.code)
      const row = {
        ...patch,
        ...(code ? { code } : {}),
        status,
        admin_edited: true,
        raw_ocr_text: form.raw_ocr_text ?? null,
        ocr_warnings: form.ocr_warnings ?? [],
        file_hashes: form.file_hashes ?? [],
        source_files: [],
        ...(status === 'published' ? { published_at: new Date().toISOString() } : {}),
      }
      return syncCourtesy(must(await table().insert(row).select('*').single()), form)
    },

    /**
     * Valida antes de tocar la base: si falta algo, no llama al cliente.
     * @param {object} [current]  fila en la base: con ella, las fotos quitadas se borran de Storage tras publicar.
     */
    async publish(id, product, current) {
      const patch = toPatch(product)
      const errors = validateForPublish({ ...product, ...patch })
      if (errors.length) throw new ValidationError(errors)
      const saved = must(await table().update({
        ...patch,
        ...codePatch(product, current),
        admin_edited: true,
        status: 'published',
        published_at: product.published_at ?? new Date().toISOString(),
      }).eq('id', id).select('*').single())
      if ('images' in patch && current?.images) {
        await api.removeImageFiles(removedImages(current.images, saved?.images ?? patch.images)).catch((e) => {
          console.warn('No se pudieron borrar fotos quitadas de Storage:', e.message)
        })
      }
      return syncCourtesy(saved, product, current ?? product)
    },

    async hide(id) {
      return must(await table().update({ status: 'hidden', admin_edited: true }).eq('id', id).select('*').single())
    },

    async markSold(id) {
      return must(await table().update({ stock: 0, status: 'sold', admin_edited: true }).eq('id', id).select('*').single())
    },

    /** −1 vendido; al llegar a 0 pasa a vendido. */
    async decrementStock(id, currentStock) {
      const next = Math.max(0, (Number(currentStock) || 1) - 1)
      const patch = next === 0 ? { stock: 0, status: 'sold' } : { stock: next }
      return must(await table().update({ ...patch, admin_edited: true }).eq('id', id).select('*').single())
    },

    /**
     * Reponer: fija el stock (sin cantidad → el actual, mínimo 1).
     * Un vendido, o un publicado sin stock, vuelve a la tienda como publicado.
     */
    async restock(product, n) {
      const stock = n == null || n === '' ? Math.max(1, Math.floor(Number(product.stock) || 0)) : Math.floor(Number(n))
      if (!(stock >= 1)) throw new Error('El stock debe ser al menos 1')
      const patch = { stock, admin_edited: true }
      if (product.status === 'sold' || (product.status === 'published' && Number(product.stock) === 0)) {
        patch.status = 'published'
        if (!product.published_at) patch.published_at = new Date().toISOString()
      }
      return must(await table().update(patch).eq('id', product.id).select('*').single())
    },

    async setFeatured(id, rank) {
      const value = rank == null || rank === '' ? null : Math.max(1, Math.floor(Number(rank)))
      return must(await table().update({ featured_rank: value, admin_edited: true }).eq('id', id).select('*').single())
    },

    /** Agrega o quita un producto de la campaña, sin tocar nada más (el importador no lee este campo). */
    async setInPromo(id, on) {
      return must(await table().update({ is_in_promo: !!on }).eq('id', id).select('id, is_in_promo').single())
    },

    /** Borra la fila y sus fotos de Storage. */
    async deleteProduct(product) {
      await api.removeImageFiles(product.images)
      must(await table().delete().eq('id', product.id))
      // la cortesía ligada queda independiente (on delete set null): se le quita la foto que ya no existe
      const urls = (product.images ?? []).map((i) => i.full).filter(Boolean)
      if (urls.length) {
        const { error } = await courtesies().update({ image_url: null }).in('image_url', urls)
        if (error) console.warn('No se pudo quitar la foto de la cortesía:', error.message)
      }
    },

    /** Sube cada foto como full + thumb webp. items: { file, md5 }[] */
    async uploadImages(code, items, onProgress) {
      const convert = deps.toWebpVariants ?? (await import('./browserImages.js')).toWebpVariants
      const images = []
      for (const [i, { file, md5 }] of items.entries()) {
        onProgress?.(i, items.length)
        const { full, thumb, w, h } = await convert(file)
        const base = `products/${String(code).toUpperCase()}/${md5.slice(0, 12)}`
        for (const [suffix, blob] of [['full', full], ['thumb', thumb]]) {
          // El nombre queda en .webp (lo usan storagePathsOf y el borrado); si el navegador no supo
          // crear webp, el contentType dice la verdad (image/jpeg) para que se vea bien igual.
          const contentType = blob?.type && blob.type.startsWith('image/') ? blob.type : 'image/webp'
          let res
          try {
            res = await client.storage.from(BUCKET).upload(`${base}-${suffix}.webp`, blob, { contentType, upsert: true })
          } catch (e) {
            res = { error: e }
          }
          if (res?.error) throw new Error(`No se pudo subir «${file?.name ?? 'la foto'}» a Supabase: ${res.error.message ?? res.error}`)
        }
        const url = (p) => client.storage.from(BUCKET).getPublicUrl(p).data.publicUrl
        images.push({ path: base, full: url(`${base}-full.webp`), thumb: url(`${base}-thumb.webp`), w, h })
      }
      return images
    },

    /** Productos con el mismo código o con alguna de las mismas fotos (MD5). */
    async findDuplicates({ code, md5s = [] }) {
      const found = new Map()
      if (code && !String(code).toUpperCase().startsWith('TMP-')) {
        for (const r of must(await table().select('*').eq('code', String(code).toUpperCase()))) found.set(r.id, r)
      }
      if (md5s.length) {
        for (const r of must(await table().select('*').overlaps('file_hashes', md5s))) found.set(r.id, r)
      }
      return [...found.values()]
    },

    /** Agrega fotos nuevas a un producto existente. */
    async appendImages(row, images, md5s) {
      const all = [...(row.images ?? []), ...images]
      return must(await table().update({
        images: all,
        image_url: all[0]?.full ?? null,
        file_hashes: union(row.file_hashes, md5s),
        admin_edited: true,
      }).eq('id', row.id).select('*').single())
    },

    /**
     * "Separar": saca una foto de `row.images` (sin borrarla de Storage) y crea con ella un borrador nuevo
     * (su código lo asigna la base).
     * El MD5 de esa foto (sus 12 primeros caracteres están en el path) pasa al borrador, para que el
     * importador no la vuelva a pegar al producto original. Si actualizar el original falla, se deshace
     * el borrador creado.
     * @param {object} row  fila tal como está en la base
     * @param {object} image  la foto (elemento de row.images)
     * @param {object} form  campos del borrador (OCR del navegador); se completan con los del original
     * @returns {Promise<{ original: object, created: object }>}
     */
    async splitImage(row, image, form = {}) {
      const images = row.images ?? []
      if (images.length < 2 || !images.some((i) => i.path === image.path)) throw new Error('Esa foto no se puede separar.')
      const prefix = String(image.path).split('/').pop()
      const moved = (row.file_hashes ?? []).filter((h) => prefix && String(h).startsWith(prefix))
      const draft = {
        ...form,
        title: String(form.title ?? '').trim() || `${row.title} (foto separada)`,
        category: form.category || row.category,
        is_original: form.is_original ?? row.is_original ?? null,
        license_type: form.license_type ?? row.license_type ?? licenseFromBool(form.is_original ?? row.is_original),
        era: form.era ?? row.era ?? null,
        discount_percent: form.discount_percent || row.discount_percent || 0,
        images: [image],
        file_hashes: moved,
      }
      const created = must(await table().insert({
        ...toPatch(draft),
        status: 'draft',
        admin_edited: true,
        raw_ocr_text: form.raw_ocr_text ?? null,
        ocr_warnings: form.ocr_warnings ?? [],
        file_hashes: moved,
        source_files: [],
      }).select('*').single())
      const rest = images.filter((i) => i.path !== image.path)
      const { data, error } = await table().update({
        images: rest,
        image_url: rest[0]?.full ?? null,
        file_hashes: (row.file_hashes ?? []).filter((h) => !moved.includes(h)),
        admin_edited: true,
      }).eq('id', row.id).select('*').single()
      if (error) {
        await table().delete().eq('id', created.id)
        throw new Error(error.message)
      }
      return { original: data, created }
    },

    // ─────────────── Banners (public.banners + catalog/banners/) ───────────────

    listBanners() {
      return client.from('banners').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }).then(must)
    },

    /** Sube la imagen a catalog/banners/ y crea la fila. Si la fila falla, borra la imagen subida. */
    async createBanner(form, file) {
      if (!file) throw new Error('Elige una imagen para el banner.')
      const patch = toBannerPatch(form)
      const convert = deps.toWebpVariants ?? (await import('./browserImages.js')).toWebpVariants
      const { full } = await convert(file, {}, { fullMax: BANNER_MAX })
      const id = deps.randomId?.() ?? globalThis.crypto.randomUUID()
      const path = `banners/${id}.webp`
      const up = await client.storage.from(BUCKET).upload(path, full, { contentType: 'image/webp', upsert: false })
      if (up.error) throw new Error(`No se pudo subir la imagen: ${up.error.message}`)
      const image_url = client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
      try {
        return must(await client.from('banners').insert({ ...patch, image_url }).select('*').single())
      } catch (e) {
        await client.storage.from(BUCKET).remove([path])
        throw e
      }
    },

    async updateBanner(id, form) {
      return must(await client.from('banners').update(toBannerPatch(form)).eq('id', id).select('*').single())
    },

    /** Borra la fila y su imagen (solo si vive en catalog/banners/). */
    async deleteBanner(banner) {
      must(await client.from('banners').delete().eq('id', banner.id))
      const path = storagePathFromUrl(banner.image_url, BUCKET)
      if (path?.startsWith('banners/')) {
        const { error } = await client.storage.from(BUCKET).remove([path])
        if (error) console.warn('No se pudo borrar la imagen del banner:', error.message)
      }
    },

    // ─────────────── Anuncio emergente (public.site_popups + catalog/popups/) ───────────────

    listPopups() {
      return client.from('site_popups').select('*').order('created_at', { ascending: false }).then(must)
    },

    /** Sube la imagen a catalog/popups/ y crea la fila. Si la fila falla, borra la imagen subida. */
    async createPopup(form, file) {
      if (!file) throw new Error('admin.popup.err.image')
      const patch = toPopupPatch(form)
      const convert = deps.toWebpVariants ?? (await import('./browserImages.js')).toWebpVariants
      const { full } = await convert(file, {}, { fullMax: POPUP_MAX })
      const path = `popups/${deps.randomId?.() ?? globalThis.crypto.randomUUID()}.webp`
      const up = await client.storage.from(BUCKET).upload(path, full, { contentType: full?.type || 'image/webp', upsert: false })
      if (up.error) throw new Error(`No se pudo subir la imagen: ${up.error.message}`)
      const image_url = client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
      try {
        return must(await client.from('site_popups').insert({ ...patch, image_url }).select('*').single())
      } catch (e) {
        await client.storage.from(BUCKET).remove([path])
        throw e
      }
    },

    /** Edita o enciende/apaga. Al activar uno, la base apaga el anterior. */
    async updatePopup(id, form) {
      return must(await client.from('site_popups').update(toPopupPatch(form)).eq('id', id).select('*').single())
    },

    /** Borra la fila y su imagen (solo si vive en catalog/popups/). */
    async deletePopup(popup) {
      must(await client.from('site_popups').delete().eq('id', popup.id))
      const path = storagePathFromUrl(popup.image_url, BUCKET)
      if (!path?.startsWith('popups/')) return
      const { error } = await client.storage.from(BUCKET).remove([path])
      if (error) console.warn('No se pudo borrar la imagen del anuncio:', error.message)
    },

    // ─────────────── Cortesías (public.courtesies + catalog/courtesies/) ───────────────

    /** Todas, activas e inactivas, con el producto ligado (si lo hay). */
    listCourtesies() {
      return courtesies().select('*, product:products(id, code, title)').order('sort_order', { ascending: true }).order('created_at', { ascending: true }).then(mustCourtesy)
    },

    /** Cortesía independiente. La imagen es opcional; si la fila falla, se borra la subida. */
    async createCourtesy(form, file) {
      const patch = toCourtesyPatch(form)
      const image = file ? await uploadCourtesyImage(file) : null
      try {
        return mustCourtesy(await courtesies().insert({ ...patch, image_url: image?.image_url ?? null }).select('*').single())
      } catch (e) {
        if (image) await client.storage.from(BUCKET).remove([image.path])
        throw e
      }
    },

    /** Edita textos, estado o imagen. La foto propia anterior se borra solo después de guardar bien. */
    async updateCourtesy(courtesy, form, file) {
      const patch = toCourtesyPatch(form)
      const image = file ? await uploadCourtesyImage(file) : null
      let saved
      try {
        saved = mustCourtesy(await courtesies().update({ ...patch, ...(image ? { image_url: image.image_url } : {}) }).eq('id', courtesy.id).select('*').single())
      } catch (e) {
        if (image) await client.storage.from(BUCKET).remove([image.path])
        throw e
      }
      if (image) await removeCourtesyImage(courtesy.image_url)
      return { ...saved, product: courtesy.product ?? null }
    },

    /** Borra la cortesía y su foto propia. El producto ligado no se toca. */
    async deleteCourtesy(courtesy) {
      mustCourtesy(await courtesies().delete().eq('id', courtesy.id))
      await removeCourtesyImage(courtesy.image_url)
    },

    /** changes = [{ id, sort_order }] (solo las filas que cambiaron). */
    async reorderCourtesies(changes) {
      for (const { id, sort_order } of changes) mustCourtesy(await courtesies().update({ sort_order }).eq('id', id))
    },

    // ─────────────── Configuración (public.store_settings, fila id = 1) ───────────────

    async getSettings() {
      return must(await client.from('store_settings').select('*').eq('id', 1).single())
    },

    /** Valida y guarda el tipo de cambio PEN → USD. Lanza Error con el motivo si no es válido. */
    async updateExchangeRate(input) {
      const parsed = parseRate(input)
      if (!parsed.ok) throw new Error(parsed.error)
      return must(await client.from('store_settings').update({ usd_exchange_rate: parsed.value }).eq('id', 1).select('*').single())
    },

    /** Mascota de la tienda: 'christmas' | 'normal'. */
    async updateMascotVariant(variant) {
      if (!MASCOT_VARIANTS.includes(variant)) throw new Error('Versión de mascota no válida.')
      return must(await client.from('store_settings').update({ mascot_variant: variant }).eq('id', 1).select('*').single())
    },

    /** Campaña ("Ofertas"): si se muestra, su nombre en cada idioma y si suma los productos con descuento. */
    async updatePromoSettings(form) {
      const { ok, value } = parsePromoForm(form)
      if (!ok) throw new Error('Escribe el nombre de la campaña en los dos idiomas.')
      return must(await client.from('store_settings').update(value).eq('id', 1).select('*').single())
    },

    /** Compra mínima (S/) para elegir la cortesía GRATIS: store_settings.courtesy_min_purchase_pen. */
    async updateCourtesyMin(input) {
      const parsed = parseCourtesyMin(input)
      if (!parsed.ok) throw new Error(parsed.error)
      return must(await client.from('store_settings').update({ courtesy_min_purchase_pen: parsed.value }).eq('id', 1).select('*').single())
    },

    // ─────────────── Fondos globales (public.site_backgrounds + catalog/backgrounds/) ───────────────

    /** Todos los fondos: predeterminados primero, luego los subidos (más nuevos al final). */
    listBackgrounds() {
      return backgrounds().select('*').order('is_preset', { ascending: false }).order('created_at', { ascending: true }).then(must)
    },

    /** Sube la imagen a catalog/backgrounds/ (webp) y crea la fila (inactiva). Si la fila falla, borra la imagen. */
    async createBackground(file, label) {
      if (!file) throw new Error('Elige una imagen de fondo.')
      const name = String(label ?? '').trim() || String(file.name ?? '').replace(/\.[^.]+$/, '').trim() || 'Fondo personalizado'
      const convert = deps.toWebpVariants ?? (await import('./browserImages.js')).toWebpVariants
      const { full } = await convert(file, {}, { fullMax: BACKGROUND_MAX })
      const id = deps.randomId?.() ?? globalThis.crypto.randomUUID()
      const path = `backgrounds/${id}.webp`
      const up = await client.storage.from(BUCKET).upload(path, full, { contentType: full?.type || 'image/webp', upsert: false })
      if (up.error) throw new Error(`No se pudo subir la imagen: ${up.error.message}`)
      const image_url = client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
      try {
        return must(await backgrounds().insert({ label: name.slice(0, 80), image_url, is_active: false, is_preset: false }).select('*').single())
      } catch (e) {
        await client.storage.from(BUCKET).remove([path])
        throw e
      }
    },

    /** Deja activo solo este fondo (o ninguno con null → fondo base). Una sola transacción en la base. */
    async activateBackground(id) {
      const { error } = await client.rpc('set_active_site_background', { p_id: id ?? null })
      if (error) throw new Error(error.message)
      return api.listBackgrounds()
    },

    /** Borra un fondo subido (los predeterminados no se borran) y su imagen si vive en catalog/backgrounds/. */
    async deleteBackground(background) {
      if (background?.is_preset) throw new Error('Los fondos predeterminados no se borran: desactívalo.')
      must(await backgrounds().delete().eq('id', background.id))
      const path = storagePathFromUrl(background.image_url, BUCKET)
      if (path?.startsWith('backgrounds/')) {
        const { error } = await client.storage.from(BUCKET).remove([path])
        if (error) console.warn('No se pudo borrar la imagen del fondo:', error.message)
      }
    },

    // ─────────────── Láminas de /politicas (public.policy_images + catalog/politicas/) ───────────────

    /** Todas, activas e inactivas, en su orden. */
    listPolicyImages() {
      return policyImages().select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true }).then(must)
    },

    /** Sube la imagen y crea la fila. Si la fila falla, borra la imagen subida. */
    async createPolicyImage(form, file) {
      if (!file) throw new Error('Elige la imagen de la lámina.')
      const patch = toPolicyImagePatch({ label: '', ...form })
      const image = await uploadPolicyImage(file)
      try {
        return must(await policyImages().insert({ ...patch, image_url: image.image_url, is_preset: false }).select('*').single())
      } catch (e) {
        await client.storage.from(BUCKET).remove([image.path])
        throw e
      }
    },

    /** Edita datos y, con `file`, reemplaza la imagen. La anterior se borra solo después de guardar bien. */
    async updatePolicyImage(row, form, file) {
      const patch = toPolicyImagePatch(form)
      const image = file ? await uploadPolicyImage(file) : null
      let saved
      try {
        saved = must(await policyImages().update({ ...patch, ...(image ? { image_url: image.image_url, is_preset: false } : {}) }).eq('id', row.id).select('*').single())
      } catch (e) {
        if (image) await client.storage.from(BUCKET).remove([image.path])
        throw e
      }
      if (image) await removePolicyFile(row.image_url)
      return saved
    },

    /** Borra la fila y su imagen si fue subida desde el panel. */
    async deletePolicyImage(row) {
      must(await policyImages().delete().eq('id', row.id))
      await removePolicyFile(row.image_url)
    },

    /** changes = [{ id, sort_order }] (solo las filas que cambiaron). */
    async reorderPolicyImages(changes) {
      for (const { id, sort_order } of changes) must(await policyImages().update({ sort_order }).eq('id', id))
    },

    // ─────────────── Taxonomía (categories, subcategories, catalog_filters, filter_groups) ───────────────

    /** Todo, activos e inactivos (la RLS solo se los muestra completos a is_admin()). */
    async listTaxonomy() {
      const order = (table) => client.from(table).select('*').order('sort_order', { ascending: true }).order('name_es', { ascending: true })
      const [categories, subcategories, filters, groups, conditions] = await Promise.all([
        order('categories').then(must),
        order('subcategories').then(must),
        order('catalog_filters').then(must),
        order('filter_groups').then(must),
        order('product_conditions'),
      ])
      // sin esta tabla (migración pendiente) el panel sigue: Estado usa Nuevo y Usado, sin su gestor
      if (conditions.error) console.warn('No se pudieron leer los estados:', conditions.error.message)
      return { categories, subcategories, filters, groups, conditions: conditions.error ? undefined : conditions.data ?? [] }
    },

    /** Lo justo de cada producto (en cualquier estado) para contar cuántos usan cada filtro. */
    async listFilterUsage() {
      const rows = []
      for (let from = 0; ; from += 1000) {
        const page = must(await table()
          .select('id,category,subcategory_id,license_type,is_original,era,condition,year,tags,filter_ids,price,discount_percent,variants,is_preorder,is_in_promo')
          .order('id', { ascending: true })
          .range(from, from + 999))
        rows.push(...page)
        if (page.length < 1000) return rows
      }
    },

    /** kind: 'category' | 'subcategory' | 'filter' | 'group' | 'condition'. Valida (parseTaxonForm) y crea. */
    async createTaxon(kind, form) {
      const parsed = parseTaxonForm(kind, form)
      if (!parsed.ok) throw new ValidationError(parsed.errors)
      return mustTaxon(await client.from(TAXON_TABLES[kind]).insert(parsed.value).select('*').single(), kind)
    },

    /** Edita nombre, orden, activo y rango. Slug, grupo, opción padre y tipo no cambian nunca: los usan los productos y los enlaces. */
    async updateTaxon(kind, id, form) {
      const parsed = parseTaxonForm(kind, form)
      if (!parsed.ok) throw new ValidationError(parsed.errors)
      for (const key of ['slug', 'filter_group', 'parent_id', 'source']) delete parsed.value[key]
      // la imagen de una categoría se cambia solo con uploadCategoryImage / removeCategoryImage (nunca con un valor viejo)
      if (kind === 'category') delete parsed.value.image_url
      return mustTaxon(await client.from(TAXON_TABLES[kind]).update(parsed.value).eq('id', id).select('*').single(), kind)
    },

    /** Solo activar/desactivar, mostrar/ocultar en el panel (o reordenar) sin revalidar el resto. */
    async setTaxonFields(kind, id, patch) {
      const allowed = {}
      if ('is_active' in patch) allowed.is_active = !!patch.is_active
      if ('in_panel' in patch) allowed.in_panel = !!patch.in_panel
      if ('sort_order' in patch) allowed.sort_order = Math.max(0, Math.floor(Number(patch.sort_order) || 0))
      return mustTaxon(await client.from(TAXON_TABLES[kind]).update(allowed).eq('id', id).select('*').single(), kind)
    },

    async deleteTaxon(kind, id) {
      mustTaxon(await client.from(TAXON_TABLES[kind]).delete().eq('id', id), kind)
    },

    /**
     * Imagen de portada de una categoría: solo WebP real (MIME, extensión y cabecera RIFF…WEBP) y ≤ 1 MB.
     * Se sube tal cual a catalog/categories/<slug>-<timestamp>.webp (nombre único: sin cachés viejas), se guarda en
     * categories.image_url y, ya guardada, se borra la anterior si también la había subido /admin (categories/).
     */
    async uploadCategoryImage(category, file) {
      const error = categoryImageError(file, await readHead(file))
      if (error) throw new Error(error)
      const path = categoryImagePath(category.slug, deps.now?.() ?? Date.now())
      const up = await client.storage.from(BUCKET).upload(path, file, { contentType: 'image/webp', upsert: false, cacheControl: '31536000' })
      if (up.error) throw new Error(`No se pudo subir la imagen: ${up.error.message}`)
      const image_url = client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
      let saved
      try {
        saved = mustTaxon(await client.from('categories').update({ image_url }).eq('id', category.id).select('*').single(), 'category')
      } catch (e) {
        await client.storage.from(BUCKET).remove([path])
        throw e
      }
      await removeOwnCategoryImage(category.image_url)
      return saved
    },

    /** Quita la imagen personalizada (image_url = null) y borra su archivo si vivía en catalog/categories/. */
    async removeCategoryImage(category) {
      const saved = mustTaxon(await client.from('categories').update({ image_url: null }).eq('id', category.id).select('*').single(), 'category')
      await removeOwnCategoryImage(category.image_url)
      return saved
    },

    // ─────────────── Envíos DHL (public.dhl_shipping_rates) ───────────────

    listDhlRates() {
      return client.from('dhl_shipping_rates').select('*').order('country_name_es', { ascending: true }).then(must)
    },

    async createDhlRate(form) {
      const parsed = parseDhlForm(form)
      if (!parsed.ok) throw new ValidationError(parsed.errors)
      const { data, error } = await client.from('dhl_shipping_rates').insert(parsed.value).select('*').single()
      if (error) throw new Error(error.code === '23505' ? `Ya existe un destino con el código ${parsed.value.country_code}.` : error.message)
      return data
    },

    /** Cambios puntuales: zona DHL (1–4) y activar/desactivar. */
    async updateDhlRate(id, patch) {
      const allowed = {}
      if ('is_active' in patch) allowed.is_active = !!patch.is_active
      if ('zone' in patch) {
        const zone = Number(patch.zone)
        if (!DHL_ZONES.includes(zone)) throw new Error('La zona debe ser 1, 2, 3 o 4.')
        allowed.zone = zone
      }
      return must(await client.from('dhl_shipping_rates').update(allowed).eq('id', id).select('*').single())
    },

    /** Los 50 tramos de peso × zona (USD) de DHL Emprende. */
    listZoneRates() {
      return client.from('dhl_zone_rates').select('*').order('weight_kg', { ascending: true }).then(must)
    },

    /** Cambia la tarifa base en USD de un tramo y zona. */
    async updateZoneRate(weightKg, zone, input) {
      if (!DHL_ZONES.includes(Number(zone))) throw new Error('La zona debe ser 1, 2, 3 o 4.')
      const parsed = parseUsd(input)
      if (!parsed.ok) throw new Error(parsed.error)
      return must(await client.from('dhl_zone_rates').update({ [`zone_${zone}_usd`]: parsed.value }).eq('weight_kg', weightKg).select('*').single())
    },

    /** Recargos y margen (public.dhl_settings, legible solo por el administrador). */
    getDhlSettings() {
      return client.from('dhl_settings').select('*').eq('id', 1).single().then(must)
    },

    /** Margen (dhl_settings) y peso por defecto (store_settings, lo usa el carrito). Devuelve las dos filas. */
    async updateDhlParams(form) {
      const parsed = parseDhlParams(form)
      if (!parsed.ok) throw new ValidationError(parsed.errors)
      const { margin_pct, dhl_default_item_weight_kg } = parsed.value
      const settings = must(await client.from('store_settings').update({ dhl_default_item_weight_kg }).eq('id', 1).select('*').single())
      const dhl = must(await client.from('dhl_settings').update({ margin_pct }).eq('id', 1).select('*').single())
      return { dhl, settings }
    },

    async deleteDhlRate(id) {
      must(await client.from('dhl_shipping_rates').delete().eq('id', id))
    },

    // ─────────────── Pedidos pagados en línea (public.orders, solo lectura: los escribe izipay-*) ───────────────

    /** Últimos pedidos, opcionalmente de un estado. */
    listOrders({ status = null, limit = 200 } = {}) {
      let q = client.from('orders').select('*').order('created_at', { ascending: false }).limit(limit)
      if (status) q = q.eq('status', status)
      return q.then(must)
    },

    /** Borra un pedido cerrado. La RLS solo deja borrar 'cancelled' / 'failed' / 'expired'. */
    async deleteOrder(id) {
      const rows = must(await client.from('orders').delete().eq('id', id).in('status', CLOSED_ORDER_STATUSES).select('id'))
      if (!rows.length) throw new Error('Solo se pueden borrar pedidos rechazados, cancelados o vencidos.')
      return rows[0].id
    },

    /** Borra todos los pedidos cerrados; devuelve los ids borrados. */
    async deleteClosedOrders() {
      return must(await client.from('orders').delete().in('status', CLOSED_ORDER_STATUSES).select('id')).map((r) => r.id)
    },

    // ─────────────── Cupones (public.coupons) y clientes (public.customer_profiles) ───────────────

    listCoupons() {
      return client.from('coupons').select('*').order('created_at', { ascending: false }).then(must)
    },

    /** Valida el formulario (parseCouponForm) y crea el cupón. Lanza ValidationError o Error legible. */
    async createCoupon(form) {
      const parsed = parseCouponForm(form)
      if (!parsed.ok) throw new ValidationError(parsed.errors)
      const { data, error } = await client.from('coupons').insert(parsed.value).select('*').single()
      if (error) {
        if (error.code === '23505') throw new Error(`Ya existe un cupón con el código ${parsed.value.code}.`)
        throw new Error(error.message)
      }
      return data
    },

    /** Cambios puntuales: activar/desactivar, visibilidad, sumar un uso registrado a mano. */
    async updateCoupon(id, patch) {
      const allowed = {}
      for (const k of ['is_active', 'show_to_members', 'requires_login']) if (k in patch) allowed[k] = !!patch[k]
      if ('used_count' in patch) allowed.used_count = Math.max(0, Math.floor(Number(patch.used_count) || 0))
      return must(await client.from('coupons').update(allowed).eq('id', id).select('*').single())
    },

    async deleteCoupon(id) {
      must(await client.from('coupons').delete().eq('id', id))
    },

    /** Todos los clientes registrados (la RLS solo se los muestra a is_admin()). */
    async listCustomers() {
      const rows = []
      for (let from = 0; ; from += 1000) {
        const data = must(await client.from('customer_profiles').select('*').order('created_at', { ascending: false }).range(from, from + 999))
        rows.push(...data)
        if (data.length < 1000) return rows
      }
    },

    /** Guarda un nuevo orden: changes = [{ id, sort_order }] (solo las filas que cambiaron). */
    async reorderBanners(changes) {
      for (const { id, sort_order } of changes) {
        must(await client.from('banners').update({ sort_order }).eq('id', id))
      }
    },
  }
  return api
}

export const AdminApiContext = createContext(null)
let defaultApi = null
export function useAdminApi() {
  const injected = useContext(AdminApiContext)
  if (injected) return injected
  defaultApi ??= createAdminApi()
  return defaultApi
}
