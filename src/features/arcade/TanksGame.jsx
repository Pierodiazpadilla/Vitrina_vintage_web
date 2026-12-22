import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import { useRise } from './hooks.js'
import { Lives, box, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import { SIZE, fire, newTanks, steer, step } from './logic/tanks.js'
import { cue } from './vin.js'

const CELL = 100 / SIZE
const TURN = { up: 0, right: 90, down: 180, left: 270 }
const create = () => newTanks()
const value = (g) => g.score
const cell = (x, y) => box(x * CELL, y * CELL, CELL, CELL)
const turned = (dir) => ({ transform: `rotate(${TURN[dir]}deg)` })

export default function TanksGame() {
  const { t } = useLocale()
  const { game, setGame, record, frame } = useLoopGame({ id: 'tanks', create, step, value })
  useRise(game.fired, () => cue('shoot'))
  useRise(game.kills, () => cue('match'))
  useLivesAndLevel(game.lives, game.level)

  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.tanks')}
      hint={t('arcade.tanks.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={(dir) => setGame((g) => steer(g, dir))}
      onAction={() => setGame(fire)}
      actionLabel={t('arcade.tanks.fire')}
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
      <div className="vv-arc-board vv-arc-matrix absolute inset-0" data-testid="tanks-board" style={{ '--cells': SIZE }}>
        {game.foes.map((f) => (
          <span key={f.id} className="absolute" data-testid="tanks-foe" style={{ ...cell(f.x, f.y), ...turned(f.dir) }}>
            <ArcadeIcon name="tankFoe" className="h-full w-full" />
          </span>
        ))}
        {game.bullets.map((b, i) => (
          <span key={i} className="vv-arc-bullet absolute" data-from={b.from} data-testid="tanks-bullet" style={box(b.x * CELL + CELL * 0.35, b.y * CELL + CELL * 0.35, CELL * 0.3, CELL * 0.3)} />
        ))}
        {game.status !== 'over' && (
          <span
            className="absolute"
            data-testid="tanks-me"
            data-dir={game.me.dir}
            data-shield={game.shield > 0 || undefined}
            style={{ ...cell(game.me.x, game.me.y), ...turned(game.me.dir) }}
          >
            <ArcadeIcon name="tankMe" className="h-full w-full" />
          </span>
        )}
        {game.booms.map((b, i) => (
          <span key={`boom-${i}`} className="vv-arc-boom absolute" data-testid="tanks-boom" style={cell(b.x, b.y)}><ArcadeIcon name="boom" className="h-full w-full" /></span>
        ))}
      </div>
    </ArcadeFrame>
  )
}
