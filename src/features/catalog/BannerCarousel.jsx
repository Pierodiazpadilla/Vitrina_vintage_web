// Banners de campañas / preventas en la portada (bento junto a la consola). Sin banners activos no ocupa espacio.
// Formato 16:9 (recomendado 1280×720) para que los flyers con texto se lean bien.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { isInternalLink } from '../../shared/banners.js'
import { IconArrow } from '../layout/icons.jsx'
import { blockContextMenu } from './ProductImage.jsx'
import { useLocale } from '../../lib/locale.jsx'

export const AUTOPLAY_MS = 6000

const prefersReducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches

/** Velo inferior para leer el título sobre la foto (sutil: no tapa el flyer). */
const CAPTION_SHADE = { background: 'linear-gradient(to top, color-mix(in srgb, var(--color-navy) 82%, transparent), transparent)' }

function Slide({ banner, index, count, current }) {
  const { t } = useLocale()
  const alt = banner.title || t('banners.alt')
  const content = (
    <>
      <img
        src={banner.image_url}
        alt={alt}
        width="1280"
        height="720"
        loading={index === 0 ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        onContextMenu={blockContextMenu}
        className="vv-protect absolute inset-0 h-full w-full select-none bg-[var(--color-navy-tint)] object-cover"
      />
      <span aria-hidden="true" onContextMenu={blockContextMenu} className="vv-protect absolute inset-0" />
      {/* Título opcional superpuesto abajo a la izquierda (no le quita alto a la imagen) */}
      {(banner.title || banner.subtitle) && (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 block px-4 pb-3 pr-28 pt-10 text-card vv-theme-light" style={CAPTION_SHADE}>
          {banner.title && <span className="block font-title text-base font-bold leading-snug sm:text-lg">{banner.title}</span>}
          {banner.subtitle && <span className="block text-sm opacity-90">{banner.subtitle}</span>}
        </span>
      )}
    </>
  )
  const props = {
    className: 'absolute inset-0 block',
    'aria-roledescription': t('banners.slide'),
    'aria-label': t('banners.slideLabel', { n: index + 1, count, alt }),
  }
  let body
  if (!banner.link_url) body = <div {...props}>{content}</div>
  else if (isInternalLink(banner.link_url)) body = <Link to={banner.link_url} {...props}>{content}</Link>
  else body = <a href={banner.link_url} target="_blank" rel="noopener noreferrer" {...props}>{content}</a>
  return <li hidden={index !== current} data-testid={`banner-${index}`}>{body}</li>
}

/**
 * @param {{ banners: object[], fill?: boolean, className?: string }} props
 *   fill: en escritorio el marco toma el alto de su fila (la consola) y la imagen la cubre entera;
 *         en móvil, y sin fill, el marco es 16:9.
 */
export default function BannerCarousel({ banners = [], fill = false, className = '' }) {
  const [current, setCurrent] = useState(0)
  const [paused, setPaused] = useState(false)
  const { t } = useLocale()
  const touch = useRef(null)
  const count = banners.length
  const index = Math.min(current, Math.max(0, count - 1))
  const go = (delta) => setCurrent((i) => (i + delta + count) % count)

  useEffect(() => {
    if (count < 2 || paused || prefersReducedMotion()) return undefined
    const timer = setInterval(() => setCurrent((i) => (i + 1) % count), AUTOPLAY_MS)
    return () => clearInterval(timer)
  }, [count, paused])

  if (!count) return null

  const arrow = 'vv-btn vv-btn-ghost absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 p-0 sm:inline-flex'
  return (
    <section aria-label={t('banners.region')} aria-roledescription={t('banners.carousel')} className={`flex min-w-0 flex-col ${className}`}>
      <div
        data-testid="banner-frame"
        className={`relative aspect-video w-full overflow-hidden rounded-brand bg-card ${fill ? 'lg:aspect-auto lg:min-h-0 lg:flex-1' : ''}`}
        style={{ border: 'var(--border-hard)', boxShadow: '6px 6px 0 var(--color-shadow)' }}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onTouchStart={(e) => {
          setPaused(true)
          touch.current = e.touches[0].clientX
        }}
        onTouchEnd={(e) => {
          const start = touch.current
          touch.current = null
          if (start == null || count < 2) return
          const dx = e.changedTouches[0].clientX - start
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
        }}
      >
        <ul aria-live={paused ? 'polite' : 'off'}>
          {banners.map((b, i) => <Slide key={b.id ?? i} banner={b} index={i} count={count} current={index} />)}
        </ul>
        {count > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t('banners.prev')} className={`${arrow} left-2`}>
              <IconArrow dir="left" width="18" height="18" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t('banners.next')} className={`${arrow} right-2`}>
              <IconArrow dir="right" width="18" height="18" />
            </button>
            {/* Puntos dentro del marco, abajo a la derecha (área táctil de 44 px) */}
            <div className="absolute bottom-0 right-1 z-10 flex" role="group" aria-label={t('banners.pick')}>
              {banners.map((b, i) => (
                <button
                  key={b.id ?? i}
                  type="button"
                  onClick={() => setCurrent(i)}
                  aria-label={t('banners.view', { n: i + 1 })}
                  aria-current={i === index ? 'true' : undefined}
                  className="flex h-11 w-8 items-center justify-center"
                >
                  <span
                    aria-hidden="true"
                    className={`block h-3 rounded-[2px] ${i === index ? 'w-6 bg-navy' : 'w-3 bg-card'}`}
                    style={{ border: '2px solid var(--color-navy)' }}
                  />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
