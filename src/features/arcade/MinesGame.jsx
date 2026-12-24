import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import Mascot from './Mascot.jsx'
import { ALL_DIRS, moveCursor, useRise, useSeconds } from './hooks.js'
import { SIZE, flagsLeft, newMines, open, toggleFlag } from './logic/mines.js'
import { useRecord } from './account.js'
import { cue } from './vin.js'

export default function MinesGame() {
  const { t } = useLocale()
  const [game, setGame] = useState(() => newMines())
  const [phase, setPhase] = useState('ready')
  const [flagging, setFlagging] = useState(false)
  const [cursor, setCursor] = useState({ i: 27, shown: false })
  const { record, isNew, submit, forgetNew } = useRecord('mines')
  const status = phase === 'on' ? game.status : phase
  const [seconds, resetSeconds] = useSeconds(status === 'playing' && game.placed)

  useEffect(() => {
    if (game.status === 'won') submit(Math.max(1, seconds))
    // el reloj ya está detenido al ganar
  }, [game.status, submit]) // eslint-disable-line react-hooks/exhaustive-deps

  // al perder se destapan las minas: eso no es una casilla segura
  useRise(game.cells.filter((c) => c.open && !c.mine).length, () => cue('safe'))

  const start = () => {
    forgetNew()
    setGame(newMines())
    resetSeconds()
    setPhase('on')
  }
  const togglePause = useCallback(() => setPhase((p) => (p === 'paused' ? 'on' : 'paused')), [])
  const play = (i, flag = flagging) => {
    if (status !== 'playing') return
    cue(flag ? 'flag' : 'tap')
    setGame((g) => (flag ? toggleFlag(g, i) : open(g, i)))
  }

  const describe = (cell, i) => {
    let state = t(cell.flag ? 'arcade.mines.flagged' : 'arcade.mines.closed')
    if (cell.open) state = cell.mine ? t('arcade.mines.mine') : t('arcade.mines.around', { n: cell.adj })
    return t('arcade.cell', { row: Math.floor(i / SIZE) + 1, col: (i % SIZE) + 1, state })
  }

  return (
    <ArcadeFrame
      status={status}
      title={t('arcade.mines')}
      hint={t('arcade.mines.hint')}
      result={t('arcade.seconds', { n: seconds })}
      record={record && t('arcade.seconds', { n: record })}
      isRecord={game.status === 'won' && isNew}
      compactEnd
      onDir={(dir) => status === 'playing' && setCursor((c) => ({ i: moveCursor(c.i, dir, SIZE), shown: true }))}
      onStart={start}
      onAction={() => play(cursor.i)}
      onPause={togglePause}
      repeat={ALL_DIRS}
      actionLabel={t(flagging ? 'arcade.mines.flag' : 'arcade.mines.open')}
      announce={cursor.shown ? describe(game.cells[cursor.i], cursor.i) : ''}
      hud={(
        <>
          <Stat label={t('arcade.mines.left')} value={flagsLeft(game)} testId="mines-left" />
          <button type="button" onClick={() => { cue('start'); start() }} onMouseDown={(e) => e.preventDefault()} aria-label={t('arcade.restart')} title={t('arcade.restart')} className="vv-arc-mini flex h-11 w-11 shrink-0 items-center justify-center rounded-brand lg:h-9 lg:w-9">
            <Mascot key={status} mood={{ won: 'happy', over: 'sad' }[status] ?? 'idle'} className="h-8 w-8 lg:h-7 lg:w-7" />
          </button>
          <Stat label={t('arcade.time')} value={String(seconds).padStart(3, '0')} testId="arcade-time" />
          <Stat label={t('arcade.best')} value={record ? t('arcade.seconds', { n: record }) : '–'} testId="arcade-best" />
          <div role="group" aria-label={t('arcade.mines.mode')} className="flex shrink-0">
            {[false, true].map((flag) => (
              <button
                key={String(flag)}
                type="button"
                aria-pressed={flagging === flag}
                aria-label={t(flag ? 'arcade.mines.flag' : 'arcade.mines.open')}
                onClick={() => setFlagging(flag)}
                onMouseDown={(e) => e.preventDefault()}
                className="vv-arc-seg-btn flex h-11 min-w-[44px] items-center justify-center px-1.5 text-[11px] font-bold first:rounded-l-brand last:rounded-r-brand lg:h-9 lg:min-w-[32px]"
              >
                <span className="vv-arc-seg-icon">
                  {flag ? <ArcadeIcon name="flag" className="h-4 w-4" /> : <span aria-hidden="true" className="vv-arc-tile block h-3.5 w-3.5" />}
                </span>
                <span className="vv-arc-seg-label">{t(flag ? 'arcade.mines.flag' : 'arcade.mines.open')}</span>
              </button>
            ))}
          </div>
        </>
      )}
    >
      <div className="vv-arc-mines absolute inset-0 grid grid-cols-8 grid-rows-8 gap-px p-px" data-testid="mines-board" onContextMenu={(e) => e.preventDefault()}>
        {game.cells.map((cell, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            aria-label={describe(cell, i)}
            data-testid="mines-cell"
            data-cursor={(cursor.shown && cursor.i === i && status === 'playing') || undefined}
            data-hit={game.hit === i || undefined}
            data-adj={cell.open && !cell.mine ? cell.adj : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setCursor({ i, shown: false })
              play(i)
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              play(i, true)
            }}
            className={`flex min-h-0 min-w-0 select-none items-center justify-center font-mono text-base font-bold leading-none ${cell.open ? 'vv-arc-open' : 'vv-arc-tile'}`}
          >
            {cell.open && cell.mine && <ArcadeIcon name="mine" className="h-3/4 w-3/4" />}
            {cell.open && !cell.mine && (cell.adj || '')}
            {!cell.open && cell.flag && <ArcadeIcon name="flag" className="h-3/4 w-3/4" />}
          </button>
        ))}
      </div>
    </ArcadeFrame>
  )
}
