import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import { useRise } from './hooks.js'
import { Lives, box, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import Mascot from './Mascot.jsx'
import { COLS, LIVES, act, canDive, isShooting, leanNow, moveTo, newSoccer, secondsLeft, steer, step, sweetZone, touch } from './logic/soccer.js'
import { cue } from './vin.js'

const create = () => newSoccer()
const value = (g) => g.score
const ARROWS = ['◀', '▲', '▶']
const press = (g) => act(g)
const KEEPER = { y: 22, w: 18, h: 21 }

/** El tamaño va en un contenedor: los gestos de la imagen usan su propio transform. */
const Vin = ({ mood }) => <span className="block h-full w-full scale-150"><Mascot mood={mood} className="h-full w-full" /></span>

export default function SoccerGame() {
  const { t } = useLocale()
  const { game, setGame, status, record, frame } = useLoopGame({ id: 'soccer', create, step, value })
  useRise(game.whistles, () => cue('whistle'))
  useRise(game.ticks, () => cue('tick'))
  useRise(game.kicks, () => cue('kick'))
  useRise(game.goals, () => cue('goal'))
  useRise(game.saves, () => cue('save'))
  useRise(game.bonuses, () => cue('bonus'))
  useLivesAndLevel(game.lives, game.level)

  const shooting = isShooting(game)
  const { phase, outcome } = game
  const zone = sweetZone(game.level)
  const prompt = t(shooting ? 'arcade.soccer.shoot' : 'arcade.soccer.save')
  const message = outcome && t(game.perfect ? 'arcade.soccer.perfect' : `arcade.soccer.${outcome === 'save' ? 'saved' : outcome}`)
  const lean = leanNow(game)
  const seconds = secondsLeft(game)
  const strong = game.strong && phase !== 'result'

  // Pateando: tocar el arco elige el lado y tocar la cancha patea. Atajando: Vin va adonde toques o
  // arrastres, y tocar donde ya está lo lanza.
  const point = (e, pressed) => {
    if (status !== 'playing') return
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect()
    if (!width || !height) return
    const col = Math.floor(((e.clientX - left) / width) * 3)
    const inGoal = (e.clientY - top) / height < 0.5
    if (shooting && !inGoal) return pressed && setGame(press)
    setGame((g) => (pressed ? touch : moveTo)(g, col))
  }
  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.soccer')}
      hint={t('arcade.soccer.hint')}
      result={`${t('arcade.points', { n: game.score })} · ${t('arcade.soccer.tally', { goals: game.goals, saves: game.saves })}`}
      record={record && t('arcade.points', { n: record })}
      onDir={(dir) => setGame((g) => steer(g, dir))}
      onAction={() => setGame(press)}
      actionLabel={t(shooting ? 'arcade.soccer.kick' : 'arcade.soccer.dive')}
      announce={`${t('arcade.level')} ${game.level}. ${message ?? prompt}`}
      hud={(
        <>
          <Stat label={t('arcade.score')} value={game.score} testId="arcade-score" />
          <Stat label={t('arcade.level')} value={game.level} testId="arcade-level" />
          <Lives n={game.lives} max={LIVES} />
          <Stat label={t('arcade.best')} value={Math.max(record ?? 0, game.score)} />
        </>
      )}
    >
      <div
        className="vv-arc-board vv-arc-soccer absolute inset-0"
        data-testid="soccer-board"
        data-phase={phase}
        data-turn={shooting ? 'shoot' : 'save'}
        data-outcome={outcome ?? undefined}
        onPointerDown={(e) => !e.button && point(e, true)}
        onPointerMove={(e) => e.buttons > 0 && !shooting && point(e, false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <p className="vv-arc-soccer-tag absolute left-1 top-1" data-testid="soccer-prompt">{prompt}</p>
        {game.streak > 1 && <p className="vv-arc-soccer-tag absolute right-1 top-1" data-testid="soccer-streak">{t('arcade.soccer.streak', { n: game.streak })}</p>}
        {phase === 'shoot' && <p className="vv-arc-soccer-tag vv-arc-soccer-clock absolute top-1" data-hurry={seconds <= 2 || undefined} data-testid="soccer-clock">{t('arcade.seconds', { n: seconds })}</p>}
        <span className="vv-arc-goalnet absolute" style={box(11, 13, 78, 31)} />
        {(phase === 'shoot' || !shooting) && phase !== 'result' && (
          <span className="vv-arc-soccer-aim absolute" data-testid="soccer-aim" data-col={game.aim} data-strong={strong || undefined} data-now={canDive(game) || undefined} style={box(COLS[game.aim] - 11, 15.5, 22, 28)} />
        )}
        <span className="vv-arc-keeper absolute" data-testid="soccer-keeper" data-x={Math.round(game.keeper)} style={box(game.keeper - KEEPER.w / 2, KEEPER.y, KEEPER.w, KEEPER.h)}>
          {shooting ? <ArcadeIcon name="rivalKeeper" className="h-full w-full" /> : <Vin mood={outcome === 'save' ? 'happy' : outcome ? 'sad' : 'idle'} />}
        </span>
        <span className="vv-arc-kicker absolute" style={{ ...box(25, 62, 20, 24), '--lean': `${lean === null ? 0 : (lean - 1) * 12}deg` }}>
          {shooting ? <Vin mood={outcome === 'goal' ? 'happy' : outcome ? 'sad' : 'idle'} /> : <ArcadeIcon name="rival" className="h-full w-full" />}
        </span>
        {lean !== null && <span className="vv-arc-lean vv-arc-lean-shot absolute" data-testid="soccer-lean" style={box(lean * 14 + 29, 47, 14, 12)}>{ARROWS[lean]}</span>}
        {phase === 'shoot' && game.wind !== 0 && <p className="vv-arc-lean absolute" data-testid="soccer-wind" style={box(64, 70, 32, 12)}><span className="block text-[10px]">{t('arcade.soccer.wind')}</span>{ARROWS[game.wind + 1]}</p>}
        {strong && <p className="vv-arc-soccer-strong absolute" data-testid="soccer-strong">{t('arcade.soccer.strong')}</p>}
        <span className="absolute" data-testid="soccer-ball" style={box(game.ball.x - 4.5, game.ball.y - 4.5, 9, 9)}><ArcadeIcon name="ball" className="h-full w-full" /></span>
        {phase === 'shoot' && (
          <span className="vv-arc-power-bar absolute" data-testid="soccer-power" style={box(10, 90, 80, 7)}>
            <span className="vv-arc-power-zone absolute inset-y-0" style={{ left: `${zone.lo}%`, width: `${zone.hi - zone.lo}%` }} />
            <span className="vv-arc-power-perfect absolute inset-y-0" style={{ left: `${zone.from}%`, width: `${zone.to - zone.from}%` }} />
            <span className="vv-arc-power-needle absolute" style={{ left: `${game.power}%` }} />
          </span>
        )}
        {message && <p className="vv-arc-soccer-msg absolute" data-good={outcome === 'goal' || outcome === 'save' || undefined} data-testid="soccer-message">{message}</p>}
      </div>
    </ArcadeFrame>
  )
}
