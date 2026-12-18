// Etiqueta bajo el precio: la elige el dueño en /admin (products.badge_mode). Solo presentación: no cambia la compra.
import { stockBadge } from './pricing.js'
import { localized } from './i18n/index.js'

export const BADGE_MODES = ['auto', 'preorder', 'custom', 'none']
export const DEFAULT_BADGE_MODE = 'auto'
/** Largo que cabe entero en una tarjeta de celular. */
export const BADGE_LABEL_MAX = 20

export const badgeModeOf = (p) => (BADGE_MODES.includes(p?.badge_mode) ? p.badge_mode : DEFAULT_BADGE_MODE)

/** "Enero 2027" → "enero 2027"; "Llega en enero" → "en enero" (el "Llega" lo pone la etiqueta). */
export function etaText(eta) {
  const text = String(eta ?? '').trim().replace(/^llega\s*:?\s+/i, '')
  return text.charAt(0).toLocaleLowerCase('es') + text.slice(1)
}

/**
 * @returns {null | { kind: 'preorder', eta: string } | { kind: 'custom', text: string } | { kind: 'stock', tone: string }}
 * Los vendidos no llevan etiqueta. Un texto propio vacío vuelve al modo automático.
 */
export function priceBadge(p, lang = 'es') {
  if (!p || p.status === 'sold') return null
  const mode = badgeModeOf(p)
  if (mode === 'none') return null
  const text = mode === 'custom' ? String(localized(p, 'badge_label', lang) ?? '').trim() : ''
  if (text) return { kind: 'custom', text }
  if (mode === 'preorder' || p.is_preorder) return { kind: 'preorder', eta: etaText(p.preorder_eta) }
  const stock = stockBadge(p)
  return stock && { kind: 'stock', tone: stock.tone }
}
