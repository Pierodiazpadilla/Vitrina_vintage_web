import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import { useRise } from './hooks.js'
import { Lives, box, dragHandlers, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import { CAR, LANES, newRoad, step, toLane } from './logic/road.js'
import { cue } from './vin.js'

const LANE = 100 / LANES
const CAR_W = 15
const DIR_CUES = { up: 'turbo' }
const CARS = ['carCoral', 'carAmber', 'carMint']
const create = () => newRoad()
const value = (g) => g.score
const carBox = (lane, y) => box(lane * LANE + (LANE - CAR_W) / 2, y, CAR_W, CAR.h)

export default function RoadGame() {
  const { t } = useLocale()
  const { game, setGame, status, record, frame } = useLoopGame({ id: 'road', create, step, value })
  useRise(game.score, () => cue('safe'))
  useLivesAndLevel(game.lives, game.level)

  const drive = (x) => {
    const lane = Math.min(LANES - 1, Math.max(0, Math.floor(x / LANE)))
    if (status !== 'playing' || lane === game.lane) return
    cue('move')
    setGame((g) => toLane(g, lane))
  }
  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.road')}
      hint={t('arcade.road.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={(dir) => {
        if (dir === 'left' || dir === 'right') setGame((g) => toLane(g, g.lane + (dir === 'left' ? -1 : 1)))
      }}
      dirCues={DIR_CUES}
      onAction={() => cue('turbo')}
      actionLabel={t('arcade.road.turbo')}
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
      <div className="vv-arc-board vv-arc-road absolute inset-0" data-testid="road-board" {...dragHandlers(drive)}>
        {[1, 2, 3].map((l) => <span key={l} className="vv-arc-line absolute inset-y-0" style={{ left: `${l * LANE}%`, backgroundPositionY: `${game.offset}cqh` }} />)}
        {game.cars.map((c, i) => (
          <span key={i} className="absolute" data-testid="road-car" style={carBox(c.lane, c.y)}><ArcadeIcon name={CARS[c.kind]} className="h-full w-full" /></span>
        ))}
        <span className="vv-arc-me absolute" data-testid="road-me" data-lane={game.lane} data-turbo={game.turbo || undefined} style={carBox(game.lane, CAR.y)}>
          <ArcadeIcon name="carMe" className="h-full w-full" />
        </span>
      </div>
    </ArcadeFrame>
  )
}
