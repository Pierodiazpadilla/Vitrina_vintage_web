import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import { useRise } from './hooks.js'
import { box, useLoopGame } from './loopGame.jsx'
import { useMascotUrl } from './Mascot.jsx'
import { GROUND, MILESTONE, OBSTACLES, VIN, jump, newJump, step } from './logic/jump.js'
import { cue } from './vin.js'

const DIR_CUES = { up: null, down: null } // el salto suena solo si de verdad salta
const SPRITE = { cactus: 'cactus', cactus2: 'cactus2' }
/** Cuánto más grande se dibuja cada obstáculo que su caja de choque (brazos del cactus, alas del sobre). */
const PAD = { cactus: 2.5, cactus2: 2, flyer: 2 }
const create = () => newJump()
const value = (g) => g.score

/** De alturas sobre el suelo a la caja del tablero. */
const onGround = (x, lift, w, h) => box(x, GROUND - lift - h, w, h)

export default function JumpGame() {
  const { t } = useLocale()
  const mascot = useMascotUrl()
  const { game, setGame, status, record, frame } = useLoopGame({ id: 'jump', create, step, value })
  useRise(game.jumps, () => cue('bounce'))
  // cada 100 puntos, Vin celebra
  useRise(Math.floor(game.score / MILESTONE), () => cue('bonus'))

  const hop = () => {
    if (status === 'playing') setGame(jump)
  }
  const vinH = game.ducking ? VIN.duckH : VIN.h
  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.jump')}
      hint={t('arcade.jump.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={(dir) => dir === 'up' && hop()}
      dirCues={DIR_CUES}
      onAction={hop}
      actionLabel={t('arcade.jump.action')}
      announce={`${t('arcade.score')} ${Math.floor(game.score / MILESTONE) * MILESTONE}`}
      hud={(
        <>
          <Stat label={t('arcade.score')} value={game.score} testId="arcade-score" />
          <Stat label={t('arcade.best')} value={Math.max(record ?? 0, game.score)} />
        </>
      )}
    >
      <div
        className="vv-arc-board vv-arc-desert absolute inset-0"
        data-testid="jump-board"
        style={{ '--ground': `${GROUND}%`, '--scroll': `${-game.ground * 5}%` }}
        onPointerDown={hop}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="vv-arc-sand absolute inset-x-0 bottom-0" style={{ top: `${GROUND}%` }} />
        {game.obstacles.map((o, i) => {
          const k = OBSTACLES[o.kind]
          const pad = PAD[o.kind]
          const name = SPRITE[o.kind] ?? (Math.floor(game.dist / 6) % 2 ? 'flyerUp' : 'flyerDown')
          return (
            <span key={`${i}-${o.kind}`} className="absolute" data-testid="jump-obstacle" data-kind={o.kind} style={onGround(o.x - pad, k.lift - (o.kind === 'flyer' ? pad : 0), k.w + pad * 2, k.h + (o.kind === 'flyer' ? pad * 2 : pad))}>
              <ArcadeIcon name={name} className="h-full w-full" />
            </span>
          )
        })}
        <img
          src={mascot}
          alt=""
          draggable={false}
          data-testid="jump-vin"
          data-ducking={game.ducking || undefined}
          data-air={game.h > 0 || undefined}
          className="vv-arc-runner-vin absolute object-contain object-bottom"
          style={onGround(VIN.x - 1, game.h, VIN.w + 2, vinH + 1)}
        />
      </div>
    </ArcadeFrame>
  )
}
