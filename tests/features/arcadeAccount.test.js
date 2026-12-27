// Récords al entrar y salir de la cuenta: se suben los de invitado, sin mezclar personas en el mismo navegador.
import { readFileSync } from 'node:fs'
import { act, renderHook } from '@testing-library/react'
import { enterAccount, pendingKey, useRecord } from '../../src/features/arcade/account.js'
import { fetchMyScores, submitScore } from '../../src/features/arcade/leaderboardApi.js'
import { SCORE_LIMITS, forgetRecords, isAccountReady, readRecord } from '../../src/features/arcade/records.js'

const put = (game, value) => localStorage.setItem(`vv:arcade:${game}`, JSON.stringify(value))
const get = (game) => localStorage.getItem(`vv:arcade:${game}`)
const settle = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve() })
const saved = async (game, value) => ({ bestScore: value, isNewRecord: true, rank: 1, totalPlayers: 1 })

beforeEach(() => {
  localStorage.clear()
  forgetRecords()
  submitScore.mockReset().mockImplementation(saved)
  fetchMyScores.mockReset().mockResolvedValue({})
})

describe('Al iniciar sesión', () => {
  it('sube las marcas válidas y borra cada clave solo si se guardó', async () => {
    put('snake', 120)
    put('mines', 35)
    put('fill', 900)
    submitScore.mockImplementation(async (g, n) => (g === 'mines' ? null : saved(g, n)))
    enterAccount('ana')
    await settle()
    expect(submitScore.mock.calls.map(([g, n, o]) => [g, n, o.userId]).sort()).toEqual([['fill', 900, 'ana'], ['mines', 35, 'ana'], ['snake', 120, 'ana']])
    expect([get('snake'), get('fill'), get('mines')]).toEqual([null, null, '35'])
    expect([readRecord('snake'), readRecord('fill'), readRecord('mines')]).toEqual([120, 900, null])
    // próximo ingreso: reintenta solo lo que faltó
    enterAccount(null)
    submitScore.mockClear().mockImplementation(saved)
    enterAccount('ana')
    await settle()
    expect(submitScore.mock.calls.map((c) => c[0])).toEqual(['mines'])
    expect(get('mines')).toBeNull()
  })

  it('ignora valores no enteros, en cero, negativos, dañados o fuera del tope', async () => {
    put('snake', 0)
    put('blocks', -5)
    put('road', 12.5)
    put('mines', 1000)
    put('jump', '500')
    localStorage.setItem('vv:arcade:tanks', '{roto')
    enterAccount('ana')
    await settle()
    expect(submitScore).not.toHaveBeenCalled()
  })

  it('si la base tiene una marca mejor, manda la base (también cuando menor es mejor)', async () => {
    put('mines', 50)
    fetchMyScores.mockResolvedValue({ mines: 20, snake: 300 })
    submitScore.mockResolvedValue({ bestScore: 20, isNewRecord: false, rank: 1, totalPlayers: 1 })
    enterAccount('ana')
    await settle()
    expect([readRecord('mines'), readRecord('snake')]).toEqual([20, 300])
    expect(get('mines')).toBeNull()
  })

  it('repetir el ingreso no vuelve a subir ni a cargar', async () => {
    put('snake', 10)
    enterAccount('ana')
    enterAccount('ana')
    await settle()
    enterAccount('ana')
    await settle()
    expect(submitScore).toHaveBeenCalledTimes(1)
    expect(fetchMyScores).toHaveBeenCalledTimes(1)
    expect(isAccountReady()).toBe(true)
  })
})

describe('Con sesión', () => {
  const finish = async (game, value) => {
    const { result } = renderHook(() => useRecord(game))
    act(() => result.current.submit(value))
    await settle()
    return result
  }

  it('la partida no toca la clave de invitado y queda guardada en la base', async () => {
    enterAccount('ana')
    await settle()
    const result = await finish('snake', 200)
    expect(result.current).toMatchObject({ record: 200, isNew: true })
    expect(get('snake')).toBeNull()
    expect(localStorage.getItem(pendingKey('ana'))).toBeNull()
  })

  it('cambiar de cuenta o salir no filtra récords', async () => {
    fetchMyScores.mockImplementation(async ({ userId }) => ({ ana: { snake: 500 }, luis: {} })[userId])
    enterAccount('ana')
    await settle()
    expect(readRecord('snake')).toBe(500)
    enterAccount('luis')
    expect(readRecord('snake')).toBeNull()
    await settle()
    expect(readRecord('snake')).toBeNull()
    enterAccount(null)
    expect(readRecord('snake')).toBeNull()
  })

  it('una respuesta tardía de la cuenta anterior no entra en la nueva', async () => {
    let answer
    fetchMyScores.mockImplementation(({ userId }) => (userId === 'ana' ? new Promise((r) => { answer = r }) : Promise.resolve({ snake: 10 })))
    enterAccount('ana')
    enterAccount('luis')
    await settle()
    answer({ snake: 9000, mines: 1 })
    await settle()
    expect([readRecord('snake'), readRecord('mines')]).toEqual([10, null])
  })

  it('sin señal, la marca espera en una clave propia de la cuenta y se reintenta al volver a entrar', async () => {
    enterAccount('ana')
    await settle()
    submitScore.mockResolvedValue(null)
    await finish('snake', 200)
    expect(JSON.parse(localStorage.getItem(pendingKey('ana')))).toEqual({ snake: 200 })
    enterAccount('luis')
    submitScore.mockClear().mockImplementation(saved)
    await settle()
    expect(submitScore).not.toHaveBeenCalled()
    enterAccount('ana')
    await settle()
    expect(submitScore).toHaveBeenCalledWith('snake', 200, { userId: 'ana' })
    expect(localStorage.getItem(pendingKey('ana'))).toBeNull()
  })

  it('un envío por partida; en cero no envía', async () => {
    enterAccount('ana')
    await settle()
    const { result } = renderHook(() => useRecord('duel'))
    act(() => { result.current.submit(0); result.current.submit(3) })
    expect(submitScore).not.toHaveBeenCalled()
    act(() => result.current.forgetNew())
    act(() => { result.current.submit(3); result.current.submit(3) })
    await settle()
    expect(submitScore).toHaveBeenCalledTimes(1)
  })
})

it('los topes del navegador son los de la base', () => {
  const sql = readFileSync('supabase/migrations/20261224140000_arcade_maze_boom.sql', 'utf8')
  expect(Object.fromEntries([...sql.matchAll(/when '([a-z]+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])]))).toEqual(SCORE_LIMITS)
})
