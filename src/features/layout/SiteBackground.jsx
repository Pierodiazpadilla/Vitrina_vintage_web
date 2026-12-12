// Fondo global activo (elegido en /admin/configuracion): fijo debajo del header, a todo el ancho, con un
// parallax sutil al hacer scroll. La imagen está ampliada (SCALE) para que el desplazamiento nunca deje ver
// bordes vacíos; un velo del color de fondo mantiene el contraste de títulos y textos en claro y oscuro.
import { useEffect, useRef } from 'react'

/** Ampliación de la imagen: deja un margen de (SCALE − 1) / 2 del alto por arriba y por abajo. */
export const SCALE = 1.1
/** Recorrido total del parallax como fracción del alto visible (menor que SCALE − 1: nunca se ve el borde). */
export const TRAVEL = 0.08

/**
 * Desplazamiento vertical (px) según el avance del scroll: de +TRAVEL/2 (arriba de todo) a −TRAVEL/2
 * (al final de la página), proporcional al alto del fondo. Siempre dentro del margen de la ampliación.
 */
export function parallaxOffset(scrollY, scrollMax, height) {
  const progress = scrollMax > 0 ? Math.min(1, Math.max(0, scrollY / scrollMax)) : 0
  return (0.5 - progress) * TRAVEL * height
}

const prefersReducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function SiteBackground({ url }) {
  const imageRef = useRef(null)

  useEffect(() => {
    const el = imageRef.current
    if (!el || prefersReducedMotion()) return undefined
    let frame = 0
    const update = () => {
      frame = 0
      const root = document.documentElement
      const offset = parallaxOffset(window.scrollY, root.scrollHeight - window.innerHeight, el.offsetHeight || window.innerHeight)
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0) scale(${SCALE})`
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [url])

  return (
    <div
      aria-hidden="true"
      data-testid="site-background"
      className="vv-site-bg pointer-events-none fixed inset-x-0 bottom-0 -z-10 overflow-hidden"
      style={{ top: 'var(--header-height, 0px)' }}
    >
      <div
        ref={imageRef}
        data-testid="site-background-image"
        className="absolute inset-0 bg-cover bg-center will-change-transform"
        style={{ backgroundImage: `url(${JSON.stringify(url)})`, transform: `scale(${SCALE})` }}
      />
      {/* Velo del color de fondo: textos sueltos y títulos siguen con buen contraste (claro y oscuro) */}
      <div className="absolute inset-0" style={{ background: 'var(--vv-bg-veil)' }} />
    </div>
  )
}
