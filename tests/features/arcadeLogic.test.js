// Reglas puras de los minijuegos de la consola y sus récords.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as snake from '../../src/features/arcade/logic/snake.js'
import * as mines from '../../src/features/arcade/logic/mines.js'
import * as blocks from '../../src/features/arcade/logic/blocks.js'
import * as memory from '../../src/features/arcade/logic/memory.js'
import { forgetRecords, readRecord, recordKey, saveRecord } from '../../src/features/arcade/records.js'

const zero = () => 0

describe('Gusanito', () => {
  const base = () => ({ ...snake.newSnake(zero), food: { x: 14, y: 14, kind: 0 } })

  it('avanza sin crecer y, al comer, crece, suma y repone la comida en una casilla libre', () => {
    const moved = snake.step(base())
    expect(moved.snake).toEqual([{ x: 7, y: 7 }, { x: 6, y: 7 }, { x: 5, y: 7 }])
    const ate = snake.step({ ...base(), food: { x: 7, y: 7, kind: 1 } }, zero)
    expect(ate.snake).toHaveLength(4)
    expect(ate).toMatchObject({ score: snake.FOOD_POINTS, eaten: 1, status: 'playing' })
    expect(ate.snake).not.toContainEqual({ x: ate.food.x, y: ate.food.y })
  })

  it('termina contra la pared y contra su cuerpo, pero puede entrar donde estaba la cola', () => {
    let s = base()
    for (let i = 0; i < 8; i++) s = snake.step(s)
    expect(s.status).toBe('playing')
    expect(snake.step(s).status).toBe('over')
    const loop = [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 }, { x: 5, y: 6 }]
    expect(snake.step({ ...base(), snake: loop, dir: 'down' }).status).toBe('playing') // (5,6) era la cola
    expect(snake.step({ ...base(), snake: [...loop, { x: 4, y: 6 }], dir: 'down' }).status).toBe('over')
  })

  it('guarda 2 giros rápidos y los hace en pasos seguidos (esquina ↑ →)', () => {
    const s = snake.turn(snake.turn(snake.turn(base(), 'up'), 'right'), 'down')
    expect(s.queue).toEqual(['up', 'right']) // el tercero no entra
    const one = snake.step(s)
    const two = snake.step(one)
    expect([one.snake[0], two.snake[0]]).toEqual([{ x: 6, y: 6 }, { x: 7, y: 6 }])
  })

  it('nunca gira 180°, ni directo ni con dos giros en el mismo paso', () => {
    expect(snake.turn(base(), 'left').queue).toEqual([])
    const s = snake.turn(snake.turn(base(), 'up'), 'down') // ↑ pendiente: ↓ sería 180° al aplicarse
    expect(s.queue).toEqual(['up'])
    // ↑ ← yendo a la derecha es válido: se aplica un giro por paso y no choca consigo
    const u = snake.step(snake.step(snake.turn(snake.turn(base(), 'up'), 'left')))
    expect(u).toMatchObject({ status: 'playing', dir: 'left' })
  })

  it('la mascota aparece como premio cada 5 stickers, da puntos extra y se va sola', () => {
    const s = snake.step({ ...base(), eaten: 4, food: { x: 7, y: 7, kind: 0 } }, zero)
    expect(s.bonus).toMatchObject({ steps: snake.BONUS_STEPS })
    const got = snake.step({ ...base(), bonus: { x: 7, y: 7, steps: 9 } })
    expect(got).toMatchObject({ bonus: null, score: snake.BONUS_POINTS })
    expect(snake.step({ ...base(), bonus: { x: 0, y: 0, steps: 1 } }).bonus).toBeNull()
  })

  it('acelera con cada sticker, con un tope', () => {
    expect(snake.snakeDelay(5)).toBeLessThan(snake.snakeDelay(0))
    expect(snake.snakeDelay(999)).toBe(75)
  })
})

describe('Buscaminas', () => {
  const fixed = (list) => ({ ...mines.newMines(), cells: mines.withMines(mines.newMines().cells, list), placed: true })

  it('reparte 10 minas lejos de la primera casilla y cuenta bien las vecinas', () => {
    const s = mines.open(mines.newMines(), 27)
    expect(s.cells.filter((c) => c.mine)).toHaveLength(10)
    for (const i of [27, ...mines.neighbors(27)]) expect(s.cells[i].mine).toBe(false)
    s.cells.forEach((c, i) => expect(c.adj).toBe(mines.neighbors(i).filter((n) => s.cells[n].mine).length))
  })

  it('una casilla sin minas alrededor abre en cascada hasta los números', () => {
    const s = mines.open(fixed([2, 10, 18, 26, 34, 42, 50, 58]), 0) // muro de minas en la columna 3
    const opened = s.cells.flatMap((c, i) => (c.open ? [i % 8] : []))
    expect(opened).toHaveLength(16)
    expect(Math.max(...opened)).toBe(1)
    expect(s.cells[0].adj).toBe(0)
    expect(s.cells[1].adj).toBe(2)
    expect(s.cells[9].adj).toBe(3)
  })

  it('la bandera protege la casilla; una mina termina la partida y las muestra', () => {
    const s = mines.toggleFlag(fixed([0, 63]), 0)
    expect(mines.flagsLeft(s)).toBe(9)
    expect(mines.open(s, 0)).toBe(s)
    const lost = mines.open(mines.toggleFlag(s, 0), 0)
    expect(lost).toMatchObject({ status: 'over', hit: 0 })
    expect(lost.cells[63].open).toBe(true)
  })

  it('gana al abrir todo lo que no es mina', () => {
    expect(mines.open(fixed([0]), 63).status).toBe('won')
  })
})

describe('Bloques', () => {
  const rows = (n, gap) => blocks.emptyBoard().map((row, y) => (y >= blocks.ROWS - n ? row.map((_, x) => (x === gap ? null : 'O')) : row))
  const withPiece = (type, over = {}) => ({ ...blocks.newBlocks(zero), piece: blocks.spawn(type), ...over })

  it('girar 4 veces devuelve la figura original', () => {
    const { T } = blocks.SHAPES
    expect(blocks.rotateShape(T)).toEqual([[0, 1, 0], [0, 1, 1], [0, 1, 0]])
    expect([1, 2, 3, 4].reduce((s) => blocks.rotateShape(s), T)).toEqual(T)
  })

  it('no atraviesa paredes y, pegada a una, se corre para poder girar', () => {
    let s = blocks.rotate(withPiece('I'))
    for (let i = 0; i < 12; i++) s = blocks.move(s, -1)
    expect(blocks.collides(s.board, s.piece)).toBe(false)
    const turned = blocks.rotate(s)
    expect(turned.piece.shape).not.toEqual(s.piece.shape)
    expect(blocks.collides(turned.board, turned.piece)).toBe(false)
  })

  it('limpia 4 filas de golpe, puntúa y baja lo de arriba', () => {
    const board = rows(4, 0)
    board[13][5] = 'T'
    let s = blocks.rotate(withPiece('I', { board }))
    for (let i = 0; i < 12; i++) s = blocks.move(s, -1)
    const done = blocks.hardDrop(s)
    expect(done).toMatchObject({ lines: 4, cleared: 4, status: 'playing' })
    expect(done.score).toBeGreaterThanOrEqual(blocks.LINE_POINTS[4])
    expect(done.board.flat().filter(Boolean)).toEqual(['T'])
    expect(done.board[17][5]).toBe('T')
  })

  it('la siguiente pieza anunciada es la que entra', () => {
    const s = blocks.newBlocks()
    expect(blocks.hardDrop(s).piece.type).toBe(s.next)
  })

  it('sube de nivel cada 10 filas y acelera; termina cuando no cabe otra pieza', () => {
    const s = blocks.rotate(withPiece('I', { board: rows(1, 5), lines: 9 }))
    let at = s
    while (at.piece.x + at.piece.shape[0].indexOf(1) !== 5) at = blocks.move(at, at.piece.x + at.piece.shape[0].indexOf(1) < 5 ? 1 : -1)
    expect(blocks.hardDrop(at).level).toBe(2)
    expect(blocks.blocksDelay(2)).toBeLessThan(blocks.blocksDelay(1))
    let full = blocks.newBlocks()
    for (let i = 0; i < 60; i++) full = blocks.hardDrop(full)
    expect(full.status).toBe('over')
  })
})

describe('Memoria', () => {
  const faces = memory.memoryFaces([], '/m.webp', zero)

  it('usa la mascota y portadas publicadas sin repetir; si faltan, íconos', () => {
    const products = [
      { status: 'published', images: [{ thumb: 'a' }] },
      { status: 'published', images: [{ thumb: 'a' }] },
      { status: 'draft', images: [{ thumb: 'b' }] },
      { status: 'published', images: [] },
    ]
    const list = memory.memoryFaces(products, '/m.webp')
    expect(list).toHaveLength(8)
    expect(list.map((f) => f.image).filter(Boolean)).toEqual(['/m.webp', 'a'])
  })

  it('reparte 16 cartas: cada figura dos veces', () => {
    const ids = memory.newMemory(faces).cards.map((c) => c.face.id).sort((a, b) => a - b)
    expect(ids).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7])
  })

  it('dos iguales se quedan; dos distintas cuentan un movimiento, bloquean y se tapan', () => {
    const state = memory.newMemory(faces)
    const a = 0
    const b = state.cards.findIndex((c, i) => i !== a && c.face.id === state.cards[a].face.id)
    const other = state.cards.findIndex((c) => c.face.id !== state.cards[a].face.id)
    const match = memory.flip(memory.flip(state, a), b)
    expect(match.moves).toBe(1)
    expect(match.cards[a].done && match.cards[b].done).toBe(true)
    const miss = memory.flip(memory.flip(state, a), other)
    expect(miss.moves).toBe(1)
    expect(memory.flip(miss, b)).toBe(miss)
    expect(memory.hidePair(miss).cards.some((c) => c.up)).toBe(false)
    expect(memory.flip(memory.flip(state, a), a).moves).toBe(0) // la misma carta no cuenta
  })

  it('gana con los 8 pares', () => {
    let s = memory.newMemory(faces)
    for (let id = 0; id < 8; id++) s.cards.forEach((c, i) => { if (c.face.id === id) s = memory.flip(s, i) })
    expect(s).toMatchObject({ status: 'won', moves: 8 })
  })
})

describe('Récords vv:arcade:*', () => {
  beforeEach(() => {
    localStorage.clear()
    forgetRecords()
  })
  afterEach(() => vi.restoreAllMocks())

  it('puntaje: gana el mayor; tiempo y movimientos: el menor', () => {
    expect([saveRecord('snake', 50), saveRecord('snake', 40), saveRecord('snake', 60)]).toEqual([true, false, true])
    expect([saveRecord('memory', 20), saveRecord('memory', 25), saveRecord('memory', 12)]).toEqual([true, false, true])
    expect(JSON.parse(localStorage.getItem('vv:arcade:snake'))).toBe(60)
    expect(JSON.parse(localStorage.getItem(recordKey('memory')))).toBe(12)
    expect(saveRecord('blocks', 0)).toBe(false)
  })

  it('con localStorage bloqueado o dañado no falla y conserva el récord en la visita', () => {
    localStorage.setItem('vv:arcade:mines', '{roto')
    expect(readRecord('mines')).toBeNull()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('bloqueado') })
    expect(saveRecord('mines', 30)).toBe(true)
    expect(readRecord('mines')).toBe(30)
  })
})
