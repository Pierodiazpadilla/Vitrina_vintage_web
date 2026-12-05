// Portada en 2 bloques nivelados: a la izquierda (8/12) el carrusel de banners cubriendo todo su marco; a la
// derecha (4/12) la consola portátil 8-bit con las preventas. El banner toma el alto de la consola.
// Sin banners activos, el bloque de presentación "Nuevas Preventas" ocupa la columna izquierda.
// La cruceta pasa de producto; el botón grande agrega al carrito y el chico abre la vista rápida.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ProductImage from './ProductImage.jsx'
import Price from './Price.jsx'
import CartButton, { DetailsLink } from './CartButton.jsx'
import BannerCarousel from './BannerCarousel.jsx'
import { IconArrow } from '../layout/icons.jsx'
import { useQuickViewLink } from '../../lib/quickView.js'
import { useLocale } from '../../lib/locale.jsx'

const MAX_SLIDES = 4

/** featured_rank ordenados; si no hay, las preventas publicadas más recientes; si no, nada. */
export function heroProducts(products) {
  const live = products.filter((p) => p.status === 'published')
  const featured = live
    .filter((p) => p.featured_rank != null)
    .sort((a, b) => a.featured_rank - b.featured_rank)
  if (featured.length) return featured.slice(0, MAX_SLIDES)
  return live
    .filter((p) => p.is_preorder)
    .sort((a, b) => String(b.published_at ?? '').localeCompare(String(a.published_at ?? '')))
    .slice(0, MAX_SLIDES)
}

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

/** Cuadrícula de la portada: 8 + 4 columnas en escritorio; en móvil, banner arriba y consola debajo. */
const GRID = 'mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-5 px-4 pb-8 pt-5 lg:grid-cols-12 lg:pt-6'
const CONSOLE_COLS = 'lg:col-span-4 lg:col-start-9 lg:row-start-1'
const LEFT_COLS = 'lg:col-span-8 lg:row-start-1'

export default function Hero({ products, banners = [] }) {
  const { t, text } = useLocale()
  const quickView = useQuickViewLink()
  const slides = heroProducts(products)
  const [index, setIndex] = useState(0)
  const touch = useRef(null)
  const count = slides.length
  const hasBanners = banners.length > 0

  useEffect(() => {
    if (index >= count) setIndex(0)
  }, [count, index])

  // Sin preventas/destacados: solo el carrusel (si hay), a todo el ancho.
  if (!count) {
    return hasBanners ? <div className="mx-auto max-w-6xl px-4 pb-8 pt-5 lg:pt-6"><BannerCarousel banners={banners} /></div> : null
  }
  const current = slides[Math.min(index, count - 1)]
  const go = (delta) => setIndex((i) => (i + delta + count) % count)
  const allPreorders = slides.every((p) => p.is_preorder)
  const heading = allPreorders ? t('hero.titlePreorders') : t('hero.titleFeatured')

  const onTouchStart = (e) => { touch.current = e.touches[0].clientX }
  const onTouchEnd = (e) => {
    if (touch.current == null) return
    const dx = e.changedTouches[0].clientX - touch.current
    touch.current = null
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
  }

  return (
    <div className={GRID} data-testid="hero-bento">
      {hasBanners ? (
        <>
          {/* El título de la página sigue existiendo para lectores y buscadores aunque no se muestre */}
          <h1 className="sr-only">{heading}</h1>
          <BannerCarousel banners={banners} fill className={LEFT_COLS} />
        </>
      ) : (
        <div className={`vv-box flex min-w-0 flex-col justify-center p-5 sm:p-6 lg:p-8 ${LEFT_COLS}`} data-testid="hero-intro">
          <h1 className="font-display text-[28px] leading-[1.05] text-navy sm:text-[40px] lg:text-[48px]">{heading}</h1>
          <hr className="vv-divider my-4 w-24" />
          <p className="max-w-md text-[17px] leading-relaxed text-muted">
            {allPreorders ? t('hero.textPreorders') : t('hero.textFeatured')}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            {count > 1 && (
              <ul className="hidden gap-3 lg:flex" aria-label={t('hero.featuredList')}>
                {slides.map((p, i) => (
                  <li key={p.code}>
                    <button
                      type="button"
                      onClick={() => setIndex(i)}
                      aria-pressed={i === index}
                      aria-label={text(p, 'title')}
                      className={`vv-press block h-20 w-20 overflow-hidden rounded-brand bg-card ${i === index ? 'shadow-hard' : 'shadow-hard-sm opacity-70'}`}
                      style={{ border: 'var(--border-hard)' }}
                    >
                      <ProductImage image={p.images?.[0]} alt="" className="h-full w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <a href="#catalogo" className="inline-flex min-h-[44px] items-center font-bold text-primary-dark underline underline-offset-4">
              {t('hero.seeAll')}
            </a>
          </div>
        </div>
      )}

      {/* Consola compacta: su alto define el de la fila */}
      <section
        aria-roledescription={t('hero.carousel')}
        aria-label={heading.toLowerCase()}
        data-testid="hero"
        className={`${CONSOLE_CLASS} ${CONSOLE_COLS}`}
        style={CONSOLE_STYLE}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') go(-1)
          if (e.key === 'ArrowRight') go(1)
        }}
      >
        {/* Bisel: pantalla cuadrada (como las fotos del catálogo; entra entera, sin franjas ni recortes) */}
        <div className="rounded-[8px] rounded-br-[20px] bg-navy p-2.5">
          <Link
            to={`/p/${current.code.toLowerCase()}`}
            {...quickView(current.code)}
            className="relative mx-auto block aspect-square w-full overflow-hidden rounded-[3px] bg-card lg:w-[86%]"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            <ProductImage
              key={current.code}
              image={current.images?.[0]}
              alt={text(current, 'title')}
              variant="full"
              sizes="(min-width: 1024px) 300px, 85vw"
              priority
              className="h-full w-full object-contain"
            />
            {current.is_preorder && (
              <span className="vv-sticker vv-sticker-cyan absolute left-1.5 top-1.5" style={{ transform: 'rotate(-2deg)' }}>{t('product.preorder')}</span>
            )}
            <span className="absolute right-1.5 top-1.5 rounded-[2px] bg-navy px-1 font-mono text-[11px] leading-[18px] text-card" aria-live="polite">
              {pad(index + 1)}/{pad(count)}
            </span>
          </Link>
          {/* HUD: nombre y precio en una sola franja, debajo de la foto */}
          <div className="mt-2 flex items-baseline gap-2 px-0.5 text-card">
            <p className="min-w-0 flex-1 truncate font-title text-sm font-semibold">{text(current, 'title')}</p>
            <div className="shrink-0 [&_*]:!text-card"><Price product={current} size="sm" /></div>
          </div>
        </div>

        {/* Controles */}
        <div className="mt-3 flex items-center gap-3.5">
          <DPad onPrev={() => go(-1)} onNext={() => go(1)} disabled={count < 2} />
          <div className="flex min-w-0 flex-1 flex-col items-stretch gap-3 pb-1.5">
            <CartButton product={current} compact tight variantClass="vv-btn-navy" className="vv-key3d w-full px-2 py-2 text-sm lg:min-h-[38px]" />
            <DetailsLink product={current} className="vv-key3d vv-key3d-light w-full px-2 py-2 text-sm lg:min-h-[38px]" />
          </div>
        </div>
      </section>
    </div>
  )
}

/** Mientras carga el catálogo: la consola con la carita en pantalla y las mismas medidas (sin salto de layout). */
export function HeroSkeleton() {
  return (
    <div aria-hidden="true" className={GRID}>
      <div className={`${CONSOLE_CLASS} ${CONSOLE_COLS}`} style={CONSOLE_STYLE}>
        <div className="rounded-[8px] rounded-br-[20px] bg-navy p-2.5">
          <div className="mx-auto flex aspect-square w-full items-center justify-center rounded-[3px] bg-card lg:w-[86%]">
            <span className="font-display text-3xl text-navy">^<span className="vv-blink">_</span>^</span>
          </div>
          <div className="mt-2 h-5" />
        </div>
        <div className="mt-3 h-[96px] lg:h-[84px]" />
      </div>
      <div className={`vv-box hidden aspect-video lg:block lg:aspect-auto ${LEFT_COLS}`} />
    </div>
  )
}
