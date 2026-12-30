// Estado del producto (products.condition): Nuevo o Usado. Los textos libres de antes ("Set completo a pegar"…)
// siguen valiendo tal cual hasta que se elija uno de los dos en /admin.
export const CONDITIONS = ['Nuevo', 'Usado']
const LABEL_KEYS = { Nuevo: 'condition.new', Usado: 'condition.used' }

/** "NUEVO" → "Nuevo"; un texto anterior se devuelve sin cambios; vacío → ''. */
export function conditionValue(value) {
  const text = String(value ?? '').trim()
  return CONDITIONS.find((c) => c.toLowerCase() === text.toLowerCase()) ?? text
}

/** ¿Es un texto libre de antes (ni vacío, ni Nuevo, ni Usado)? */
export const isLegacyCondition = (value) => {
  const text = conditionValue(value)
  return text !== '' && !CONDITIONS.includes(text)
}

/** Lo que ve el cliente: Nuevo / Usado en su idioma; un texto anterior, con su traducción propia si la tiene. */
export function conditionLabel(t, product, text) {
  const value = conditionValue(product?.condition)
  if (LABEL_KEYS[value]) return t(LABEL_KEYS[value])
  return value && text(product, 'condition')
}
