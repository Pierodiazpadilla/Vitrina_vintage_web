// La consola antes del menú: la portada estática y, al pulsar JUGAR, el encendido de Brick Game (~3 s).
// Ocupa justo el sitio de la barra de Vin, el marcador y la pantalla: el alto de la consola no cambia.
import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { playSound } from './retroAudio.js'

export const COVER_IMAGE = '/images/portadaconsola.webp'
/** Prueba de la pantalla, gusanito e inversión de color. */
export const BOOT_PHASES = [['test', 800], ['worm', 1700], ['invert', 700]]
export const BOOT_MS = BOOT_PHASES.reduce((ms, [, d]) => ms + d, 0)
/** El mismo toque (o tecla) que enciende no puede saltarse la animación. */
export const SKIP_GUARD = 250
const COLS = 10
const ROWS = 12

export const prefersReducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Orden en espiral, del borde al centro: spiral(10, 12)[casilla] = turno. */
export function spiral(cols, rows) {
  const order = Array(cols * rows).fill(-1)
  let [x, y, dx, dy] = [0, 0, 1, 0]
  for (let n = 0; n < order.length; n++) {
    order[y * cols + x] = n
    const [nx, ny] = [x + dx, y + dy]
    if (nx < 0 || nx >= cols || ny < 0 || ny >= rows || order[ny * cols + nx] !== -1) [dx, dy] = [-dy, dx]
    x += dx
    y += dy
  }
  return order
}
const WORM = spiral(COLS, ROWS)

/** El hueco exacto que ocupan VinBar, marcador y pantalla en ArcadeFrame. */
export function CoverPanel({ children, ...props }) {
  return (
    <div className="relative rounded-[8px] rounded-br-[20px] bg-navy p-2.5">
      <div className="mb-1.5 h-9" />
      <div className="mb-2 h-11 lg:h-9" />
      <div className="aspect-square w-full" />
      <div className="vv-arc-cover absolute inset-2.5" {...props}>{children}</div>
    </div>
  )
}

/** Tocarla equivale a JUGAR (que es el botón que se anuncia). */
export function Cover({ onStart }) {
  const { t } = useLocale()
  return (
    <CoverPanel data-testid="arcade-screen" data-status="cover" onClick={onStart}>
      <img src={COVER_IMAGE} alt={t('arcade.coverAlt')} width="1000" height="1230" draggable={false} decoding="async" data-testid="arcade-cover" className="vv-arc-cover-box cursor-pointer select-none" />
    </CoverPanel>
  )
}

/** onDone: al terminar o al saltarla con cualquier toque en la consola o cualquier tecla. */
export function Boot({ rootRef, onDone }) {
  const { t } = useLocale()
  const [phase, setPhase] = useState(0)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    const [name, ms] = BOOT_PHASES[phase]
    playSound(`boot-${name}`)
    const id = setTimeout(() => (phase < BOOT_PHASES.length - 1 ? setPhase(phase + 1) : done.current()), ms)
    return () => clearTimeout(id)
  }, [phase])

  useEffect(() => {
    const since = Date.now()
    const root = rootRef.current
    const skip = () => Date.now() - since > SKIP_GUARD && done.current()
    const onKey = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return
      if (root?.contains(document.activeElement)) e.preventDefault()
      skip()
    }
    root?.addEventListener('pointerdown', skip)
    window.addEventListener('keydown', onKey)
    return () => {
      root?.removeEventListener('pointerdown', skip)
      window.removeEventListener('keydown', onKey)
    }
  }, [rootRef])

  const name = BOOT_PHASES[phase][0]
  return (
    // data-pad: el click del toque que la salta no cae en la tecla del menú que aparece debajo
    <CoverPanel data-testid="arcade-screen" data-status="boot" data-pad>
      <div className="vv-arc-cover-box vv-arc-boot" data-testid="arcade-boot" data-phase={name}>
        <span role="status" className="sr-only">{t('arcade.booting')}</span>
        {name === 'worm' && (
          <div aria-hidden="true" className="absolute inset-0 grid" style={{ gridTemplate: `repeat(${ROWS}, minmax(0, 1fr)) / repeat(${COLS}, minmax(0, 1fr))` }}>
            {WORM.map((n, i) => <span key={i} className="vv-arc-boot-cell" style={{ animationDelay: `${Math.round((n / WORM.length) * 1500)}ms` }} />)}
          </div>
        )}
        {name !== 'worm' && (
          <div aria-hidden="true" className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <p className="vv-arc-boot-digits font-mono text-4xl font-bold leading-none">
              {[0, 1, 2, 3].map((d) => <span key={d}><span>{Array.from({ length: 10 }, (_, n) => <span key={n} className="block">{(n + d * 3) % 10}</span>)}</span></span>)}
            </p>
            <p translate="no" className="notranslate font-display text-2xl leading-tight">VITRINA<br />VINTAGE</p>
          </div>
        )}
      </div>
    </CoverPanel>
  )
}
