import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { stockBadge } from '../../shared/pricing.js'
import { EtaBadge, OverlayBadges, Sticker } from './Badges.jsx'
import Price from './Price.jsx'
import ProductImage, { ProtectLayer } from './ProductImage.jsx'
import CartButton from './CartButton.jsx'
import ImageViewer from '../product/ImageViewer.jsx'
import FavoriteButton from '../wishlist/FavoriteButton.jsx'
import { IconArrow, IconMenu, IconZoomIn } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { useQuickViewLink } from '../../lib/quickView.js'
import { SWIPE_MIN } from '../product/Gallery.jsx'

/** Texto del aviso de stock en el idioma activo. */
export const stockText = (t, badge, product) =>
  (badge.tone === 'warm' ? t('stock.last') : t('stock.left', { n: Number(product.stock) }))

/** Con más fotos que esto, en vez de puntos se muestra "2/6" (deja sitio a la lupa y al menú). */
export const MAX_DOTS = 4

/** Flechas (al pasar el cursor) y puntos para ver las fotos sin abrir la ficha. */
function PhotoControls({ count, index, onPick }) {
  const { t } = useLocale()
  const act = (i) => (e) => {
    e.preventDefault()
    e.stopPropagation()
    onPick((i + count) % count)
  }
  const arrow = 'vv-card-arrow absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-navy'
  return (
    <>
      <button type="button" onClick={act(index - 1)} aria-label={t('gallery.prev')} className={`${arrow} left-0`}>
        <span><IconArrow dir="left" width="16" height="16" /></span>
      </button>
      <button type="button" onClick={act(index + 1)} aria-label={t('gallery.next')} className={`${arrow} right-0`}>
        <span><IconArrow dir="right" width="16" height="16" /></span>
      </button>
      {count <= MAX_DOTS ? (
        <div className="vv-card-dots absolute bottom-0 left-1 z-10 flex" role="group" aria-label={t('gallery.pick')}>
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" onClick={act(i)} aria-label={t('gallery.view', { n: i + 1 })} aria-pressed={i === index}>
              <span />
            </button>
          ))}
        </div>
      ) : (
        <span className="pointer-events-none absolute bottom-2.5 left-2 z-10 rounded-[3px] bg-navy px-1.5 py-0.5 font-mono text-[11px] text-card" aria-hidden="true">
          {index + 1}/{count}
        </span>
      )}
    </>
  )
}

/** testIdPrefix: los estantes de la portada usan "shelf-card" para no duplicar los ids del catálogo. */
export default function ProductCard({ product, priority = false, testIdPrefix = 'card' }) {
  const { t, text } = useLocale()
  const href = `/p/${product.code.toLowerCase()}`
  const stock = stockBadge(product)
  const sold = product.status === 'sold'
  const onSale = !sold && Number(product.discount_percent) > 0
  const images = product.images ?? []
  const [photo, setPhoto] = useState(0)
  const index = Math.min(photo, Math.max(0, images.length - 1))
  const image = images[index]
  const multi = images.length > 1
  const quickView = useQuickViewLink()
  const [viewer, setViewer] = useState(false)
  const title = text(product, 'title')
  const touch = useRef(null)
  const swipe = multi && {
    onTouchStart: (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } },
    onTouchCancel: () => { touch.current = null },
    onTouchEnd: (e) => {
      const start = touch.current
      touch.current = null
      if (!start) return
      const dx = e.changedTouches[0].clientX - start.x
      const dy = e.changedTouches[0].clientY - start.y
      // solo gestos claramente horizontales: bajar por la página no cambia de foto
      if (Math.abs(dx) <= SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return
      setPhoto((index + (dx < 0 ? 1 : -1) + images.length) % images.length)
    },
  }

  return (
    <>
    <article
      {...swipe}
      className={`vv-box vv-lift vv-reveal-zone relative flex h-full flex-col overflow-hidden ${sold ? 'opacity-75' : ''}`}
      data-testid={`${testIdPrefix}-${product.code}`}
    >
      {/* Mismo cuadro de foto en todas las tarjetas: los avisos van encima, sin empujarlo */}
      <div className="relative aspect-square w-full overflow-hidden bg-card" style={{ borderBottom: 'var(--border-hard)' }}>
        <Link
          to={href}
          {...quickView(product.code)}
          className="absolute inset-0 block"
          tabIndex={-1}
          aria-hidden="true"
        >
          <ProductImage
            image={image}
            alt=""
            sizes="(min-width: 1024px) 20vw, (min-width: 768px) 33vw, 50vw"
            priority={priority}
            className={`h-full w-full object-contain ${sold ? 'grayscale' : ''}`}
          />
          <ProtectLayer />
          <OverlayBadges product={product} />
          {onSale && (
            <span className="pointer-events-none absolute right-0 top-12 bg-navy px-2 py-1 font-display text-[11px] text-card">
              {t('card.offer')}
            </span>
          )}
        </Link>
        {multi && <PhotoControls count={images.length} index={index} onPick={setPhoto} />}
        {/* Con cursor, la estrella, la lupa y las 3 rayitas aparecen al pasar o enfocar (.vv-reveal); en táctil, siempre.
            ⭐ arriba a la derecha (los avisos comerciales van a la izquierda); si ya es favorito no se oculta */}
        <FavoriteButton product={product} className="vv-reveal absolute right-0 top-0 z-20" />
        {/* Lupa (imagen ampliada) y 3 rayitas (ficha completa), juntas abajo a la derecha de la foto */}
        <div className="vv-reveal absolute bottom-0 right-0 z-20 flex" data-testid="photo-actions">
          {images.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setViewer(true)
              }}
              aria-label={t('card.zoom', { title })}
              title={t('card.zoomShort')}
              className="vv-img-action"
            >
              <span><IconZoomIn width="18" height="18" /></span>
            </button>
          )}
          <Link
            to={href}
            {...quickView(product.code)}
            aria-label={t('card.detailsOf', { title })}
            title={t('card.details')}
            className="vv-img-action"
          >
            <span><IconMenu width="18" height="18" /></span>
          </Link>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-2.5 sm:p-3">
        {/* Alto fijo (título 2 líneas, 3 donde la tarjeta es angosta; precio 2, aviso 1): todas las tarjetas miden lo mismo tengan o no cada dato */}
        <h3 className="line-clamp-3 min-h-[4.125em] break-words sm:line-clamp-2 sm:min-h-[2.75em] lg:line-clamp-3 lg:min-h-[4.125em] xl:line-clamp-2 xl:min-h-[2.75em] font-title text-[15px] font-semibold leading-snug text-navy">
          <Link to={href} {...quickView(product.code)} title={title} className="after:absolute after:inset-0 after:content-['']">
            {title}
          </Link>
        </h3>

        <div className="mt-auto space-y-1 pt-1">
          <div className="flex h-[52px] flex-col justify-end">
            <Price product={product} stacked />
          </div>
          <div className="flex h-[26px] items-center">
            <EtaBadge product={product} />
            {stock && !sold && (
              <Sticker tone={stock.tone === 'warm' ? 'warm' : 'plain'} mono>{stockText(t, stock, product)}</Sticker>
            )}
          </div>
        </div>

        {/* COLECCIONAR (o su contador) queda por encima del enlace que cubre la tarjeta */}
        <div className="relative z-10 pt-1">
          <CartButton product={product} compact className="w-full px-1 text-[13px] uppercase tracking-wide sm:px-2 sm:text-sm" />
        </div>
      </div>
    </article>
    {/* Fuera del <article>: los gestos del visor no llegan al deslizar de la tarjeta (eventos de React en portales) */}
    {viewer && <ImageViewer images={images} title={title} start={index} onClose={() => setViewer(false)} />}
    </>
  )
}
