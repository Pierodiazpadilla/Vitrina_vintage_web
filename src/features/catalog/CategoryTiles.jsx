// "Explora tu vitrina": las categorías de la base (public.categories activas, en su orden) como tarjetas de
// solo imagen con marco azul marino (el nombre va en la propia ilustración y en el aria-label).
// Imagen: categories.image_url si el admin la puso; si no, la ilustración de public/images/ de esa categoría;
// si tampoco hay, una foto de sus productos (sin repetir entre tarjetas).
// En PC el título va en vertical entre la consola y la grilla, y la grilla (2 filas × 3) toma el alto de la consola.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { filterProducts, sortProducts } from '../../shared/search.js'
import { categoryNavItem } from '../../shared/navigation.js'
import { taxonName } from '../../shared/taxonomy.js'
import ProductImage from './ProductImage.jsx'
import { navHref } from '../layout/Navbar.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { useCategoryList } from '../../lib/categories.js'

/**
 * Versión de las ilustraciones: cambia la URL para que ningún navegador ni CDN reutilice una copia guardada de
 * los originales (10370×6400 px), que los celulares no llegan a decodificar. Súbela si se reemplazan los archivos.
 */
export const CATEGORY_IMAGES_VERSION = '1200'

/** Ilustraciones de categoría (nombres exactos de los archivos: Cloudflare distingue mayúsculas). 1200×741 px. */
export const CATEGORY_IMAGE_FILES = {
  'dragon-ball': 'DRAGON BALL.webp',
  pokemon: 'POKEMON.webp',
  'caballeros-del-zodiaco': 'CAB DEL ZODIACO.webp',
  digimon: 'DIGIMON.webp',
  futbol: 'FUTBOL.webp',
  variado: 'VARIADO.webp',
}

/** URL pública (/images/…, sin /public) con el nombre codificado y la versión. */
export const categoryImageUrl = (file) => `/images/${encodeURIComponent(file)}?v=${CATEGORY_IMAGES_VERSION}`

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

const FILL = 'h-full w-full object-cover lg:absolute lg:inset-0'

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
        width="1200"
        height="741"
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

export default function CategoryTiles({ products, className = '' }) {
  const { t, lang } = useLocale()
  const tiles = categoryTiles(products, useCategoryList())
  if (!tiles.length) return null
  const rows = Math.ceil(tiles.length / 3)
  return (
    <section aria-labelledby="explora" className={`min-w-0 lg:flex lg:items-stretch lg:gap-4 ${className}`} data-testid="explore">
      {/* Móvil: título horizontal arriba. PC: vertical (de abajo hacia arriba), a todo el alto de la grilla */}
      <h2
        id="explora"
        className="vv-section-title lg:shrink-0 lg:rotate-180 lg:whitespace-nowrap lg:text-center lg:text-[32px] lg:[writing-mode:vertical-rl] xl:text-[38px]"
      >
        {t('tiles.title')}
      </h2>
      <hr className="vv-divider mb-4 mt-3 lg:hidden" />
      {/* PC: barra gruesa vertical, eco de la barra del logo */}
      <span aria-hidden="true" className="hidden w-1 shrink-0 rounded-full bg-navy lg:block" />
      <ul
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:min-h-0 lg:flex-1 lg:gap-4 lg:[grid-template-rows:repeat(var(--tile-rows),minmax(0,1fr))]"
        style={{ '--tile-rows': rows }}
        data-testid="explore-grid"
      >
        {tiles.map(({ category, cover, fallback }) => (
          <li key={category.slug} className="vv-lift-zone min-w-0 lg:min-h-0" data-testid={`tile-${category.slug}`}>
            <Link
              to={navHref(categoryNavItem(category.slug))}
              aria-label={taxonName(category, lang)}
              title={taxonName(category, lang)}
              // Marco azul marino de 2 px + sombra dura (vv-box) y el hover elevado de las tarjetas (vv-lift)
              className="vv-box vv-lift relative block aspect-[1200/741] overflow-hidden lg:aspect-auto lg:h-full"
            >
              <TileImage key={cover?.full ?? 'none'} cover={cover} fallback={fallback} name={taxonName(category, lang)} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
