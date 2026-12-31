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

/** Tipos que se pueden elegir al crear un grupo de filtros; los demás son del sistema (uno de cada uno). */
export const NEW_GROUP_SOURCES = ['custom', 'year', 'price']

/** Tablas por tipo de registro del gestor de taxonomía. */
export const TAXON_TABLES = { category: 'categories', subcategory: 'subcategories', filter: 'catalog_filters', group: 'filter_groups', condition: 'product_conditions' }

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** "Para Ella ♥" → "para-ella" (sin tildes, solo a-z, 0-9 y guiones). */
export function slugify(value) {
  return normalizeText(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export const isSlug = (s) => SLUG_RE.test(String(s ?? ''))

/**
 * Valida el formulario de una categoría, subcategoría, filtro, grupo de filtros o estado del producto.
 * Filtro: `parent_id` + `parent_slug` lo hacen subfiltro (su slug automático lleva el del padre, para poder repetir
 * "Otros" en varias opciones); con `ranged`, range_min / range_max (vacío = extremo abierto).
 * @param {'category'|'subcategory'|'filter'|'group'|'condition'} kind
 * @returns {{ ok: true, value: object } | { ok: false, errors: string[] }}  (errores: claves de i18n)
 */
export function parseTaxonForm(kind, form = {}) {
  const errors = []
  const name_es = String(form.name_es ?? '').trim()
  const name_en = String(form.name_en ?? '').trim() || null
  const own = slugify(name_es)
  const auto = kind === 'filter' && form.parent_slug && own ? `${form.parent_slug}-${own}` : own
  const slug = String(form.slug ?? '').trim() ? slugify(form.slug) : auto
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
    if ('in_panel' in form) value.in_panel = !!form.in_panel
    if ('parent_id' in form) value.parent_id = form.parent_id || null
    if (form.ranged) {
      const [min, max] = [form.range_min, form.range_max].map(parseBound)
      if (Number.isNaN(min) || Number.isNaN(max)) errors.push('admin.taxonomy.errors.rangeInvalid')
      else if (min == null && max == null) errors.push('admin.taxonomy.errors.rangeRequired')
      else if (min != null && max != null && min > max) errors.push('admin.taxonomy.errors.rangeOrder')
      Object.assign(value, { range_min: min, range_max: max })
    }
  }
  if (kind === 'group' || kind === 'condition') delete value.is_active
  if (kind === 'group') {
    value.source = NEW_GROUP_SOURCES.includes(form.source) ? form.source : 'custom'
    value.in_panel = form.in_panel === undefined ? true : !!form.in_panel
  }
  return errors.length ? { ok: false, errors: [...new Set(errors)] } : { ok: true, value }
}

/** Extremo de un rango: entero ≥ 0, null si está vacío (abierto) o NaN si no es válido. */
function parseBound(v) {
  if (v == null || String(v).trim() === '') return null
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 && n <= 1000000 ? n : NaN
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
    groups: [],
  }
}

/**
 * Grupos de filtros que reflejan campos propios del producto (no se eligen a mano en el formulario):
 * estado ↔ tags, licencia ↔ license_type, epoca ↔ era.
 */
export const BUILTIN_FILTER_GROUPS = ['estado', 'licencia', 'epoca']
export const isBuiltinFilter = (f) => BUILTIN_FILTER_GROUPS.includes(f?.filter_group)

/** Grupos del sistema que no se asignan a mano: rangos, preventa y campaña salen de otros campos. */
const DERIVED_FILTER_GROUPS = ['categoria', 'anio', 'precio', 'compra']
const isDerivedFilter = (f) => DERIVED_FILTER_GROUPS.includes(f?.filter_group) || f?.range_min != null || f?.range_max != null
/** Filtros de grupos propios: los que se eligen a mano en "Filtros adicionales". */
export const isExtraFilter = (f) => !isBuiltinFilter(f) && !isDerivedFilter(f)

/** Subfiltros activos de una opción (o los ya elegidos), en orden. */
export const childFilters = (filters = [], parentId, selected = []) => filters
  .filter((f) => parentId != null && f.parent_id === parentId && (f.is_active !== false || selected.includes(f.id)))
  .sort(byOrder)

/** Licencias del gestor (grupo "licencia") activas, en su orden, sin sus subfiltros. */
export const licenseFilters = (filters) => (Array.isArray(filters) ? filters : [])
  .filter((f) => f?.filter_group === 'licencia' && !f.parent_id && f.is_active !== false && isSlug(f.slug))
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
 * Un subfiltro ("Navarrete") solo se conserva mientras el producto tenga su opción padre ("Licenciado"); los rangos y
 * los de Compra nunca se guardan en el producto.
 * Devuelve la misma lista (mismo orden) si no cambia nada.
 */
export function syncBuiltinFilters(product = {}, filters = []) {
  const current = product.filter_ids ?? []
  if (!filters.length) return current
  const byId = new Map(filters.map((f) => [f.id, f]))
  const wanted = builtinSlugs(product)
  const license = licenseOf(product)
  const orphan = license != null && !filters.some((f) => f.filter_group === 'licencia' && !f.parent_id && f.slug === license)
  const hasParent = (parent) => (isBuiltinFilter(parent) ? wanted[parent.filter_group].has(parent.slug) : current.includes(parent?.id))
  const kept = current.filter((id) => {
    const f = byId.get(id)
    if (f?.parent_id) return hasParent(byId.get(f.parent_id))
    if (f && isDerivedFilter(f)) return false
    return !isBuiltinFilter(f) || (orphan && f.filter_group === 'licencia')
  })
  const builtin = filters
    .filter((f) => isBuiltinFilter(f) && !f.parent_id && wanted[f.filter_group].has(f.slug))
    .sort((a, b) => a.filter_group.localeCompare(b.filter_group) || (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((f) => f.id)
  const next = [...kept, ...builtin]
  const same = next.length === current.length && next.every((id) => current.includes(id))
  return same ? current : next
}
