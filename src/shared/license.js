// Licencia del producto (columna license_type): slug de un filtro del grupo "licencia" del gestor (catalog_filters).
// is_original es el booleano legado: se usa solo si la fila todavía no trae license_type.

/** Licencias de respaldo, solo para cuando no se pudo leer el gestor. */
export const LICENSE_TYPES = ['original', 'remasterizado', 'licenciado']

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const isLicenseType = (v) => typeof v === 'string' && SLUG_RE.test(v)

/** @returns {string|null} slug de la licencia */
export function licenseOf(p) {
  if (isLicenseType(p?.license_type)) return p.license_type
  if (p?.is_original === true) return 'original'
  if (p?.is_original === false) return 'remasterizado'
  return null
}

/** Booleano legado que corresponde a cada licencia (las demás no se pueden expresar: null). */
export function isOriginalFor(type) {
  if (type === 'original') return true
  if (type === 'remasterizado') return false
  return null
}

/** Licencia sugerida desde el booleano legado (OCR, importador). */
export const licenseFromBool = (b) => (b === true ? 'original' : b === false ? 'remasterizado' : null)

/** Textos de respaldo, por si no hay un filtro con ese slug: en la ficha y en el filtro público. */
export const LICENSE_LABEL_KEYS = { original: 'product.original', remasterizado: 'product.remastered', licenciado: 'product.licensed' }
export const LICENSE_FILTER_KEYS = { original: 'filters.originals', remasterizado: 'filters.remastered', licenciado: 'filters.licensed' }
