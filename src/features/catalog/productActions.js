// Qué botón principal lleva cada producto, según su estado. Una sola fuente para tarjeta, hero y detalle.
import { isPriceOnRequest, listPrice, unitPrice } from '../../shared/pricing.js'
import { buildProductMessage, waLink } from '../../shared/whatsapp.js'
import { formatPen } from '../../shared/currency.js'
import { translator } from '../../shared/i18n/index.js'

/** @param {{ lang?, currency?, rate? }} [locale]  idioma y moneda del botón y del mensaje */
export function primaryAction(product, variant = null, locale = {}) {
  let kind = 'pedir'
  if (product.status === 'sold') kind = 'avisar'
  else if (isPriceOnRequest(product)) kind = 'consultar'
  else if (product.is_preorder) kind = 'reservar'
  const t = translator(locale.lang)
  return {
    kind,
    label: t(`action.${kind}.label`),
    short: t(`action.${kind}.short`),
    href: waLink(buildProductMessage(product, { variant, kind, ...locale })),
  }
}

/** Se puede sumar a la lista: no vendido, con precio. */
export const canAddToList = (p) => p.status !== 'sold' && !isPriceOnRequest(p)

export const hasVariants = (p) => (p.variants ?? []).length > 0

/** Precio mostrado: final, de lista (si hay descuento) y si es "desde" (varias versiones). */
export function displayPrice(product, variant = null) {
  if (isPriceOnRequest(product)) return { onRequest: true }
  if (!variant && hasVariants(product)) {
    const finals = product.variants.map((v) => unitPrice(product, v.label)).filter((n) => n != null)
    const lists = product.variants.map((v) => listPrice(product, v.label)).filter((n) => n != null)
    if (finals.length) {
      const min = Math.min(...finals)
      const distinct = new Set(finals).size > 1
      return { final: min, list: Number(product.discount_percent) > 0 ? Math.min(...lists) : null, from: distinct }
    }
  }
  const final = unitPrice(product, variant)
  const list = Number(product.discount_percent) > 0 ? listPrice(product, variant) : null
  return { final, list, from: false }
}

/** Soles (panel de admin). La tienda usa useLocale().money, que respeta la moneda elegida. */
export const money = formatPen
