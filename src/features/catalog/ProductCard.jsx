import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { stockBadge } from '../../shared/pricing.js'
import { useCart } from '../cart/cartStore.js'
import Badges, { OverlayBadges, Sticker } from './Badges.jsx'
import Price from './Price.jsx'
import ProductImage, { ProtectLayer } from './ProductImage.jsx'
import { canAddToList, hasVariants, primaryAction } from './productActions.js'
import { IconArrow, IconWhatsApp } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { useQuickViewLink } from '../../lib/quickView.js'
import { SWIPE_MIN } from '../product/Gallery.jsx'

/** Texto del aviso de stock en el idioma activo. */
export const stockText = (t, badge, product) =>
  (badge.tone === 'warm' ? t('stock.last') : t('stock.left', { n: Number(product.stock) }))

/** Botones de la tarjeta: siempre en una sola línea (el texto se recorta antes que partirse). */
const CARD_BTN = 'vv-btn vv-btn-ghost w-full min-w-0 whitespace-nowrap px-2 text-sm'

function ListButton({ product }) {
  const { add, lines, openPanel } = useCart()
  const { t } = useLocale()
  const quickView = useQuickViewLink()
  if (!canAddToList(product)) return null
  if (hasVariants(product)) {
    return (
      <Link to={`/p/${product.code.toLowerCase()}`} {...quickView(product.code)} className={CARD_BTN}>
        <span className="truncate">{t('card.chooseVersion')}</span>
      </Link>
    )
  }
  const inList = lines.some((l) => l.code === product.code)
  if (inList) {
    return (
      <button type="button" onClick={openPanel} className={CARD_BTN}>
        <span className="truncate">{t('card.inList')}</span>
      </button>
    )
  }
  return (
    <button type="button" onClick={() => add(product)} className={CARD_BTN}>
      <span className="truncate">{t('card.add')}</span>
    </button>
  )
}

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
      <div className="vv-card-dots absolute inset-x-0 bottom-0 z-10 flex justify-center" role="group" aria-label={t('gallery.pick')}>
        {Array.from({ length: count }, (_, i) => (
          <button key={i} type="button" onClick={act(i)} aria-label={t('gallery.view', { n: i + 1 })} aria-pressed={i === index}>
            <span />
          </button>
        ))}
      </div>
    </>
  )
}

export default function ProductCard({ product, priority = false }) {
  const { t, text, options } = useLocale()
  const href = `/p/${product.code.toLowerCase()}`
  const action = primaryAction(product, null, options)
  const stock = stockBadge(product)
  const sold = product.status === 'sold'
  const onSale = !sold && Number(product.discount_percent) > 0
  const images = product.images ?? []
  const [photo, setPhoto] = useState(0)
  const index = Math.min(photo, Math.max(0, images.length - 1))
  const image = images[index]
  const multi = images.length > 1
  const quickView = useQuickViewLink()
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
    <article
      {...swipe}
      className={`vv-box vv-lift relative flex h-full flex-col overflow-hidden ${sold ? 'opacity-75' : ''}`}
      data-testid={`card-${product.code}`}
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
            sizes="(min-width: 1024px) 25vw, 50vw"
            priority={priority}
            className={`h-full w-full object-contain ${sold ? 'grayscale' : ''}`}
          />
          <ProtectLayer />
          <OverlayBadges product={product} />
          {onSale && (
            <span className="pointer-events-none absolute right-0 top-2 bg-navy px-2 py-1 font-display text-[11px] text-card">
              {t('card.offer')}
            </span>
          )}
        </Link>
        {multi && <PhotoControls count={images.length} index={index} onPick={setPhoto} />}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <h3 className="line-clamp-3 break-words font-title text-[15px] font-semibold leading-snug text-navy">
          <Link to={href} {...quickView(product.code)} className="after:absolute after:inset-0 after:content-['']">
            {text(product, 'title')}
          </Link>
        </h3>
        <Badges product={product} limit={2} />

        <div className="mt-auto space-y-1 pt-1">
          <Price product={product} />
          {product.is_preorder && product.preorder_eta && (
            <p className="font-mono text-xs text-muted">{t('product.eta', { eta: product.preorder_eta })}</p>
          )}
          {stock && !sold && (
            <Sticker tone={stock.tone === 'warm' ? 'warm' : 'plain'} mono>{stockText(t, stock, product)}</Sticker>
          )}
        </div>

        {/* Los botones quedan por encima del enlace que cubre la tarjeta */}
        <div className="relative z-10 flex flex-col gap-2 pt-1">
          <a
            href={action.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={action.label}
            className={`vv-btn w-full min-w-0 whitespace-nowrap px-2 text-sm ${sold ? 'vv-btn-ghost' : 'vv-btn-primary'}`}
          >
            <IconWhatsApp width="18" height="18" className="shrink-0" />
            <span className="truncate">{action.short}</span>
          </a>
          {!sold && <ListButton product={product} />}
        </div>
      </div>
    </article>
  )
}
