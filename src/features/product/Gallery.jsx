import { useEffect, useRef, useState } from 'react'
import ProductImage from '../catalog/ProductImage.jsx'
import { IconArrow, IconZoomIn } from '../layout/icons.jsx'
import ZoomImage from './ZoomImage.jsx'
import ImageViewer from './ImageViewer.jsx'
import { useLocale } from '../../lib/locale.jsx'

export const SWIPE_MIN = 40
const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/**
 * Alto de la foto en la ficha de escritorio: crece con la ventana hasta 650 px y deja sitio a lo demás.
 * 264 px = header, "volver", texto de ayuda, miniaturas y un respiro abajo.
 */
export const FIT_SCREEN = 'lg:max-h-[clamp(340px,calc(100vh-264px),650px)]'

/** `fitScreen`: solo la ficha completa; la vista rápida conserva su foto cuadrada. */
export default function Gallery({ images = [], title, fitScreen = false, children }) {
  const { t } = useLocale()
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(null) // null | 'hover' | 'tap'
  const [viewer, setViewer] = useState(false)
  const tapZoom = zoom === 'tap'
  const touch = useRef(null)
  const strip = useRef(null)
  const count = images.length
  const go = (delta) => {
    setZoom(null)
    setIndex((i) => (i + delta + count) % count)
  }
  const pick = (i) => {
    setZoom(null)
    setIndex(i)
  }
  const safeIndex = Math.min(index, Math.max(0, count - 1))
  const current = images[safeIndex]
  const alt = count > 1 ? t('gallery.alt', { title, n: safeIndex + 1, count }) : title

  // La miniatura activa queda siempre entera a la vista. Se mueve solo la fila, nunca la página.
  useEffect(() => {
    const list = strip.current
    const item = list?.children[safeIndex]
    if (!item || list.scrollWidth <= list.clientWidth) return
    const box = list.getBoundingClientRect()
    const thumb = item.getBoundingClientRect()
    const left = list.scrollLeft + thumb.left - box.left - (box.width - thumb.width) / 2
    list.scrollTo?.({ left: Math.max(0, left), behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [safeIndex])

  // min-w-0: sin él, la columna del grid crece hasta el ancho de todas las miniaturas y ensancha la página.
  return (
    <div className="min-w-0">
      <div
        className="vv-box relative overflow-hidden"
        aria-roledescription={t('gallery.role')}
        aria-label={t('gallery.label', { title })}
        onKeyDown={(e) => {
          if (count < 2) return
          if (e.key === 'ArrowLeft') go(-1)
          if (e.key === 'ArrowRight') go(1)
        }}
        onTouchStart={(e) => { touch.current = e.touches[0].clientX }}
        onTouchEnd={(e) => {
          const start = touch.current
          touch.current = null
          // Con zoom el dedo recorre la foto: no cambia de foto.
          if (start == null || count < 2 || zoom) return
          const dx = e.changedTouches[0].clientX - start
          if (Math.abs(dx) > SWIPE_MIN) go(dx < 0 ? 1 : -1)
        }}
      >
        <ZoomImage
          key={current?.full ?? 'none'}
          image={current}
          alt={alt}
          onZoomChange={setZoom}
          className={`aspect-square w-full bg-card object-contain ${fitScreen ? FIT_SCREEN : ''}`}
        />
        {!tapZoom && children}
        {count > 1 && !tapZoom && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t('gallery.prev')} className="vv-btn vv-btn-ghost absolute left-2 top-1/2 h-11 w-11 -translate-y-1/2 p-0">
              <IconArrow dir="left" width="18" height="18" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t('gallery.next')} className="vv-btn vv-btn-ghost absolute right-2 top-1/2 h-11 w-11 -translate-y-1/2 p-0">
              <IconArrow dir="right" width="18" height="18" />
            </button>
          </>
        )}
        {count > 0 && !tapZoom && (
          <button
            type="button"
            onClick={() => setViewer(true)}
            aria-label={t('viewer.open')}
            title={t('viewer.open')}
            data-testid="gallery-zoom"
            className="vv-img-action absolute bottom-1 left-1 z-10"
          >
            <span><IconZoomIn width="20" height="20" /></span>
          </button>
        )}
        {count > 1 && (
          <span className="pointer-events-none absolute bottom-2 right-2 rounded-[3px] bg-navy px-2 py-1 font-mono text-xs text-card" aria-live="polite">
            {safeIndex + 1}/{count}
          </span>
        )}
      </div>
      {viewer && <ImageViewer images={images} title={title} start={safeIndex} onClose={() => setViewer(false)} />}
      <p className="mt-2 hidden text-xs text-muted md:block" aria-hidden="true">{t('gallery.hintMouse')}</p>
      <p className="mt-2 text-xs text-muted md:hidden" aria-hidden="true">{t('gallery.hintTouch')}</p>
      {count > 1 && (
        <ul ref={strip} className="vv-scroll-x mt-3 flex max-w-full snap-x gap-2 overflow-x-auto pb-1 pr-0.5" aria-label={t('gallery.pick')}>
          {images.map((img, i) => (
            // en escritorio angosto, 7 fotos entran enteras bajo la principal con miniaturas de 56 px
            <li key={img.full ?? i} className="shrink-0 snap-start">
              <button
                type="button"
                onClick={() => pick(i)}
                aria-label={t('gallery.view', { n: i + 1 })}
                aria-pressed={i === safeIndex}
                className={`relative block h-16 w-16 ${count > 6 ? 'lg:max-xl:h-14 lg:max-xl:w-14' : ''} overflow-hidden rounded-brand bg-card ${i === safeIndex ? 'shadow-hard-sm' : 'opacity-60'}`}
                style={{ border: 'var(--border-hard)' }}
              >
                <ProductImage image={img} alt="" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
