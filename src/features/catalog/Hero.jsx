// Consola portátil 8-bit "NUEVOS INGRESOS": los últimos productos publicados (sin preventas, que van en los
// banners de ancho completo). Va en paralelo con "Explora tu vitrina" en escritorio y arriba de ella en móvil.
// La cruceta pasa de producto; sobre la pantalla van la lupa (visor ampliado) y las 3 rayitas (ficha), como
// en las tarjetas del catálogo; debajo, nombre, precio y el único botón: COLECCIONAR (o su contador).
// JUGAR cambia la pantalla por los minijuegos (features/arcade), con la misma cruceta y el mismo botón.
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ProductImage from './ProductImage.jsx'
import Price from './Price.jsx'
import CartButton from './CartButton.jsx'
import DPad from './DPad.jsx'
import { PriceBadges } from './Badges.jsx'
import ImageViewer from '../product/ImageViewer.jsx'
import FavoriteButton from '../wishlist/FavoriteButton.jsx'
import { IconMenu, IconZoomIn } from '../layout/icons.jsx'
import { useQuickViewLink } from '../../lib/quickView.js'
import { openAudio } from '../../lib/audioContext.js'
import { useLocale } from '../../lib/locale.jsx'
import { newArrivals } from '../../shared/homeSections.js'

/** Productos de la consola (ver newArrivals en shared/homeSections.js). */
export const heroProducts = (products) => newArrivals(products)

const pad = (n) => String(n).padStart(2, '0')

/** Minijuegos: se descargan recién al pulsar JUGAR. Si no bajan (sin señal), la consola lo dice y no se cae la página. */
const Arcade = lazy(() => import('../arcade/Arcade.jsx').catch(() => ({ default: ArcadeUnavailable })))

const CONSOLE_CLASS = 'vv-theme-light mx-auto w-full max-w-[440px] scroll-mt-[7.5rem] rounded-[14px] rounded-br-[40px] bg-primary p-3.5 lg:max-w-none'
const CONSOLE_STYLE = { border: 'var(--border-hard)', boxShadow: '6px 6px 0 var(--color-shadow)' }

const TAB_CLASS = 'group -my-2 flex h-11 items-center font-display text-sm leading-none'
const TAB_PLATE = 'flex h-7 items-center whitespace-nowrap rounded-[3px] px-2 text-center'

/** Franja superior de la consola: NUEVOS INGRESOS | JUGAR. La placa azul marino marca lo que está en pantalla. */
function ConsoleTabs({ id, playing, onNew, onPlay, playRef }) {
  const { t } = useLocale()
  const plate = (on) => `${TAB_PLATE} ${on ? 'bg-navy text-card' : 'bg-card text-navy'}`
  const edge = { border: 'var(--border-hard)' }
  return (
    <div className="mb-2.5 flex h-7 items-center justify-center gap-2" data-testid="console-tabs">
      <h2 id={id}>
        <button type="button" onClick={onNew} aria-pressed={!playing} className={TAB_CLASS}>
          <span className={plate(!playing)} style={edge}>{t('hero.titleNew')}</span>
        </button>
      </h2>
      <button ref={playRef} type="button" onClick={onPlay} aria-pressed={playing} className={TAB_CLASS}>
        <span className={`${plate(playing)} gap-1.5`} style={edge}>
          {/* lucecita ámbar de la consola */}
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent" />
          {t('arcade.play')}
        </span>
      </button>
    </div>
  )
}

function ArcadeScreen({ children }) {
  return (
    <div className="rounded-[8px] rounded-br-[20px] bg-navy p-2.5">
      <div className="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-[3px] bg-card p-4 text-center text-navy">{children}</div>
    </div>
  )
}

function ArcadeLoading() {
  const { t } = useLocale()
  return (
    <ArcadeScreen>
      <span role="status" className="font-display text-3xl"><span aria-hidden="true">^<span className="vv-blink">_</span>^</span><span className="sr-only">{t('arcade.loading')}</span></span>
    </ArcadeScreen>
  )
}

function ArcadeUnavailable() {
  const { t } = useLocale()
  return (
    <ArcadeScreen>
      <p role="alert" className="font-body text-sm">{t('arcade.unavailable')}</p>
      <button type="button" onClick={() => window.location.reload()} className="vv-btn vv-btn-navy">{t('home.retry')}</button>
    </ArcadeScreen>
  )
}

export default function Hero({ products, className = '' }) {
  const { t, text } = useLocale()
  const quickView = useQuickViewLink()
  const slides = heroProducts(products)
  const [index, setIndex] = useState(0)
  const [viewer, setViewer] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [keyDir, setKeyDir] = useState(null)
  const playTab = useRef(null)
  const touch = useRef(null)
  const count = slides.length

  useEffect(() => {
    if (index >= count) setIndex(0)
  }, [count, index])

  const exitArcade = useCallback(() => {
    setPlaying(false)
    playTab.current?.focus({ preventScroll: true })
  }, [])

  const play = () => {
    openAudio() // dentro del toque: iOS no deja sonar lo que se abre después
    setPlaying(true)
  }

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
      aria-roledescription={playing ? undefined : t('hero.carousel')}
      aria-labelledby="nuevos-ingresos"
      data-testid="hero"
      className={`${CONSOLE_CLASS} ${className}`}
      style={CONSOLE_STYLE}
      onKeyDown={(e) => {
        const dir = { ArrowLeft: 'left', ArrowRight: 'right' }[e.key]
        if (playing || !dir) return
        setKeyDir(dir)
        go(dir === 'left' ? -1 : 1)
      }}
      onKeyUp={() => setKeyDir(null)}
      onBlur={() => setKeyDir(null)}
    >
      <ConsoleTabs id="nuevos-ingresos" playing={playing} onNew={() => setPlaying(false)} onPlay={play} playRef={playTab} />
      {playing ? (
        <Suspense fallback={<ArcadeLoading />}>
          <Arcade products={products} onExit={exitArcade} />
        </Suspense>
      ) : (<>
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
          {current.is_preorder && <PriceBadges product={current} autoOnly />}
        </div>
      </div>

      {/* Controles: cruceta + COLECCIONAR (o su contador − | n | +) */}
      <div className="mt-3 flex items-center gap-3.5">
        {/* Arriba/abajo repiten anterior/siguiente: para lectores y teclado bastan izquierda y derecha */}
        <DPad
          label={t('hero.changeProduct')}
          labels={{ up: null, down: null, left: t('hero.prev'), right: t('hero.next') }}
          onPress={(dir) => go(dir === 'up' || dir === 'left' ? -1 : 1)}
          pressed={keyDir}
          disabled={count < 2}
        />
        <div className="flex min-w-0 flex-1 flex-col items-stretch pb-1.5">
          <CartButton product={current} compact variantClass="vv-btn-navy" className="vv-key3d w-full px-2 py-2.5 text-sm uppercase tracking-wide lg:min-h-[46px]" stepperClass="w-full" />
        </div>
      </div>
      </>)}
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
      <div className="mb-2.5 h-7" />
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
