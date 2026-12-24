import { useCallback, useEffect, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import ArcadeFrame, { Stat } from './ArcadeFrame.jsx'
import ArcadeIcon, { FACE_ICONS } from './ArcadeIcons.jsx'
import { useMascotUrl } from './Mascot.jsx'
import { ALL_DIRS, moveCursor, useRise, useSeconds } from './hooks.js'
import { PAIRS, SIZE, flip, hidePair, memoryFaces, newMemory, pendingPair } from './logic/memory.js'
import { useRecord } from './account.js'
import { cue } from './vin.js'

/** Cuánto se ven dos cartas distintas antes de taparse. */
export const PEEK_MS = 850

export default function MemoryGame({ products = [] }) {
  const { t } = useLocale()
  const mascot = useMascotUrl()
  const deal = () => newMemory(memoryFaces(products, mascot))
  const [game, setGame] = useState(deal)
  const [phase, setPhase] = useState('ready')
  const [cursor, setCursor] = useState({ i: 0, shown: false })
  const [broken, setBroken] = useState([]) // fotos que no cargaron: sus dos cartas usan el ícono
  const { record, isNew, submit, forgetNew } = useRecord('memory')
  const status = phase === 'on' ? game.status : phase
  const [seconds, resetSeconds] = useSeconds(status === 'playing' && (game.moves > 0 || game.cards.some((c) => c.up)))
  const found = game.cards.filter((c) => c.done).length / 2

  useEffect(() => {
    if (!pendingPair(game) || status !== 'playing') return undefined
    const id = setTimeout(() => setGame(hidePair), PEEK_MS)
    return () => clearTimeout(id)
  }, [game, status])
  const mismatch = pendingPair(game)
  useEffect(() => {
    if (mismatch) cue('miss')
  }, [mismatch])
  useRise(found, () => cue('match'))
  useEffect(() => {
    if (game.status === 'won') submit(game.moves)
  }, [game.status, game.moves, submit])

  const start = () => {
    forgetNew()
    setGame(deal())
    setBroken([])
    resetSeconds()
    setPhase('on')
  }
  const togglePause = useCallback(() => setPhase((p) => (p === 'paused' ? 'on' : 'paused')), [])
  const pick = (i) => {
    if (status !== 'playing') return
    cue('tap')
    setGame((g) => flip(g, i))
  }

  const describe = (card, i) => t('arcade.cell', {
    row: Math.floor(i / SIZE) + 1,
    col: (i % SIZE) + 1,
    state: card.up || card.done ? t('arcade.memory.face', { n: card.face.id + 1 }) : t('arcade.memory.hidden'),
  })

  return (
    <ArcadeFrame
      status={status}
      title={t('arcade.memory')}
      hint={t('arcade.memory.hint')}
      result={t('arcade.memory.result', { moves: game.moves, seconds })}
      record={record && t('arcade.moves', { n: record })}
      isRecord={game.status === 'won' && isNew}
      onDir={(dir) => status === 'playing' && setCursor((c) => ({ i: moveCursor(c.i, dir, SIZE), shown: true }))}
      onStart={start}
      onAction={() => pick(cursor.i)}
      onPause={togglePause}
      repeat={ALL_DIRS}
      actionLabel={t('arcade.memory.flip')}
      announce={cursor.shown ? describe(game.cards[cursor.i], cursor.i) : ''}
      hud={(
        <>
          <Stat label={t('arcade.memory.moves')} value={game.moves} testId="memory-moves" />
          <Stat label={t('arcade.memory.pairs')} value={`${found}/${PAIRS}`} />
          <Stat label={t('arcade.time')} value={String(seconds).padStart(3, '0')} testId="arcade-time" />
          <Stat label={t('arcade.best')} value={record ?? '–'} testId="arcade-best" />
        </>
      )}
    >
      <div className="vv-arc-memory absolute inset-0 grid grid-cols-4 grid-rows-4 gap-1.5 p-1.5" data-testid="memory-board" onContextMenu={(e) => e.preventDefault()}>
        {game.cards.map((card, i) => {
          const shown = card.up || card.done
          const { face } = card
          return (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              aria-label={describe(card, i)}
              data-testid="memory-card"
              data-face={shown ? face.id : undefined}
              data-done={card.done || undefined}
              data-cursor={(cursor.shown && cursor.i === i && status === 'playing') || undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setCursor({ i, shown: false })
                pick(i)
              }}
              className={`flex min-h-0 min-w-0 select-none items-center justify-center overflow-hidden rounded-[4px] ${shown ? 'vv-arc-face' : 'vv-arc-back'}`}
            >
              {!shown && <span aria-hidden="true" className="font-display text-sm">^ ^</span>}
              {shown && (face.image && !broken.includes(face.id)
                ? <img src={face.image} alt="" draggable={false} onError={() => setBroken((b) => [...b, face.id])} className="vv-protect h-full w-full object-contain" />
                : <ArcadeIcon name={FACE_ICONS[face.icon]} className="h-3/4 w-3/4" />)}
            </button>
          )
        })}
      </div>
    </ArcadeFrame>
  )
}
