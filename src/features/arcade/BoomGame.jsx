import { memo } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import { useRise, useSwipe } from './hooks.js'
import { Lives, box, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import { useMascotUrl } from './Mascot.jsx'
import { HOT, PILLARS, SIZE, drop, newBoom, steer, step } from './logic/boom.js'
import { cue } from './vin.js'

const CELL = 100 / SIZE
const create = () => newBoom()
const value = (g) => g.score
const cell = (x, y) => box(x * CELL, y * CELL, CELL, CELL)

const Walls = memo(function Walls({ bricks }) {
  return (
    <>
      {PILLARS.map(({ x, y }) => <span key={`p${x}-${y}`} className="vv-arc-pillar absolute" style={cell(x, y)} />)}
      {bricks.map((b, i) => (b ? <span key={i} className="vv-arc-wall absolute" data-testid="boom-brick" style={cell(i % SIZE, Math.floor(i / SIZE))} /> : null))}
    </>
  )
})

export default function BoomGame() {
  const { t } = useLocale()
  const mascot = useMascotUrl()
  const { game, setGame, status, record, frame } = useLoopGame({ id: 'boom', create, step, value })
  useRise(game.placed, () => cue('drop'))
  useRise(game.blasts, () => cue('blast'))
  useRise(game.kills, () => cue('match'))
  useRise(game.gifted, () => cue('bonus'))
  useLivesAndLevel(game.lives, game.level)
  const go = (dir) => setGame((g) => steer(g, dir))
  const swipe = useSwipe({ onDir: go, onTap: () => setGame(drop), enabled: status === 'playing' })

  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.boom')}
      hint={t('arcade.boom.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={go}
      onAction={() => setGame(drop)}
      actionLabel={t('arcade.boom.drop')}
      announce={`${t('arcade.level')} ${game.level}`}
      hud={(
        <>
          <Stat label={t('arcade.score')} value={game.score} testId="arcade-score" />
          <Stat label={t('arcade.level')} value={game.level} testId="arcade-level" />
          <Lives n={game.lives} />
          <Stat label={t('arcade.best')} value={Math.max(record ?? 0, game.score)} />
        </>
      )}
    >
      <div className="vv-arc-board vv-arc-matrix absolute inset-0" data-testid="boom-board" style={{ '--cells': SIZE }} {...swipe}>
        <Walls bricks={game.bricks} />
        {game.gifts.map((g) => (
          <span key={`${g.x}-${g.y}`} className="vv-arc-gift absolute" data-testid="boom-gift" data-kind={g.kind} style={cell(g.x, g.y)}><ArcadeIcon name={g.kind === 'bomb' ? 'bomb' : 'bolt'} className="h-full w-full" /></span>
        ))}
        {game.bombs.map((b) => (
          <span key={b.id} className="vv-arc-fuse absolute" data-testid="boom-bomb" data-hot={b.fuse <= HOT || undefined} style={cell(b.x, b.y)}><ArcadeIcon name="bomb" className="h-full w-full" /></span>
        ))}
        {game.flames.map((f) => <span key={`f${f.x}-${f.y}`} className="vv-arc-flame absolute" data-testid="boom-flame" style={cell(f.x, f.y)} />)}
        {game.foes.map((f) => (
          <span key={`${game.level}-${f.id}`} className="vv-arc-fluff absolute" data-testid="boom-foe" style={cell(f.x, f.y)}><ArcadeIcon name="fluff" className="h-full w-full" /></span>
        ))}
        {game.status !== 'over' && (
          <img src={mascot} alt="" draggable={false} className="vv-arc-runner absolute object-contain" data-testid="boom-me" data-x={game.me.x} data-y={game.me.y} data-shield={game.shield > 0 || undefined} style={cell(game.me.x, game.me.y)} />
        )}
      </div>
    </ArcadeFrame>
  )
}
