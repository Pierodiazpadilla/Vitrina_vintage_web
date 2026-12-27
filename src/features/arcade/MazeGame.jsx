import { memo } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import { useRise, useSwipe } from './hooks.js'
import { Lives, box, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import { useMascotUrl } from './Mascot.jsx'
import { BONUS_AT, SIZE, isWall, mapFor, newMaze, place, powerSteps, steer, step } from './logic/maze.js'
import { cue } from './vin.js'

const CELL = 100 / SIZE
/** Con la cápsula por acabarse, las polillas parpadean. */
const FADING = 90
const MOTHS = ['mothCoral', 'mothMint', 'mothAmber', 'mothTeal']
const create = () => newMaze()
const value = (g) => g.score
const cell = (x, y) => box(x * CELL, y * CELL, CELL, CELL)

// Los muros cambian solo de nivel y las fichas solo al comer una: no se vuelven a dibujar en cada cuadro
const Walls = memo(function Walls({ map }) {
  return map.flatMap((row, y) => [...row].map((c, x) => (isWall(map, x, y) || c === '-'
    ? <span key={`${x}-${y}`} className={`absolute ${c === '-' ? 'vv-arc-maze-door' : 'vv-arc-maze-wall'}`} style={cell(x, y)} />
    : null)))
})
const Coins = memo(function Coins({ tiles }) {
  return tiles.map((tile, i) => {
    if (!tile) return null
    const x = i % SIZE
    const y = Math.floor(i / SIZE)
    return tile === 'o'
      ? <span key={i} className="vv-arc-capsule absolute" data-testid="maze-capsule" style={cell(x, y)}><ArcadeIcon name="capsule" className="h-full w-full" /></span>
      : <span key={i} className="vv-arc-coin absolute" data-testid="maze-coin" style={box((x + 0.32) * CELL, (y + 0.32) * CELL, CELL * 0.36, CELL * 0.36)} />
  })
})

export default function MazeGame() {
  const { t } = useLocale()
  const mascot = useMascotUrl()
  const { game, setGame, status, record, frame } = useLoopGame({ id: 'maze', create, step, value })
  useRise(game.eaten, () => cue('coin'))
  useRise(game.powered, () => cue('bonus'))
  useRise(game.caught, () => cue('match'))
  useRise(game.treats, () => cue('eat'))
  useLivesAndLevel(game.lives, game.level)
  const go = (dir) => setGame((g) => steer(g, dir))
  const swipe = useSwipe({ onDir: go, enabled: status === 'playing' })
  const vin = place(game.vin)

  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.maze')}
      hint={t('arcade.maze.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={go}
      onAction={frame.onPause}
      actionLabel={t('arcade.pause')}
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
      <div className="vv-arc-board vv-arc-maze absolute inset-0" data-testid="maze-board" {...swipe}>
        <Walls map={mapFor(game.level)} />
        <Coins tiles={game.tiles} />
        {game.bonus > 0 && <span className="absolute" data-testid="maze-bonus" style={cell(BONUS_AT.x, BONUS_AT.y)}><ArcadeIcon name="trophy" className="h-full w-full" /></span>}
        {game.foes.map((f) => {
          const at = place(f)
          return (
            <span key={f.id} className="vv-arc-moth absolute" data-testid="maze-foe" data-scared={f.scared || undefined} data-fading={(f.scared && game.power < FADING) || undefined} style={cell(at.x, at.y)}>
              <ArcadeIcon name={f.scared ? 'mothScared' : MOTHS[f.id]} className="h-full w-full" />
            </span>
          )
        })}
        {game.status !== 'over' && (
          <img
            src={mascot} alt="" draggable={false} data-testid="maze-vin" data-x={game.vin.x} data-y={game.vin.y}
            className="absolute z-[5] object-contain"
            style={{ ...cell(vin.x, vin.y), transform: `scale(${game.facing === 'left' ? -1.45 : 1.45}, 1.45)` }}
          />
        )}
        {game.power > 0 && <span className="vv-arc-power absolute left-0 top-0 z-[6]" data-testid="maze-power" style={{ width: `${(game.power / powerSteps(game.level)) * 100}%` }} />}
      </div>
    </ArcadeFrame>
  )
}
