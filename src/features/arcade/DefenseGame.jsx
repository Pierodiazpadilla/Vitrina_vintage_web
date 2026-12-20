import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import { useRise } from './hooks.js'
import { Lives, box, dragHandlers, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import { FOE, SHIP, fire, moveShip, newDefense, step } from './logic/defense.js'
import { cue } from './vin.js'

const NUDGE = 3
const FOES = ['foeA', 'foeB', 'foeC']
const DIR_CUES = { up: null } // el disparo ya suena
const create = () => newDefense()
const value = (g) => g.score

export default function DefenseGame() {
  const { t } = useLocale()
  const { game, setGame, record, frame } = useLoopGame({ id: 'defense', create, step, value })
  useRise(game.fired, () => cue('shoot'))
  useRise(game.score, () => cue('eat'))
  useLivesAndLevel(game.lives, game.wave)

  // Con el dedo en el tablero la nave lo sigue y dispara sola
  const drag = dragHandlers((x) => setGame((g) => moveShip(g, x)))
  const autoFire = (on) => { frame.held.current.action = on }
  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.defense')}
      hint={t('arcade.defense.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={(dir) => setGame((g) => {
        if (dir === 'up') return fire(g)
        return dir === 'down' ? g : moveShip(g, g.ship + (dir === 'left' ? -NUDGE : NUDGE))
      })}
      dirCues={DIR_CUES}
      onAction={() => setGame(fire)}
      actionLabel={t('arcade.defense.fire')}
      announce={`${t('arcade.wave')} ${game.wave}`}
      hud={(
        <>
          <Stat label={t('arcade.score')} value={game.score} testId="arcade-score" />
          <Stat label={t('arcade.wave')} value={game.wave} testId="arcade-level" />
          <Lives n={game.lives} />
          <Stat label={t('arcade.best')} value={Math.max(record ?? 0, game.score)} />
        </>
      )}
    >
      <div
        className="vv-arc-board absolute inset-0"
        data-testid="defense-board"
        {...drag}
        onPointerDown={(e) => {
          drag.onPointerDown(e)
          autoFire(true)
        }}
        onPointerUp={() => autoFire(false)}
        onPointerCancel={() => autoFire(false)}
        onPointerLeave={() => autoFire(false)}
      >
        {game.foes.map((f, i) => (
          <span key={i} className="absolute" data-testid="defense-foe" style={box(f.x, f.y, FOE.w, FOE.h)}><ArcadeIcon name={FOES[f.kind]} className="h-full w-full" /></span>
        ))}
        {game.shots.map((s, i) => <span key={i} className="vv-arc-shot absolute" data-testid="defense-shot" style={box(s.x - 0.6, s.y, 1.2, 4)} />)}
        {game.bombs.map((b, i) => <span key={i} className="vv-arc-bomb absolute" style={box(b.x - 0.9, b.y, 1.8, 3)} />)}
        <span className="absolute" data-testid="defense-ship" data-shield={game.shield > 0 || undefined} style={box(game.ship - SHIP.w / 2, SHIP.y, SHIP.w, SHIP.h)}>
          <ArcadeIcon name="ship" className="h-full w-full" />
        </span>
      </div>
    </ArcadeFrame>
  )
}
