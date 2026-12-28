// Taxonomía administrable (public.categories, public.subcategories, public.catalog_filters) y metadatos de producto.
// Funciones puras: validan formularios del panel y arman listas para los selectores.
import { normalizeText } from './text.js'
import { CATEGORIES } from './catalogRules.js'
import { LICENSE_LABEL_KEYS, LICENSE_TYPES, licenseOf } from './license.js'

/** Tipos de producto (mismo check que supabase/schema.sql). */
export const PRODUCT_TYPES = ['album', 'tazo', 'carta', 'otro']
export const DEFAULT_PRODUCT_TYPE = 'album'
export const PRODUCT_TYPE_KEYS = {
  album: 'admin.productType.album',
  tazo: 'admin.productType.tazo',
  carta: 'admin.productType.carta',
  otro: 'admin.productType.otro',
}

/** Variantes de la mascota (store_settings.mascot_variant). */
export const MASCOT_VARIANTS = ['christmas', 'normal']
export const DEFAULT_MASCOT_VARIANT = 'christmas'

/** Tablas por tipo de registro del gestor de taxonomía. */
export const TAXON_TABLES = { category: 'categories', subcategory: 'subcategories', filter: 'catalog_filters' }

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** "Para Ella ♥" → "para-ella" (sin tildes, solo a-z, 0-9 y guiones). */
export function slugify(value) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export const isSlug = (s) => SLUG_RE.test(String(s ?? ''))

/**
 * Valida el formulario de una categoría, subcategoría o filtro.
 * @param {'category'|'subcategory'|'filter'} kind
 * @returns {{ ok: true, value: object } | { ok: false, errors: string[] }}  (errores: claves de i18n)
 */
export function parseTaxonForm(kind, form = {}) {
  const errors = []
  const name_es = String(form.name_es ?? '').trim()
  const name_en = String(form.name_en ?? '').trim() || null
  const slug = String(form.slug ?? '').trim() ? slugify(form.slug) : slugify(name_es)
  if (!name_es) errors.push('admin.taxonomy.errors.nameRequired')
  else if (name_es.length > 80) errors.push('admin.taxonomy.errors.nameTooLong')
  if (name_en && name_en.length > 80) errors.push('admin.taxonomy.errors.nameTooLong')
  if (name_es && !isSlug(slug)) errors.push('admin.taxonomy.errors.slugInvalid')
  const sort = Number(form.sort_order)
  const value = {
    name_es,
    name_en,
    slug,
    sort_order: Number.isFinite(sort) ? Math.max(0, Math.floor(sort)) : 0,
    is_active: form.is_active === undefined ? true : !!form.is_active,
  }
  if (kind === 'category') value.image_url = String(form.image_url ?? '').trim() || null
  if (kind === 'subcategory') {
    if (!form.category_id) errors.push('admin.taxonomy.errors.parentRequired')
    value.category_id = form.category_id || null
  }
  if (kind === 'filter') {
    const group = slugify(form.filter_group || 'general')
    if (!isSlug(group)) errors.push('admin.taxonomy.errors.groupInvalid')
    value.filter_group = group
  }
  return errors.length ? { ok: false, errors: [...new Set(errors)] } : { ok: true, value }
}

const byOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.name_es).localeCompare(String(b.name_es), 'es')

/** Nombre en el idioma activo (sin traducción, el español). */
export const taxonName = (row, lang = 'es') => (lang === 'en' && String(row?.name_en ?? '').trim() ? row.name_en.trim() : row?.name_es ?? '')

/**
 * Categorías para un selector: las activas en orden, más la actual del producto aunque esté inactiva
 * (para no perderla al editar).
 */
export function categoryOptions(categories = [], current) {
  return [...categories]
    .filter((c) => c.is_active !== false || c.slug === current)
    .sort(byOrder)
}

/** Subcategorías de la categoría (por slug) elegida, activas o la actual. */
export function subcategoryOptions(categories = [], subcategories = [], categorySlug, currentId) {
  const parent = categories.find((c) => c.slug === categorySlug)
  if (!parent) return []
  return subcategories
    .filter((s) => s.category_id === parent.id && (s.is_active !== false || s.id === currentId))
    .sort(byOrder)
}

/** Filtros agrupados por filter_group: [{ group, filters }] en orden. Incluye los inactivos ya elegidos. */
export function groupFilters(filters = [], selected = []) {
  const groups = new Map()
  for (const f of [...filters].sort(byOrder)) {
    if (f.is_active === false && !selected.includes(f.id)) continue
    if (!groups.has(f.filter_group)) groups.set(f.filter_group, [])
    groups.get(f.filter_group).push(f)
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([group, list]) => ({ group, filters: list }))
}

/** Taxonomía de respaldo (sin base o en pruebas): las categorías fijas del importador. */
export function fallbackTaxonomy() {
  return {
    categories: Object.entries(CATEGORIES).map(([slug, name_es], i) => ({
      id: slug, slug, name_es, name_en: null, sort_order: (i + 1) * 10, is_active: true, image_url: null,
    })),
    subcategories: [],
    filters: [],
  }
}

/**
 * Grupos de filtros que reflejan campos propios del producto (no se eligen a mano en el formulario):
 * estado ↔ tags, licencia ↔ license_type, epoca ↔ era.
 */
export const BUILTIN_FILTER_GROUPS = ['estado', 'licencia', 'epoca']
export const isBuiltinFilter = (f) => BUILTIN_FILTER_GROUPS.includes(f?.filter_group)

/** Licencias del gestor (grupo "licencia") activas, en su orden. */
export const licenseFilters = (filters) => (Array.isArray(filters) ? filters : [])
  .filter((f) => f?.filter_group === 'licencia' && f.is_active !== false && isSlug(f.slug))
  .sort(byOrder)

/**
 * Slugs para el selector de licencia del panel: los activos del gestor, más el valor actual del producto aunque su
 * filtro esté inactivo o ya no exista (para no perderlo al editar). Sin licencias en el gestor, los valores anteriores.
 */
export function licenseOptions(filters, current) {
  const active = licenseFilters(filters).map((f) => f.slug)
  const slugs = active.length ? active : LICENSE_TYPES
  return current && !slugs.includes(current) ? [...slugs, current] : [...slugs]
}

/** Slugs para el filtro público: solo los activos del gestor (los de respaldo si no se pudo leer). */
export function publicLicenseOptions(filters) {
  const active = licenseFilters(filters).map((f) => f.slug)
  return active.length ? active : [...LICENSE_TYPES]
}

/** Nombre de una licencia: el del gestor; si no está, el texto de respaldo (`keys`); si no, su slug. */
export function licenseName(t, slug, filters, lang, keys = LICENSE_LABEL_KEYS) {
  const row = (filters ?? []).find((f) => f.filter_group === 'licencia' && f.slug === slug)
  if (row) return taxonName(row, lang)
  if (Object.hasOwn(keys, slug)) return t(keys[slug])
  return slug.charAt(0).toUpperCase() + slug.slice(1).replaceAll('-', ' ')
}

/** Slugs de los filtros incorporados que corresponden a los campos del producto. */
function builtinSlugs(product) {
  return {
    estado: new Set(product.tags ?? []),
    licencia: new Set(licenseOf(product) ? [licenseOf(product)] : []),
    epoca: new Set(product.era ? [product.era] : []),
  }
}

/**
 * filter_ids sincronizado con etiquetas, licencia y época: quita los incorporados que ya no aplican y agrega
 * los que sí (si existen en catalog_filters). Si la licencia del producto ya no tiene filtro (se renombró en el
 * gestor), conserva el que tenía: abrir y guardar no debe borrar ese vínculo. Los filtros adicionales elegidos a mano se conservan.
 * Devuelve la misma lista (mismo orden) si no cambia nada.
 */
export function syncBuiltinFilters(product = {}, filters = []) {
  const current = product.filter_ids ?? []
  if (!filters.length) return current
  const byId = new Map(filters.map((f) => [f.id, f]))
  const wanted = builtinSlugs(product)
  const license = licenseOf(product)
  const orphan = license != null && !filters.some((f) => f.filter_group === 'licencia' && f.slug === license)
  const kept = current.filter((id) => {
    const f = byId.get(id)
    return !isBuiltinFilter(f) || (orphan && f.filter_group === 'licencia')
  })
  const builtin = filters
    .filter((f) => isBuiltinFilter(f) && wanted[f.filter_group].has(f.slug))
    .sort((a, b) => a.filter_group.localeCompare(b.filter_group) || (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((f) => f.id)
  const next = [...kept, ...builtin]
  const same = next.length === current.length && next.every((id) => current.includes(id))
  return same ? current : next
}
