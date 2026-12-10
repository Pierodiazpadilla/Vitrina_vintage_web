// Chips de la navbar y accesos por categoría.
import { CATEGORIES } from './catalogRules.js'

const cat = (slug, id = slug) => ({ id, label: CATEGORIES[slug] ?? slug, filters: { cat: [slug] } })

/** Ítem de navegación de una categoría (de la base o fija). */
export const categoryNavItem = (slug) => cat(slug)

export const NAV_ITEMS = [
  { id: 'preventas', label: 'Preventas', filters: { preorder: true } },
  cat('dragon-ball'),
  cat('pokemon'),
  cat('caballeros-del-zodiaco'),
  cat('digimon'),
  cat('futbol'),
  cat('variado'),
  { id: 'retro', label: 'Retro', filters: { era: 'retro' } },
  { id: 'ofertas', label: 'Ofertas', filters: { discount: true } },
  { id: 'combos', label: 'Combos', filters: { tags: ['combo'] } },
  { id: 'sobres', label: 'Sobres', filters: { tags: ['sobres'] } },
]


/** Menú "Colecciones ▾" del header, en este orden. */

export const PREORDERS_ITEM = NAV_ITEMS.find((item) => item.id === 'preventas')
export const OFFERS_ITEM = NAV_ITEMS.find((item) => item.id === 'ofertas')
