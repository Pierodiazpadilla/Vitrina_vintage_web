import { useLocale } from '../../lib/locale.jsx'
import { IconArrow } from '../layout/icons.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import { useRise } from './hooks.js'
import { Lives, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import Mascot from './Mascot.jsx'
import { CENTER, LIVES, lightsFor, newEcho, press, step } from './logic/echo.js'
import { cue } from './vin.js'

const LIGHTS = ['up', 'left', CENTER, 'right', 'down']
/** Cada luz trae su propia nota: el toque común de la cruceta la taparía. */
const DIR_CUES = { up: null, down: null, left: null, right: null }
const create = () => newEcho()
const value = (g) => g.score

export default function EchoGame() {
  const { t } = useLocale()
  const { game, setGame, status, record, frame } = useLoopGame({ id: 'echo', create, step, value })
  useRise(game.beeps, () => game.lit && cue(`echo-${game.lit}`))
  useLivesAndLevel(game.lives, game.round)

  const hit = (light) => status === 'playing' && setGame((g) => press(g, light))
  const mine = game.phase === 'input'
  const turn = t(mine ? 'arcade.echo.turn' : game.phase === 'miss' ? 'arcade.echo.miss' : 'arcade.echo.watch')
  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.echo')}
      hint={t('arcade.echo.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={hit}
      dirCues={DIR_CUES}
      onAction={() => hit(CENTER)}
      actionLabel={t('arcade.echo.light')}
      announce={`${t('arcade.level')} ${game.round}. ${turn}`}
      hud={(
        <>
          <Stat label={t('arcade.score')} value={game.score} testId="arcade-score" />
          <Stat label={t('arcade.level')} value={game.round} testId="arcade-level" />
          <Lives n={game.lives} max={LIVES} />
          <Stat label={t('arcade.best')} value={Math.max(record ?? 0, game.score)} />
        </>
      )}
    >
      <div className="vv-arc-echo absolute inset-0" data-testid="echo-board" data-phase={game.phase} onContextMenu={(e) => e.preventDefault()}>
        <p className="vv-arc-echo-turn font-title text-xs font-bold leading-tight" data-testid="echo-turn">{turn}</p>
        <p className="vv-arc-echo-count font-mono text-xs font-bold leading-none" aria-hidden="true">{mine ? game.index : 0}/{game.sequence.length}</p>
        {LIGHTS.map((light) => (
          <span
            key={light}
            className="vv-arc-echo-light flex items-center justify-center"
            data-light={light}
            data-lit={game.lit === light || undefined}
            data-off={!lightsFor(game.round).includes(light) || undefined}
            data-testid={`echo-${light}`}
            onPointerDown={(e) => !e.button && hit(light)}
          >
            {light === CENTER ? <Mascot className="pointer-events-none h-full w-full scale-110" /> : <IconArrow dir={light} width="24" height="24" />}
          </span>
        ))}
      </div>
    </ArcadeFrame>
  )
}
