import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import Mascot from './Mascot.jsx'
import { useRise } from './hooks.js'
import { box, dragHandlers, useLoopGame } from './loopGame.jsx'
import { PADDLE, PLAYER_Y, RADIUS, TARGET, VIN_Y, movePlayer, newDuel, step } from './logic/duel.js'
import { cue } from './vin.js'

const NUDGE = 4
/** Ganarle a Vin sube de nivel; perder vuelve al 1. */
const create = (last) => newDuel(last?.status === 'won' ? last.level + 1 : 1)
/** Récord: el nivel más alto ganado. */
const value = (g) => (g.status === 'won' ? g.level : 0)

export default function DuelGame() {
  const { t } = useLocale()
  const { game, setGame, status, record, frame } = useLoopGame({ id: 'duel', create, step, value })
  useRise(game.bounces, () => cue('bounce'))
  useRise(game.points, () => cue('match'))
  useRise(game.vinPoints, () => cue('hurt'))

  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.duel')}
      hint={t('arcade.duel.hint', { n: TARGET })}
      result={t('arcade.duel.result', { you: game.points, vin: game.vinPoints })}
      record={record && t('arcade.levelN', { n: record })}
      onDir={(dir) => {
        if (dir === 'left' || dir === 'right') setGame((g) => movePlayer(g, g.player + (dir === 'left' ? -NUDGE : NUDGE)))
      }}
      onAction={frame.onPause}
      actionLabel={t('arcade.pause')}
      retryLabel={status === 'won' ? t('arcade.nextLevel') : undefined}
      announce={t('arcade.duel.result', { you: game.points, vin: game.vinPoints })}
      hud={(
        <>
          <Stat label={t('arcade.you')} value={game.points} testId="duel-you" />
          <Stat label={t('arcade.vin.name')} value={game.vinPoints} testId="duel-vin" />
          <Stat label={t('arcade.level')} value={game.level} testId="arcade-level" />
          <Stat label={t('arcade.best')} value={record ?? 0} />
        </>
      )}
    >
      <div className="vv-arc-board absolute inset-0" data-testid="duel-board" {...dragHandlers((x) => setGame((g) => movePlayer(g, x)))}>
        <span className="vv-arc-net absolute inset-x-0 top-1/2" />
        <span className="absolute" style={box(game.vin - 5, VIN_Y - PADDLE.h - 8, 10, 8.5)}><Mascot className="h-full w-full scale-125" /></span>
        <span className="vv-arc-paddle vv-arc-paddle-vin absolute" data-testid="duel-vin-paddle" style={box(game.vin - PADDLE.w / 2, VIN_Y - PADDLE.h, PADDLE.w, PADDLE.h)} />
        <span className="vv-arc-paddle absolute" data-testid="duel-paddle" style={box(game.player - PADDLE.w / 2, PLAYER_Y, PADDLE.w, PADDLE.h)} />
        <span className="vv-arc-ball absolute" data-testid="duel-ball" style={box(game.ball.x - RADIUS, game.ball.y - RADIUS, RADIUS * 2, RADIUS * 2)} />
      </div>
    </ArcadeFrame>
  )
}
