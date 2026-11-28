// i18n sin dependencias: diccionarios es/en, traducción con respaldo y textos de producto con fallback.
import es from './es.js'
import en from './en.js'

export const LANGS = ['es', 'en']
export const DEFAULT_LANG = 'es'
export const MESSAGES = { es, en }

export const isLang = (l) => LANGS.includes(l)

/**
 * Traduce `key`: idioma pedido → español → `fallback` (texto que ya viene en los datos) → la clave.
 * Los valores pueden ser texto o funciones que reciben `vars`.
 */
export function translate(lang, key, vars, fallback) {
  const dict = MESSAGES[lang] ?? MESSAGES[DEFAULT_LANG]
  let value = dict[key]
  if (value === undefined && lang !== DEFAULT_LANG) value = MESSAGES[DEFAULT_LANG][key]
  if (value === undefined) value = fallback ?? key
  return typeof value === 'function' ? value(vars ?? {}) : value
}

const cache = new Map()
/** t(key, vars?, fallback?) atado a un idioma. */
export function translator(lang = DEFAULT_LANG) {
  const l = isLang(lang) ? lang : DEFAULT_LANG
  if (!cache.has(l)) cache.set(l, (key, vars, fallback) => translate(l, key, vars, fallback))
  return cache.get(l)
}

/** Campos de producto con traducción opcional (columnas *_en de public.products). */
export const TRANSLATABLE_FIELDS = ['title', 'extras', 'condition']

/** Texto del producto en el idioma activo; sin traducción cargada, el español. */
export function localized(product, field, lang = DEFAULT_LANG) {
  if (!product) return ''
  if (lang !== DEFAULT_LANG) {
    const translated = product[`${field}_${lang}`]
    if (typeof translated === 'string' && translated.trim()) return translated.trim()
  }
  return product[field]
}
