// Búsqueda, filtros y orden del catálogo en memoria.
import { normalizeText } from './text.js'
import { CATEGORIES } from './catalogRules.js'
import { isLicenseType } from './license.js'
import { DEFAULT_PANEL, isFilterToken, oneOrMany, panelTests } from './filterPanel.js'
import { unitPrice } from './pricing.js'
import { DEFAULT_PRODUCT_TYPE, PRODUCT_TYPES } from './taxonomy.js'

const VISIBLE = new Set(['published', 'sold'])
const compactCode = (s) => normalizeText(s).replace(/[\s-]/g, '')

function haystack(p) {
  // incluye el título en inglés: quien navega en EN también encuentra por ese nombre
  return normalizeText([p.code, p.title, p.title_en, p.editorial, CATEGORIES[p.category], p.year].filter(Boolean).join(' '))
}

/** Coincidencia exacta de código primero; luego productos que contienen todos los términos. */
export function searchProducts(products, query) {
  const q = normalizeText(query)
  if (!q) return products
  const tokens = q.split(' ')
  const qCode = compactCode(query)
  const exact = []
  const rest = []
  for (const p of products) {
    if (compactCode(p.code) === qCode) exact.push(p)
    else if (tokens.every((t) => haystack(p).includes(t))) rest.push(p)
  }
  return [...exact, ...rest]
}

/**
 * filters: { q, cat[], sub[], orig, era, tags[], preorder, discount, f[], year, type, most, min, max, sold }
 * Los grupos del panel (cat, sub, orig, era, tags, preorder, discount y f) se resuelven en shared/filterPanel.js: dentro
 * de un grupo se suma (O; Estado exige todas) y entre grupos se cruza (Y). orig y era admiten un valor o una lista.
 * discount es la campaña ("Ofertas"): `promo` son los ajustes promo_* de la tienda (ver shared/promo.js).
 * sub compara con product.subcategory (slug; ver withSubcategorySlugs en lib/categories.js).
 * year (un año exacto) ya no está en el panel: se conserva por los enlaces antiguos.
 */
export function filterProducts(products, filters = {}, promo = undefined, panel = DEFAULT_PANEL) {
  const base = filters.q ? searchProducts(products, filters.q) : products
  const tests = panelTests(panel, filters, promo)
  return base.filter((p) => {
    if (!VISIBLE.has(p.status)) return false
    if (p.status === 'sold' && !filters.sold) return false
    if (!tests.every((test) => test(p))) return false
    if (filters.year != null && Number(p.year) !== filters.year) return false
    if (filters.type && (p.product_type || DEFAULT_PRODUCT_TYPE) !== filters.type) return false
    if (filters.most && !p.is_most_requested) return false
    if (filters.min != null || filters.max != null) {
      const price = unitPrice(p)
      if (price == null) return false
      if (filters.min != null && price < filters.min) return false
      if (filters.max != null && price > filters.max) return false
    }
    return true
  })
}

const time = (p) => {
  const ms = Date.parse(p.published_at ?? '')
  return Number.isNaN(ms) ? null : ms
}
/** El nombre que se ve en la tarjeta: la traducción si la hay. */
const shownTitle = (p, lang) => String((lang === 'en' && p.title_en) || p.title || '').trim()
const byTitle = (a, b, lang) => shownTitle(a, lang).localeCompare(shownTitle(b, lang), lang, { sensitivity: 'base' })
/** Desempate fijo: sin él, a igual fecha o nombre mandaría el orden en que respondió la base. */
const byCode = (a, b) => String(a.code ?? '').localeCompare(String(b.code ?? ''), 'es', { numeric: true })

/** Las claves viajan en la URL (?sort=): no renombrarlas. Sin fecha o sin precio, al final en ambos sentidos. */
const SORTS = {
  new: (a, b) => nullsLast(time(a), time(b), (x, y) => y - x) || byCode(a, b),
  old: (a, b) => nullsLast(time(a), time(b), (x, y) => x - y) || byCode(a, b),
  'price-asc': (a, b) => nullsLast(unitPrice(a), unitPrice(b), (x, y) => x - y),
  'price-desc': (a, b) => nullsLast(unitPrice(a), unitPrice(b), (x, y) => y - x),
  discount: (a, b) => (Number(b.discount_percent) || 0) - (Number(a.discount_percent) || 0),
  'name-asc': (a, b, lang) => byTitle(a, b, lang) || byCode(a, b),
  'name-desc': (a, b, lang) => byTitle(b, a, lang) || byCode(a, b),
}

/** Opciones del selector, en su orden; la primera es la de por defecto. */
export const SORT_IDS = Object.keys(SORTS)
/** Solo al buscar: el orden de searchProducts. Es la ausencia de ?sort=, nunca se escribe en la URL. */
export const RELEVANCE = 'relevance'
export const isSearching = (filters) => Boolean(filters.q?.trim())
/** Opciones que corresponden ahora; la primera es siempre la de por defecto. */
export const sortOptions = (filters) => (isSearching(filters) ? [RELEVANCE, ...SORT_IDS] : SORT_IDS)

function nullsLast(a, b, cmp) {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  return cmp(a, b)
}

/** Ordena sin mutar; los vendidos siempre al final. lang: idioma del orden alfabético. */
export function sortProducts(products, sort = 'new', lang = 'es') {
  const cmp = SORTS[sort] ?? SORTS.new
  return [...products].sort((a, b) => {
    const soldA = a.status === 'sold' ? 1 : 0
    const soldB = b.status === 'sold' ? 1 : 0
    return soldA - soldB || cmp(a, b, lang)
  })
}

// ───────────────────────── URL ─────────────────────────

const LIST_KEYS = ['cat', 'sub', 'tags']
const FLAG_KEYS = ['preorder', 'discount', 'most', 'sold']
const NUM_KEYS = ['min', 'max', 'year']
const ERAS = ['retro', 'moderna']
const ENUMS = { type: PRODUCT_TYPES, sort: SORT_IDS }

export function filtersFromParams(params) {
  const f = {}
  const q = params.get('q')
  if (q && q.trim()) f.q = q
  for (const key of LIST_KEYS) {
    const v = params.get(key)
    if (v) f[key] = v.split(',').filter(Boolean)
  }
  for (const key of FLAG_KEYS) if (params.get(key) === '1') f[key] = true
  for (const key of NUM_KEYS) {
    const v = params.get(key)
    if (v != null && v !== '' && Number.isFinite(Number(v))) f[key] = Number(v)
  }
  // Uno o varios valores. Las licencias salen del gestor de filtros: vale cualquier slug
  const some = (key, valid) => oneOrMany((params.get(key) ?? '').split(',').filter(valid))
  const orig = some('orig', isLicenseType)
  if (orig) f.orig = orig
  const era = some('era', (v) => ERAS.includes(v))
  if (era) f.era = era
  const tokens = (params.get('f') ?? '').split(',').filter(isFilterToken)
  if (tokens.length) f.f = tokens
  for (const [key, allowed] of Object.entries(ENUMS)) {
    const v = params.get(key)
    if (allowed.includes(v)) f[key] = v
  }
  return f
}

export function filtersToParams(filters = {}) {
  const params = new URLSearchParams()
  if (filters.q && filters.q.trim()) params.set('q', filters.q)
  for (const key of LIST_KEYS) if (filters[key]?.length) params.set(key, filters[key].join(','))
  for (const key of FLAG_KEYS) if (filters[key]) params.set(key, '1')
  for (const key of NUM_KEYS) if (filters[key] != null) params.set(key, String(filters[key]))
  for (const key of ['orig', 'era']) if (filters[key]?.length) params.set(key, String(filters[key]))
  if (filters.type) params.set('type', filters.type)
  // El orden por defecto no se escribe: relevancia al buscar; el más reciente sin búsqueda
  // Con `q: undefined` explícito se está quitando la búsqueda (× del buscador, su chip): su orden se va con ella
  const searchRemoved = 'q' in filters && !isSearching(filters)
  const isDefault = filters.sort === sortOptions(filters)[0]
  if (SORT_IDS.includes(filters.sort) && !isDefault && !searchRemoved) params.set('sort', filters.sort)
  if (filters.f?.length) params.set('f', filters.f.join(','))
  return params
}
