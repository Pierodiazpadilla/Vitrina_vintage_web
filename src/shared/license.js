// Licencia del producto: 'original' | 'replica' | 'licenciado' (columna license_type).
// is_original es el booleano legado: se usa solo si la fila todavía no trae license_type.

export const LICENSE_TYPES = ['original', 'replica', 'licenciado']

export const isLicenseType = (v) => LICENSE_TYPES.includes(v)

/** @returns {'original'|'replica'|'licenciado'|null} */
export function licenseOf(p) {
  if (isLicenseType(p?.license_type)) return p.license_type
  if (p?.is_original === true) return 'original'
  if (p?.is_original === false) return 'replica'
  return null
}

/** Booleano legado que corresponde a cada licencia (licenciado no se puede expresar: null). */
export function isOriginalFor(type) {
  if (type === 'original') return true
  if (type === 'replica') return false
  return null
}

/** Licencia sugerida desde el booleano legado (OCR, importador). */
export const licenseFromBool = (b) => (b === true ? 'original' : b === false ? 'replica' : null)

/** Clave de i18n de cada licencia. */
export const LICENSE_LABEL_KEYS = { original: 'product.original', replica: 'product.replica', licenciado: 'product.licensed' }
