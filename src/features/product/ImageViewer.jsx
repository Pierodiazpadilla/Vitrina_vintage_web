// Visor de imagen ampliada a pantalla completa (lupa de la tarjeta y de la ficha).
// · Rueda del mouse: zoom progresivo hacia el punto exacto del puntero; arrastrar mueve la foto ampliada.
// · Táctil: pellizco para acercar/alejar, doble toque alterna el zoom en ese punto, arrastrar con un dedo mueve.
// · Varias fotos: flechas, miniaturas y teclado (← →) sin cerrar el visor. Escape lo cierra.
// · Anti-copia casual: sin clic derecho, sin arrastrar la imagen, sin selección ni menú de pulsación larga,
//   sin bloquear los eventos de rueda / puntero que usa el zoom.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { blockContextMenu } from '../catalog/ProductImage.jsx'
import { IconArrow, IconClose, IconFit, IconZoomIn, IconZoomOut } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'

export const MIN_SCALE = 1
export const MAX_SCALE = 5
export const TAP_SCALE = 2.5
export const BUTTON_STEP = 1.5
const WHEEL_SPEED = 0.0015
const DOUBLE_TAP_MS = 300
const TAP_SLOP = 10
const FOCUSABLE = 'button:not([disabled]), [tabindex]:not([tabindex="-1"])'

export const IDENTITY = Object.freeze({ scale: 1, x: 0, y: 0 })

const clampScale = (s) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s))

/**
 * Mantiene la foto dentro del marco: con transform-origin 0 0 y escala s, el desplazamiento válido
 * va de (ancho − ancho·s) a 0. A escala 1 queda centrada (0, 0).
 */
export function clampView({ scale, x, y }, width, height) {
  const s = clampScale(scale)
  const minX = width - width * s
  const minY = height - height * s
  return { scale: s, x: Math.min(0, Math.max(minX, x)), y: Math.min(0, Math.max(minY, y)) }
}

/** Zoom hacia (px, py) del marco: el punto de la foto bajo el puntero se queda bajo el puntero. */
export function zoomAt(view, px, py, nextScale, width, height) {
  const s = clampScale(nextScale)
  const cx = (px - view.x) / view.scale
  const cy = (py - view.y) / view.scale
  return clampView({ scale: s, x: px - cx * s, y: py - cy * s }, width, height)
}

/** deltaY de la rueda en píxeles (algunos mouse reportan líneas o páginas). */
export const wheelPixels = (e) => e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1)

/** ¿El punto (x, y) del marco cae fuera de la foto (object-contain)? Sin medidas todavía, cuenta como dentro. */
export function outsideImage(x, y, width, height, naturalWidth, naturalHeight) {
  if (!(naturalWidth > 0) || !(naturalHeight > 0)) return false
  const k = Math.min(width / naturalWidth, height / naturalHeight)
  return Math.abs(x - width / 2) > (naturalWidth * k) / 2 || Math.abs(y - height / 2) > (naturalHeight * k) / 2
}

const srcOf = (img) => img?.full || img?.thumb

/** `closeOnBackdrop`: un clic fuera de la foto (sin zoom) también cierra. */
export default function ImageViewer({ images = [], title = '', start = 0, onClose, closeOnBackdrop = false }) {
  const { t } = useLocale()
  const count = images.length
  const [index, setIndex] = useState(() => Math.min(Math.max(0, start), Math.max(0, count - 1)))
  const [view, setView] = useState(IDENTITY)
  const [dragging, setDragging] = useState(false)
  const stage = useRef(null)
  const root = useRef(null)
  const closeBtn = useRef(null)
  const pointers = useRef(new Map())
  const gesture = useRef(null)
  const lastTap = useRef(null)
  const moved = useRef(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const size = () => {
    const r = stage.current?.getBoundingClientRect()
    return { left: r?.left ?? 0, top: r?.top ?? 0, width: r?.width ?? 0, height: r?.height ?? 0 }
  }
  const go = useCallback((delta) => {
    if (count < 2) return
    setView(IDENTITY)
    setIndex((i) => (i + delta + count) % count)
  }, [count])
  const pick = (i) => {
    setView(IDENTITY)
    setIndex(i)
  }
  /** Zoom con los botones / teclado: hacia el centro del marco. */
  const zoomBy = useCallback((factor) => {
    const { width, height } = size()
    setView((v) => zoomAt(v, width / 2, height / 2, v.scale * factor, width, height))
  }, [])
  const reset = useCallback(() => setView(IDENTITY), [])

  // Rueda: listener nativo no pasivo para poder evitar el scroll de la página mientras se hace zoom.
  useEffect(() => {
    const el = stage.current
    if (!el) return undefined
    const onWheel = (e) => {
      e.preventDefault()
      const { left, top, width, height } = size()
      const factor = Math.exp(-wheelPixels(e) * WHEEL_SPEED)
      setView((v) => zoomAt(v, e.clientX - left, e.clientY - top, v.scale * factor, width, height))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Teclado en captura: el visor atiende primero (la vista rápida de abajo no se cierra con su Escape).
  useEffect(() => {
    const trigger = document.activeElement
    closeBtn.current?.focus({ preventScroll: true })
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      e.stopPropagation()
      if (e.key === 'Escape') return onCloseRef.current()
      if (e.key === 'ArrowLeft') return go(-1)
      if (e.key === 'ArrowRight') return go(1)
      if (e.key === '+' || e.key === '=') return zoomBy(BUTTON_STEP)
      if (e.key === '-') return zoomBy(1 / BUTTON_STEP)
      if (e.key === '0') return reset()
      if (e.key !== 'Tab' || !root.current) return
      const items = [...root.current.querySelectorAll(FOCUSABLE)]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (!root.current.contains(document.activeElement)) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = prev
      trigger?.focus?.({ preventScroll: true })
    }
  }, [go, zoomBy, reset])

  // ── Gestos con Pointer Events (mouse, dedo y lápiz) ──
  const local = (e) => {
    const { left, top } = size()
    return { x: e.clientX - left, y: e.clientY - top }
  }
  const pinchInfo = () => {
    const [a, b] = [...pointers.current.values()]
    return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  }

  const onPointerDown = (e) => {
    if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    if (pointers.current.size === 0) moved.current = false
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    if (pointers.current.size === 2) {
      const { dist, mid } = pinchInfo()
      gesture.current = { type: 'pinch', dist, mid, view }
    } else {
      gesture.current = { type: 'pan', start: p, view, moved: false, at: Date.now() }
      if (view.scale > 1) setDragging(true)
    }
  }

  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    const g = gesture.current
    if (!g) return
    const { width, height } = size()
    if (g.type === 'pinch' && pointers.current.size >= 2) {
      const { dist, mid } = pinchInfo()
      const next = zoomAt(g.view, g.mid.x, g.mid.y, g.view.scale * (dist / g.dist), width, height)
      setView(clampView({ ...next, x: next.x + (mid.x - g.mid.x), y: next.y + (mid.y - g.mid.y) }, width, height))
      return
    }
    if (g.type === 'pan') {
      const dx = p.x - g.start.x
      const dy = p.y - g.start.y
      if (Math.hypot(dx, dy) > TAP_SLOP) g.moved = true
      if (g.view.scale > 1) setView(clampView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy }, width, height))
    }
  }

  const onPointerUp = (e) => {
    const g = gesture.current
    const p = pointers.current.get(e.pointerId) ?? local(e)
    pointers.current.delete(e.pointerId)
    if (g && (g.type === 'pinch' || g.moved)) moved.current = true
    if (pointers.current.size === 0) {
      gesture.current = null
      setDragging(false)
    } else if (pointers.current.size === 1) {
      // de pellizco a un dedo: sigue moviendo desde donde quedó
      const [rest] = [...pointers.current.values()]
      gesture.current = { type: 'pan', start: rest, view, moved: true, at: Date.now() }
    }
    // Doble toque (dedo / lápiz): alterna zoom en ese punto. El mouse usa doble clic.
    if (e.pointerType === 'mouse' || !g || g.type !== 'pan' || g.moved) return
    const now = Date.now()
    const prev = lastTap.current
    if (prev && now - prev.at < DOUBLE_TAP_MS && Math.hypot(p.x - prev.x, p.y - prev.y) < 30) {
      lastTap.current = null
      toggleAt(p.x, p.y)
    } else {
      lastTap.current = { at: now, x: p.x, y: p.y }
    }
  }

  const toggleAt = (x, y) => {
    const { width, height } = size()
    setView((v) => (v.scale > 1 ? IDENTITY : zoomAt(v, x, y, TAP_SCALE, width, height)))
  }

  const onBackdropClick = (e) => {
    if (!closeOnBackdrop || e.target.closest('button')) return
    if (stage.current.contains(e.target)) {
      if (view.scale > 1 || moved.current) return
      const { width, height } = size()
      const p = local(e)
      const img = stage.current.querySelector('img')
      if (!outsideImage(p.x, p.y, width, height, img?.naturalWidth, img?.naturalHeight)) return
    }
    onCloseRef.current()
  }

  if (!count) return null
  const current = images[index]
  const zoomed = view.scale > 1
  const pct = Math.round(view.scale * 100)
  const ctrl = 'vv-btn vv-btn-ghost h-11 w-11 shrink-0 p-0'

  return createPortal(
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={t('viewer.label', { title })}
      data-testid="image-viewer"
      onClick={onBackdropClick}
      className="vv-viewer fixed inset-0 z-[60] flex flex-col"
    >
      {/* Barra superior: posición, zoom y cerrar */}
      <div className="flex items-center gap-2 p-2 sm:p-3">
        <p className="min-w-0 flex-1 truncate font-mono text-sm text-[var(--color-brand-white)]" aria-live="polite">
          {count > 1 && <span data-testid="viewer-counter">{index + 1}/{count} · </span>}
          <span className="font-title font-semibold">{title}</span>
        </p>
        <button type="button" className={ctrl} onClick={() => zoomBy(1 / BUTTON_STEP)} disabled={!zoomed} aria-label={t('viewer.zoomOut')}>
          <IconZoomOut width="20" height="20" />
        </button>
        <span className="hidden w-14 text-center font-mono text-sm text-[var(--color-brand-white)] sm:block" data-testid="viewer-zoom">{pct}%</span>
        <button type="button" className={ctrl} onClick={() => zoomBy(BUTTON_STEP)} disabled={view.scale >= MAX_SCALE} aria-label={t('viewer.zoomIn')}>
          <IconZoomIn width="20" height="20" />
        </button>
        <button type="button" className={`${ctrl} hidden sm:inline-flex`} onClick={reset} disabled={!zoomed} aria-label={t('viewer.reset')}>
          <IconFit width="20" height="20" />
        </button>
        <button ref={closeBtn} type="button" className={ctrl} onClick={() => onCloseRef.current()} aria-label={t('viewer.close')}>
          <IconClose />
        </button>
      </div>

      {/* Marco de la foto */}
      <div className="relative min-h-0 flex-1 px-2 sm:px-16">
        <div
          ref={stage}
          data-testid="viewer-stage"
          data-scale={view.scale.toFixed(2)}
          className={`vv-protect relative h-full w-full touch-none select-none overflow-hidden ${zoomed ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'}`}
          onContextMenu={blockContextMenu}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={(e) => {
            const p = local(e)
            toggleAt(p.x, p.y)
          }}
        >
          <div
            className="absolute inset-0 origin-top-left will-change-transform"
            style={{
              transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
              transition: dragging || pointers.current.size ? 'none' : 'transform 120ms ease-out',
            }}
          >
            <img
              key={srcOf(current)}
              src={srcOf(current)}
              alt={count > 1 ? t('gallery.alt', { title, n: index + 1, count }) : title}
              draggable={false}
              onContextMenu={blockContextMenu}
              onDragStart={(e) => e.preventDefault()}
              className="vv-protect pointer-events-none h-full w-full select-none object-contain"
            />
          </div>
        </div>

        {count > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={t('gallery.prev')} className={`${ctrl} absolute left-2 top-1/2 z-10 -translate-y-1/2 sm:left-3`}>
              <IconArrow dir="left" width="18" height="18" />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t('gallery.next')} className={`${ctrl} absolute right-2 top-1/2 z-10 -translate-y-1/2 sm:right-3`}>
              <IconArrow dir="right" width="18" height="18" />
            </button>
          </>
        )}
      </div>

      {/* Miniaturas + ayuda */}
      <div className="p-2 sm:p-3">
        {count > 1 && (
          <ul className="vv-scroll-x mx-auto flex max-w-full justify-start gap-2 overflow-x-auto pb-1 sm:justify-center" aria-label={t('gallery.pick')}>
            {images.map((img, i) => (
              <li key={srcOf(img) ?? i} className="shrink-0">
                <button
                  type="button"
                  onClick={() => pick(i)}
                  aria-label={t('gallery.view', { n: i + 1 })}
                  aria-pressed={i === index}
                  className={`vv-protect block h-14 w-14 overflow-hidden rounded-brand bg-card ${i === index ? '' : 'opacity-55'}`}
                  style={{ border: i === index ? '2px solid var(--color-primary)' : '2px solid var(--color-brand-white)' }}
                  onContextMenu={blockContextMenu}
                >
                  <img src={img.thumb || img.full} alt="" draggable={false} className="pointer-events-none h-full w-full select-none object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-center text-xs text-[var(--color-brand-white)] opacity-80">
          <span className="hidden md:inline">{t('viewer.hintMouse')}</span>
          <span className="md:hidden">{t('viewer.hintTouch')}</span>
        </p>
      </div>
    </div>,
    document.body,
  )
}
