import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon, { FOOD_ICONS } from './ArcadeIcons.jsx'
import Mascot from './Mascot.jsx'
import { useInterval, useRise } from './hooks.js'
import { BONUS_POINTS, SIZE, newSnake, snakeDelay, step, turn } from './logic/snake.js'
import { useRecord } from './account.js'
import { cue } from './vin.js'

const CELL = 100 / SIZE
const at = ({ x, y }) => ({ left: `${x * CELL}%`, top: `${y * CELL}%`, width: `${CELL}%`, height: `${CELL}%` })
/** Deslizamiento mínimo (px) para girar; sin levantar el dedo se puede volver a girar. */
export const SWIPE_STEP = 22

export default function SnakeGame() {
  const { t } = useLocale()
  const [game, setGame] = useState(() => newSnake())
  const [phase, setPhase] = useState('ready') // ready | on | paused
  const { record, isNew, submit, forgetNew } = useRecord('snake')
  const status = phase === 'on' ? game.status : phase
  const swipe = useRef(null)

  useInterval(() => setGame((g) => step(g)), status === 'playing' ? snakeDelay(game.eaten) : null)
  useEffect(() => {
    if (game.status !== 'playing') submit(game.score)
  }, [game.status, game.score, submit])

  useRise(game.score, (points) => cue(points >= BONUS_POINTS ? 'bonus' : 'eat'))

  const start = () => {
    forgetNew()
    setGame(newSnake())
    setPhase('on')
  }
  const togglePause = useCallback(() => setPhase((p) => (p === 'paused' ? 'on' : 'paused')), [])
  const steer = (dir) => {
    if (phase === 'ready') setPhase('on')
    setGame((g) => turn(g, dir))
  }

  const onPointerMove = (e) => {
    if (!swipe.current || status !== 'playing') return
    const dx = e.clientX - swipe.current.x
    const dy = e.clientY - swipe.current.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_STEP) return
    swipe.current = { x: e.clientX, y: e.clientY }
    cue('move')
    if (Math.abs(dx) > Math.abs(dy)) steer(dx > 0 ? 'right' : 'left')
    else steer(dy > 0 ? 'down' : 'up')
  }
  const endSwipe = () => { swipe.current = null }

  return (
    <ArcadeFrame
      status={status}
      title={t('arcade.snake')}
      hint={t('arcade.snake.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      isRecord={isNew}
      onDir={steer}
      onStart={start}
      onAction={togglePause}
      onPause={togglePause}
      actionLabel={t('arcade.pause')}
      hud={(
        <>
          <Stat label={t('arcade.score')} value={game.score} testId="arcade-score" />
          <Stat label={t('arcade.best')} value={Math.max(record ?? 0, game.score)} />
        </>
      )}
    >
      <div
        className="vv-arc-snake absolute inset-0"
        data-testid="snake-board"
        onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY } }}
        onPointerMove={onPointerMove}
        onPointerUp={endSwipe}
        onPointerCancel={endSwipe}
        onContextMenu={(e) => e.preventDefault()}
      >
        {game.food && <span className="absolute" style={at(game.food)}><ArcadeIcon name={FOOD_ICONS[game.food.kind]} className="h-full w-full" /></span>}
        {game.bonus && <span className="absolute z-10" style={at(game.bonus)}><Mascot className="h-full w-full scale-[1.6]" /></span>}
        {game.snake.map((c, i) => (
          <span key={i} data-testid={i ? undefined : 'snake-head'} data-dir={i ? undefined : game.dir} className={`absolute ${i ? 'vv-arc-seg' : 'vv-arc-head'}`} style={at(c)} />
        ))}
      </div>
    </ArcadeFrame>
  )
}
