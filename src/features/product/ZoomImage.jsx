// Foto principal con zoom tipo lupa.
// Escritorio: al pasar el mouse la foto se amplía siguiendo el cursor.
// Móvil: un toque amplía en ese punto, arrastrar recorre la foto y otro toque vuelve.
// La capa que recibe los gestos es también la protección (clic derecho / pulsación larga / arrastre).
import { useRef, useState } from 'react'
import ProductImage, { blockContextMenu } from '../catalog/ProductImage.jsx'
import { useLocale } from '../../lib/locale.jsx'

export const ZOOM = 2.5
const TAP_SLOP = 10 // px: más que esto es arrastre, no toque
const GHOST_MOUSE_MS = 800 // tras un toque, el navegador emula mouse: se ignora

/** Punto del gesto como % dentro de la caja (0–100), para background-position. */
export function zoomOrigin(rect, clientX, clientY) {
  const pct = (v, start, size) => (size > 0 ? Math.min(100, Math.max(0, ((v - start) / size) * 100)) : 50)
  return { x: pct(clientX, rect.left, rect.width), y: pct(clientY, rect.top, rect.height) }
}

/**
 * @param {{ image: object, alt: string, onZoomChange?: (mode: null | 'hover' | 'tap') => void }} props
 */
export default function ZoomImage({ image, alt, onZoomChange, className = '' }) {
  const { t } = useLocale()
  const [mode, setMode] = useState(null) // null | 'hover' | 'tap'
  const [origin, setOrigin] = useState({ x: 50, y: 50 })
  const layer = useRef(null)
  const touch = useRef(null)
  const lastTouch = useRef(0)
  const src = image?.full || image?.thumb

  const update = (next) => {
    if (mode !== next) onZoomChange?.(next)
    setMode(next)
  }
  const aim = (x, y) => layer.current && setOrigin(zoomOrigin(layer.current.getBoundingClientRect(), x, y))
  const ghost = () => Date.now() - lastTouch.current < GHOST_MOUSE_MS

  if (!src) return <ProductImage image={image} alt={alt} variant="full" priority className={className} />

  const zoomed = mode != null
  return (
    <div className="relative">
      <ProductImage image={image} alt={alt} variant="full" priority className={className} />
      <div
        ref={layer}
        data-testid="zoom-layer"
        data-zoomed={zoomed ? mode : undefined}
        role="button"
        tabIndex={0}
        aria-label={zoomed ? t('zoom.out') : t('zoom.in')}
        aria-pressed={zoomed}
        className={`vv-protect absolute inset-0 ${zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
        style={zoomed ? {
          backgroundColor: 'var(--color-card)',
          backgroundImage: `url("${src}")`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: `${ZOOM * 100}%`,
          backgroundPosition: `${origin.x}% ${origin.y}%`,
          touchAction: 'none',
        } : undefined}
        onContextMenu={blockContextMenu}
        onDragStart={(e) => e.preventDefault()}
        onMouseEnter={(e) => {
          if (ghost()) return
          aim(e.clientX, e.clientY)
          update('hover')
        }}
        onMouseMove={(e) => {
          if (ghost()) return
          aim(e.clientX, e.clientY)
          if (mode !== 'tap') update('hover')
        }}
        onMouseLeave={() => mode === 'hover' && update(null)}
        onTouchStart={(e) => {
          const t = e.touches[0]
          touch.current = { x: t.clientX, y: t.clientY, moved: false }
        }}
        onTouchMove={(e) => {
          const t = e.touches[0]
          const start = touch.current
          if (!start) return
          if (Math.hypot(t.clientX - start.x, t.clientY - start.y) > TAP_SLOP) start.moved = true
          if (mode === 'tap') aim(t.clientX, t.clientY)
        }}
        onTouchEnd={(e) => {
          lastTouch.current = Date.now()
          const start = touch.current
          touch.current = null
          if (!start || start.moved) return
          const t = e.changedTouches[0]
          if (mode) return update(null)
          aim(t.clientX, t.clientY)
          update('tap')
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && zoomed) {
            // el primer Escape quita el zoom; no cierra también la ficha
            if (mode === 'tap') e.stopPropagation()
            return update(null)
          }
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          setOrigin({ x: 50, y: 50 })
          update(zoomed ? null : 'tap')
        }}
      />
    </div>
  )
}
