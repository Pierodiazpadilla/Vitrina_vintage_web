import { createLeaderboardApi } from '../../src/features/arcade/leaderboardApi.js'

const fake = (result, { session = { user: { id: 'u1' } } } = {}) => ({
  auth: { getSession: vi.fn(async () => ({ data: { session } })) },
  rpc: vi.fn(async () => result),
})
const ok = (data) => ({ data, error: null })
const fail = { data: null, error: { code: '42501', message: 'no' } }

describe('leaderboardApi', () => {
  it('fetchMyScores: un objeto por juego, sin filas raras', async () => {
    const client = fake(ok([{ game_id: 'snake', best_score: 120 }, { game_id: 'mines', best_score: 35 }, { game_id: 'otro', best_score: 9 }, { game_id: 'fill', best_score: 0 }]))
    expect(await createLeaderboardApi({ client }).fetchMyScores()).toEqual({ snake: 120, mines: 35 })
    expect(client.rpc).toHaveBeenCalledWith('get_my_arcade_scores', undefined)
    expect(await createLeaderboardApi({ client: fake(ok([])) }).fetchMyScores()).toEqual({})
  })

  it('fetchLeaderboard: también para invitados; solo pasa los campos públicos', async () => {
    const client = fake(ok({
      top: [{ rank: 1, display_name: 'Ana', score: 300, is_me: false, user_id: 'x', email: 'a@b.c' }],
      me: { rank: 6, display_name: 'Luis', score: 10 },
      total_players: 8,
    }), { session: null })
    expect(await createLeaderboardApi({ client }).fetchLeaderboard('snake')).toEqual({
      top: [{ rank: 1, displayName: 'Ana', score: 300, isMe: false }],
      me: { rank: 6, displayName: 'Luis', score: 10 },
      totalPlayers: 8,
    })
    expect(client.rpc).toHaveBeenCalledWith('get_arcade_leaderboard', { p_game_id: 'snake' })
    expect(client.auth.getSession).not.toHaveBeenCalled()
  })

  it('fetchLeaderboard: juego sin jugadores', async () => {
    const client = fake(ok({ top: [], me: null, total_players: 0 }))
    expect(await createLeaderboardApi({ client }).fetchLeaderboard('duel')).toEqual({ top: [], me: null, totalPlayers: 0 })
  })

  it('submitScore: envía y traduce la respuesta', async () => {
    const client = fake(ok({ best_score: 90, is_new_record: true, rank: 2, total_players: 7 }))
    expect(await createLeaderboardApi({ client }).submitScore('cross', 90)).toEqual({ bestScore: 90, isNewRecord: true, rank: 2, totalPlayers: 7 })
    expect(client.rpc).toHaveBeenCalledWith('submit_arcade_score', { p_game_id: 'cross', p_score: 90 })
  })

  it('no llama a la base con un juego o puntaje inválido', async () => {
    const client = fake(ok({}))
    const api = createLeaderboardApi({ client })
    for (const [g, s] of [['otro', 5], ['toString', 5], ['snake', 0], ['snake', -1], ['snake', 1.5], ['snake', NaN], ['snake', '5'], ['snake', undefined]]) {
      expect(await api.submitScore(g, s)).toBeNull()
    }
    expect(await api.fetchLeaderboard('otro')).toBeNull()
    expect(client.rpc).not.toHaveBeenCalled()
  })

  it('sin sesión no pide récords ni envía puntajes', async () => {
    const client = fake(ok([]), { session: null })
    const api = createLeaderboardApi({ client })
    expect(await api.fetchMyScores()).toBeNull()
    expect(await api.submitScore('snake', 10)).toBeNull()
    expect(client.rpc).not.toHaveBeenCalled()
  })

  it('si entró otra cuenta, no envía ni lee a nombre de la anterior', async () => {
    const client = fake(ok({}))
    const api = createLeaderboardApi({ client })
    expect(await api.submitScore('snake', 10, { userId: 'otra' })).toBeNull()
    expect(await api.fetchMyScores({ userId: 'otra' })).toBeNull()
    expect(client.rpc).not.toHaveBeenCalled()
    await api.submitScore('snake', 10, { userId: 'u1' })
    expect(client.rpc).toHaveBeenCalledTimes(1)
  })

  const everything = (api) => Promise.all([api.fetchMyScores(), api.fetchLeaderboard('snake'), api.submitScore('snake', 10)])

  it.each([
    ['error de la base', () => fake(fail)],
    ['respuesta vacía', () => fake(ok(null))],
    ['respuesta con otra forma', () => ({ ...fake(), rpc: async () => ok({ top: 5, get filter() { throw new Error('x') }, get best_score() { throw new Error('x') } }) })],
    ['red caída', () => ({ ...fake(), rpc: async () => { throw new TypeError('Failed to fetch') } })],
    ['sin Supabase configurado', () => null],
  ])('%s: null, sin lanzar', async (_, make) => {
    expect(await everything(createLeaderboardApi({ client: make() }))).toEqual([null, null, null])
  })

  it('si Supabase no responde, deja de esperar', async () => {
    const client = { ...fake(), rpc: () => new Promise(() => {}) }
    expect(await everything(createLeaderboardApi({ client, timeoutMs: 20 }))).toEqual([null, null, null])
  })
})
