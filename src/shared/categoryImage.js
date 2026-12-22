// Imagen de portada de una categoría ("Explora tu vitrina" y /admin → Categorías): UNA sola especificación.
// Sale de las ilustraciones verticales de public/images/categorias/ (originales 1787 × 3625 px, publicadas a 600 × 1217).

export const CATEGORY_IMAGE_SPEC = Object.freeze({
  /** Medida recomendada (px) y su relación. */
  width: 600,
  height: 1217,
  ratioText: '600:1217',
  /** Ancho mínimo recomendado: por debajo se ve borrosa en celulares de alta densidad. */
  minWidth: 400,
  /** Peso máximo: más que esto se bloquea (memoria de iPhone y datos móviles). */
  maxBytes: 1024 * 1024,
  /** Desvío de proporción tolerado antes de advertir que se recortará. */
  tolerance: 0.05,
  mime: 'image/webp',
  ext: '.webp',
})

/** Clase de Tailwind con la misma proporción (literal: Tailwind solo ve clases escritas completas). */
export const CATEGORY_ASPECT_CLASS = 'aspect-[600/1217]'

export const categoryAspect = () => CATEGORY_IMAGE_SPEC.width / CATEGORY_IMAGE_SPEC.height

/** "600 × 1217 px" */
export const categoryImageSize = () => `${CATEGORY_IMAGE_SPEC.width} × ${CATEGORY_IMAGE_SPEC.height} px`

/** "1 MB" */
export const categoryMaxWeight = () => `${Math.round(CATEGORY_IMAGE_SPEC.maxBytes / 1024 / 1024)} MB`

/** ¿Los primeros 12 bytes son un WebP real (RIFF….WEBP)? */
export function isWebpHeader(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes ?? [])
  if (b.length < 12) return false
  const ascii = (from, to) => String.fromCharCode(...b.subarray(from, to))
  return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
}

/**
 * Validación estricta antes de subir (bloquea): MIME image/webp, extensión .webp, cabecera RIFF…WEBP y peso máximo.
 * @param {{ name: string, type: string, size: number }} file
 * @param {Uint8Array} head  primeros bytes del archivo
 * @returns {string|null}  clave i18n del error o null
 */
export function categoryImageError(file, head) {
  const name = String(file?.name ?? '').toLowerCase()
  if (file?.type !== CATEGORY_IMAGE_SPEC.mime || !name.endsWith(CATEGORY_IMAGE_SPEC.ext) || !isWebpHeader(head)) {
    return 'admin.categories.image.notWebp'
  }
  if (!(file.size > 0) || file.size > CATEGORY_IMAGE_SPEC.maxBytes) return 'admin.categories.image.tooHeavy'
  return null
}

/**
 * Advertencias (no bloquean): proporción distinta (se recortará) o resolución menor a la mínima.
 * @returns {Array<{ key: string, values?: object }>}
 */
export function categoryImageWarnings(width, height) {
  const w = Number(width)
  const h = Number(height)
  if (!(w > 0) || !(h > 0)) return []
  const out = []
  const ratio = w / h
  if (Math.abs(ratio - categoryAspect()) / categoryAspect() > CATEGORY_IMAGE_SPEC.tolerance) {
    out.push({ key: 'admin.categories.image.warnRatio', values: { size: `${w} × ${h} px` } })
  }
  if (w < CATEGORY_IMAGE_SPEC.minWidth) {
    out.push({ key: 'admin.categories.image.warnSmall', values: { size: `${w} × ${h} px` } })
  }
  return out
}

/** Ruta única en el bucket catalog: categories/<slug>-<timestamp>.webp (sin cachés viejas en navegador ni CDN). */
export const categoryImagePath = (slug, now = Date.now()) =>
  `categories/${String(slug ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'categoria'}-${now}.webp`
