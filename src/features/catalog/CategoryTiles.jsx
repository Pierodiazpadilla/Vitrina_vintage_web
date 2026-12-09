// "Explora tu vitrina": solo las categorías de la base (public.categories activas, en su orden), como
// "cartuchos": foto + nombre + cantidad. Cada tarjeta lleva una foto distinta (ninguna se repite).
// La foto sale de categories.image_url si el admin la puso; si no, de los productos de esa categoría.
import { Link } from 'react-router-dom'
import { filterProducts, sortProducts } from '../../shared/search.js'
import { categoryNavItem } from '../../shared/navigation.js'
import { taxonName } from '../../shared/taxonomy.js'
import ProductImage from './ProductImage.jsx'
import { navHref } from '../layout/Navbar.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { useCategoryList } from '../../lib/categories.js'
const imageKey = (img) => img.full || img.thumb || img.path

/** Rótulos cortos solo para la tarjeta (el filtro y el nombre accesible usan el nombre real). */
const SHORT_TILE_NAMES = {
  'caballeros-del-zodiaco': 'CABALL. DEL ZOD.',
}

/** Nombre visible del cartucho, en MAYÚSCULAS; abreviado si la categoría tiene rótulo corto. */
export function tileLabel(category, name) {
  return SHORT_TILE_NAMES[category.slug] ?? name.toLocaleUpperCase('es')
}

/**
 * Asigna a cada tarjeta una foto que ninguna otra use. candidates: fotos en orden de preferencia.
 * Emparejamiento bipartito (Kuhn): si una categoría solo tiene una foto posible, se le reserva
 * y otra categoría con más opciones toma la siguiente. Devuelve la foto elegida o null.
 */
export function assignCovers(candidateLists) {
  const owner = new Map() // key → índice de tarjeta
  const choice = candidateLists.map(() => null)

  function tryAssign(tile, seen) {
    for (const img of candidateLists[tile]) {
      const key = imageKey(img)
      if (seen.has(key)) continue
      seen.add(key)
      const current = owner.get(key)
      if (current === undefined || tryAssign(current, seen)) {
        owner.set(key, tile)
        choice[tile] = img
        return true
      }
    }
    return false
  }

  candidateLists.forEach((_, tile) => tryAssign(tile, new Set()))
  return choice
}

/** Una tarjeta por categoría, con su cantidad de productos visibles y una portada única. */
export function categoryTiles(products, categories) {
  const tiles = categories.map((category) => {
    const matches = sortProducts(filterProducts(products, { cat: [category.slug] }), 'new')
    const own = category.image_url ? [{ full: category.image_url, thumb: category.image_url, path: category.image_url }] : []
    const candidates = [...own, ...matches.flatMap((p) => p.images ?? [])].filter((img) => imageKey(img))
    return { category, count: matches.length, candidates }
  })
  const covers = assignCovers(tiles.map((t) => t.candidates))
  return tiles.map((t, i) => ({ category: t.category, count: t.count, cover: covers[i] }))
}

export default function CategoryTiles({ products, className = '' }) {
  const { t, lang } = useLocale()
  const tiles = categoryTiles(products, useCategoryList())
  if (!tiles.length) return null
  return (
    <section aria-labelledby="explora" className={`min-w-0 ${className}`}>
      <h2 id="explora" className="vv-section-title">{t('tiles.title')}</h2>
      <hr className="vv-divider mb-4 mt-3" />
      <ul className="grid grid-cols-2 gap-4 pb-1 sm:grid-cols-3">
        {tiles.map(({ category, count, cover }) => (
          <li key={category.slug} className="min-w-0" data-testid={`tile-${category.slug}`}>
            <Link to={navHref(categoryNavItem(category.slug))} className="vv-box vv-press block overflow-hidden">
              {/* ranura del cartucho */}
              <div className="bg-navy px-2 pb-2 pt-1.5">
                <div aria-hidden="true" className="mb-1.5 flex gap-1">
                  {[0, 1, 2, 3, 4].map((i) => <span key={i} className="h-1 flex-1 bg-card opacity-30" />)}
                </div>
                {cover ? (
                  <ProductImage image={cover} alt="" className="aspect-square w-full rounded-[3px] bg-card object-cover" />
                ) : (
                  <div aria-hidden="true" className="flex aspect-square w-full items-center justify-center rounded-[3px] bg-card font-display text-2xl text-navy">^ ^</div>
                )}
              </div>
              <div className="px-2 py-2">
                <p className="truncate font-title text-[15px] font-bold leading-tight" title={taxonName(category, lang)}>
                  <span aria-hidden="true">{tileLabel(category, taxonName(category, lang))}</span>
                  <span className="sr-only">{taxonName(category, lang)}</span>
                </p>
                <p className="font-mono text-xs text-muted">{t('count.products', { n: count })}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
