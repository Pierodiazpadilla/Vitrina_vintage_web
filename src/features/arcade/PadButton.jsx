import { useRef } from 'react'
import { buzz } from '../catalog/DPad.jsx'

/** El click que sigue a un toque llega dentro de este margen. */
export const SAME_TAP_MS = 700

const PATHS = {
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  play: 'M7 4h3v2h3v2h3v2h3v4h-3v2h-3v2h-3v2H7z',
  // casita simétrica, en la misma cuadrícula de 24 px
  home: 'M11 3h2v2h2v2h2v2h2v2h2v3h-2v7h-5v-5h-4v5H5v-7H3v-3h2V9h2V7h2V5h2z',
  expand: 'M4 4h7v3H7v4H4zM20 20h-7v-3h4v-4h3zM13 4h7v7h-3V7h-4zM4 13h3v4h4v3H4z',
  shrink: 'M8 4h3v7H4V8h4zM13 4h3v4h4v3h-7zM4 13h7v7H8v-4H4zM13 13h7v3h-4v4h-3z',
}

/**
 * Botón chico de la consola (Pausa, casita, Ampliar). Responde en pointerdown, como la cruceta: el navegador no manda
 * `click` si el dedo se mueve un poco, si hay otro en la cruceta o si el botón se hunde bajo su borde.
 * No le quita el foco a la pantalla.
 */
export function PadButton({ icon, label, onClick, disabled = false }) {
  const pressedAt = useRef(-Infinity)
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        if (e.button || disabled) return // solo el botón principal del mouse
        pressedAt.current = Date.now()
        buzz()
        onClick()
      }}
      // teclado y lectores de pantalla; el click del mismo toque no cuenta dos veces
      onClick={() => Date.now() - pressedAt.current > SAME_TAP_MS && onClick()}
      onMouseDown={(e) => e.preventDefault()}
      disabled={disabled}
      aria-label={label}
      title={label}
      data-icon={icon}
      className="vv-arc-mini flex h-11 w-11 items-center justify-center rounded-brand lg:h-8 lg:w-9"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" className="shrink-0"><path d={PATHS[icon]} /></svg>
    </button>
  )
}
