// Marco común de los minijuegos: marcador, pantalla cuadrada, avisos (inicio, pausa, final) y los controles reales
// de la consola. Aquí viven el teclado, la autorrepetición, el hundimiento sincronizado y la pausa automática.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import DPad, { usePress } from '../catalog/DPad.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { Boot, Cover } from './ConsoleCover.jsx'
import Mascot from './Mascot.jsx'
import { PadButton } from './PadButton.jsx'
import { RankingList, RankingOverlay } from './Ranking.jsx'
import { playSound } from './retroAudio.js'
import VinBar from './VinBar.jsx'
import { cue } from './vin.js'

/** { gameId, root: ref, entered: ref, frame, goMenu, goCover, expanded, canExpand, toggleExpanded } */
export const ArcadeShell = createContext({ root: { current: null }, entered: { current: false }, frame() {}, goMenu() {}, goCover() {} })

export const KEY_DIRS = {
  arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right',
}
export const REPEAT_DELAY = 190
export const REPEAT_EVERY = 60
/** Al terminar, un instante sin reiniciar: quien venía pulsando el botón alcanza a ver su resultado. */
export const RESTART_GUARD = 500
/** compactEnd: cuánto se ve el tablero terminado antes de que lo cubra el resumen con el ranking. */
export const END_PEEK_MS = 1600

const NONE = []
const isField = (el) => Boolean(el?.closest?.('input, textarea, select, [contenteditable="true"]'))
const isControl = (el) => Boolean(el?.closest?.('button, a, summary'))
const ended = (status) => status === 'over' || status === 'won'

/** Sonido de cada cambio de estado (null: entrar a un juego ya sonó al elegirlo). */
function statusCue(before, now) {
  if (now === 'playing') return before === 'paused' ? 'resume' : 'start'
  return { paused: 'pause', over: 'over', won: 'win' }[now] ?? null
}

/**
 * status: 'cover' | 'boot' | 'menu' | 'ready' | 'playing' | 'paused' | 'over' | 'won'
 * onAction: botón A (y Espacio / Enter) mientras se juega; fuera de eso empieza, continúa o reintenta.
 * repeat: direcciones que se repiten al mantenerlas (suena solo el primer toque, para no saturar).
 * dirCues: sonido propio de alguna dirección (null = ninguno); las demás usan el toque común de la cruceta.
 * held: ref { dir, action } con lo que está presionado, para los juegos en movimiento continuo.
 * compactEnd: al terminar deja ver el tablero un momento (dónde estaban las minas) antes del ranking.
 * retryLabel: texto del botón al terminar (por defecto, Reintentar).
 */
export default function ArcadeFrame({
  status, title, hint, result, record, isRecord = false, compactEnd = false,
  onDir, onStart, onAction, onPause, actionLabel, repeat = NONE, dirCues, held, retryLabel, hud, announce, children,
}) {
  const { t } = useLocale()
  const shell = useContext(ArcadeShell)
  const [keyDir, setKeyDir] = useState(null)
  const [actionKey, setActionKey] = useState(false)
  const [actionHeld, setActionHeld] = useState(false)
  const hold = useRef({})
  const endedAt = useRef(0)
  const live = useRef({})
  const playing = status === 'playing'
  const off = status === 'cover' || status === 'boot' // la consola aún no muestra el menú
  const [ranking, setRanking] = useState(false)
  const resumeAfter = useRef(false) // el trofeo pausó la partida: al cerrar, sigue
  const [revealed, setRevealed] = useState(false)

  const stopRepeat = useCallback(() => {
    clearTimeout(hold.current.timeout)
    clearInterval(hold.current.interval)
    hold.current = {}
    if (held) held.current.dir = null
  }, [held])
  const holdAction = useCallback((on) => {
    if (held) held.current.action = on
  }, [held])

  const releaseDir = (dir) => hold.current.dir === dir && stopRepeat()
  const pressDir = (dir) => {
    stopRepeat()
    if (status === 'cover') playSound('move') // la cruceta se hunde y suena, sin nada que mover
    if (ranking || !['playing', 'ready', 'menu'].includes(status)) return
    if (!playing) shell.frame()
    const sound = dirCues?.[dir] === undefined ? 'move' : dirCues[dir]
    if (sound) cue(sound)
    onDir?.(dir)
    if (!playing) return
    hold.current = { dir }
    if (held) held.current.dir = dir
    if (!repeat.includes(dir)) return
    hold.current.timeout = setTimeout(() => {
      hold.current.interval = setInterval(() => live.current.onDir?.(dir), REPEAT_EVERY)
    }, REPEAT_DELAY)
  }
  const openRanking = () => {
    cue('tap')
    resumeAfter.current = playing
    if (playing) onPause?.()
    setRanking(true)
  }
  const closeRanking = () => {
    setRanking(false)
    if (resumeAfter.current && status === 'paused') onPause?.()
    else cue('tap')
    resumeAfter.current = false
    shell.root.current?.focus?.({ preventScroll: true })
  }
  const act = () => {
    if (ranking) return closeRanking()
    if (playing) holdAction(true)
    else shell.frame()
    // durante el encendido no hace nada: saltarlo es cosa de Boot, con su guarda
    if (status === 'boot') return
    if (status === 'playing' || status === 'menu' || status === 'cover') onAction?.()
    else if (status === 'paused') onPause?.()
    else if (!ended(status) || Date.now() - endedAt.current > RESTART_GUARD) onStart?.()
  }
  live.current = { status, onDir, onPause, pressDir, releaseDir, act, shell, ranking, openRanking, closeRanking }
  const toggleRanking = useCallback(() => (live.current.ranking ? live.current.closeRanking() : live.current.openRanking()), [])

  useEffect(() => {
    if (ended(status)) endedAt.current = Date.now()
    if (status !== 'playing') {
      stopRepeat()
      holdAction(false)
    }
  }, [status, stopRepeat, holdAction])
  useEffect(() => stopRepeat, [stopRepeat])

  // la partida siguió (tecla P, reiniciar): el ranking no puede quedarse encima
  useEffect(() => {
    if (playing) setRanking(false)
  }, [playing])
  const finished = ended(status)
  useEffect(() => {
    if (!finished || !compactEnd) return undefined
    const id = setTimeout(() => setRevealed(true), END_PEEK_MS)
    return () => {
      clearTimeout(id)
      setRevealed(false)
    }
  }, [finished, compactEnd])

  const before = useRef(status)
  useEffect(() => {
    const name = before.current === status ? null : statusCue(before.current, status)
    before.current = status
    if (name) cue(name)
  }, [status])
  // el récord se sabe un instante después del final: su fanfarria reemplaza a la del final
  const newRecord = ended(status) && isRecord
  useEffect(() => {
    if (newRecord) cue('record')
  }, [newRecord])

  // Al entrar a un juego (o volver al menú) el foco queda en la consola: Espacio y Enter funcionan enseguida.
  // Al cargar la portada, no: nadie ha tocado la consola todavía.
  useEffect(() => {
    if (live.current.shell.entered.current) live.current.shell.root.current?.focus?.({ preventScroll: true })
  }, [])

  useEffect(() => {
    const clear = () => {
      setKeyDir(null)
      setActionKey(false)
      stopRepeat()
      holdAction(false)
    }
    const onKeyDown = (e) => {
      const { status: now, shell: s } = live.current
      if (e.ctrlKey || e.metaKey || e.altKey || isField(e.target)) return
      const active = now === 'playing'
      // Jugando, las teclas son del juego; en pausa, al inicio o al final, solo con el foco en la consola
      if (!active && !s.root.current?.contains(document.activeElement)) return
      const key = e.key.toLowerCase()
      const dir = KEY_DIRS[key]
      if (dir) {
        if (!active) return // sin partida, las flechas siguen siendo el scroll de la página
        e.preventDefault()
        if (e.repeat) return
        setKeyDir(dir)
        live.current.pressDir(dir)
      } else if (key === ' ' || key === 'enter') {
        if (isControl(e.target)) return // un botón enfocado con Tab responde como cualquier botón
        if (now === 'menu' && key === ' ') return // en el menú, Espacio sigue siendo el scroll de la página
        e.preventDefault()
        if (e.repeat) return
        setActionKey(true)
        live.current.act()
      } else if (key === 'p' && (active || now === 'paused')) {
        if (!e.repeat) live.current.onPause?.()
      } else if (key === 'escape') {
        if (live.current.ranking) live.current.closeRanking()
        else if (!['menu', 'cover', 'boot'].includes(now)) s.goMenu()
        else if (s.expanded) s.toggleExpanded()
      }
    }
    const onKeyUp = (e) => {
      const dir = KEY_DIRS[e.key.toLowerCase()]
      if (dir) {
        setKeyDir((d) => (d === dir ? null : d))
        live.current.releaseDir(dir)
      } else if (e.key === ' ' || e.key === 'Enter') {
        setActionKey(false)
        holdAction(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', clear)
    }
  }, [stopRepeat, holdAction])

  // En celular los botones flotantes taparían los controles: se esconden solo con una partida (o su pausa o final) a la vista
  const inGame = playing || status === 'paused' || finished
  useEffect(() => {
    const el = shell.root.current
    if (!inGame || !el || typeof IntersectionObserver !== 'function') return undefined
    const html = document.documentElement
    const io = new IntersectionObserver((entries) => html.toggleAttribute('data-arcade', entries.at(-1).intersectionRatio >= 0.5), { threshold: 0.5 })
    io.observe(el)
    return () => {
      io.disconnect()
      html.removeAttribute('data-arcade')
    }
  }, [inGame, shell.root])

  // Pausa sola al cambiar de pestaña, al sacar la consola de la vista o al enfocar otra cosa (buscador, carrito…)
  useEffect(() => {
    if (!playing || !onPause) return undefined
    const pause = () => live.current.status === 'playing' && live.current.onPause?.()
    const onVisibility = () => document.hidden && pause()
    const el = shell.root.current
    const onFocus = (e) => el && !el.contains(e.target) && pause()
    document.addEventListener('visibilitychange', onVisibility)
    document.addEventListener('focusin', onFocus)
    window.addEventListener('blur', pause)
    const io = el && typeof IntersectionObserver === 'function'
      ? new IntersectionObserver((entries) => !entries.at(-1).isIntersecting && pause())
      : null
    io?.observe(el)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      document.removeEventListener('focusin', onFocus)
      window.removeEventListener('blur', pause)
      io?.disconnect()
    }
  }, [playing, onPause, shell.root])

  const press = usePress(act)
  const releaseAction = () => {
    if (!actionHeld) return
    press.up()
    setActionHeld(false)
    holdAction(false)
  }
  const label = { ready: t('arcade.start'), paused: t('arcade.resume'), over: retryLabel ?? t('arcade.retry'), won: retryLabel ?? t('arcade.retry') }[status] ?? actionLabel
  const actionText = ranking ? t(resumeAfter.current ? 'arcade.resume' : 'arcade.back') : label
  // Botón B: Pausa; en los juegos donde A ya pausa, el ranking. En pausa reinicia y al terminar vuelve al menú.
  const second = ranking || status === 'menu' || status === 'ready' || (playing && onAction === onPause)
    ? { text: t('arcade.rank.title'), run: toggleRanking }
    : playing
      ? { text: t('arcade.pause'), run: onPause }
      : status === 'paused'
        ? { text: t('arcade.restartShort'), run: onStart }
        : { text: t('arcade.menuShort'), run: shell.goMenu }
  const secondPress = usePress(() => second.run?.())
  const endTitle = t(status === 'won' ? 'arcade.won' : 'arcade.over')

  const expandButton = shell.canExpand && <PadButton icon={shell.expanded ? 'shrink' : 'expand'} label={t(shell.expanded ? 'arcade.shrink' : 'arcade.expand')} onClick={shell.toggleExpanded} />
  const actionProps = {
    type: 'button',
    'data-testid': 'arcade-action',
    'data-pressed': actionHeld || actionKey || undefined,
    onPointerDown: (e) => press.down(e) && setActionHeld(true),
    onPointerUp: releaseAction,
    onPointerLeave: releaseAction,
    onPointerCancel: releaseAction,
    onClick: () => press.click(),
    onMouseDown: (e) => e.preventDefault(),
    onContextMenu: (e) => e.preventDefault(),
  }

  return (
    <>
      {status === 'cover' && <Cover onStart={act} />}
      {status === 'boot' && <Boot rootRef={shell.root} onDone={onAction} />}
      {!off && (
      <div className="rounded-[8px] rounded-br-[20px] bg-navy p-2.5">
        <VinBar showName={status !== 'menu'} onRanking={toggleRanking} rankingOpen={ranking} rankingShown={finished} />
        <div className="vv-arc-hud mb-2 h-11 text-card lg:h-9">
          <div className="flex h-full items-center justify-between gap-1.5">{hud}</div>
        </div>
        <div className="vv-arc-screen relative mx-auto aspect-square w-full overflow-hidden rounded-[3px]" data-testid="arcade-screen" data-status={status}>
          {children}
          {status === 'ready' && (
            <Notice onClick={act} mascot={<Mascot className="vv-arc-hop h-[34%]" />} title={title} lines={[hint, record && t('arcade.record', { value: record })]} cta={t('arcade.pressStart')} />
          )}
          {status === 'paused' && (
            <Notice onClick={act} mascot={<Mascot className="h-[34%]" />} title={t('arcade.paused')} lines={[result]} cta={t('arcade.pressResume')} />
          )}
          {finished && (
            <EndScreen peeking={compactEnd && !revealed} gameId={shell.gameId} onClick={act} happy={status === 'won' || isRecord} title={endTitle} result={result} record={record} isRecord={isRecord} />
          )}
          {ranking && !finished && <RankingOverlay gameId={shell.gameId} onClose={closeRanking} />}
        </div>
        <p className="sr-only" aria-live="polite">{playing ? announce : ended(status) ? `${endTitle} ${result ?? ''} ${isRecord ? t('arcade.newRecord') : ''}` : ''}</p>
      </div>
      )}

      <div className="mt-3 flex items-center gap-3.5 lg:min-h-[90px]" data-pad>
        <DPad
          label={t('arcade.pad')}
          labels={{ up: t('arcade.up'), down: t('arcade.down'), left: t('arcade.left'), right: t('arcade.right') }}
          onPress={pressDir}
          onRelease={releaseDir}
          pressed={keyDir}
          keepFocus
        />
        {off ? (
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 self-stretch pb-2">
            <div className="flex justify-end">{expandButton}</div>
            <button {...actionProps} className="vv-btn vv-btn-navy vv-key3d min-h-[48px] w-full select-none whitespace-nowrap px-1.5 py-2.5 text-sm uppercase leading-none tracking-wide lg:min-h-[40px] lg:py-2 lg:text-xs xl:text-sm">
              {t('arcade.choose')}
            </button>
          </div>
        ) : (
          // Celular: casita y Ampliar arriba, B y A debajo. Escritorio (controles más bajos): a su izquierda.
          <div className="flex min-w-0 flex-1 flex-col items-end justify-between self-stretch lg:flex-row lg:items-center">
            <div className="flex gap-1.5 lg:flex-col">
              <PadButton icon="home" label={t(status === 'menu' ? 'arcade.cover' : 'arcade.menu')} onClick={status === 'menu' ? shell.goCover : shell.goMenu} />
              {expandButton}
            </div>
            <div className="flex items-end gap-2 lg:gap-3">
              <button
                type="button"
                data-testid="arcade-second"
                onPointerDown={(e) => secondPress.down(e)}
                onClick={() => secondPress.click()}
                onMouseDown={(e) => e.preventDefault()}
                onContextMenu={(e) => e.preventDefault()}
                className="vv-arc-round vv-arc-round-b"
              >
                <span aria-hidden="true" className="vv-arc-round-key">B</span>
                <span className="vv-arc-round-label">{second.text}</span>
              </button>
              <button {...actionProps} className="vv-arc-round vv-arc-round-a">
                <span aria-hidden="true" className="vv-arc-round-key">A</span>
                <span className="vv-arc-round-label">{actionText}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

/** Aviso sobre la pantalla. Tocarlo equivale al botón inferior (que es el que se anuncia). */
function Notice({ mascot, title, lines, cta, onClick }) {
  const text = lines.filter(Boolean)
  return (
    <div onClick={onClick} data-testid="arcade-notice" className="vv-arc-notice absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-1.5 p-3 text-center">
      {mascot}
      <p className="font-title text-xl font-bold leading-tight">{title}</p>
      {text.map((line) => <p key={line} className="font-mono text-xs leading-snug">{line}</p>)}
      {cta && <p className="vv-sticker vv-sticker-cyan mt-1 text-xs">{cta}</p>}
    </div>
  )
}

/** Final de la partida: puntaje y récord arriba; debajo, el ranking del juego. Tocar el resumen equivale a Reintentar. */
function EndScreen({ peeking, gameId, onClick, happy, title, result, record, isRecord }) {
  const { t } = useLocale()
  return (
    <div className={`vv-arc-notice absolute inset-x-0 bottom-0 flex flex-col gap-1 px-2 py-1.5 ${peeking ? 'vv-pop' : 'vv-arc-end top-0'}`} data-testid="arcade-end" data-peeking={peeking || undefined}>
      <div onClick={onClick} data-testid="arcade-notice" className="flex shrink-0 cursor-pointer items-center gap-2">
        <Mascot mood={happy ? 'happy' : 'sad'} className="h-11 w-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-title text-base font-bold leading-tight">
            {title}
            {isRecord && <span className="vv-sticker vv-sticker-warm uppercase" data-testid="arcade-new-record">{t('arcade.newRecord')}</span>}
          </p>
          <p className="font-mono text-[11px] leading-snug">{result}</p>
          {record && <p className="font-mono text-[11px] font-bold leading-snug">{t('arcade.record', { value: record })}</p>}
        </div>
      </div>
      {!peeking && <RankingList gameId={gameId} className="min-h-0 flex-1" />}
    </div>
  )
}

/** Dato del marcador. */
export function Stat({ label, value, testId }) {
  return (
    <p className="font-mono leading-none">
      <span className="block text-[10px] uppercase opacity-80">{label}</span>
      <span className="whitespace-nowrap text-base font-bold" data-testid={testId}>{value}</span>
    </p>
  )
}
