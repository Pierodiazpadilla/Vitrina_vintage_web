// Panel "Filtros" de la tienda, armado en /admin (public.filter_groups y public.catalog_filters).
// Tres niveles: grupo → opción → subopción. Un panel es una lista de grupos, cada uno con `options` y estas con `children`.
//
// De dónde sale cada opción (group.source):
//   category → products.category y subcategory_id (tablas categories / subcategories)
//   license, era, tags → columnas del producto   ·   purchase → preventa y campaña
//   year, price → rangos [range_min, range_max] (null = extremo abierto)   ·   custom → products.filter_ids
// Las subopciones (salvo las de categoría) se asignan siempre con products.filter_ids.
//
// Filtros activos (URL): los de siempre (cat, sub, orig, era, tags, preorder, discount) y `f`, una lista de
// "grupo.opcion" para rangos, subopciones y grupos propios: f=anio.1990-1999,licencia.licenciado-navarrete
import { licenseOf } from './license.js'
import { inPromo } from './promo.js'
import { unitPrice } from './pricing.js'
import { NEW_GROUP_SOURCES, isSlug } from './taxonomy.js'

const opt = (slug, name_es, name_en, extra = {}) => ({ slug, name_es, name_en, ...extra })
const range = (slug, name_es, name_en, range_min, range_max) => opt(slug, name_es, name_en, { range_min, range_max })

/** Estructura de respaldo (sin red ni caché): la misma que dejan las migraciones 20261228170000_filter_panel.sql
 *  y 20261230120000_filter_panel_order.sql. */
const DEFAULT_GROUPS = [
  { slug: 'compra', name_es: 'OCASIÓN', name_en: 'OCCASION', source: 'purchase', options: [opt('preventas', 'PREVENTAS', 'PREORDERS'), opt('ofertas', 'OFERTAS', 'DEALS')] },
  { slug: 'precio', name_es: 'Precio', name_en: 'Price', source: 'price', options: [] },
  { slug: 'categoria', name_es: 'Categorías', name_en: 'Categories', source: 'category', options: [] },
  {
    slug: 'licencia', name_es: 'Edición', name_en: 'Edition', source: 'license', options: [
      opt('original', 'Original', 'Original'), opt('licenciado', 'Licenciado', 'Licensed'),
      opt('remasterizado', 'Remasterizado', 'Remastered'), opt('sin-licencia', 'Sin Licencia', 'Unlicensed'),
    ],
  },
  { slug: 'epoca', name_es: 'Época', name_en: 'Era', source: 'era', in_panel: false, options: [opt('retro', 'Retro', 'Retro'), opt('moderna', 'Moderna', 'Modern')] },
  {
    slug: 'anio', name_es: 'Año', name_en: 'Year', source: 'year', options: [
      range('antes-de-1990', 'Antes de 1990', 'Before 1990', null, 1989), range('1990-1999', '1990–1999', '1990–1999', 1990, 1999),
      range('2000-2009', '2000–2009', '2000–2009', 2000, 2009), range('2010-2019', '2010–2019', '2010–2019', 2010, 2019),
      range('2020-en-adelante', '2020+', '2020+', 2020, null),
    ],
  },
  {
    slug: 'estado', name_es: 'Estado', name_en: 'Condition', source: 'tags', options: [
      opt('sellado', 'Sellado', 'Sealed'), opt('completo', 'Completo', 'Complete'), opt('set-a-pegar', 'Set a pegar', 'Sticker set to paste'),
      opt('incompleto', 'Incompleto', 'Incomplete', { in_panel: false }), opt('tapa-dura', 'Tapa dura', 'Hardcover'),
      opt('tapa-blanda', 'Tapa blanda', 'Softcover'), opt('vacio', 'Álbum vacío', 'Empty album', { in_panel: false }),
      opt('combo', 'Combo', 'Bundle'), opt('sobres', 'Sobres', 'Packs'),
    ],
  },
]

export const RANGE_SOURCES = NEW_GROUP_SOURCES.filter((s) => s !== 'custom')
const SUBFILTER_SOURCES = ['license', 'tags', 'custom']
/** Grupos donde se pueden crear opciones: Época y OCASIÓN dependen de campos fijos y Categoría tiene su propia pestaña. */
export const canAddOptions = (group) => ['license', 'tags', 'custom', ...RANGE_SOURCES].includes(group.source)
export const canAddChildren = (group) => SUBFILTER_SOURCES.includes(group.source)
export const isRangeGroup = (group) => RANGE_SOURCES.includes(group.source)

const byOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.name_es).localeCompare(String(b.name_es), 'es')
const bound = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const text = (v) => String(v ?? '').trim()

/** Filas de filter_groups + catalog_filters → panel ordenado. Los grupos del sistema que falten van ocultos. */
export function buildPanel(groups = [], filters = []) {
  const valid = (r) => r && isSlug(r.slug) && text(r.name_es)
  const rows = filters.filter((f) => valid(f) && f.is_active !== false).map((f) => ({
    ...f, name_es: text(f.name_es), name_en: text(f.name_en) || null, parent_id: f.parent_id ?? null,
    range_min: bound(f.range_min), range_max: bound(f.range_max), in_panel: f.in_panel !== false,
  })).sort(byOrder)
  const list = groups.filter(valid).sort(byOrder).map((g) => {
    const own = rows.filter((f) => f.filter_group === g.slug)
    return {
      ...g, name_es: text(g.name_es), name_en: text(g.name_en) || null, in_panel: g.in_panel !== false,
      options: own.filter((f) => !f.parent_id).map((f) => ({ ...f, children: own.filter((c) => c.parent_id === f.id) })),
    }
  })
  const missing = DEFAULT_GROUPS.filter((d) => !list.some((g) => g.source === d.source && (g.is_system || g.slug === d.slug)))
  return [...list, ...missing.map((g) => normalizeDefault({ ...g, in_panel: false }))]
}

function normalizeDefault(g) {
  const options = g.options.map((o, i) => ({ range_min: null, range_max: null, in_panel: true, ...o, filter_group: g.slug, parent_id: null, sort_order: (i + 1) * 10, children: [] }))
  return { in_panel: true, is_system: true, ...g, options }
}
export const DEFAULT_PANEL = DEFAULT_GROUPS.map(normalizeDefault)

/** El grupo Categoría toma sus opciones de las categorías públicas (con sus subcategorías). */
export function withCategories(panel, categories = []) {
  return panel.map((g) => (g.source !== 'category' ? g : {
    ...g,
    options: categories.map((c) => ({ ...c, in_panel: true, children: (c.subcategories ?? []).map((s) => ({ ...s, in_panel: true })) })),
  }))
}

// ───────────────────────── Producto ↔ opción ─────────────────────────

/** Rango con extremos abiertos; sin valor (año o precio vacío) no entra en ninguno. */
export function inRange(value, { range_min: min, range_max: max }) {
  if (value == null || value === '') return false
  const n = Number(value)
  return Number.isFinite(n) && (min == null || n >= min) && (max == null || n <= max)
}

const hasId = (p, o) => o.id != null && (p.filter_ids ?? []).includes(o.id)

/** ¿El producto tiene esta opción de primer nivel? */
export function matchOption(source, o, p, promo) {
  switch (source) {
    case 'category': return p.category === o.slug
    case 'license': return licenseOf(p) === o.slug
    case 'era': return p.era === o.slug
    case 'tags': return (p.tags ?? []).includes(o.slug)
    case 'year': return inRange(p.year, o)
    case 'price': return inRange(unitPrice(p), o)
    case 'purchase': return o.slug === 'preventas' ? !!p.is_preorder : o.slug === 'ofertas' && inPromo(p, promo)
    default: return hasId(p, o) || (o.children ?? []).some((c) => hasId(p, c))
  }
}

/** ¿El producto tiene esta subopción? Exige también la opción padre: un vínculo suelto no cuenta. */
export const matchChild = (source, o, child, p, promo) =>
  (source === 'category' ? p.subcategory === child.slug : matchOption(source, o, p, promo) && hasId(p, child))

// ───────────────────────── Selección (estado de los filtros) ─────────────────────────

const LIST_KEYS = { category: 'cat', license: 'orig', era: 'era', tags: 'tags' }
const FLAG_KEYS = { preventas: 'preorder', ofertas: 'discount' }
export const asList = (v) => (Array.isArray(v) ? v : v ? [v] : [])
/** orig y era: un valor suelto se guarda como texto (enlaces y estantes de siempre); varios, como lista. */
export const oneOrMany = (list) => (list.length > 1 ? list : list[0])
const token = (group, slug) => `${group.slug}.${slug}`

const TOKEN_RE = /^[a-z0-9-]+\.[a-z0-9-]+$/
export const isFilterToken = (s) => {
  if (!TOKEN_RE.test(s)) return false
  const [group, slug] = s.split('.')
  return isSlug(group) && isSlug(slug)
}

/** Opciones de primer nivel y subopciones marcadas de un grupo: { tops: slug[], subs: slug[] }. */
export function selectionOf(group, filters = {}) {
  const prefix = `${group.slug}.`
  const extra = (filters.f ?? []).filter((x) => x.startsWith(prefix)).map((x) => x.slice(prefix.length))
  const children = new Set(group.options.flatMap((o) => (o.children ?? []).map((c) => c.slug)))
  const subs = extra.filter((s) => children.has(s))
  let tops = extra.filter((s) => group.options.some((o) => o.slug === s))
  if (group.source === 'purchase') tops = [...tops, ...Object.keys(FLAG_KEYS).filter((s) => filters[FLAG_KEYS[s]])]
  else if (LIST_KEYS[group.source]) tops = [...asList(filters[LIST_KEYS[group.source]]), ...tops]
  if (group.source === 'category') subs.push(...asList(filters.sub))
  return { tops: [...new Set(tops)], subs: [...new Set(subs)] }
}

const without = (list, slugs) => {
  const next = asList(list).filter((x) => !slugs.includes(x))
  return next.length ? next : undefined
}

function removeSlugs(filters, group, tops, subs) {
  const next = { ...filters, f: without(filters.f, [...tops, ...subs].map((s) => token(group, s))) }
  const key = LIST_KEYS[group.source]
  if (key) {
    const rest = without(filters[key], tops)
    next[key] = rest && ['orig', 'era'].includes(key) ? oneOrMany(rest) : rest
  }
  if (group.source === 'purchase') for (const s of tops) next[FLAG_KEYS[s]] = undefined
  if (group.source === 'category') next.sub = without(filters.sub, subs)
  return next
}

/** Quita una opción o subopción (chip de filtro activo). */
export const clearOption = (filters, group, slug, isChild = false) => removeSlugs(filters, group, isChild ? [] : [slug], isChild ? [slug] : [])

/** Casilla de una opción: al desmarcarla se van también sus subopciones. */
export function toggleOption(filters, group, option) {
  const { tops } = selectionOf(group, filters)
  const own = (option.children ?? []).map((c) => c.slug)
  if (tops.includes(option.slug)) return removeSlugs(filters, group, [option.slug], own)
  // Categoría entera y sus subcategorías se excluyen, como siempre
  const base = group.source === 'category' ? removeSlugs(filters, group, [], own) : filters
  if (group.source === 'purchase') return { ...base, [FLAG_KEYS[option.slug]]: true }
  const key = LIST_KEYS[group.source]
  if (!key) return { ...base, f: [...asList(base.f), token(group, option.slug)] }
  const list = [...asList(base[key]), option.slug]
  return { ...base, [key]: ['orig', 'era'].includes(key) ? oneOrMany(list) : list }
}

/** Casilla de una subopción. */
export function toggleChild(filters, group, option, child) {
  if (selectionOf(group, filters).subs.includes(child.slug)) return removeSlugs(filters, group, [], [child.slug])
  if (group.source === 'category') {
    const base = removeSlugs(filters, group, [option.slug], [])
    return { ...base, sub: [...asList(base.sub), child.slug] }
  }
  return { ...filters, f: [...asList(filters.f), token(group, child.slug)] }
}

/**
 * Condición de un grupo, o null si no tiene nada marcado.
 *  - Solo el padre: todos sus productos. Con subopciones marcadas bajo él, se restringe a esas aunque él también lo esté.
 *  - Entre opciones del mismo nivel se suma (O); en Estado se exigen todas (Y).
 */
function groupTest(group, filters, promo) {
  const { tops, subs } = selectionOf(group, filters)
  if (!tops.length && !subs.length) return null
  const tests = []
  const restricted = new Set()
  const known = new Set()
  for (const o of group.options) {
    const own = (o.children ?? []).filter((c) => subs.includes(c.slug))
    if (!own.length) continue
    restricted.add(o.slug)
    own.forEach((c) => known.add(c.slug))
    tests.push((p) => own.some((c) => matchChild(group.source, o, c, p, promo)))
  }
  // Subcategoría de un enlace que el panel no conoce (o sin categorías cargadas)
  for (const s of subs) if (!known.has(s)) tests.push((p) => p.subcategory === s)
  for (const s of tops) {
    if (restricted.has(s)) continue
    const o = group.options.find((x) => x.slug === s) ?? { slug: s, children: [] }
    tests.push((p) => matchOption(group.source, o, p, promo))
  }
  return group.source === 'tags' ? (p) => tests.every((t) => t(p)) : (p) => tests.some((t) => t(p))
}

/** Condiciones de todos los grupos con algo marcado (también los ocultos: un enlace antiguo sigue valiendo). */
export const panelTests = (panel, filters, promo) => panel.map((g) => groupTest(g, filters, promo)).filter(Boolean)
