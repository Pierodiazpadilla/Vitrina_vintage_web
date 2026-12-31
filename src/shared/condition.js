// Estado del producto (Nuevo, Usado…). Las opciones viven en public.product_conditions y se gestionan desde el formulario
// del producto; products.condition guarda el slug, que no cambia al renombrar. Los textos libres de antes ("Set completo
// a pegar"…) siguen valiendo tal cual hasta que se elija una opción. No son las Etiquetas (grupo "estado" de catalog_filters).
import { slugify, taxonName } from './taxonomy.js'

/** Respaldo sin red ni caché: las mismas filas con las que nace la tabla. */
export const DEFAULT_CONDITIONS = [
  { slug: 'nuevo', name_es: 'Nuevo', name_en: 'New', sort_order: 10 },
  { slug: 'usado', name_es: 'Usado', name_en: 'Used', sort_order: 20 },
]

/** Opción de un valor guardado: por su slug, o por un texto que equivale a él ("NUEVO" → nuevo). Igual que condition_slug en la base. */
export function findCondition(value, rows = DEFAULT_CONDITIONS) {
  const slug = slugify(value)
  return slug ? rows.find((r) => r.slug === slug) : undefined
}

/** Valor para el selector: el slug de su opción; un texto anterior se devuelve sin cambios; vacío → ''. */
export const conditionValue = (value, rows) => findCondition(value, rows)?.slug ?? String(value ?? '').trim()

/** ¿Es un texto libre de antes (ni vacío ni una de las opciones)? */
export const isLegacyCondition = (value, rows) => conditionValue(value, rows) !== '' && !findCondition(value, rows)

/** Nombre de la opción en el idioma pedido; un texto anterior, tal cual. */
export const conditionName = (value, rows, lang = 'es') => taxonName(findCondition(value, rows), lang) || conditionValue(value, rows)

/** Lo que ve el cliente: la opción en su idioma; un texto anterior, con su traducción propia si la tiene. */
export function conditionLabel(product, rows, lang, text) {
  if (isLegacyCondition(product?.condition, rows)) return text(product, 'condition')
  return conditionName(product?.condition, rows, lang)
}

/** Slug para una opción nueva: si otra ya renombrada conserva ese slug, se numera ("nuevo-2"). */
export function newConditionSlug(name, rows = []) {
  const base = slugify(name)
  let slug = base
  for (let n = 2; base && rows.some((r) => r.slug === slug); n++) slug = `${base}-${n}`
  return slug
}
