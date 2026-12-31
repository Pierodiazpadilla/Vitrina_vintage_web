// La consola antes del menú: la portada, con su escena en movimiento, y, al pulsar JUGAR, el encendido de Brick Game (~3 s).
// Ocupa justo el sitio de la barra de Vin, el marcador y la pantalla: el alto de la consola no cambia.
import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { playSound } from './retroAudio.js'

export const COVER_IMAGE = '/images/portadaconsola.webp'
/**
 * La portada es una sola imagen. Encima van, recortados de ella (scripts/split-console-cover.mjs), el fondo que tapaban
 * Vin y el título, Vin y el título: así se mueven los originales, sin duplicarlos. El piso lo dibuja el CSS.
 */
export const COVER_LAYERS = { back: '/images/portada-fondo.webp', vin: '/images/portada-vin.webp', title: '/images/portada-titulo.webp' }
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

/** Estrellas del cielo libre: [izquierda %, arriba %, turno]. */
const STARS = [[9, 7, 0], [27, 14, 3], [46, 5, 1], [63, 13, 4], [81, 6, 2], [92, 19, 5], [14, 23, 2], [73, 21, 0]]

/** Las capas aparecen juntas y ya cargadas; mientras tanto (o si una falla) se ve la imagen fija de siempre. */
function LiveScene() {
  const [loaded, setLoaded] = useState(0)
  const layer = (name) => <img src={COVER_LAYERS[name]} alt="" width="1000" height="1230" draggable={false} decoding="async" onLoad={() => setLoaded((n) => n + 1)} data-layer={name} className={`vv-arc-layer vv-arc-layer-${name}`} />
  return (
    <div aria-hidden="true" data-testid="arcade-scene" data-ready={loaded >= 3 || undefined} className="vv-arc-scene">
      {layer('back')}
      <span className="vv-arc-sun" />
      {STARS.map(([left, top, turn]) => <span key={left} className="vv-arc-star" style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${turn * -0.55}s` }} />)}
      <span className="vv-arc-floor"><span className="vv-arc-grid" /></span>
      {layer('vin')}
      {layer('title')}
    </div>
  )
}

/** Tocarla equivale a JUGAR (que es el botón que se anuncia). Con movimiento reducido queda la imagen fija. */
export function Cover({ onStart }) {
  const { t } = useLocale()
  return (
    <CoverPanel data-testid="arcade-screen" data-status="cover" onClick={onStart}>
      <div className="vv-arc-cover-box cursor-pointer select-none">
        <img src={COVER_IMAGE} alt={t('arcade.coverAlt')} width="1000" height="1230" draggable={false} decoding="async" data-testid="arcade-cover" className="block h-full w-full select-none" />
        {!prefersReducedMotion() && <LiveScene />}
      </div>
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
