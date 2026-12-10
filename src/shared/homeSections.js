// Qué productos van en cada bloque de la portada (Fase 2). Funciones puras sobre el catálogo público.
import { filterProducts, sortProducts } from './search.js'

export const NEW_ARRIVALS_MAX = 8
export const SHELF_MAX = 12
export const CATALOG_PAGE_SIZE = 16

/** "Nuevos ingresos": los últimos publicados con stock, sin preventas (esas van en los banners). */
export function newArrivals(products, max = NEW_ARRIVALS_MAX) {
  return sortProducts(
    products.filter((p) => p.status === 'published' && !p.is_preorder && Number(p.stock ?? 1) > 0),
    'new',
  ).slice(0, max)
}

/**
 * Estantes de la portada, en orden: más solicitados, álbumes, tazos, cartas, otros y colecciones licenciadas.
 * `filters`: el filtro del catálogo equivalente (para el enlace "Ver todos"). Los vacíos se omiten.
 */
export function homeShelves(products, max = SHELF_MAX) {
  const shelves = [
    { id: 'most-requested', titleKey: 'shelf.mostRequested', filters: { most: true } },
    { id: 'albums', titleKey: 'shelf.albums', filters: { type: 'album' } },
    { id: 'tazos', titleKey: 'shelf.tazos', filters: { type: 'tazo' } },
    { id: 'cards', titleKey: 'shelf.cards', filters: { type: 'carta' } },
    { id: 'others', titleKey: 'shelf.others', filters: { type: 'otro' } },
    { id: 'licensed', titleKey: 'shelf.licensed', filters: { orig: 'licenciado' } },
  ]
  return shelves
    .map((shelf) => {
      const all = sortProducts(filterProducts(products, shelf.filters), 'new')
      return { ...shelf, total: all.length, products: all.slice(0, max) }
    })
    .filter((shelf) => shelf.total > 0)
}

/** Página válida (1…n) y su porción de la lista. */
export function paginate(list, page, size = CATALOG_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(list.length / size))
  const current = Math.min(Math.max(1, Math.floor(Number(page) || 1)), pages)
  return { page: current, pages, items: list.slice((current - 1) * size, current * size) }
}
