// Minijuegos de la consola. Este módulo (y todo lo que importa) va en su propio archivo, aparte del de la tienda.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useCustomer } from '../../lib/customer.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { getPlayerName } from '../../shared/customers.js'
import ArcadeFrame, { ArcadeShell } from './ArcadeFrame.jsx'
import ArcadeIcon, { GAME_ICONS } from './ArcadeIcons.jsx'
import NamedLine from './NamedLine.jsx'
import { PadButton, SAME_TAP_MS } from './PadButton.jsx'
import BoomGame from './BoomGame.jsx'
import BlocksGame from './BlocksGame.jsx'
import BricksGame from './BricksGame.jsx'
import { prefersReducedMotion } from './ConsoleCover.jsx'
import CrossGame from './CrossGame.jsx'
import DefenseGame from './DefenseGame.jsx'
import DuelGame from './DuelGame.jsx'
import EchoGame from './EchoGame.jsx'
import FillGame from './FillGame.jsx'
import JumpGame from './JumpGame.jsx'
import MazeGame from './MazeGame.jsx'
import MemoryGame from './MemoryGame.jsx'
import MinesGame from './MinesGame.jsx'
import RoadGame from './RoadGame.jsx'
import SnakeGame from './SnakeGame.jsx'
import SoccerGame from './SoccerGame.jsx'
import TanksGame from './TanksGame.jsx'
import { moveMenu } from './hooks.js'
import { enterAccount } from './account.js'
import { readRecord, subscribeRecords } from './records.js'
import { useScoreText } from './Ranking.jsx'
import { keepAudioAwake, playSound } from './retroAudio.js'
import { cue, resetVin } from './vin.js'
import './arcade.css'

export const GAMES = [
  { id: 'snake', Game: SnakeGame },
  { id: 'mines', Game: MinesGame },
  { id: 'blocks', Game: BlocksGame },
  { id: 'memory', Game: MemoryGame },
  { id: 'bricks', Game: BricksGame },
  { id: 'road', Game: RoadGame },
  { id: 'defense', Game: DefenseGame },
  { id: 'duel', Game: DuelGame },
  { id: 'tanks', Game: TanksGame },
  { id: 'cross', Game: CrossGame },
  { id: 'jump', Game: JumpGame },
  { id: 'fill', Game: FillGame },
  { id: 'maze', Game: MazeGame },
  { id: 'boom', Game: BoomGame },
  { id: 'echo', Game: EchoGame },
  { id: 'soccer', Game: SoccerGame },
]
/** 16 juegos: 4 filas completas de 4. */
export const MENU_COLS = 4
/** Palabras más anchas que una tecla: guion invisible para que, si no caben, se partan por donde toca. */
const SPLIT = [['Rompebloques', 'Rompe\u00ADbloques'], ['Buscaminas', 'Busca\u00ADminas'], ['Minesweeper', 'Mine\u00ADsweeper']]
const cardLabel = (name) => SPLIT.reduce((text, [word, parts]) => text.replace(word, parts), name)

function Menu({ selected, onSelect, onPlay }) {
  const { t } = useLocale()
  const { id: current } = GAMES[selected]
  const scoreText = useScoreText()
  const record = useSyncExternalStore(subscribeRecords, () => readRecord(current))
  // mismo nombre que el saludo de Vin y el botón de cuenta (sin caer al correo)
  const { user, profile } = useCustomer()
  const name = getPlayerName({ user, profile })
  const titleClass = 'justify-center font-display text-lg leading-none lg:text-base'
  return (
    <ArcadeFrame
      status="menu"
      onDir={(dir) => onSelect(moveMenu(selected, dir, GAMES.length, MENU_COLS))}
      onAction={() => onPlay(selected)}
      actionLabel={t('arcade.choose')}
      hud={(
        <div className="min-w-0 flex-1 text-center">
          {name
            ? <NamedLine as="h2" textKey="arcade.funName" name={name} upper className={titleClass} testId="arcade-menu-title" nameTestId="arcade-menu-name" />
            : <h2 className={titleClass.replace('justify-center ', '')} data-testid="arcade-menu-title">{t('arcade.fun')}</h2>}
          <p className="mt-1 truncate font-body text-xs leading-none" data-testid="arcade-menu-line">{record ? `${t(`arcade.${current}`)} · ${t('arcade.record', { value: scoreText(current, record) })}` : t('arcade.pick')}</p>
        </div>
      )}
    >
      <ul className="vv-arc-menu absolute inset-0 grid gap-1 p-1" style={{ gridTemplateColumns: `repeat(${MENU_COLS}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.ceil(GAMES.length / MENU_COLS)}, minmax(0, 1fr))` }}>
        {GAMES.map(({ id }, i) => (
          <li key={id} className="min-h-0 min-w-0">
            <button
              type="button"
              onClick={() => onPlay(i)}
              onFocus={() => onSelect(i)}
              onPointerEnter={() => onSelect(i)}
              aria-label={t(`arcade.${id}`)}
              data-selected={selected === i || undefined}
              data-testid={`arcade-game-${id}`}
              className="vv-arc-card flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-brand px-0.5 font-title text-[11px] font-bold leading-[1.05] xl:text-xs 2xl:gap-1"
            >
              <ArcadeIcon name={GAME_ICONS[id]} className="h-7 w-7 shrink-0 2xl:h-8 2xl:w-8" />
              <span className="vv-arc-card-label min-w-0 max-w-full text-center">{cardLabel(t(`arcade.${id}`))}</span>
            </button>
          </li>
        ))}
      </ul>
    </ArcadeFrame>
  )
}

/**
 * Vive en un <dialog> que normalmente está abierto dentro de la consola. Ampliar lo pasa a modal (showModal) sin
 * moverlo del DOM: la partida sigue donde estaba y el navegador se encarga del foco y del fondo.
 */
export default function Arcade({ products = [] }) {
  const { t } = useLocale()
  const root = useRef(null)
  const entered = useRef(false) // alguien ya usó la consola
  const pressedAt = useRef(-Infinity)
  const [stage, setStage] = useState('cover') // cover | boot | menu
  const [game, setGame] = useState(null)
  const [selected, setSelected] = useState(0)
  const [expanded, setExpanded] = useState(false)

  // antes de pintar: al cambiar de cuenta no asoma ni un instante el récord de la anterior
  const userId = useCustomer().user?.id ?? null
  useLayoutEffect(() => enterAccount(userId), [userId])

  const gameId = (game ?? GAMES[selected]).id
  const shell = useMemo(() => {
    /** Tablero y cruceta juntos a la vista, bajo el header. Solo cuando alguien usa la consola, nunca al cargar. */
    const frame = () => {
      const console3d = root.current?.closest('section')
      if (!console3d?.scrollIntoView || root.current.matches('[data-expanded]')) return
      const { top, bottom } = console3d.getBoundingClientRect()
      const margin = parseFloat(getComputedStyle(console3d).scrollMarginTop) || 0
      if (top < margin || bottom > window.innerHeight) console3d.scrollIntoView({ block: 'start' })
    }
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
      // ya fija al centro: showModal enfoca el primer botón y, si no, la página se iría hasta él
      el.setAttribute('data-expanded', '')
      el.showModal()
      el.focus({ preventScroll: true })
      setExpanded(true)
    }
    return {
      gameId,
      root,
      entered,
      frame,
      // desmontar el juego detiene sus ciclos, su pausa y la autorrepetición
      goMenu: () => {
        cue('back')
        setGame(null)
      },
      goCover: () => {
        cue('back')
        setStage('cover')
      },
      expanded,
      canExpand: typeof HTMLDialogElement === 'function' && typeof HTMLDialogElement.prototype.showModal === 'function',
      collapse,
      toggleExpanded: () => {
        entered.current = true
        // en la portada la consola sigue apagada: Vin saluda recién al encenderla
        if (stage === 'menu') cue('tap')
        else playSound('tap')
        if (expanded) collapse()
        else expand()
      },
    }
  }, [expanded, gameId, stage])

  useEffect(() => {
    const sleep = keepAudioAwake(root.current)
    return () => {
      sleep()
      resetVin()
    }
  }, [])

  useEffect(() => {
    if (game) shell.frame()
  }, [game, shell])

  // Ampliado: el fondo no se desplaza
  useEffect(() => {
    if (!expanded) return undefined
    const html = document.documentElement
    const before = html.style.overflow
    html.style.overflow = 'hidden'
    return () => { html.style.overflow = before }
  }, [expanded])

  // Los controles actúan en pointerdown: el click de ese mismo toque puede caer en lo que apareció debajo del dedo
  const onPointerDownCapture = (e) => {
    pressedAt.current = e.target.closest?.('[data-pad]') ? Date.now() : -Infinity
  }
  const onClickCapture = (e) => {
    if (!e.detail || Date.now() - pressedAt.current > SAME_TAP_MS) return // detail 0: teclado o lector de pantalla
    e.stopPropagation()
    e.preventDefault()
  }

  const openMenu = useCallback(() => {
    cue('boot')
    setStage('menu')
  }, [])
  const turnOn = () => {
    entered.current = true
    root.current?.focus?.({ preventScroll: true })
    if (prefersReducedMotion()) openMenu()
    else setStage('boot')
  }
  const play = (i) => {
    entered.current = true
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
        data-in-game={game ? '' : undefined}
        className="vv-arcade text-navy"
        onPointerDownCapture={onPointerDownCapture}
        onClickCapture={onClickCapture}
        onCancel={(e) => e.preventDefault()} // Esc lo maneja el teclado del juego
        onClose={() => !root.current?.open && shell.collapse()}
      >
        {expanded && (
          <div className="mb-2.5 flex items-center justify-between gap-2" data-pad>
            <h2 className="rounded-[3px] bg-navy px-2 py-1.5 font-display text-sm leading-none text-card">{t('arcade.title')}</h2>
            <PadButton icon="shrink" label={t('arcade.close')} onClick={shell.toggleExpanded} />
          </div>
        )}
        {stage !== 'menu' && <ArcadeFrame key="cover" status={stage} onAction={stage === 'cover' ? turnOn : openMenu} />}
        {stage === 'menu' && (game ? <game.Game products={products} /> : <Menu selected={selected} onSelect={setSelected} onPlay={play} />)}
      </dialog>
    </ArcadeShell.Provider>
  )
}
