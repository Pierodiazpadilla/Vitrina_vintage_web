// Etiquetas bajo el precio (se arman en /admin). Solo presentación: no cambian la compra.
//   automática: PREVENTA · Llega … / Quedan X / Últimas unidades (show_auto_badge, auto_badge_variant)
//   propias:    custom_badges = [{ text_es, text_en, variant }], cuantas quiera el dueño
// badge_mode / badge_label (una sola etiqueta) solo se leen como respaldo de filas viejas.
import { stockBadge } from './pricing.js'

/** Paleta fija: cada clave es una clase .vv-tag-<clave> de src/index.css y un valor permitido en la base. */
export const BADGE_VARIANTS = ['white_teal', 'amber_red', 'amber_solid', 'teal_solid', 'navy_solid', 'coral_red', 'mint_green', 'amber_soft']
/** Los que se pueden elegir en /admin. Los demás ya no se ofrecen, pero se siguen pintando si un producto los tiene. */
export const ACTIVE_BADGE_VARIANTS = ['amber_solid', 'coral_red', 'mint_green']
export const DEFAULT_BADGE_VARIANT = 'mint_green'
/** Turquesa pasó a verde (migración 20261230200000); el respaldo cubre cachés y filas que aún digan turquesa. */
const REPLACED_VARIANTS = { teal_solid: 'mint_green' }
export const BADGE_LABEL_MAX = 30

export const BADGE_MODES = ['auto', 'preorder', 'custom', 'none']
const clean = (s) => String(s ?? '').trim()
export const badgeVariant = (v, fallback = DEFAULT_BADGE_VARIANT) => (BADGE_VARIANTS.includes(v) ? REPLACED_VARIANTS[v] ?? v : fallback)

/** "Enero 2027" → "enero 2027"; "Llega en enero" → "en enero" (el "Llega" lo pone la etiqueta). */
export function etaText(eta) {
  const text = clean(eta).replace(/^llega\s*:?\s+/i, '')
  return text.charAt(0).toLocaleLowerCase('es') + text.slice(1)
}

/** Lo que se edita en /admin, ya con el respaldo de las filas viejas. Los textos van tal cual se escriben. */
export function badgeSettings(p) {
  const mode = BADGE_MODES.includes(p?.badge_mode) ? p.badge_mode : 'auto'
  const list = Array.isArray(p?.custom_badges) ? p.custom_badges.filter((b) => b && typeof b === 'object') : []
  const legacy = !list.length && mode === 'custom' && clean(p.badge_label)
  return {
    badges: legacy ? [{ text_es: p.badge_label, text_en: p.badge_label_en ?? '', variant: DEFAULT_BADGE_VARIANT }] : list,
    showAuto: p?.show_auto_badge !== false && mode !== 'none' && !legacy,
    autoVariant: badgeVariant(p?.auto_badge_variant, null),
    forcePreorder: mode === 'preorder',
  }
}

/** Lista lista para guardar: sin filas vacías, textos recortados y colores de la paleta. */
export function cleanBadges(list) {
  return (Array.isArray(list) ? list : [])
    .map((b) => {
      const es = clean(b?.text_es).slice(0, BADGE_LABEL_MAX)
      const en = clean(b?.text_en).slice(0, BADGE_LABEL_MAX)
      return { text_es: es || en, text_en: en, variant: badgeVariant(b?.variant) }
    })
    .filter((b) => b.text_es)
}

/** @returns {null | { kind: 'preorder', eta: string, variant: string } | { kind: 'stock', tone: string, variant: string }} */
export function autoBadge(p) {
  if (!p || p.status === 'sold') return null
  const { showAuto, autoVariant, forcePreorder } = badgeSettings(p)
  if (!showAuto) return null
  if (forcePreorder || p.is_preorder) return { kind: 'preorder', eta: etaText(p.preorder_eta), variant: autoVariant ?? 'amber_red' }
  const stock = stockBadge(p)
  return stock && { kind: 'stock', tone: stock.tone, variant: autoVariant ?? (stock.tone === 'warm' ? 'amber_solid' : 'white_teal') }
}

/** Todas las etiquetas en orden: primero la automática y luego las propias. Los vendidos no llevan. */
export function priceBadges(p, lang = 'es') {
  if (!p || p.status === 'sold') return []
  const auto = autoBadge(p)
  const own = cleanBadges(badgeSettings(p).badges)
    .map((b) => ({ kind: 'custom', text: (lang === 'en' && b.text_en) || b.text_es, variant: b.variant }))
  return auto ? [auto, ...own] : own
}
