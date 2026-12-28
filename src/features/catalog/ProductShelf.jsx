// Estante de la portada (Destacados, la campaña, Los más solicitados, Álbumes, Tazos, Cartas, Otros, Colecciones licenciadas):
// título + "Ver todos" (si tiene un filtro equivalente) al catálogo filtrado y una fila de tarjetas completas, sin deslizar
// de lado. Si hay más productos, las flechas cambian la fila.
import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ProductGrid from './ProductGrid.jsx'
import { IconArrow } from '../layout/icons.jsx'
import { filtersToParams } from '../../shared/search.js'
import { useLocale } from '../../lib/locale.jsx'

export const shelfHref = (filters) => `/?${filtersToParams(filters).toString()}#catalogo`

/** Tarjetas a la vez: una fila (--cols de .vv-cards); con 2 columnas (celular), dos filas. */
function useRowSize() {
  const ref = useRef(null)
  const [size, setSize] = useState(5)
  useLayoutEffect(() => {
    const update = () => {
      const cols = Number(getComputedStyle(ref.current).getPropertyValue('--cols')) || 5
      setSize(cols === 2 ? 4 : cols)
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return { ref, size }
}

export default function ProductShelf({ shelf }) {
  const { t } = useLocale()
  const title = shelf.title ?? t(shelf.titleKey)
  const titleId = `estante-${shelf.id}`
  const { products } = shelf
  const { ref, size } = useRowSize()
  const [from, setFrom] = useState(0)
  // filas de `size` sin repetir productos: la última puede quedar incompleta. Al cambiar el ancho, se reajusta a su fila
  const last = Math.floor(Math.max(0, products.length - 1) / size) * size
  const start = Math.min(Math.floor(from / size) * size, last)
  const move = (dir) => setFrom(start + dir * size)
  const arrow = (dir, enabled) => (
    <button
      type="button"
      onClick={() => enabled && move(dir === 'left' ? -1 : 1)}
      aria-disabled={!enabled}
      aria-label={t(dir === 'left' ? 'shelf.prev' : 'shelf.next', { title })}
      className="vv-btn vv-btn-ghost w-11 px-0"
    >
      <IconArrow dir={dir} width="18" height="18" />
    </button>
  )
  return (
    <section aria-labelledby={titleId} data-testid={`shelf-${shelf.id}`} className="w-full px-4 py-6 md:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h2 id={titleId} className="vv-section-title vv-anchor min-w-0 break-words">{title}</h2>
        <div className="flex items-center gap-4">
          {shelf.filters && (
            <Link to={shelfHref(shelf.filters)} className="inline-flex min-h-[44px] items-center font-bold text-primary-dark underline underline-offset-4">
              {t('shelf.seeAll', { n: shelf.total })}
            </Link>
          )}
          {last > 0 && (
            <div className="flex gap-2" data-testid="row-arrows">
              {arrow('left', start > 0)}
              {arrow('right', start < last)}
            </div>
          )}
        </div>
      </div>
      <hr className="vv-divider mb-4 mt-2" />
      <ProductGrid products={products.slice(start, start + size)} testIdPrefix="shelf-card" listRef={ref} />
    </section>
  )
}
