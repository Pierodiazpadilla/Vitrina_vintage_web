import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import { useRise } from './hooks.js'
import { Lives, box, dragHandlers, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import { BRICK, PADDLE, RADIUS, launch, movePaddle, newBricks, step } from './logic/bricks.js'
import { cue } from './vin.js'

/** Un toque corto mueve al menos esto; mantener la cruceta sigue de largo. */
const NUDGE = 4
const create = () => newBricks()
const value = (g) => g.score

export default function BricksGame() {
  const { t } = useLocale()
  const { game, setGame, status, record, frame } = useLoopGame({ id: 'bricks', create, step, value })
  useRise(game.bounces, () => cue('bounce'))
  useRise(game.score, () => cue('eat'))
  useLivesAndLevel(game.lives, game.level)

  const shoot = () => {
    if (status !== 'playing' || !game.held) return
    cue('shoot')
    setGame((g) => launch(g))
  }
  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.bricks')}
      hint={t('arcade.bricks.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={(dir) => {
        if (dir === 'left' || dir === 'right') setGame((g) => movePaddle(g, g.paddle + (dir === 'left' ? -NUDGE : NUDGE)))
      }}
      onAction={shoot}
      actionLabel={t('arcade.bricks.launch')}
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
      <div className="vv-arc-board absolute inset-0" data-testid="bricks-board" {...dragHandlers((x) => setGame((g) => movePaddle(g, x)), shoot)}>
        {game.bricks.map((b) => (
          <span key={`${b.x}-${b.y}`} className="vv-arc-brick absolute" data-row={b.row % 5} data-hard={b.hits > 1 || undefined} style={box(b.x, b.y, BRICK.w, BRICK.h)} />
        ))}
        <span className="vv-arc-paddle absolute" data-testid="bricks-paddle" style={box(game.paddle - PADDLE.w / 2, PADDLE.y, PADDLE.w, PADDLE.h)} />
        <span className="vv-arc-ball absolute" data-testid="bricks-ball" style={box(game.ball.x - RADIUS, game.ball.y - RADIUS, RADIUS * 2, RADIUS * 2)} />
      </div>
    </ArcadeFrame>
  )
}
