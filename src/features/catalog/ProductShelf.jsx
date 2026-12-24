// Estante de la portada (Destacados, la campaña, Los más solicitados, Álbumes, Tazos, Cartas, Otros, Colecciones licenciadas):
// título + "Ver todos" (si tiene un filtro equivalente) al catálogo filtrado y una fila que se desliza de lado (con flechas desde tablet).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ProductGrid from './ProductGrid.jsx'
import { IconArrow } from '../layout/icons.jsx'
import { filtersToParams } from '../../shared/search.js'
import { useLocale } from '../../lib/locale.jsx'

export const shelfHref = (filters) => `/?${filtersToParams(filters).toString()}#catalogo`

/** Desplaza la fila de a tarjetas enteras y dice hacia qué lados queda algo por ver. */
function useRowScroll(count) {
  const ref = useRef(null)
  const [more, setMore] = useState({ prev: false, next: false })
  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    const prev = el.scrollLeft > 1
    const next = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setMore((m) => (m.prev === prev && m.next === next ? m : { prev, next }))
  }, [])
  useEffect(() => {
    const el = ref.current
    update()
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [update, count])
  const move = (dir) => {
    const el = ref.current
    const [a, b] = el.children
    const step = b ? b.offsetLeft - a.offsetLeft : el.clientWidth
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: dir * step * Math.max(1, Math.floor(el.clientWidth / step)), behavior: still ? 'auto' : 'smooth' })
  }
  return { ref, more, move }
}

export default function ProductShelf({ shelf }) {
  const { t } = useLocale()
  const title = shelf.title ?? t(shelf.titleKey)
  const titleId = `estante-${shelf.id}`
  const { ref, more, move } = useRowScroll(shelf.products.length)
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
          {(more.prev || more.next) && (
            <div className="hidden gap-2 sm:flex" data-testid="shelf-arrows">
              {arrow('left', more.prev)}
              {arrow('right', more.next)}
            </div>
          )}
        </div>
      </div>
      <hr className="vv-divider mb-2 mt-2" />
      <ProductGrid products={shelf.products} carousel testIdPrefix="shelf-card" listRef={ref} />
    </section>
  )
}
