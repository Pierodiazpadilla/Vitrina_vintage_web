// Cruceta 3D de la consola: la usan "Nuevos ingresos" (cambiar de producto) y los minijuegos.
// Responde en pointerdown (sin esperar al click). El click que sigue no cuenta; el de un lector de pantalla
// o de Enter/Espacio sobre el botón (sin pointerdown previo), sí.
import { useState } from 'react'
import { IconArrow } from '../layout/icons.jsx'

export const DIRS = ['up', 'left', 'right', 'down']
// Clases completas: Tailwind descarta las que se arman por partes.
const ARM = { up: 'vv-dpad-up', left: 'vv-dpad-left', right: 'vv-dpad-right', down: 'vv-dpad-down' }
/** Un click dentro de este margen es el del mismo toque. */
const SAME_TAP_MS = 700
/** Compartido: si el toque cambia de pantalla, su click puede caer en el botón nuevo que quedó debajo del dedo. */
let lastPress = -Infinity

/** Vibración corta en celulares que la tengan. */
export function buzz() {
  try {
    navigator.vibrate?.(10)
  } catch {
    // sin vibración
  }
}

/**
 * onPointerDown + respaldo de click, sin duplicar.
 * @param {(...args) => void} press
 */
export function usePress(press) {
  return {
    down: (e, ...args) => {
      if (e.button || e.currentTarget.disabled) return false // solo el botón principal del mouse
      lastPress = Date.now()
      buzz()
      press(...args)
      return true
    },
    // tras mantenerlo presionado, el click que sigue tampoco cuenta
    up: () => { lastPress = Date.now() },
    click: (...args) => {
      if (Date.now() - lastPress > SAME_TAP_MS) press(...args)
    },
  }
}

/**
 * @param {{ label: string, labels: Record<string, string|null>, onPress: (dir: string) => void,
 *   onRelease?: (dir: string) => void, pressed?: string|null, disabled?: boolean, keepFocus?: boolean }} props
 *   labels: nombre de cada brazo; null = repite a otro y no se anuncia.  pressed: brazo hundido desde el teclado.
 *   keepFocus: tocarla no le quita el foco a la pantalla (minijuegos).
 */
export default function DPad({ label, labels, onPress, onRelease, pressed = null, disabled = false, keepFocus = false }) {
  const [held, setHeld] = useState(null)
  const press = usePress(onPress)
  const release = (dir) => {
    if (held !== dir) return
    press.up()
    setHeld(null)
    onRelease?.(dir)
  }
  return (
    <div className="vv-dpad vv-dpad-compact" role="group" aria-label={label}>
      <span className="vv-dpad-base" aria-hidden="true" />
      <div className="vv-dpad-cap">
        <span className="vv-dpad-center" aria-hidden="true" />
        {DIRS.map((dir) => (
          <button
            key={dir}
            type="button"
            data-dir={dir}
            data-pressed={held === dir || pressed === dir || undefined}
            onPointerDown={(e) => press.down(e, dir) && setHeld(dir)}
            onPointerUp={() => release(dir)}
            onPointerLeave={() => release(dir)}
            onPointerCancel={() => release(dir)}
            onClick={() => press.click(dir)}
            onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
            onContextMenu={(e) => e.preventDefault()}
            disabled={disabled}
            aria-label={labels[dir] ?? undefined}
            aria-hidden={labels[dir] ? undefined : true}
            tabIndex={labels[dir] ? undefined : -1}
            className={`vv-dpad-arm select-none ${ARM[dir]}`}
          >
            <IconArrow dir={dir} width="18" height="18" />
          </button>
        ))}
      </div>
    </div>
  )
}
