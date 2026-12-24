// "Explora tu vitrina": las categorías de la base (public.categories activas, en su orden) como tarjetas verticales
// de solo imagen con marco azul marino (el nombre va en la propia ilustración y en el aria-label).
// Imagen: categories.image_url si el admin la puso; si no, la ilustración de public/images/categorias/ de esa
// categoría; si tampoco hay, una foto de sus productos (sin repetir entre tarjetas).
// Título horizontal arriba; en PC una fila de 6 tarjetas iguales (CATEGORY_ASPECT_CLASS, la misma de /admin).
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { filterProducts, sortProducts } from '../../shared/search.js'
import { categoryNavItem } from '../../shared/navigation.js'
import { taxonName } from '../../shared/taxonomy.js'
import ProductImage from './ProductImage.jsx'
import { navHref } from '../layout/Navbar.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { useCategoryList } from '../../lib/categories.js'
import { CATEGORY_ASPECT_CLASS, CATEGORY_IMAGE_SPEC } from '../../shared/categoryImage.js'

/**
 * Versión de las ilustraciones: cambia la URL para que ningún navegador ni CDN reutilice una copia guardada de
 * otra versión. Súbela si se reemplazan los archivos (v2: verticales 600 × 1217 de public/images/categorias/).
 */
export const CATEGORY_IMAGES_VERSION = 'v2-600x1217'

/** Carpeta de las ilustraciones verticales dentro de public/images/. */
export const CATEGORY_IMAGE_DIR = 'categorias'

/** Ilustraciones de categoría (nombres exactos de los archivos: Cloudflare distingue mayúsculas). 600 × 1217 px. */
export const CATEGORY_IMAGE_FILES = {
  'dragon-ball': 'Dragon ball.webp',
  pokemon: 'Pokemon.webp',
  'caballeros-del-zodiaco': 'Caballeros del zodiaco.webp',
  digimon: 'Digimon.webp',
  futbol: 'Futbol.webp',
  variado: 'Variado.webp',
}

/** URL pública (/images/categorias/…, sin /public) con el nombre codificado y la versión. */
export const categoryImageUrl = (file) => `/images/${CATEGORY_IMAGE_DIR}/${encodeURIComponent(file)}?v=${CATEGORY_IMAGES_VERSION}`

export const CATEGORY_IMAGES = Object.fromEntries(Object.entries(CATEGORY_IMAGE_FILES).map(([slug, file]) => [slug, categoryImageUrl(file)]))

const imageKey = (img) => img.full || img.thumb || img.path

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

/**
 * Una tarjeta por categoría, con su cantidad de productos visibles, una portada única y un respaldo
 * (foto de sus productos, también única) por si la ilustración no carga.
 */
export function categoryTiles(products, categories) {
  const tiles = categories.map((category) => {
    const matches = sortProducts(filterProducts(products, { cat: [category.slug] }), 'new')
    const art = category.image_url || CATEGORY_IMAGES[category.slug]
    const own = art ? [{ full: art, thumb: art, path: art, art: true }] : []
    const photos = matches.flatMap((p) => p.images ?? []).filter((img) => imageKey(img))
    return { category, count: matches.length, candidates: [...own, ...photos], photos }
  })
  const covers = assignCovers(tiles.map((t) => t.candidates))
  const fallbacks = assignCovers(tiles.map((t) => t.photos))
  return tiles.map((t, i) => ({
    category: t.category,
    count: t.count,
    cover: covers[i],
    fallback: covers[i]?.art ? fallbacks[i] : null,
  }))
}

const FILL = 'absolute inset-0 h-full w-full object-cover'

/**
 * Imagen a sangre completa dentro del marco. Nunca muestra una imagen rota: si la ilustración falla, pasa a
 * la foto de respaldo (productos de la categoría) y, sin ella, a la carita ^ ^ con el nombre.
 */
function TileImage({ cover, fallback, name }) {
  const [failed, setFailed] = useState(false)
  if (cover?.art && !failed) {
    return (
      <img
        src={cover.full}
        alt=""
        loading="lazy"
        decoding="async"
        width={CATEGORY_IMAGE_SPEC.width}
        height={CATEGORY_IMAGE_SPEC.height}
        onError={() => setFailed(true)}
        data-testid="tile-art"
        className={FILL}
      />
    )
  }
  const photo = cover?.art ? fallback : cover
  if (photo) return <ProductImage image={photo} alt="" className={FILL} />
  return (
    <span aria-hidden="true" data-testid="tile-placeholder" className={`flex h-full w-full flex-col items-center justify-center gap-1 bg-card p-2 text-center text-navy ${FILL.replace('object-cover', '')}`}>
      <span className="font-display text-2xl">^ ^</span>
      <span className="font-title text-sm font-bold leading-tight">{name}</span>
    </span>
  )
}

/**
 * children: contenido entre el título y la grilla (la barra de cortesías de la portada).
 * blockClass: margen lateral de cada bloque. La sección no genera caja (display: contents) para que la barra fija
 * se mueva dentro del contenedor de la portada y no solo dentro de esta sección.
 */
export default function CategoryTiles({ products, blockClass = '', children }) {
  const { t, lang } = useLocale()
  const tiles = categoryTiles(products, useCategoryList())
  if (!tiles.length) return null
  return (
    <section aria-labelledby="explora" className="contents" data-testid="explore">
      <div className={`${blockClass} pt-6`}>
        <h2 id="explora" className="vv-section-title vv-anchor">{t('tiles.title')}</h2>
        <hr className="vv-divider mb-4 mt-3" />
      </div>
      {children}
      <div className={`${blockClass} pb-6`}>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4" data-testid="explore-grid">
        {tiles.map(({ category, cover, fallback }) => (
          <li key={category.slug} className="vv-lift-zone min-w-0" data-testid={`tile-${category.slug}`}>
            <Link
              to={navHref(categoryNavItem(category.slug))}
              aria-label={taxonName(category, lang)}
              title={taxonName(category, lang)}
              // Marco azul marino de 2 px + sombra dura (vv-box) y el hover elevado de las tarjetas (vv-lift)
              className={`vv-box vv-lift relative block w-full overflow-hidden ${CATEGORY_ASPECT_CLASS}`}
            >
              <TileImage key={cover?.full ?? 'none'} cover={cover} fallback={fallback} name={taxonName(category, lang)} />
            </Link>
          </li>
        ))}
      </ul>
      </div>
    </section>
  )
}
