// Vista rápida: la ficha se abre sobre la página actual sin cambiar la URL.
// Vive en el state del historial: así el botón "atrás" del celular la cierra y el scroll no se mueve.
import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/** Ctrl/⌘/Shift/botón central conservan el enlace normal a /p/:code. */
const plainClick = (e) => !e.defaultPrevented && e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)

/** @returns {(code: string) => { onClick: (e) => void }} props para un enlace a /p/:code */
export function useQuickViewLink() {
  const navigate = useNavigate()
  const { pathname, search, hash } = useLocation()
  return useCallback((code) => ({
    onClick: (e) => {
      if (!plainClick(e)) return
      e.preventDefault()
      navigate({ pathname, search, hash }, { state: { quickView: code }, preventScrollReset: true })
    },
  }), [navigate, pathname, search, hash])
}

/** Código abierto (o null) y cómo cerrarlo. */
export function useQuickView() {
  const navigate = useNavigate()
  const { state, pathname } = useLocation()
  const code = pathname.startsWith('/p/') ? null : state?.quickView ?? null
  const close = useCallback(() => navigate(-1), [navigate])
  return { code, close }
}
