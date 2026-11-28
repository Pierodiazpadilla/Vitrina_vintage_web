// Banners de campañas / preventas arriba del catálogo. Sin banners activos no ocupa espacio.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { isInternalLink } from '../../shared/banners.js'
import { IconArrow } from '../layout/icons.jsx'
import { blockContextMenu } from './ProductImage.jsx'
import { useLocale } from '../../lib/locale.jsx'

export const AUTOPLAY_MS = 6000

const prefersReducedMotion = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches

function Slide({ banner, index, count, current }) {
  const { t } = useLocale()
  const alt = banner.title || t('banners.alt')
  const content = (
    <>
      <span className="relative block">
        <img
          src={banner.image_url}
          alt={alt}
          width="1600"
          height="600"
          loading={index === 0 ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onContextMenu={blockContextMenu}
          className="vv-protect aspect-[8/3] w-full select-none bg-[var(--color-navy-tint)] object-cover"
        />
        <span aria-hidden="true" onContextMenu={blockContextMenu} className="vv-protect absolute inset-0" />
      </span>
      {(banner.title || banner.subtitle) && (
        <span className="block bg-card px-4 py-2.5" style={{ borderTop: 'var(--border-hard)' }}>
          {banner.title && <span className="block font-title text-base font-bold leading-snug text-navy sm:text-lg">{banner.title}</span>}
          {banner.subtitle && <span className="block text-sm text-muted">{banner.subtitle}</span>}
        </span>
      )}
    </>
  )
  const props = {
    className: 'block',
    'aria-roledescription': t('banners.slide'),
    'aria-label': t('banners.slideLabel', { n: index + 1, count, alt }),
  }
  let body
  if (!banner.link_url) body = <div {...props}>{content}</div>
  else if (isInternalLink(banner.link_url)) body = <Link to={banner.link_url} {...props}>{content}</Link>
  else body = <a href={banner.link_url} target="_blank" rel="noopener noreferrer" {...props}>{content}</a>
  return <li hidden={index !== current} data-testid={`banner-${index}`}>{body}</li>
}

export default function BannerCarousel({ banners = [] }) {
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

  return (
    <section aria-label={t('banners.region')} aria-roledescription={t('banners.carousel')} className="mx-auto max-w-6xl px-4 pt-6">
      <div
        className="vv-box relative overflow-hidden"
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
            <button type="button" onClick={() => go(-1)} aria-label={t('banners.prev')} className="vv-btn vv-btn-ghost absolute left-2 top-[calc(50%-1.5rem)] hidden h-11 w-11 -translate-y-1/2 p-0 sm:inline-flex">
              <IconArrow dir="left" width="18" height="18" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t('banners.next')} className="vv-btn vv-btn-ghost absolute right-2 top-[calc(50%-1.5rem)] hidden h-11 w-11 -translate-y-1/2 p-0 sm:inline-flex">
              <IconArrow dir="right" width="18" height="18" />
            </button>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="mt-1 flex justify-center" role="group" aria-label={t('banners.pick')}>
          {banners.map((b, i) => (
            <button
              key={b.id ?? i}
              type="button"
              onClick={() => setCurrent(i)}
              aria-label={t('banners.view', { n: i + 1 })}
              aria-current={i === index ? 'true' : undefined}
              className="flex h-11 w-11 items-center justify-center"
            >
              <span
                aria-hidden="true"
                className={`block h-3 rounded-[2px] ${i === index ? 'w-6 bg-navy' : 'w-3 bg-card'}`}
                style={{ border: 'var(--border-hard)' }}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
