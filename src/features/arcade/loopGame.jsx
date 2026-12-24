// Lo común de los juegos en movimiento continuo (Rompebloques, Autopista, Defensa espacial, Rebote vs Vin).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import { useRise } from './hooks.js'
import { useRecord } from './account.js'
import { cue } from './vin.js'

const STEP_MS = 1000 / 60
/** Tras un tirón del navegador se recuperan como mucho estos pasos: la pelota no salta. */
const MAX_STEPS = 6

/** Pasos fijos de 1/60 s sobre requestAnimationFrame: igual de rápido en pantallas de 60 y de 120 Hz. */
export function useFrames(fn, running) {
  const latest = useRef(fn)
  latest.current = fn
  useEffect(() => {
    if (!running) return undefined
    let id = 0
    let last = null
    let pending = 0
    const loop = (now) => {
      if (last != null) {
        pending = Math.min(pending + (now - last) / STEP_MS, MAX_STEPS)
        const steps = Math.floor(pending + 0.01)
        if (steps > 0) {
          pending = Math.max(0, pending - steps)
          latest.current(steps)
        }
      }
      last = now
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [running])
}

/**
 * Estado, fases, récord y controles mantenidos. `frame` va directo a <ArcadeFrame>.
 * @param {{ id: string, create: (last?: object) => object, step: Function, value: (game: object) => number }} options
 *   create recibe la partida terminada (para seguir de nivel); value: lo que cuenta como récord.
 */
export function useLoopGame({ id, create, step, value }) {
  const [game, setGame] = useState(() => create())
  const [phase, setPhase] = useState('ready') // ready | on | paused
  const { record, isNew, submit, forgetNew } = useRecord(id)
  const held = useRef({ dir: null, action: false })
  const status = phase === 'on' ? game.status : phase
  const final = game.status === 'playing' ? null : value(game)

  useFrames((steps) => {
    const now = { ...held.current }
    setGame((g) => {
      let next = g
      for (let i = 0; i < steps; i++) next = step(next, now)
      return next
    })
  }, status === 'playing')
  useEffect(() => {
    if (final != null) submit(final)
  }, [final, submit])

  const start = () => {
    forgetNew()
    setGame((g) => create(g.status === 'playing' ? undefined : g))
    setPhase('on')
  }
  const togglePause = useCallback(() => setPhase((p) => (p === 'paused' ? 'on' : 'paused')), [])
  return { game, setGame, status, record, frame: { status, held, isRecord: isNew, onStart: start, onPause: togglePause } }
}

/** Vin se sorprende al perder una vida y celebra al subir de nivel. */
export function useLivesAndLevel(lives, level) {
  useRise(level, () => cue('level'))
  useRise(-lives, () => cue('hurt'))
}

/** Arrastrar o tocar el tablero: onX recibe la posición de 0 a 100. */
export function dragHandlers(onX, onTap) {
  const move = (e) => {
    const { left, width } = e.currentTarget.getBoundingClientRect()
    if (width) onX(((e.clientX - left) / width) * 100)
  }
  return {
    onPointerDown: move,
    onPointerMove: (e) => e.buttons > 0 && move(e),
    onPointerUp: onTap,
    onContextMenu: (e) => e.preventDefault(),
  }
}

/** Posición y tamaño en el tablero de 100 × 100. */
export const box = (x, y, w, h) => ({ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` })

export function Lives({ n, max = 3 }) {
  const { t } = useLocale()
  return (
    <Stat
      label={t('arcade.lives')}
      testId="arcade-lives"
      value={(
        <span role="img" aria-label={String(n)} data-lives={n} className="inline-flex h-4 items-center align-top">
          {Array.from({ length: max }, (_, i) => <ArcadeIcon key={i} name="heart" className={`h-4 w-4 ${i < n ? '' : 'opacity-25'}`} />)}
        </span>
      )}
    />
  )
}
