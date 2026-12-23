import { memo, useRef } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import Mascot from './Mascot.jsx'
import { useRise } from './hooks.js'
import { Lives, box, dragHandlers, useLivesAndLevel, useLoopGame } from './loopGame.jsx'
import { BASE, COLS, ROWS, SHOT, fire, landingRow, moveTo, newFill, step } from './logic/fill.js'
import { cue } from './vin.js'

const REPEAT = ['left', 'right']
const DIR_CUES = { up: null, down: null } // el disparo ya suena; ↓ no hace nada
const W = 100 / COLS
const H = 100 / ROWS
const create = () => newFill()
const value = (g) => g.score
const cell = (x, y) => box(x * W, y * H, W, H)

/** La masa solo se vuelve a dibujar cuando cambia, no en cada cuadro. */
const Mass = memo(function Mass({ grid }) {
  return grid.flatMap((row, y) => row.map((c, x) => (c
    ? <span key={`${x}-${y}`} className="vv-arc-fill absolute" data-testid="fill-block" data-shot={c === SHOT || undefined} style={cell(x, y)} />
    : null)))
})

export default function FillGame() {
  const { t } = useLocale()
  const { game, setGame, status, record, frame } = useLoopGame({ id: 'fill', create, step, value })
  useRise(game.fired, () => cue('shoot'))
  useRise(game.advances, () => cue('drop'))
  useRise(game.lines, () => cue(game.combo > 1 ? 'bonus' : 'line'))
  useLivesAndLevel(game.lives, game.level)

  // Arrastrar mueve el cañón; un toque sin arrastrar, además, dispara por esa columna
  const drag = useRef(null)
  const aim = dragHandlers((pct) => {
    const x = Math.floor(pct / W)
    if (drag.current && drag.current.x !== x) drag.current.moved = true
    setGame((g) => moveTo(g, x))
  })
  const ghost = landingRow(game.grid, game.x)
  return (
    <ArcadeFrame
      {...frame}
      title={t('arcade.fill')}
      hint={t('arcade.fill.hint')}
      result={t('arcade.points', { n: game.score })}
      record={record && t('arcade.points', { n: record })}
      onDir={(dir) => status === 'playing' && setGame((g) => {
        if (dir === 'up') return fire(g)
        return dir === 'down' ? g : moveTo(g, g.x + (dir === 'left' ? -1 : 1))
      })}
      repeat={REPEAT}
      dirCues={DIR_CUES}
      onAction={() => setGame(fire)}
      actionLabel={t('arcade.fill.fire')}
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
      <div className="vv-arc-blocks absolute inset-0 flex" onContextMenu={(e) => e.preventDefault()}>
        <div
          className="vv-arc-board vv-arc-matrix vv-arc-fill-well relative h-full shrink-0"
          data-testid="fill-board"
          {...aim}
          onPointerDown={(e) => {
            const { left, width } = e.currentTarget.getBoundingClientRect()
            drag.current = { x: Math.floor((e.clientX - left) / (width / COLS)), moved: false }
            aim.onPointerDown(e)
          }}
          onPointerUp={() => {
            if (drag.current && !drag.current.moved && status === 'playing') setGame(fire)
            drag.current = null
          }}
          onPointerCancel={() => { drag.current = null }}
          onPointerLeave={() => { drag.current = null }}
        >
          <Mass grid={game.grid} />
          {ghost < BASE && <span className="vv-arc-fill-ghost absolute" data-testid="fill-ghost" style={cell(game.x, ghost)} />}
          {game.shots.map((s, i) => <span key={i} className="vv-arc-fill absolute" data-shot data-testid="fill-shot" style={cell(s.x, s.y)} />)}
          <span className="vv-arc-fill-base absolute inset-x-0" style={{ top: `${BASE * H}%` }} />
          <span className="absolute" data-testid="fill-cannon" data-x={game.x} style={cell(game.x, BASE)}>
            <ArcadeIcon name="cannon" className="h-full w-full" />
          </span>
          {game.flash > 0 && (
            <span key={game.lives} className="vv-arc-boom absolute" data-testid="fill-flash" style={cell(game.x, BASE)}><ArcadeIcon name="boom" className="h-full w-full" /></span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-center justify-between px-1 py-2 text-center text-card">
          <Stat label={t('arcade.lines')} value={game.lines} testId="fill-lines" />
          <p className="font-mono text-base font-bold leading-none" data-testid="fill-combo">{game.combo > 1 && game.comboLeft > 0 ? `×${game.combo}` : ''}</p>
          <Mascot key={game.lines} mood={game.lines ? 'happy' : 'idle'} className="h-[34%] max-w-full" />
        </div>
      </div>
    </ArcadeFrame>
  )
}
