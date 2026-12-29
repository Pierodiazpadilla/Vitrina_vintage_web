// Relleno: reglas puras (pegado, filas, compactación, avance, vidas, nivel) y su integración con la consola.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Arcade from '../../src/features/arcade/Arcade.jsx'
import { forgetRecords } from '../../src/features/arcade/records.js'
import * as fill from '../../src/features/arcade/logic/fill.js'
import { renderOn } from './arcadeHelpers.jsx'

const { BASE, COLS, ROWS, MASS, SHOT } = fill
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const row = (...holes) => Array.from({ length: COLS }, (_, x) => (holes.includes(x) ? 0 : MASS))
const empty = () => Array(COLS).fill(0)
const gridOf = (...rows) => [...rows, ...Array.from({ length: ROWS - rows.length }, empty)]
/** Partida quieta (la masa no baja) con las filas de arriba dadas. */
const game = (rows, patch = {}) => ({ ...fill.newFill(seeded()), grid: gridOf(...rows), wait: 1e6, ...patch })
const settle = (s) => {
  let next = s
  for (let i = 0; i < 200 && next.shots.length; i++) next = fill.step(next)
  return next
}
const shootAt = (s, x) => settle(fill.fire({ ...fill.moveTo(s, x), cooldown: 0 }))
const blocks = (s) => s.grid.flat().filter(Boolean).length

describe('Relleno: reglas', () => {
  it('empieza con 3 vidas, nivel 1 y varias filas parciales arriba', () => {
    const s = fill.newFill(seeded(3))
    expect(s).toMatchObject({ lives: 3, level: 1, score: 0, lines: 0, status: 'playing' })
    s.grid.slice(0, fill.START_ROWS).forEach((r) => {
      expect(r.some(Boolean)).toBe(true)
      expect(r.every(Boolean)).toBe(false)
    })
    expect(s.grid.slice(fill.START_ROWS).flat().some(Boolean)).toBe(false)
  })

  it('una fila nueva nunca sale completa ni vacía', () => {
    const rng = seeded(7)
    for (const random of [rng, () => 0, () => 0.999999]) {
      for (let i = 0; i < 500; i++) {
        const holes = fill.makeRow(random).filter((c) => !c).length
        expect(holes).toBeGreaterThanOrEqual(2)
        expect(holes).toBeLessThanOrEqual(4)
      }
    }
  })

  it('el cañón no sale del tablero', () => {
    expect(fill.moveTo(game([]), -3).x).toBe(0)
    expect(fill.moveTo(game([]), 99).x).toBe(COLS - 1)
  })

  it('el disparo sube recto y se pega justo debajo del bloque de su columna, sin destruirlo', () => {
    const s = game([row(1, 2), row(4, 5)])
    const after = shootAt(s, 0)
    expect(after.grid[2]).toEqual([SHOT, ...Array(COLS - 1).fill(0)])
    expect(after.grid.slice(0, 2)).toEqual(s.grid.slice(0, 2))
    expect(blocks(after)).toBe(blocks(s) + 1)
    // por un hueco de la fila de abajo llega hasta el bloque de más arriba
    expect(shootAt(s, 4).grid[1][4]).toBe(SHOT)
  })

  it('sin bloques en la columna se pega al techo', () => {
    expect(shootAt(game([]), 3).grid[0][3]).toBe(SHOT)
  })

  it('dos disparos seguidos por la misma columna se apilan', () => {
    let s = fill.fire(fill.moveTo(game([row(1, 2)]), 0))
    expect(fill.fire(s).shots).toHaveLength(1) // hay un respiro entre disparos
    for (let i = 0; i < fill.COOLDOWN; i++) s = fill.step(s)
    s = settle(fill.fire(s))
    expect([s.grid[1][0], s.grid[2][0], s.grid[3][0]]).toEqual([SHOT, SHOT, 0])
  })

  it('mantener el botón o ↑ dispara seguido', () => {
    for (const held of [{ action: true }, { dir: 'up' }]) {
      let s = game([row(1)])
      for (let i = 0; i < fill.COOLDOWN * 2 + 1; i++) s = fill.step(s, held)
      expect(s.fired).toBe(3)
    }
  })

  it('completar una fila la borra, suma y sube las de abajo hacia el techo', () => {
    const s = game([row(1, 2), row(4), row(4, 6, 7)])
    const after = shootAt(s, 4)
    expect(after).toMatchObject({ lines: 1, score: fill.LINE_POINTS, combo: 1 })
    expect(after.grid[0]).toEqual(row(1, 2))
    expect(after.grid[1]).toEqual(row(4, 6, 7))
    expect(after.grid[2]).toEqual(empty())
    expect(after.grid).toHaveLength(ROWS)
  })

  it('clearLines quita varias filas a la vez y conserva el orden', () => {
    const { grid, cleared } = fill.clearLines(gridOf(row(), row(3), row(), row(5)))
    expect(cleared).toBe(2)
    expect(grid).toEqual(gridOf(row(3), row(5)))
  })

  it('filas seguidas encadenan combo; si pasa la ventana, vuelve a empezar', () => {
    const s = game([row(1), row(1)])
    const first = shootAt(s, 1)
    // el hueco atravesaba las dos filas: el primer disparo completó la de arriba
    expect(first).toMatchObject({ lines: 1, combo: 1 })
    const second = shootAt(first, 1)
    expect(second).toMatchObject({ lines: 2, combo: 2, score: fill.LINE_POINTS * 3 })
    expect(shootAt({ ...first, comboLeft: 0 }, 1)).toMatchObject({ combo: 1, score: fill.LINE_POINTS * 2 })
  })

  it('cada cierto tiempo la masa baja una fila y entra otra parcial', () => {
    const s = game([row(1), row(2)], { wait: 2 })
    expect(fill.step(s).grid).toEqual(s.grid)
    const after = fill.step(fill.step(s), {}, seeded(2))
    expect(after.advances).toBe(1)
    expect(after.grid.slice(1, 3)).toEqual([row(1), row(2)])
    expect(after.grid[0].some(Boolean) && !after.grid[0].every(Boolean)).toBe(true)
    expect(after.wait).toBe(fill.advanceEvery(1))
  })

  it('un bloque en vuelo que la masa alcanza al bajar se pega debajo, no se pierde', () => {
    const s = game([row(1)], { shots: [{ x: 0, y: 1, wait: 2 }] })
    const after = fill.advance(s, seeded(2))
    expect(after.grid[2][0]).toBe(SHOT)
    expect(after.shots).toHaveLength(0)
  })

  it('la masa en la fila del cañón cuesta una vida y despeja la zona de abajo', () => {
    const tall = Array.from({ length: BASE }, () => row(1, 2))
    const after = fill.advance(game(tall), seeded(2))
    expect(after).toMatchObject({ lives: 2, status: 'playing' })
    expect(after.grid.slice(0, fill.KEEP_ROWS).every((r) => r.some(Boolean))).toBe(true)
    expect(after.grid.slice(fill.KEEP_ROWS).flat().some(Boolean)).toBe(false)
  })

  it('un disparo que no cabe y queda en la fila del cañón también cuesta una vida', () => {
    const tall = Array.from({ length: BASE }, () => row(1, 2))
    expect(shootAt(game(tall), 0)).toMatchObject({ lives: 2, status: 'playing' })
  })

  it('sin vidas, fin de la partida, y ya nada se mueve', () => {
    const tall = Array.from({ length: BASE }, () => row(1, 2))
    const over = fill.advance(game(tall, { lives: 1 }), seeded(2))
    expect(over).toMatchObject({ lives: 0, status: 'over' })
    expect(fill.step(over, { action: true })).toBe(over)
    expect(fill.fire(over)).toBe(over)
  })

  it('sube de nivel cada 8 filas y la masa baja más rápido, con tope', () => {
    const s = shootAt(game([row(1)], { lines: fill.LINES_PER_LEVEL - 1 }), 1)
    expect(s).toMatchObject({ lines: 8, level: 2 })
    for (let level = 1; level < 15; level++) expect(fill.advanceEvery(level + 1)).toBeLessThanOrEqual(fill.advanceEvery(level))
    expect(fill.advanceEvery(2)).toBeLessThan(fill.advanceEvery(1))
    expect(fill.advanceEvery(99)).toBe(150)
  })

  it('el nivel 1 arranca ágil (6 s por fila, antes 9) y la subida es pareja: medio segundo por nivel', () => {
    expect(fill.advanceEvery(1)).toBe(360)
    expect(fill.newFill(seeded()).wait).toBe(360)
    for (let level = 1; level < 8; level++) expect(fill.advanceEvery(level) - fill.advanceEvery(level + 1)).toBe(30)
    expect(fill.advanceEvery(8)).toBe(150)
  })

  it.each([1, 2, 3])('semilla %i: se puede jugar (quien rellena la fila de más abajo llega al nivel 4) y siempre termina si no', (seed) => {
    const rng = seeded(seed)
    let s = fill.newFill(rng)
    for (let i = 0; i < 60 * 600 && s.level < 4 && s.status === 'playing'; i++) {
      // un movimiento cada 8 pasos, como alguien sin apuro: va al hueco de la última fila y dispara
      if (i % 8 === 0 && !s.shots.length) {
        const last = s.grid.findLastIndex((r) => r.some(Boolean))
        const holes = (last < 0 ? empty() : s.grid[last]).flatMap((c, x) => (c ? [] : [x]))
        const target = holes.sort((a, b) => Math.abs(a - s.x) - Math.abs(b - s.x))[0]
        s = target === s.x ? fill.fire(s) : fill.moveTo(s, s.x + Math.sign(target - s.x))
      }
      s = fill.step(s, {}, rng)
    }
    expect(s.level).toBe(4)

    let idle = fill.newFill(rng)
    for (let i = 0; i < 60 * 600 && idle.status === 'playing'; i++) idle = fill.step(idle, {}, rng)
    expect(idle).toMatchObject({ status: 'over', lives: 0 })
  })
})

describe('Relleno en la consola', () => {
  const status = () => screen.getByTestId('arcade-screen').dataset.status
  const key = (k) => fireEvent.keyDown(document.activeElement, { key: k })
  const keyUp = (k) => fireEvent.keyUp(document.activeElement, { key: k })
  const tap = (k) => { key(k); keyUp(k) }
  const tick = (ms) => act(() => vi.advanceTimersByTime(ms))
  const cannon = () => Number(screen.getByTestId('fill-cannon').dataset.x)

  beforeEach(() => {
    localStorage.clear()
    forgetRecords()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
    vi.spyOn(Math, 'random').mockReturnValue(0) // 2 huecos por fila: columnas 0 y 1
    renderOn(<Arcade />)
    fireEvent.click(screen.getByTestId('arcade-game-fill'))
    tap('Enter')
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('flechas y A / D mueven, y Espacio, Enter y ↑ disparan', () => {
    expect(status()).toBe('playing')
    expect(screen.getByTestId('arcade-lives').querySelector('[data-lives]')).toHaveAttribute('data-lives', '3')
    expect(cannon()).toBe(5)
    tap('ArrowLeft')
    tap('a')
    expect(cannon()).toBe(3)
    tap('d')
    tap('ArrowRight')
    expect(cannon()).toBe(5)
    const before = screen.getAllByTestId('fill-block').length
    for (const k of [' ', 'Enter', 'ArrowUp']) {
      tap(k)
      expect(screen.getAllByTestId('fill-shot').length).toBeGreaterThan(0)
      tick(1000)
    }
    expect(screen.getAllByTestId('fill-block')).toHaveLength(before + 3)
  })

  it('completar una fila suma en el marcador', () => {
    for (let i = 0; i < 5; i++) tap('ArrowLeft')
    tap(' ')
    tick(1000)
    tap('ArrowRight')
    tap(' ')
    tick(1000)
    expect(screen.getByTestId('fill-lines')).toHaveTextContent('1')
    expect(screen.getByTestId('arcade-score')).toHaveTextContent('100')
  })

  it('tocar una columna apunta y dispara; arrastrar solo apunta', () => {
    const board = screen.getByTestId('fill-board')
    board.getBoundingClientRect = () => ({ left: 0, width: 100 })
    // jsdom no tiene PointerEvent: sin esto se pierde clientX
    const point = (type, clientX) => fireEvent(board, new MouseEvent(type, { bubbles: true, clientX, buttons: type === 'pointerup' ? 0 : 1 }))
    point('pointerdown', 25)
    point('pointerup', 25)
    expect(cannon()).toBe(2)
    expect(screen.getAllByTestId('fill-shot')).toHaveLength(1)
    tick(1000)
    point('pointerdown', 25)
    point('pointermove', 75)
    point('pointerup', 75)
    expect(cannon()).toBe(7)
    expect(screen.queryByTestId('fill-shot')).toBeNull()
  })

  it('pausa detiene la masa; quedarse sin vidas termina y guarda el récord', () => {
    tap('p')
    expect(status()).toBe('paused')
    const before = screen.getAllByTestId('fill-block').length
    tick(20000)
    expect(screen.getAllByTestId('fill-block')).toHaveLength(before)
    tap('p')
    for (let i = 0; i < 5; i++) tap('ArrowLeft')
    tap(' ')
    tick(1000)
    tap('ArrowRight')
    tap(' ')
    tick(1000)
    // disparo continuo: las columnas se llenan hasta el cañón
    key(' ')
    for (let i = 0; i < 60 && status() === 'playing'; i++) tick(1000)
    expect(status()).toBe('over')
    expect(Number(localStorage.getItem('vv:arcade:fill'))).toBeGreaterThanOrEqual(100)
  })
})
