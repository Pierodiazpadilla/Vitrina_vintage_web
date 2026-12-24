// Récords en la cuenta y ranking de la consola (public.arcade_scores, solo por RPC).
// Nunca lanza ni deja esperando: si Supabase falla o tarda, devuelve null y el juego sigue con su récord local.
// Vive en el chunk diferido del arcade; supabase-js se pide recién en la primera llamada.
import { RECORD_KIND } from './records.js'

export const TIMEOUT_MS = 8000

const isGame = (id) => Object.hasOwn(RECORD_KIND, id)
const isScore = (n) => Number.isInteger(n) && n > 0
const count = (n) => (Number.isInteger(n) && n >= 0 ? n : 0)

const row = (r) => ({ rank: r.rank, displayName: String(r.display_name ?? ''), score: r.score })

/** @param {{ client?: object|null, timeoutMs?: number }} options  client: undefined = Supabase real; null = sin servidor */
export function createLeaderboardApi({ client: injected, timeoutMs = TIMEOUT_MS } = {}) {
  const getClient = async () => (injected !== undefined ? injected : (await import('../../lib/supabase.js')).supabase)

  /** Ejecuta la RPC y da forma a la respuesta; cualquier problema termina en null. */
  async function call(fn, args, { needsSession = false, userId } = {}, shape) {
    let timer
    const request = async () => {
      const client = await getClient()
      if (!client) return null
      // sin sesión la base lo rechazaría: el invitado no gasta datos
      if (needsSession) {
        const user = (await client.auth.getSession()).data?.session?.user
        // userId: si entretanto entró otra cuenta, lo de una no se guarda ni se lee a nombre de la otra
        if (!user || (userId && user.id !== userId)) return null
      }
      const { data, error } = await client.rpc(fn, args)
      return error || data == null ? null : shape(data)
    }
    try {
      return await Promise.race([
        request(),
        new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs, null) }),
      ])
    } catch {
      return null
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    /** Récords de la cuenta: { snake: 120, … }. null = sin sesión o sin conexión ({} = aún no tiene). */
    async fetchMyScores({ userId } = {}) {
      return call('get_my_arcade_scores', undefined, { needsSession: true, userId }, (rows) => Object.fromEntries(
        rows.filter((r) => isGame(r.game_id) && isScore(r.best_score)).map((r) => [r.game_id, r.best_score]),
      ))
    },

    /** @returns {Promise<{ top: { rank, displayName, score, isMe }[], me: { rank, displayName, score }|null, totalPlayers: number }|null>} */
    async fetchLeaderboard(gameId) {
      if (!isGame(gameId)) return null
      return call('get_arcade_leaderboard', { p_game_id: gameId }, {}, (d) => ({
        top: (d.top ?? []).slice(0, 5).map((r) => ({ ...row(r), isMe: r.is_me === true })),
        me: d.me ? row(d.me) : null,
        totalPlayers: count(d.total_players),
      }))
    },

    /** Envía una partida; la base decide si es récord. null = no se guardó (sin sesión, sin conexión o puntaje inválido). */
    async submitScore(gameId, score, { userId } = {}) {
      if (!isGame(gameId) || !isScore(score)) return null
      return call('submit_arcade_score', { p_game_id: gameId, p_score: score }, { needsSession: true, userId }, (d) => ({
        bestScore: d.best_score, isNewRecord: d.is_new_record === true, rank: d.rank, totalPlayers: count(d.total_players),
      }))
    },
  }
}

export const { fetchMyScores, fetchLeaderboard, submitScore } = createLeaderboardApi()
