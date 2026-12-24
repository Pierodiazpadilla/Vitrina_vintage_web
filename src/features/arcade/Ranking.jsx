// Ranking de un juego: Top 5 público y, debajo, el puesto de quien tiene la sesión (o cómo entrar).
// Lo usan el final de cada partida y el trofeo de la consola. Sin conexión lo dice y no estorba al juego.
import { useCallback, useEffect, useState } from 'react'
import { Link, useInRouterContext } from 'react-router-dom'
import { useCustomer } from '../../lib/customer.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { lastSend } from './account.js'
import ArcadeIcon from './ArcadeIcons.jsx'
import { fetchLeaderboard } from './leaderboardApi.js'
import { RECORD_KIND, mergeAccountScores } from './records.js'

/** Lo que mide cada juego; los demás, puntos. */
const UNITS = { mines: 'arcade.seconds', memory: 'arcade.movesShort', duel: 'arcade.levelShort' }
/** Lo que devuelve la base cuando no hay un nombre que mostrar. */
const NO_NAME = 'Coleccionista'

/** (juego, valor) → "42 s", "18 mov.", "Nivel 5", "1,250 pts". */
export function useScoreText() {
  const { t } = useLocale()
  return useCallback((gameId, n) => t(UNITS[gameId] ?? 'arcade.pts', { n }), [t])
}

/** Último ranking visto por cuenta y juego: se muestra al instante mientras llega el nuevo. */
const seen = new Map()
export const forgetRankings = () => seen.clear()

/** @returns {{ board: object|null, failed: boolean }} board null sin failed = cargando */
function useLeaderboard(gameId, userId) {
  const key = `${userId ?? ''}|${gameId}`
  const [state, setState] = useState({ key, board: null, failed: false })
  useEffect(() => {
    let alive = true
    const load = async () => {
      await null // el efecto que envía la partida corre después de este
      await lastSend(gameId)
      const board = alive ? await fetchLeaderboard(gameId) : null
      if (!alive) return
      if (board) {
        seen.set(key, board)
        if (userId && board.me) mergeAccountScores(userId, { [gameId]: board.me.score })
      }
      setState({ key, board, failed: !board })
    }
    load()
    return () => { alive = false }
  }, [gameId, userId, key])
  const current = state.key === key ? state : { board: null, failed: false }
  return { ...current, board: current.board ?? seen.get(key) ?? null }
}

function Row({ gameId, row, mine }) {
  const { t } = useLocale()
  const scoreText = useScoreText()
  const name = row.displayName === NO_NAME ? t('arcade.rank.anonymous') : row.displayName
  return (
    <div className="vv-arc-rank-row" data-me={mine || undefined} data-testid={mine ? 'rank-me' : 'rank-row'}>
      <span className="font-mono tabular-nums">#{row.rank}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span translate="no" className="notranslate min-w-0 truncate font-body font-bold">{name}</span>
        {mine && <span className="vv-arc-rank-you">{t('arcade.you')}</span>}
      </span>
      <span className="whitespace-nowrap text-right font-mono font-bold tabular-nums">{scoreText(gameId, row.score)}</span>
    </div>
  )
}

function AccountLink({ children }) {
  const props = { className: 'vv-arc-rank-link', 'data-testid': 'rank-sign-in' }
  // la consola también se dibuja suelta (sin router) en las pruebas
  return useInRouterContext() ? <Link to="/cuenta" {...props}>{children}</Link> : <a href="/cuenta" {...props}>{children}</a>
}

export function RankingList({ gameId, className = '' }) {
  const { t } = useLocale()
  const { user, status } = useCustomer()
  const userId = user?.id ?? null
  const { board, failed } = useLeaderboard(gameId, userId)
  const inTop = board?.top.some((r) => r.isMe)

  let footer = null
  if (userId) {
    if (board?.me && !inTop) footer = <Row gameId={gameId} row={board.me} mine />
    else if (board && !board.me) footer = <p className="vv-arc-rank-note" data-testid="rank-join">{t(RECORD_KIND[gameId] === 'low' ? 'arcade.rank.winToEnter' : 'arcade.rank.playToEnter')}</p>
  } else if (status !== 'loading') {
    footer = <AccountLink>{t('arcade.rank.signIn')}</AccountLink>
  }

  return (
    <section aria-label={t('arcade.rank.title')} className={`flex flex-col ${className}`} data-testid="arcade-ranking">
      {board?.top.length > 0 && (
        <ol className="vv-arc-rank-list" data-testid="rank-top">
          {board.top.map((r) => <li key={r.rank}><Row gameId={gameId} row={r} mine={r.isMe} /></li>)}
        </ol>
      )}
      {!board?.top.length && (
        <p role="status" className="flex min-h-0 flex-1 items-center justify-center px-2 text-center font-body text-xs font-bold">
          {t(board ? 'arcade.rank.empty' : failed ? 'arcade.rank.error' : 'arcade.rank.loading')}
        </p>
      )}
      {footer && <div className="vv-arc-rank-foot">{footer}</div>}
    </section>
  )
}

/** El trofeo: mismo ranking, sobre la pantalla del juego (que queda en pausa) o del menú. */
export function RankingOverlay({ gameId, onClose }) {
  const { t } = useLocale()
  return (
    <div className="vv-arc-notice vv-arc-rank-over absolute inset-0 flex flex-col gap-1 px-2 py-1.5" data-testid="arcade-ranking-overlay">
      <div className="flex shrink-0 items-center gap-2">
        <ArcadeIcon name="trophy" className="h-6 w-6 shrink-0" />
        <h3 className="min-w-0 flex-1 font-title text-base font-bold leading-tight">
          <span className="block text-[10px] uppercase leading-none">{t('arcade.rank.title')}</span>
          <span className="block truncate">{t(`arcade.${gameId}`)}</span>
        </h3>
        <button type="button" onClick={onClose} onMouseDown={(e) => e.preventDefault()} aria-label={t('arcade.rank.close')} title={t('arcade.rank.close')} data-testid="rank-close" className="-mr-2 -mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" focusable="false"><path d="M2 2h3v2h2v2h2V4h2V2h3v3h-2v2h-2v2h2v2h2v3h-3v-2H9v-2H7v2H5v2H2v-3h2V9h2V7H4V5H2z" /></svg>
        </button>
      </div>
      <RankingList gameId={gameId} className="min-h-0 flex-1" />
    </div>
  )
}
