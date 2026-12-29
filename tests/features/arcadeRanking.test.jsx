// Ranking de la consola: Top 5, puesto propio, invitados, unidades, envío único y el trofeo.
import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Arcade from '../../src/features/arcade/Arcade.jsx'
import { END_PEEK_MS } from '../../src/features/arcade/ArcadeFrame.jsx'
import { RankingList, forgetRankings } from '../../src/features/arcade/Ranking.jsx'
import { fetchLeaderboard, fetchMyScores, submitScore } from '../../src/features/arcade/leaderboardApi.js'
import { RECORD_KIND, SCORE_LIMITS, forgetRecords, readRecord } from '../../src/features/arcade/records.js'
import { CustomerProvider } from '../../src/lib/customer.jsx'
import { LocaleProvider } from '../../src/lib/locale.jsx'
import { renderOn } from './arcadeHelpers.jsx'

const ANA = { status: 'signed-in', user: { id: 'ana', user_metadata: {} }, profile: { full_name: 'Ana Soto' }, profileReady: true }
const GUEST = { status: 'anon', user: null, profile: null, profileReady: true }
const five = (me) => ['Luis', 'Zoe', 'Ana', 'Juan', 'Coleccionista'].map((displayName, i) => ({ rank: i + 1, displayName, score: 5000 - i * 1000 + 250, isMe: me === i + 1 }))
const board = (over = {}) => ({ top: five(), me: null, totalPlayers: 300, ...over })

const ui = (customer, children) => <MemoryRouter><LocaleProvider><CustomerProvider value={customer}>{children}</CustomerProvider></LocaleProvider></MemoryRouter>
const list = (gameId, customer) => render(ui(customer, <RankingList gameId={gameId} />))
const flush = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })

beforeEach(() => {
  localStorage.clear()
  forgetRecords()
  forgetRankings()
  for (const fn of [fetchLeaderboard, fetchMyScores, submitScore]) fn.mockReset().mockResolvedValue(null)
  fetchMyScores.mockResolvedValue({})
})
afterEach(() => vi.useRealTimers())

describe('Lista del ranking', () => {
  it('dentro del Top 5: su fila resaltada y sin repetirla abajo', async () => {
    fetchLeaderboard.mockResolvedValue(board({ top: five(3), me: { rank: 3, displayName: 'Ana', score: 3250 } }))
    list('snake', ANA)
    const me = await screen.findByTestId('rank-me')
    expect(screen.getAllByTestId('rank-me')).toHaveLength(1)
    expect(within(screen.getByTestId('rank-top')).getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByTestId('rank-top')).toContainElement(me)
    expect(me).toHaveTextContent('#3AnaTú3,250 pts')
    expect(screen.queryByTestId('rank-join')).toBeNull()
    expect(screen.queryByTestId('rank-sign-in')).toBeNull()
  })

  it('fuera del Top 5: sexta fila con su puesto real', async () => {
    fetchLeaderboard.mockResolvedValue(board({ me: { rank: 255, displayName: 'Ana', score: 40 } }))
    list('snake', ANA)
    const me = await screen.findByTestId('rank-me')
    expect(me).toHaveTextContent('#255AnaTú40 pts')
    expect(screen.getByTestId('rank-top')).not.toContainElement(me)
    expect(screen.getAllByTestId('rank-row')).toHaveLength(5)
  })

  it.each([['mines', 'Gana una partida para entrar al ranking'], ['memory', 'Gana una partida para entrar al ranking'], ['snake', 'Juega y suma puntos para entrar al ranking'], ['duel', 'Juega y suma puntos para entrar al ranking']])('con sesión y sin marca en %s', async (game, text) => {
    fetchLeaderboard.mockResolvedValue(board())
    list(game, ANA)
    expect(await screen.findByTestId('rank-join')).toHaveTextContent(text)
  })

  it('invitado: Top 5 público y enlace a /cuenta', async () => {
    fetchLeaderboard.mockResolvedValue(board())
    list('snake', GUEST)
    expect(await screen.findAllByTestId('rank-row')).toHaveLength(5)
    expect(screen.getByTestId('rank-sign-in')).toHaveAttribute('href', '/cuenta')
    expect(screen.queryByTestId('rank-join')).toBeNull()
  })

  it.each([['mines', 42, '42 s'], ['memory', 18, '18 mov.'], ['duel', 5, 'Nivel 5'], ['jump', 1250, '1,250 pts'], ['fill', 12300, '12,300 pts']])('unidad de %s', async (game, score, text) => {
    fetchLeaderboard.mockResolvedValue(board({ top: [{ rank: 1, displayName: 'Luis', score, isMe: false }] }))
    list(game, GUEST)
    expect(await screen.findByTestId('rank-row')).toHaveTextContent(`#1Luis${text}`)
  })

  it('sin conexión lo dice; sin jugadores invita a estrenarlo', async () => {
    const { unmount } = list('snake', GUEST)
    expect(await screen.findByText(/No pudimos cargar el ranking/)).toBeInTheDocument()
    unmount()
    fetchLeaderboard.mockResolvedValue({ top: [], me: null, totalPlayers: 0 })
    list('snake', GUEST)
    expect(await screen.findByText('¡Estrena el ranking!')).toBeInTheDocument()
  })
})

describe('Al terminar una partida', () => {
  const action = () => screen.getByTestId('arcade-action')
  const press = () => { fireEvent.pointerDown(action(), { button: 0 }); fireEvent.pointerUp(action()) }
  const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const open = async (id, customer, wrap = (x) => x) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
    vi.spyOn(Math, 'random').mockReturnValue(0.999) // siempre la misma partida
    renderOn(wrap(ui(customer, <Arcade products={[]} />)))
    await flush()
    fireEvent.click(screen.getByTestId(`arcade-game-${id}`))
    press()
  }
  afterEach(() => vi.restoreAllMocks())
  const screenStatus = () => screen.getByTestId('arcade-screen').dataset.status
  /** Salto con Vin: sin tocar nada choca con el primer obstáculo y suma algunos puntos. */
  const crash = async () => { for (let i = 0; i < 60 && screenStatus() === 'playing'; i++) await tick(500) }

  it('envía una sola vez por partida (también con StrictMode) y refresca el ranking después', async () => {
    const order = []
    submitScore.mockImplementation(async (g, n) => { order.push('envío'); return { bestScore: n, isNewRecord: true, rank: 1, totalPlayers: 1 } })
    fetchLeaderboard.mockImplementation(async () => { order.push('ranking'); return board({ top: five(3) }) })
    await open('jump', ANA, (x) => <StrictMode>{x}</StrictMode>)
    await crash()
    expect(screenStatus()).toBe('over')
    await tick(3000)
    expect(submitScore).toHaveBeenCalledTimes(1)
    const [game, score, who] = submitScore.mock.calls[0]
    expect([game, who]).toEqual(['jump', { userId: 'ana' }])
    expect(score).toBeGreaterThan(0)
    expect(order[0]).toBe('envío')
    expect(order).toContain('ranking')
    expect(screen.getByTestId('arcade-notice')).toHaveTextContent('¡Nuevo récord!')
    expect(screen.getByTestId('arcade-notice')).toHaveTextContent(`Récord: ${score}`)
    expect(screen.getByTestId('vin-line')).toHaveTextContent('¡Qué récord!')
    expect(within(screen.getByTestId('arcade-end')).getByTestId('rank-top')).toBeInTheDocument()
    expect(action()).toHaveTextContent('Reintentar')
    // otra partida, otro envío
    press()
    await crash()
    await tick(500)
    expect(submitScore).toHaveBeenCalledTimes(2)
  })

  it('la base manda: si ya había una marca mejor, no es récord nuevo', async () => {
    submitScore.mockResolvedValue({ bestScore: 99999, isNewRecord: false, rank: 1, totalPlayers: 2 })
    await open('jump', ANA)
    await crash()
    await tick(500)
    expect(screen.queryByTestId('arcade-new-record')).toBeNull()
    expect(screen.getByTestId('arcade-notice')).toHaveTextContent('Récord: 99,999 puntos')
  })

  it('invitado: no envía, guarda en el navegador y ve cómo entrar al ranking', async () => {
    fetchLeaderboard.mockResolvedValue(board())
    await open('jump', GUEST)
    await crash()
    await tick(500)
    expect(submitScore).not.toHaveBeenCalled()
    expect(Number(localStorage.getItem('vv:arcade:jump'))).toBeGreaterThan(0)
    expect(screen.getByTestId('rank-sign-in')).toHaveAttribute('href', '/cuenta')
  })

  it('Buscaminas: perder no envía; se ve el tablero y luego el ranking; ganar envía los segundos', async () => {
    fetchLeaderboard.mockResolvedValue(board())
    submitScore.mockImplementation(async (g, n) => ({ bestScore: n, isNewRecord: true, rank: 1, totalPlayers: 1 }))
    await open('mines', ANA)
    const cells = () => screen.getAllByTestId('mines-cell')
    /** La primera casilla siempre es segura y reparte las minas: la misma semilla, el mismo tablero. */
    const first = () => {
      let seed = 7
      Math.random.mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647)
      fireEvent.click(cells()[0])
    }
    first()
    for (let i = 63; i > 0 && screenStatus() === 'playing'; i--) fireEvent.click(cells()[i])
    expect(screenStatus()).toBe('over')
    expect(screen.getByTestId('arcade-end').dataset.peeking).toBe('true')
    expect(screen.queryByTestId('arcade-ranking')).toBeNull()
    await tick(END_PEEK_MS + 50)
    expect(screen.getByTestId('rank-join')).toBeInTheDocument()
    expect(submitScore).not.toHaveBeenCalled()

    // las minas están donde se destaparon
    const mines = cells().map((c, i) => (/ mina$/.test(c.getAttribute('aria-label')) ? i : -1)).filter((i) => i >= 0)
    expect(mines).toHaveLength(10)
    press()
    first()
    expect(screenStatus()).toBe('playing')
    await tick(3000)
    for (let i = 1; i < 64; i++) if (!mines.includes(i)) fireEvent.click(cells()[i])
    expect(screenStatus()).toBe('won')
    await tick(100)
    expect(submitScore.mock.calls).toEqual([['mines', 3, { userId: 'ana' }]])
    expect(screen.getByTestId('arcade-notice')).toHaveTextContent('Récord: 3 s')
  })

  it('Memoria: envía los movimientos al ganar, no antes', async () => {
    submitScore.mockResolvedValue({ bestScore: 8, isNewRecord: true, rank: 1, totalPlayers: 1 })
    await open('memory', ANA) // sin barajar: 0…7, 0…7
    const cards = screen.getAllByTestId('memory-card')
    for (let i = 0; i < 8; i++) {
      expect(submitScore).not.toHaveBeenCalled()
      fireEvent.click(cards[i])
      fireEvent.click(cards[i + 8])
    }
    expect(screenStatus()).toBe('won')
    await tick(2000)
    expect(submitScore.mock.calls).toEqual([['memory', 8, { userId: 'ana' }]])
  })

  it('el trofeo pausa la partida, muestra el ranking y al cerrar la partida sigue', async () => {
    fetchLeaderboard.mockResolvedValue(board({ me: { rank: 12, displayName: 'Ana', score: 90 } }))
    await open('snake', ANA)
    expect(screenStatus()).toBe('playing')
    fireEvent.click(screen.getByTestId('arcade-trophy'))
    await flush()
    expect(screenStatus()).toBe('paused')
    expect(screen.getByTestId('arcade-ranking-overlay')).toHaveTextContent('Gusanito')
    expect(screen.getByTestId('rank-me')).toHaveTextContent('#12')
    expect(readRecord('snake')).toBe(90)
    fireEvent.click(screen.getByTestId('rank-close'))
    expect(screen.queryByTestId('arcade-ranking-overlay')).toBeNull()
    expect(screenStatus()).toBe('playing')
  })

  it('el trofeo en una partida ya pausada la deja pausada; Esc solo cierra el ranking', async () => {
    await open('snake', ANA)
    fireEvent.keyDown(document.activeElement, { key: 'p' })
    fireEvent.click(screen.getByTestId('arcade-trophy'))
    await flush()
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(screen.queryByTestId('arcade-ranking-overlay')).toBeNull()
    expect(screenStatus()).toBe('paused')
  })

  it('en el menú, el trofeo abre el juego elegido', async () => {
    fetchLeaderboard.mockResolvedValue(board())
    renderOn(ui(GUEST, <Arcade products={[]} />))
    fireEvent.focus(screen.getByTestId('arcade-game-duel'))
    fireEvent.click(screen.getByTestId('arcade-trophy'))
    expect(await screen.findByTestId('arcade-ranking-overlay')).toHaveTextContent('Rebote vs Vin')
    await waitFor(() => expect(fetchLeaderboard).toHaveBeenCalledWith('duel'))
  })
})

describe('Récords de la cuenta en los juegos', () => {
  it('cada juego muestra el récord de la base, no el de invitado', async () => {
    const scores = Object.fromEntries(Object.keys(RECORD_KIND).map((g, i) => [g, 21 + i]))
    fetchMyScores.mockResolvedValue(scores)
    localStorage.setItem('vv:arcade:snake', '0')
    renderOn(ui(ANA, <Arcade products={[]} />))
    await flush()
    for (const [game, n] of Object.entries(scores)) {
      expect(n).toBeLessThanOrEqual(SCORE_LIMITS[game])
      fireEvent.click(screen.getByTestId(`arcade-game-${game}`))
      expect(screen.getByTestId('arcade-screen').previousSibling, game).toHaveTextContent(String(n))
      expect(screen.getByTestId('arcade-notice'), game).toHaveTextContent(`Récord:`)
      fireEvent.keyDown(screen.getByTestId('arcade'), { key: 'Escape' })
    }
  })
})
