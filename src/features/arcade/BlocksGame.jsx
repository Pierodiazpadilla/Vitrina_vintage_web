import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import Mascot from './Mascot.jsx'
import { useInterval, useRise } from './hooks.js'
import { SHAPES, blocksDelay, drop, hardDrop, move, newBlocks, paint, rotate } from './logic/blocks.js'
import { useRecord } from './records.js'
import { cue } from './vin.js'

const REPEAT = ['left', 'right', 'down']
const DIR_CUES = { up: 'rotate' }
const MOVES = {
  left: (g) => move(g, -1),
  right: (g) => move(g, 1),
  up: rotate,
  down: (g) => drop(g, { soft: true }),
}

function NextPiece({ type, label }) {
  const rows = SHAPES[type].filter((row) => row.some(Boolean))
  return (
    <div role="img" aria-label={label} className="vv-arc-next mx-auto grid gap-px" style={{ gridTemplateColumns: `repeat(${rows[0].length}, 12px)` }} data-testid="blocks-next">
      {rows.flat().map((on, i) => <span key={i} className="vv-arc-block h-3" data-type={on ? type : undefined} />)}
    </div>
  )
}

export default function BlocksGame() {
  const { t } = useLocale()
  const [game, setGame] = useState(() => newBlocks())
  const [phase, setPhase] = useState('ready')
  const { record, isNew, submit, forgetNew } = useRecord('blocks')
  const status = phase === 'on' ? game.status : phase

  useInterval(() => setGame((g) => drop(g)), status === 'playing' ? blocksDelay(game.level) : null)
  useEffect(() => {
    if (game.status !== 'playing') submit(game.score)
  }, [game.status, game.score, submit])

  useRise(game.lines, (lines) => cue(lines >= 4 ? 'bonus' : 'line'))

  const start = () => {
    forgetNew()
    setGame(newBlocks())
    setPhase('on')
  }
  const togglePause = useCallback(() => setPhase((p) => (p === 'paused' ? 'on' : 'paused')), [])

  return (
    <ArcadeFrame
      status={status}
      title={t('arcade.blocks')}
      hint={t('arcade.blocks.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      isRecord={isNew}
      onDir={(dir) => status === 'playing' && setGame(MOVES[dir])}
      onStart={start}
      onAction={() => {
        cue('drop')
        setGame((g) => hardDrop(g))
      }}
      onPause={togglePause}
      repeat={REPEAT}
      dirCues={DIR_CUES}
      actionLabel={t('arcade.blocks.drop')}
      hud={(
        <>
          <Stat label={t('arcade.score')} value={game.score} testId="arcade-score" />
          <Stat label={t('arcade.level')} value={game.level} />
          <Stat label={t('arcade.best')} value={Math.max(record ?? 0, game.score)} />
        </>
      )}
    >
      <div className="vv-arc-blocks absolute inset-0 flex" onContextMenu={(e) => e.preventDefault()}>
        <div className="vv-arc-well grid h-full" data-testid="blocks-board">
          {paint(game).flat().map((cell, i) => (
            <span key={i} className="vv-arc-block" data-type={cell?.type} data-ghost={cell?.ghost || undefined} />
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-center justify-between px-1 py-2 text-center text-card">
          <div className="space-y-1.5">
            <p className="font-mono text-[10px] uppercase leading-none">{t('arcade.next')}</p>
            <div className="flex h-7 items-center"><NextPiece type={game.next} label={t('arcade.nextPiece', { piece: game.next })} /></div>
          </div>
          <Stat label={t('arcade.lines')} value={game.lines} testId="blocks-lines" />
          <Mascot key={game.lines} mood={game.lines ? 'happy' : 'idle'} className="h-[34%] max-w-full" />
        </div>
      </div>
    </ArcadeFrame>
  )
}
