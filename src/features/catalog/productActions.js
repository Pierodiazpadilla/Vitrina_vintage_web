// Qué puede hacer el cliente con cada producto: agregarlo al carrito o verlo. Sin WhatsApp por producto:
// el contacto general vive en "Contactar" del header y el pedido se envía desde el carrito.
import { isPriceOnRequest, listPrice, unitPrice } from '../../shared/pricing.js'
import { formatPen } from '../../shared/currency.js'

/**
 * Estado del botón principal: una sola fuente para tarjeta, consola y ficha.
 * @returns {'add'|'choose'|'pending'|'sold'}
 *   add = agregar directo · choose = tiene versiones (se elige en la ficha)
 *   pending = sin precio todavía (preventa por confirmar) · sold = agotado
 */
export function buyState(product) {
  if (product.status === 'sold') return 'sold'
  if (isPriceOnRequest(product)) return 'pending'
  if (hasVariants(product)) return 'choose'
  return 'add'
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
