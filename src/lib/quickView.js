// Vista rápida: la ficha se abre en un modal y la URL pasa a /p/:code (enlace directo, compartible).
// La página de fondo (catálogo con sus filtros) viaja en el state del historial como `background`:
// App la sigue renderizando debajo, así el scroll no se mueve, y cerrar es volver atrás en el historial.
// Entrar directo a /p/:code (sin background) muestra la ficha como página completa.
import { useCallback } from 'react'
import { matchPath, useLocation, useNavigate } from 'react-router-dom'

/** Ctrl/⌘/Shift/botón central conservan el enlace normal a /p/:code. */
const plainClick = (e) => !e.defaultPrevented && e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)

export const productPath = (code) => `/p/${String(code).toLowerCase()}`

/** URL completa para compartir un producto. */
export const productUrl = (code) => `${globalThis.location?.origin ?? ''}${productPath(code)}`

/** Solo lo que hace falta para volver a renderizar la página de fondo (sin anidar backgrounds). */
const asBackground = ({ pathname, search, hash, key }) => ({ pathname, search, hash, key, state: null })

/**
 * @returns {(code: string) => { onClick?: (e) => void }} props para un enlace a /p/:code.
 * Desde el catálogo abre el modal; dentro del modal cambia de producto reemplazando la entrada del historial
 * (cerrar sigue volviendo al catálogo en un paso); en la página completa /p/:code el enlace navega normal.
 */
export function useQuickViewLink() {
  const navigate = useNavigate()
  const location = useLocation()
  return useCallback((code) => {
    const background = location.state?.background
    if (!background && location.pathname.startsWith('/p/')) return {}
    return {
      onClick: (e) => {
        if (!plainClick(e)) return
        e.preventDefault()
        navigate(productPath(code), {
          replace: Boolean(background),
          state: { background: background ?? asBackground(location) },
          preventScrollReset: true,
        })
      },
    }
  }, [navigate, location])
}

/** Código abierto en el modal (o null), la página de fondo y cómo cerrarlo. Usar con la ubicación real. */
export function useQuickView() {
  const navigate = useNavigate()
  const location = useLocation()
  const background = location.state?.background ?? null
  const match = background ? matchPath('/p/:code', location.pathname) : null
  const code = match ? decodeURIComponent(match.params.code) : null
  const close = useCallback(() => navigate(-1), [navigate])
  return { code, background: code ? background : null, close }
}
