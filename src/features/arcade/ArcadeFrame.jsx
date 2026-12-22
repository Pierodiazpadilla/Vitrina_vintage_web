// Marco común de los minijuegos: marcador, pantalla cuadrada, avisos (inicio, pausa, final) y los controles reales
// de la consola. Aquí viven el teclado, la autorrepetición, el hundimiento sincronizado y la pausa automática.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import DPad, { usePress } from '../catalog/DPad.jsx'
import { useLocale } from '../../lib/locale.jsx'
import Mascot from './Mascot.jsx'
import { PadButton } from './PadButton.jsx'
import VinBar from './VinBar.jsx'
import { cue } from './vin.js'

/** { root: ref, entered: ref, frame, goMenu, expanded, canExpand, toggleExpanded } */
export const ArcadeShell = createContext({ root: { current: null }, entered: { current: false }, frame() {}, goMenu() {} })

export const KEY_DIRS = {
  arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right',
}
export const REPEAT_DELAY = 190
export const REPEAT_EVERY = 60
/** Al terminar, un instante sin reiniciar: quien venía pulsando el botón alcanza a ver su resultado. */
export const RESTART_GUARD = 500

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
 * status: 'menu' | 'ready' | 'playing' | 'paused' | 'over' | 'won'
 * onAction: botón inferior (y Espacio / Enter) mientras se juega; fuera de eso empieza, continúa o reintenta.
 * repeat: direcciones que se repiten al mantenerlas (suena solo el primer toque, para no saturar).
 * dirCues: sonido propio de alguna dirección (null = ninguno); las demás usan el toque común de la cruceta.
 * held: ref { dir, action } con lo que está presionado, para los juegos en movimiento continuo.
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
    if (!['playing', 'ready', 'menu'].includes(status)) return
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
  const act = () => {
    if (playing) holdAction(true)
    else shell.frame()
    if (status === 'playing' || status === 'menu') onAction?.()
    else if (status === 'paused') onPause?.()
    else if (!ended(status) || Date.now() - endedAt.current > RESTART_GUARD) onStart?.()
  }
  live.current = { status, onDir, onPause, pressDir, releaseDir, act, shell }

  useEffect(() => {
    if (ended(status)) endedAt.current = Date.now()
    if (status !== 'playing') {
      stopRepeat()
      holdAction(false)
    }
  }, [status, stopRepeat, holdAction])
  useEffect(() => stopRepeat, [stopRepeat])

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
        if (now !== 'menu') s.goMenu()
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

  // En celular los botones flotantes taparían los controles: se esconden solo con una partida (o su pausa) a la vista
  const inGame = playing || status === 'paused'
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
  const endTitle = t(status === 'won' ? 'arcade.won' : 'arcade.over')

  return (
    <>
      <div className="rounded-[8px] rounded-br-[20px] bg-navy p-2.5">
        <VinBar showName={status !== 'menu'} />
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
          {ended(status) && (
            <Notice
              compact={compactEnd}
              onClick={act}
              mascot={<Mascot mood={status === 'won' || isRecord ? 'happy' : 'sad'} className={compactEnd ? 'h-11' : 'h-[34%]'} />}
              title={endTitle}
              lines={[result, isRecord ? t('arcade.newRecord') : record && t('arcade.record', { value: record })]}
            />
          )}
        </div>
        <p className="sr-only" aria-live="polite">{playing ? announce : ended(status) ? `${endTitle} ${result ?? ''}` : ''}</p>
      </div>

      <div className="mt-3 flex items-center gap-3.5" data-pad>
        <DPad
          label={t('arcade.pad')}
          labels={{ up: t('arcade.up'), down: t('arcade.down'), left: t('arcade.left'), right: t('arcade.right') }}
          onPress={pressDir}
          onRelease={releaseDir}
          pressed={keyDir}
          keepFocus
        />
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 self-stretch pb-2">
          <div className="flex justify-end gap-1.5">
            {status !== 'menu' && (
              <>
                <PadButton icon={status === 'paused' ? 'play' : 'pause'} label={t(status === 'paused' ? 'arcade.resume' : 'arcade.pause')} onClick={onPause} disabled={!playing && status !== 'paused'} />
                <PadButton icon="home" label={t('arcade.menu')} onClick={shell.goMenu} />
              </>
            )}
            {shell.canExpand && <PadButton icon={shell.expanded ? 'shrink' : 'expand'} label={t(shell.expanded ? 'arcade.shrink' : 'arcade.expand')} onClick={shell.toggleExpanded} />}
          </div>
          <button
            type="button"
            data-testid="arcade-action"
            data-pressed={actionHeld || actionKey || undefined}
            onPointerDown={(e) => press.down(e) && setActionHeld(true)}
            onPointerUp={releaseAction}
            onPointerLeave={releaseAction}
            onPointerCancel={releaseAction}
            onClick={() => press.click()}
            onMouseDown={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
            className="vv-btn vv-btn-navy vv-key3d min-h-[48px] w-full select-none whitespace-nowrap px-1.5 py-2.5 text-sm uppercase leading-none tracking-wide lg:min-h-[40px] lg:py-2 lg:text-xs xl:text-sm"
          >
            {label}
          </button>
        </div>
      </div>
    </>
  )
}

/** Aviso sobre la pantalla. Tocarlo equivale al botón inferior (que es el que se anuncia). */
function Notice({ mascot, title, lines, cta, compact = false, onClick }) {
  const text = lines.filter(Boolean)
  if (compact) {
    return (
      <div onClick={onClick} data-testid="arcade-notice" className="vv-arc-notice vv-pop absolute inset-x-0 bottom-0 flex cursor-pointer items-center gap-2 px-2 py-1">
        {mascot}
        <div className="min-w-0">
          <p className="font-title text-base font-bold leading-tight">{title}</p>
          <p className="font-mono text-[11px] leading-tight">{text.join(' · ')}</p>
        </div>
      </div>
    )
  }
  return (
    <div onClick={onClick} data-testid="arcade-notice" className="vv-arc-notice absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-1.5 p-3 text-center">
      {mascot}
      <p className="font-title text-xl font-bold leading-tight">{title}</p>
      {text.map((line) => <p key={line} className="font-mono text-xs leading-snug">{line}</p>)}
      {cta && <p className="vv-sticker vv-sticker-cyan mt-1 text-xs">{cta}</p>}
    </div>
  )
}

/** Dato del marcador. */
export function Stat({ label, value, testId }) {
  return (
    <p className="font-mono leading-none">
      <span className="block text-[10px] uppercase opacity-80">{label}</span>
      <span className="text-base font-bold" data-testid={testId}>{value}</span>
    </p>
  )
}
