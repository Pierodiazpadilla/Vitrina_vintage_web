// Consola portátil 8-bit "NUEVOS INGRESOS": los últimos productos publicados (sin preventas, que van en los
// banners de ancho completo). Va en paralelo con "Explora tu vitrina" en escritorio y arriba de ella en móvil.
// La cruceta pasa de producto; sobre la pantalla van la lupa (visor ampliado) y las 3 rayitas (ficha), como
// en las tarjetas del catálogo; debajo, nombre, precio y el único botón: COLECCIONAR (o su contador).
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ProductImage from './ProductImage.jsx'
import Price from './Price.jsx'
import CartButton from './CartButton.jsx'
import { PriceBadge } from './Badges.jsx'
import ImageViewer from '../product/ImageViewer.jsx'
import FavoriteButton from '../wishlist/FavoriteButton.jsx'
import { IconArrow, IconMenu, IconZoomIn } from '../layout/icons.jsx'
import { useQuickViewLink } from '../../lib/quickView.js'
import { useLocale } from '../../lib/locale.jsx'
import { newArrivals } from '../../shared/homeSections.js'

/** Productos de la consola (ver newArrivals en shared/homeSections.js). */
export const heroProducts = (products) => newArrivals(products)

const pad = (n) => String(n).padStart(2, '0')

function DPad({ onPrev, onNext, disabled }) {
  const { t } = useLocale()
  // Clases completas: Tailwind descarta las que se arman por partes.
  // Arriba/abajo repiten anterior/siguiente: para lectores y teclado bastan izquierda y derecha.
  const arms = [
    ['up', onPrev, null, 'vv-dpad-up'],
    ['left', onPrev, t('hero.prev'), 'vv-dpad-left'],
    ['right', onNext, t('hero.next'), 'vv-dpad-right'],
    ['down', onNext, null, 'vv-dpad-down'],
  ]
  return (
    <div className="vv-dpad vv-dpad-compact" role="group" aria-label={t('hero.changeProduct')}>
      <span className="vv-dpad-base" aria-hidden="true" />
      <div className="vv-dpad-cap">
        <span className="vv-dpad-center" aria-hidden="true" />
        {arms.map(([dir, onClick, label, cls]) => (
          <button
            key={dir}
            type="button"
            data-dir={dir}
            onClick={onClick}
            disabled={disabled}
            aria-label={label ?? undefined}
            aria-hidden={label ? undefined : true}
            tabIndex={label ? undefined : -1}
            className={`vv-dpad-arm ${cls}`}
          >
            {label && <IconArrow dir={dir} width="18" height="18" />}
          </button>
        ))}
      </div>
    </div>
  )
}

const CONSOLE_CLASS = 'vv-theme-light mx-auto w-full max-w-[440px] rounded-[14px] rounded-br-[40px] bg-primary p-3.5 lg:max-w-none'
const CONSOLE_STYLE = { border: 'var(--border-hard)', boxShadow: '6px 6px 0 var(--color-shadow)' }

/** Título de la consola: etiqueta tipo sticker sobre la carcasa. */
function ConsoleTitle({ id }) {
  const { t } = useLocale()
  return (
    <h2 id={id} className="relative mb-2.5 flex items-center justify-center px-6 font-display text-sm leading-none sm:text-base">
      {/* Placa azul marino con texto blanco (contraste AA sobre la carcasa cian), centrada en la franja */}
      <span className="mx-auto rounded-[3px] bg-navy px-2 py-1.5 text-center text-card">{t('hero.titleNew')}</span>
      {/* Lucecitas de la consola: a la derecha, sin descentrar el título */}
      <span aria-hidden="true" className="absolute right-0 top-1/2 flex -translate-y-1/2 gap-1">
        <span className="h-2 w-2 rounded-full bg-navy" />
        <span className="h-2 w-2 rounded-full bg-card" style={{ border: '2px solid var(--color-navy)' }} />
      </span>
    </h2>
  )
}

export default function Hero({ products, className = '' }) {
  const { t, text } = useLocale()
  const quickView = useQuickViewLink()
  const slides = heroProducts(products)
  const [index, setIndex] = useState(0)
  const [viewer, setViewer] = useState(false)
  const touch = useRef(null)
  const count = slides.length

  useEffect(() => {
    if (index >= count) setIndex(0)
  }, [count, index])

  if (!count) return null
  const current = slides[Math.min(index, count - 1)]
  const title = text(current, 'title')
  const href = `/p/${current.code.toLowerCase()}`
  const images = current.images ?? []
  const go = (delta) => setIndex((i) => (i + delta + count) % count)

  const onTouchStart = (e) => { touch.current = e.touches[0].clientX }
  const onTouchEnd = (e) => {
    if (touch.current == null) return
    const dx = e.changedTouches[0].clientX - touch.current
    touch.current = null
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
  }

  return (
    <>
    <section
      aria-roledescription={t('hero.carousel')}
      aria-labelledby="nuevos-ingresos"
      data-testid="hero"
      className={`${CONSOLE_CLASS} ${className}`}
      style={CONSOLE_STYLE}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1)
        if (e.key === 'ArrowRight') go(1)
      }}
    >
      <ConsoleTitle id="nuevos-ingresos" />
      {/* Bisel: pantalla cuadrada (como las fotos del catálogo; entra entera, sin franjas ni recortes) */}
      <div className="rounded-[8px] rounded-br-[20px] bg-navy p-2.5">
        <div
          className="vv-reveal-zone relative mx-auto aspect-square w-full overflow-hidden rounded-[3px] bg-card lg:w-[86%]"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <Link to={href} {...quickView(current.code)} className="absolute inset-0 block">
            <ProductImage
              key={current.code}
              image={images[0]}
              alt={title}
              variant="full"
              sizes="(min-width: 1024px) 300px, 85vw"
              priority
              className="h-full w-full object-contain"
            />
          </Link>
          <span className="pointer-events-none absolute right-1.5 top-1.5 rounded-[2px] bg-navy px-1 font-mono text-[11px] leading-[18px] text-card" aria-live="polite">
            {pad(index + 1)}/{pad(count)}
          </span>
          {/* ⭐ arriba a la izquierda (el contador 01/08 va a la derecha) */}
          <FavoriteButton product={current} className="vv-reveal absolute left-0 top-0 z-10" />
          {/* Lupa (visor ampliado) y 3 rayitas (ficha), como en las tarjetas del catálogo */}
          <div className="vv-reveal absolute bottom-0 right-0 z-10 flex" data-testid="hero-photo-actions">
            {images.length > 0 && (
              <button type="button" onClick={() => setViewer(true)} aria-label={t('card.zoom', { title })} title={t('card.zoomShort')} className="vv-img-action">
                <span><IconZoomIn width="18" height="18" /></span>
              </button>
            )}
            <Link to={href} {...quickView(current.code)} aria-label={t('card.detailsOf', { title })} title={t('card.details')} className="vv-img-action">
              <span><IconMenu width="18" height="18" /></span>
            </Link>
          </div>
        </div>
        {/* HUD bajo la pantalla: nombre (hasta 2 líneas) y precio, con el tachado si hay descuento */}
        <div className="mt-2.5 space-y-1.5 px-0.5 text-card">
          <p className="line-clamp-2 min-h-[2.5em] break-words font-title text-base font-bold leading-tight sm:text-[17px]">{title}</p>
          <div className="[&_*]:!text-card [&_s]:opacity-75"><Price product={current} /></div>
          {current.is_preorder && <PriceBadge product={current} />}
        </div>
      </div>

      {/* Controles: cruceta + COLECCIONAR (o su contador − | n | +) */}
      <div className="mt-3 flex items-center gap-3.5">
        <DPad onPrev={() => go(-1)} onNext={() => go(1)} disabled={count < 2} />
        <div className="flex min-w-0 flex-1 flex-col items-stretch pb-1.5">
          <CartButton product={current} compact variantClass="vv-btn-navy" className="vv-key3d w-full px-2 py-2.5 text-sm uppercase tracking-wide lg:min-h-[46px]" stepperClass="w-full" />
        </div>
      </div>
    </section>
    {/* Fuera de la consola: las flechas del visor no deben cambiar de producto (eventos de React en portales) */}
    {viewer && <ImageViewer images={images} title={title} start={0} onClose={() => setViewer(false)} />}
    </>
  )
}

/** Mientras carga el catálogo: la consola con la carita en pantalla y las mismas medidas (sin salto de layout). */
export function HeroSkeleton({ className = '' }) {
  return (
    <div aria-hidden="true" className={`${CONSOLE_CLASS} ${className}`} style={CONSOLE_STYLE}>
      <div className="mb-2.5 h-4" />
      <div className="rounded-[8px] rounded-br-[20px] bg-navy p-2.5">
        <div className="mx-auto flex aspect-square w-full items-center justify-center rounded-[3px] bg-card lg:w-[86%]">
          <span className="font-display text-3xl text-navy">^<span className="vv-blink">_</span>^</span>
        </div>
        <div className="mt-2.5 h-[78px]" />
      </div>
      <div className="mt-3 h-[96px] lg:h-[84px]" />
    </div>
  )
}
