// Cortesías (tabla public.courtesies): regalos de la tienda, independientes o ligados a un producto.

/** Cortesías visibles en la tienda, en su orden. */
export function activeCourtesies(list = []) {
  return (Array.isArray(list) ? list : [])
    .filter((c) => c && c.is_active && String(c.title_es ?? '').trim())
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))
}

/** Título o condiciones en el idioma activo; sin traducción, el español. field: 'title' | 'conditions' */
export function courtesyText(courtesy, field, lang) {
  const en = lang === 'en' ? String(courtesy?.[`${field}_en`] ?? '').trim() : ''
  return en || String(courtesy?.[`${field}_es`] ?? '').trim()
}

/** Lo que edita el formulario de producto sobre su cortesía (fila ligada o ninguna). */
export const courtesyForm = (row) => ({
  enabled: !!row?.is_active,
  conditions_es: row?.conditions_es ?? '',
  conditions_en: row?.conditions_en ?? '',
})

/** Foto subida a mano en Cortesías (carpeta catalog/courtesies/): no la pisa la del producto. */
export const isOwnCourtesyImage = (url) => String(url ?? '').includes('/courtesies/')

const trim = (v) => String(v ?? '').trim()

/**
 * Cambios que deja un producto en su cortesía al guardar (null = nada que hacer).
 * Encendida: crea o reactiva; título y foto siguen al producto salvo que se hayan personalizado en Cortesías.
 * Apagada: solo is_active = false, sin borrar nada.
 * @param {object} product   producto ya guardado
 * @param {object} form      courtesyForm editado
 * @param {object|null} row  cortesía ligada que hay en la base
 * @param {object} [before]  producto antes de guardar (para saber si el título era el suyo)
 */
export function courtesyPatch(product, form, row, before = {}) {
  if (!form.enabled) return row?.is_active ? { is_active: false } : null
  const follows = (es, productTitle) => !trim(es) || [productTitle, product.title].some((x) => trim(x) === trim(es))
  const patch = { is_active: true, conditions_es: trim(form.conditions_es), conditions_en: trim(form.conditions_en) || null }
  if (!row || follows(row.title_es, before?.title)) {
    patch.title_es = trim(product.title)
    patch.title_en = !row || follows(row.title_en, before?.title_en) ? trim(product.title_en) || null : row.title_en
  }
  if (!isOwnCourtesyImage(row?.image_url)) patch.image_url = product.images?.[0]?.full ?? product.image_url ?? null
  return patch
}

/** Limpia y valida el formulario de la pestaña Cortesías (parcial: solo las claves presentes). Lanza Error. */
export function toCourtesyPatch(form) {
  const patch = {}
  if ('title_es' in form) {
    patch.title_es = trim(form.title_es)
    if (!patch.title_es) throw new Error('Escribe el título de la cortesía.')
  }
  if ('conditions_es' in form) patch.conditions_es = trim(form.conditions_es)
  for (const k of ['title_en', 'conditions_en']) if (k in form) patch[k] = trim(form[k]) || null
  if ('is_active' in form) patch.is_active = !!form.is_active
  if ('sort_order' in form) patch.sort_order = Math.max(0, Math.floor(Number(form.sort_order) || 0))
  return patch
}
