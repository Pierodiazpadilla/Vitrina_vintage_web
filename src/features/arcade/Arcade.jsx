// Minijuegos de la consola. Este módulo (y todo lo que importa) va en su propio archivo: solo se descarga con JUGAR.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { ArcadeShell } from './ArcadeFrame.jsx'
import ArcadeIcon, { GAME_ICONS } from './ArcadeIcons.jsx'
import { PadButton } from './PadButton.jsx'
import BlocksGame from './BlocksGame.jsx'
import MemoryGame from './MemoryGame.jsx'
import MinesGame from './MinesGame.jsx'
import SnakeGame from './SnakeGame.jsx'
import { moveCursor } from './hooks.js'
import { readRecord } from './records.js'
import { keepAudioAwake } from './retroAudio.js'
import { cue, resetVin } from './vin.js'
import './arcade.css'

export const GAMES = [
  { id: 'snake', Game: SnakeGame, unit: 'arcade.points' },
  { id: 'mines', Game: MinesGame, unit: 'arcade.seconds' },
  { id: 'blocks', Game: BlocksGame, unit: 'arcade.points' },
  { id: 'memory', Game: MemoryGame, unit: 'arcade.moves' },
]

function Menu({ selected, onSelect, onPlay }) {
  const { t } = useLocale()
  return (
    <ArcadeFrame
      status="menu"
      onDir={(dir) => onSelect(moveCursor(selected, dir, 2))}
      onAction={() => onPlay(selected)}
      actionLabel={t('arcade.choose')}
      hud={(
        <p className="min-w-0 flex-1 text-center font-title text-base font-bold leading-tight">{t('arcade.pick')}</p>
      )}
    >
      <ul className="vv-arc-menu absolute inset-0 grid grid-cols-2 grid-rows-2 gap-2 p-2">
        {GAMES.map(({ id, unit }, i) => {
          const record = readRecord(id)
          return (
            <li key={id} className="min-h-0 min-w-0">
              <button
                type="button"
                onClick={() => onPlay(i)}
                onFocus={() => onSelect(i)}
                data-selected={selected === i || undefined}
                data-testid={`arcade-game-${id}`}
                className="vv-arc-card flex h-full w-full flex-col items-center justify-center gap-1 rounded-brand p-1"
              >
                <ArcadeIcon name={GAME_ICONS[id]} className="h-[38%] min-h-0" />
                <span className="font-title text-sm font-bold leading-tight">{t(`arcade.${id}`)}</span>
                <span className="font-mono text-[10px] leading-none">{record ? t(unit, { n: record }) : t('arcade.noRecord')}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </ArcadeFrame>
  )
}

/**
 * Vive en un <dialog> que normalmente está abierto dentro de la consola. Ampliar lo pasa a modal (showModal) sin
 * moverlo del DOM: la partida sigue donde estaba y el navegador se encarga del foco y del fondo.
 */
export default function Arcade({ products = [], onExit }) {
  const { t } = useLocale()
  const root = useRef(null)
  const [game, setGame] = useState(null)
  const [selected, setSelected] = useState(0)
  const [expanded, setExpanded] = useState(false)

  const shell = useMemo(() => {
    const collapse = () => {
      const el = root.current
      if (!el) return
      el.close()
      el.setAttribute('open', '') // sin show(): no mueve la página
      el.focus({ preventScroll: true })
      setExpanded(false)
    }
    const expand = () => {
      const el = root.current
      el.close()
      el.showModal()
      el.focus({ preventScroll: true })
      setExpanded(true)
    }
    return {
      root,
      goMenu: () => {
        cue('back')
        setGame(null)
      },
      goProducts: () => {
        if (expanded) collapse()
        onExit()
      },
      expanded,
      canExpand: typeof HTMLDialogElement === 'function' && typeof HTMLDialogElement.prototype.showModal === 'function',
      collapse,
      toggleExpanded: expanded ? collapse : expand,
    }
  }, [expanded, onExit])

  // La consola se enciende: tonada de arranque y saludo de Vin
  useEffect(() => {
    const sleep = keepAudioAwake()
    cue('boot')
    return () => {
      sleep()
      resetVin()
    }
  }, [])

  // Al abrir JUGAR y al empezar cada juego: tablero y cruceta juntos a la vista, bajo el header
  useEffect(() => {
    const console3d = root.current?.closest('section')
    if (!console3d?.scrollIntoView || root.current.matches('[data-expanded]')) return
    const { top, bottom } = console3d.getBoundingClientRect()
    const margin = parseFloat(getComputedStyle(console3d).scrollMarginTop) || 0
    if (top < margin || bottom > window.innerHeight) console3d.scrollIntoView({ block: 'start' })
  }, [game])

  // En celular los botones flotantes taparían el botón de acción: se esconden solo mientras la consola está a la vista
  useEffect(() => {
    if (typeof IntersectionObserver !== 'function') return undefined
    const html = document.documentElement
    const io = new IntersectionObserver((entries) => html.toggleAttribute('data-arcade', entries.at(-1).intersectionRatio >= 0.5), { threshold: 0.5 })
    io.observe(root.current)
    return () => {
      io.disconnect()
      html.removeAttribute('data-arcade')
    }
  }, [])

  // Ampliado: el fondo no se desplaza
  useEffect(() => {
    if (!expanded) return undefined
    const html = document.documentElement
    const before = html.style.overflow
    html.style.overflow = 'hidden'
    return () => { html.style.overflow = before }
  }, [expanded])

  const play = (i) => {
    cue('select')
    setSelected(i)
    setGame(GAMES[i])
  }
  return (
    <ArcadeShell.Provider value={shell}>
      <dialog
        ref={root}
        open
        tabIndex={-1}
        role={expanded ? 'dialog' : 'group'}
        aria-label={t('arcade.title')}
        data-testid="arcade"
        data-expanded={expanded || undefined}
        className="vv-arcade text-navy"
        onCancel={(e) => e.preventDefault()} // Esc lo maneja el teclado del juego
        onClose={() => !root.current?.open && shell.collapse()}
      >
        {expanded && (
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="rounded-[3px] bg-navy px-2 py-1.5 font-display text-sm leading-none text-card">{t('arcade.title')}</h2>
            <PadButton icon="shrink" label={t('arcade.close')} onClick={shell.collapse} />
          </div>
        )}
        {game ? <game.Game products={products} /> : <Menu selected={selected} onSelect={setSelected} onPlay={play} />}
      </dialog>
    </ArcadeShell.Provider>
  )
}
