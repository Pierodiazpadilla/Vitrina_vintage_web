// Etiquetas de datos (categorías, estados, entregas, pagos, países) en el idioma activo.
// `t` es el traductor de i18n: en español se usa el texto que ya viene en los datos.
import { CATEGORIES } from './catalogRules.js'
import { taxonName } from './taxonomy.js'
import { LOCATION_LABELS, countryName } from './checkoutRules.js'

export const TAG_LABELS = {
  sellado: 'Sellado',
  'set-a-pegar': 'Set a pegar',
  completo: 'Completo',
  incompleto: 'Incompleto',
  'tapa-dura': 'Tapa dura',
  'tapa-blanda': 'Tapa blanda',
  vacio: 'Álbum vacío',
  combo: 'Combo',
  sobres: 'Sobres',
}

/** Costo de envío mostrado en el resumen del pedido. */
export const SHIPPING_TEXT = {
  'punto-lima': 'Gratis',
  'motorizado-indrive': 'A cotizar por WhatsApp (se paga al recibir)',
  'motorizado-propio': 'Lo gestionas tú',
  olva: 'A cotizar por WhatsApp',
  shalom: 'Se paga en destino',
  dhl: 'A cotizar: referencial $55–80 USD',
}

/** Nombre de una categoría tal como está escrito en el gestor; el diccionario local solo si la base no la trae. */
export function categoryLabel(t, slug, categories, lang) {
  const row = categories?.find((c) => c.slug === slug)
  return taxonName(row, lang) || t(`category.${slug}`, null, CATEGORIES[slug] ?? slug)
}
/** Nombre de una etiqueta de estado: el del gestor (`rows`, grupo "estado"); si no está, el del diccionario. */
export function tagLabel(t, tag, rows, lang) {
  const row = rows?.find((r) => r.slug === tag && !r.parent_id)
  return taxonName(row, lang) || t(`tag.${tag}`, null, TAG_LABELS[tag] ?? tag)
}
export const locationLabel = (t, loc) => t(`location.${loc}`, null, LOCATION_LABELS[loc] ?? loc)
export const countryLabel = (t, code) => (code ? t(`country.${code}`, null, countryName(code)) : '')
export const shippingLabel = (t, id) => t(`shipping.${id}`, null, SHIPPING_TEXT[id] ?? '')

export const deliveryLabel = (t, d) => t(`delivery.${d.id}.label`, null, d.label)
export const deliveryNote = (t, d) => (d.shippingNote ? t(`delivery.${d.id}.note`, null, d.shippingNote) : null)
export const deliveryMessageNote = (t, d) => t(`delivery.${d.id}.message`, null, d.messageNote)

/** Tipo de documento; con "Otro", el nombre que escribió el comprador. */
export const documentLabel = (t, type, other) => (type === 'other' && other) || (type ? t(`document.${type}`, null, type) : '')

export const paymentLabel = (t, m) => t(`payment.${m.id}.label`, null, m.label)
export const paymentNote = (t, m) => (m.note ? t(`payment.${m.id}.note`, null, m.note) : null)

/** Nota del recargo (PayPal fuera de América, Western Union). */
export const surchargeNote = (t, paymentId, surcharge) =>
  (surcharge?.note ? t(`surcharge.${paymentId}`, null, surcharge.note) : null)

/** Chip de la navbar / acceso por categoría. */
export const navLabel = (t, item) =>
  (item.filters?.cat?.length === 1 ? categoryLabel(t, item.filters.cat[0]) : t(`nav.${item.id}`, null, item.label))
