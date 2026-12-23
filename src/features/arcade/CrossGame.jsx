import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import { Lives, box, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import { useMascotUrl } from './Mascot.jsx'
import { LIVES, SIZE, WALL_ROWS, levelLabel, move, newCross, step } from './logic/cross.js'

const CELL = 100 / SIZE
const create = () => newCross()
const value = (g) => g.score
const cell = (x, y) => box(x * CELL, y * CELL, CELL, CELL)

export default function CrossGame() {
  const { t } = useLocale()
  const mascot = useMascotUrl()
  const { game, setGame, record, frame } = useLoopGame({ id: 'cross', create, step, value })
  // subir de nivel celebra (sonido y Vin feliz); chocar suena a derrota y Vin se asusta
  useLivesAndLevel(game.lives, game.level)

  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.cross')}
      hint={t('arcade.cross.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={(dir) => setGame((g) => move(g, dir))}
      onAction={() => setGame((g) => move(g, 'up'))}
      actionLabel={t('arcade.cross.up')}
      announce={`${t('arcade.level')} ${levelLabel(game.level)}`}
      hud={(
        <>
          <Stat label={t('arcade.score')} value={game.score} testId="arcade-score" />
          <Stat label={t('arcade.level')} value={levelLabel(game.level)} testId="arcade-level" />
          <Lives n={game.lives} max={LIVES} />
          <Stat label={t('arcade.best')} value={Math.max(record ?? 0, game.score)} />
        </>
      )}
    >
      <div className="vv-arc-board vv-arc-matrix vv-arc-cross absolute inset-0" data-testid="cross-board" style={{ '--cells': SIZE }}>
        <span className="vv-arc-goal absolute inset-x-0 top-0" style={{ height: `${CELL}%` }} />
        {WALL_ROWS.flatMap((y) => game.walls[y].solid.map((solid, x) => (solid
          ? <span key={`${x}-${y}`} className="vv-arc-wall absolute" data-testid="cross-wall" style={cell(x, y)} />
          : null)))}
        {game.status !== 'over' && (
          <img src={mascot} alt="" draggable={false} className="vv-arc-runner absolute object-contain" data-testid="cross-me" data-x={game.x} data-y={game.y} style={cell(game.x, game.y)} />
        )}
        {game.flash && (
          <span key={`${game.flash.kind}-${game.level}-${game.lives}`} className="vv-arc-boom absolute" data-testid="cross-flash" data-kind={game.flash.kind} style={cell(game.flash.x, game.flash.y)}>
            <ArcadeIcon name={game.flash.kind === 'win' ? 'star' : 'boom'} className="h-full w-full" />
          </span>
        )}
      </div>
    </ArcadeFrame>
  )
}
