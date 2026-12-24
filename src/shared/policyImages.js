// Reglas puras de las láminas de /politicas (tabla public.policy_images).

/** Pestañas de la guía, en su orden (los mismos id de features/policies/content.js). */
export const POLICY_SECTIONS = ['lima', 'envios-peru', 'internacional', 'preventas', 'garantia', 'cortesias', 'legal']
export const LABEL_MAX = 80
export const ALT_MAX = 500

/** Pestaña de la lámina; null = arriba de todas (también si la clave ya no existe: nunca se pierde). */
export const sectionOfImage = (image) => (POLICY_SECTIONS.includes(image?.section_key) ? image.section_key : null)

/** Láminas visibles en la tienda, en su orden. */
export function activePolicyImages(list) {
  return (Array.isArray(list) ? list : [])
    .filter((p) => p && p.is_active && p.image_url)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))
}

/** Limpia lo que viene del formulario (solo las claves presentes). Lanza Error si la etiqueta queda vacía. */
export function toPolicyImagePatch(form) {
  const patch = {}
  if ('label' in form) {
    patch.label = String(form.label ?? '').trim().slice(0, LABEL_MAX)
    if (!patch.label) throw new Error('Escribe la etiqueta de la lámina.')
  }
  if ('alt_text' in form) patch.alt_text = String(form.alt_text ?? '').trim().slice(0, ALT_MAX) || null
  if ('section_key' in form) patch.section_key = sectionOfImage(form)
  if ('is_active' in form) patch.is_active = !!form.is_active
  if ('sort_order' in form) patch.sort_order = Math.max(0, Math.floor(Number(form.sort_order) || 0))
  return patch
}
