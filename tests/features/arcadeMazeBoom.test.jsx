// Come-Fichas y Muro Boom: reglas puras (laberinto, cápsulas, choques, explosión en cruz, victoria y derrota) y su
// integración con la consola (controles, pausa, récords).
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Arcade from '../../src/features/arcade/Arcade.jsx'
import { forgetRecords } from '../../src/features/arcade/records.js'
import * as maze from '../../src/features/arcade/logic/maze.js'
import * as boom from '../../src/features/arcade/logic/boom.js'
import { renderOn } from './arcadeHelpers.jsx'

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const never = () => 0.999
const run = (step, s, n, held, rng = never) => {
  let next = s
  for (let i = 0; i < n; i++) next = step(next, held, rng)
  return next
}
/** Primer paso del camino más corto desde `from` hasta una casilla que cumpla `goal`; null si ya está o no hay. */
function firstStep(from, goal, neighbours) {
  const seen = new Set([`${from.x},${from.y}`])
  let queue = [{ ...from, first: null }]
  while (queue.length) {
    const later = []
    for (const c of queue) {
      if (goal(c)) return c.first
      for (const { dir, x, y } of neighbours(c)) {
        if (seen.has(`${x},${y}`)) continue
        seen.add(`${x},${y}`)
        later.push({ x, y, first: c.first ?? dir })
      }
    }
    queue = later
  }
  return null
}

describe('Come-Fichas: laberintos', () => {
  const { MAPS, SIZE } = maze
  const wrap = (n) => (n + SIZE) % SIZE
  const open = (map, x, y) => !'#-_'.includes(map[y]?.[wrap(x)] ?? '#')
  const exits = (map, { x, y }) => Object.entries(maze.DIRS).map(([dir, [dx, dy]]) => ({ dir, x: wrap(x + dx), y: y + dy })).filter((c) => open(map, c.x, c.y))

  it.each(MAPS.map((m, i) => [i + 1, m]))('laberinto %i: 15 × 15, todas las fichas se alcanzan y no hay callejones sin salida', (_, map) => {
    expect(map).toHaveLength(SIZE)
    expect(map.every((r) => r.length === SIZE)).toBe(true)
    const seen = new Set()
    const queue = [maze.START]
    while (queue.length) {
      const c = queue.pop()
      if (seen.has(`${c.x},${c.y}`)) continue
      seen.add(`${c.x},${c.y}`)
      expect(exits(map, c).length).toBeGreaterThanOrEqual(2)
      queue.push(...exits(map, c))
    }
    const floor = map.flatMap((r, y) => [...r].flatMap((c, x) => ('.o'.includes(c) ? [`${x},${y}`] : [])))
    expect([...seen].sort()).toEqual(floor.sort())
    expect(map.join('').match(/o/g)).toHaveLength(4)
    expect(map[maze.NEST.y][maze.NEST.x]).toBe('_')
    expect(open(map, maze.BONUS_AT.x, maze.BONUS_AT.y)).toBe(true)
  })

  /** Partida lista (sin respiro) y sin polillas, salvo las indicadas. */
  const game = (patch = {}) => ({ ...maze.newMaze(), hold: 0, foes: [], ...patch })
  const foe = (x, y, extra = {}) => ({ id: 0, x, y, dir: null, p: 0, out: 0, scared: false, ...extra })
  const at = (x, y) => ({ x, y, dir: null, p: 0 })

  it('empieza con 3 vidas, un respiro inicial y las polillas en el nido', () => {
    const s = maze.newMaze()
    expect(s).toMatchObject({ lives: 3, level: 1, score: 0, status: 'playing', vin: maze.START })
    expect(s.foes).toHaveLength(maze.foeCount(1))
    expect(s.foes.every((f) => f.x === maze.NEST.x && f.y === maze.NEST.y && f.out > 0)).toBe(true)
    const waited = run(maze.step, maze.steer(s, 'left'), maze.HOLD)
    expect(waited.vin).toMatchObject(maze.START)
    expect(run(maze.step, waited, 20).vin.x).toBeLessThan(maze.START.x)
  })

  it('Vin come al pasar, no atraviesa muros y guarda el giro pedido hasta el cruce', () => {
    const s = run(maze.step, maze.steer(game({ vin: at(1, 1) }), 'right'), 10)
    expect(s).toMatchObject({ eaten: 1, score: maze.COIN_POINTS, vin: { x: 2, y: 1 } })
    const wall = run(maze.step, maze.steer(game({ vin: at(1, 1) }), 'up'), 30)
    expect(wall.vin).toEqual(at(1, 1))
    const turned = run(maze.step, maze.steer(s, 'down'), 20) // en la 3 está el pasillo hacia abajo
    expect(turned.vin).toMatchObject({ x: 3, dir: 'down' })
  })

  it('media vuelta a mitad de casilla, y la salida lateral lo lleva al otro lado', () => {
    const half = run(maze.step, maze.steer(game({ vin: at(1, 1) }), 'right'), 5)
    expect(half.vin.p).toBeGreaterThan(0.4)
    const back = run(maze.step, maze.steer(half, 'left'), 6)
    expect(maze.place(back.vin).x).toBeCloseTo(1)
    const through = run(maze.step, maze.steer(game({ vin: at(0, 7) }), 'left'), 10)
    expect(through.vin).toMatchObject({ x: maze.SIZE - 1, y: 7 })
  })

  it('no entra en el nido', () => {
    expect(run(maze.step, maze.steer(game({ vin: at(7, 5) }), 'down'), 30).vin).toEqual(at(7, 5))
  })

  it('la cápsula asusta a todas un rato corto; atrapadas seguidas valen cada vez más y vuelven al nido', () => {
    let s = game({ vin: at(1, 1), foes: [foe(13, 13, { id: 0, out: 999 }), foe(13, 13, { id: 1, out: 999 })] })
    s = run(maze.step, maze.steer(s, 'down'), 10)
    expect(s).toMatchObject({ powered: 1, score: maze.CAPSULE_POINTS })
    expect(s.foes.every((f) => f.scared)).toBe(true)
    expect(run(maze.step, s, maze.powerSteps(1)).foes.some((f) => f.scared)).toBe(false)

    const met = maze.step(game({ vin: at(1, 5), power: 50, foes: [foe(1, 5, { id: 0, scared: true }), foe(1, 5, { id: 1, scared: true })] }), {}, never)
    expect(met).toMatchObject({ caught: 2, lives: 3, score: maze.CATCH_POINTS * 3 })
    expect(met.foes.every((f) => f.x === maze.NEST.x && f.y === maze.NEST.y && !f.scared && f.out > 0)).toBe(true)
  })

  it('choques justos: solo cuando se enciman, también a través de la salida lateral', () => {
    expect(maze.touches(at(3, 1), at(4, 1))).toBe(false)
    expect(maze.touches({ ...at(3, 1), dir: 'right', p: 0.5 }, at(4, 1))).toBe(true)
    expect(maze.touches({ ...at(0, 7), dir: 'left', p: 0.6 }, at(maze.SIZE - 1, 7))).toBe(true)
  })

  it('chocar cuesta una vida, conserva lo comido y da un respiro; sin vidas, fin', () => {
    const tiles = maze.newMaze().tiles.map((c, i) => (i < 40 ? null : c))
    const hit = maze.step(game({ tiles, vin: at(1, 5), foes: [foe(1, 5)] }), {}, never)
    expect(hit).toMatchObject({ lives: 2, vin: maze.START, hold: maze.HOLD, status: 'playing' })
    expect(hit.tiles).toBe(tiles)
    const over = maze.step(game({ lives: 1, vin: at(1, 5), foes: [foe(1, 5)] }), {}, never)
    expect(over).toMatchObject({ lives: 0, status: 'over' })
    expect(maze.step(over)).toBe(over)
    expect(maze.steer(over, 'up')).toBe(over)
  })

  it('a mitad del tablero sale el premio; recogerlo suma', () => {
    const s = game({ vin: at(1, 1) })
    const half = run(maze.step, maze.steer({ ...s, left: Math.floor(s.total / 2) + 1 }, 'right'), 10)
    expect(half.bonus).toBeGreaterThan(0)
    const got = run(maze.step, maze.steer({ ...half, vin: at(7, 10) }, 'down'), 10)
    expect(got).toMatchObject({ treats: 1, bonus: 0 })
    expect(got.score - half.score).toBe(maze.BONUS_POINTS + maze.COIN_POINTS)
  })

  it('la última ficha gana el tablero: siguiente nivel, otro laberinto, mismas vidas', () => {
    const tiles = maze.newMaze().tiles.map((_, i) => (i === maze.SIZE + 2 ? '.' : null))
    const s = run(maze.step, maze.steer(game({ tiles, left: 1, total: 200, lives: 2, vin: at(1, 1) }), 'right'), 10)
    expect(s).toMatchObject({ level: 2, lives: 2, score: maze.COIN_POINTS + maze.CLEAR_POINTS, vin: maze.START })
    expect(s.hold).toBeGreaterThan(0)
    expect(s.left).toBeGreaterThan(50)
    expect(maze.mapFor(2)).not.toBe(maze.mapFor(1))
  })

  it('cada nivel es más rápido, con tope, y Vin siempre corre más que las polillas', () => {
    for (let level = 1; level < 30; level++) {
      expect(maze.foeSpeed(level + 1)).toBeGreaterThanOrEqual(maze.foeSpeed(level))
      expect(maze.powerSteps(level + 1)).toBeLessThanOrEqual(maze.powerSteps(level))
      expect(maze.vinSpeed(level)).toBeGreaterThan(maze.foeSpeed(level))
    }
    expect(maze.foeSpeed(2)).toBeGreaterThan(maze.foeSpeed(1))
  })

  it.each([1, 2, 3, 4])('semilla %i: se puede ganar (quien esquiva y va a la ficha más cercana limpia el tablero)', (seed) => {
    const rng = seeded(seed)
    let s = maze.newMaze()
    for (let i = 0; i < 60 * 600 && s.level < 2 && s.status === 'playing'; i++) {
      const map = maze.mapFor(s.level)
      const { vin } = s
      const from = vin.p > 0 ? { x: wrap(vin.x + maze.DIRS[vin.dir][0]), y: vin.y + maze.DIRS[vin.dir][1] } : { x: vin.x, y: vin.y }
      const risky = (c) => s.foes.some((f) => f.out === 0 && !f.scared && Math.hypot(maze.place(f).x - c.x, maze.place(f).y - c.y) < 2.6)
      const near = (c) => Math.min(...s.foes.map((f) => Math.hypot(f.x - c.x, f.y - c.y)))
      const dir = firstStep(from, (c) => s.tiles[c.y * SIZE + c.x] && (c.x !== vin.x || c.y !== vin.y), (c) => exits(map, c).filter((n) => !risky(n)))
        ?? exits(map, vin.p > 0.5 ? from : vin).sort((c, d) => near(d) - near(c))[0].dir
      s = maze.step(maze.steer(s, dir), {}, rng)
    }
    expect(s.level).toBe(2)
  })

  it('quedarse quieto termina la partida', () => {
    expect(run(maze.step, maze.newMaze(), 60 * 300, {}, seeded(5)).status).toBe('over')
  })
})

describe('Muro Boom: reglas', () => {
  const { SIZE, HOME } = boom
  const noBricks = Array(SIZE * SIZE).fill(false)
  const withBricks = (...cells) => noBricks.map((_, i) => cells.some(([x, y]) => y * SIZE + x === i))
  const foe = (x, y, extra = {}) => ({ id: 0, x, y, from: { x: 10, y: 0 }, dir: 'up', wait: 9999, ...extra })
  /** Arena vacía, sin escudo, con una pelusa quieta y lejos (si no hay ninguna, se gana). */
  const game = (patch = {}) => ({ ...boom.newBoom(1, {}, never), bricks: noBricks, foes: [foe(10, 0)], shield: 0, ...patch })
  const cells = (list) => list.map(({ x, y }) => `${x},${y}`).sort()

  it('zona segura: sin ladrillos junto a la salida ni pelusas cerca, y ninguna nace encerrada', () => {
    const rng = seeded(4)
    for (let level = 1; level <= 12; level++) {
      for (let n = 0; n < 40; n++) {
        const s = boom.newBoom(level, {}, rng)
        const far = (c) => Math.abs(c.x - HOME.x) + Math.abs(c.y - HOME.y)
        for (const [x, y] of [[0, 10], [1, 10], [2, 10], [0, 9], [0, 8]]) expect(boom.canEnter(s, x, y)).toBe(true)
        expect(s.foes).toHaveLength(boom.foeCount(level))
        expect(new Set(cells(s.foes)).size).toBe(s.foes.length)
        for (const f of s.foes) {
          expect(far(f)).toBeGreaterThanOrEqual(boom.SAFE_FOES)
          expect(boom.isPillar(f.x, f.y) || boom.hasBrick(s, f.x, f.y)).toBe(false)
          expect(Object.values(boom.DIRS).some(([dx, dy]) => boom.canEnter(s, f.x + dx, f.y + dy))).toBe(true)
        }
        // desde la salida siempre hay dónde refugiarse, aun con el alcance máximo
        expect(cells(boom.blastCells(s, { x: 2, y: 10, range: boom.MAX_RANGE }))).not.toContain('0,9')
      }
    }
    expect(boom.newBoom().shield).toBeGreaterThan(0)
  })

  it('la cruceta avanza una casilla; bordes, pilares, ladrillos y petardos cierran el paso', () => {
    const s = game({ bricks: withBricks([0, 9]) })
    expect(boom.steer(s, 'right').me).toEqual({ x: 1, y: 10 })
    expect(boom.steer(s, 'left')).toBe(s)
    expect(boom.steer(s, 'up')).toBe(s) // ladrillo
    expect(boom.steer(game({ me: { x: 1, y: 10 } }), 'up').me).toEqual({ x: 1, y: 10 }) // pilar
    const away = boom.steer(boom.drop(game()), 'right') // de encima del petardo sí se sale
    expect(away.me).toEqual({ x: 1, y: 10 })
    expect(boom.steer(away, 'left')).toBe(away)
    expect(run(boom.step, game(), boom.MOVE_EVERY * 2 + 1, { dir: 'right' }).me.x).toBe(3) // mantenida
  })

  it('la explosión sale en cruz: el pilar la detiene y el ladrillo la detiene y se rompe', () => {
    const s = game({ bricks: withBricks([4, 6], [4, 7]) })
    expect(cells(boom.blastCells(s, { x: 4, y: 4, range: 4 }))).toEqual(cells(
      [[4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [4, 5], [4, 6], [3, 4], [2, 4], [1, 4], [0, 4], [5, 4], [6, 4], [7, 4], [8, 4]].map(([x, y]) => ({ x, y })),
    ))
    expect(cells(boom.blastCells(s, { x: 4, y: 3, range: 3 }))).not.toContain('3,3') // pilares a los lados
    const after = boom.step(game({ bricks: s.bricks, bombs: [{ id: 1, x: 4, y: 4, fuse: 1, range: 4 }] }), {}, never)
    expect(boom.hasBrick(after, 4, 6)).toBe(false)
    expect(boom.hasBrick(after, 4, 7)).toBe(true)
    expect(after).toMatchObject({ score: boom.BRICK_POINTS, blasts: 1, bombs: [] })
  })

  it('la mecha dura lo suyo, un petardo por vez, y el fuego se apaga', () => {
    let s = boom.drop(game())
    expect(boom.drop(s)).toBe(s)
    expect(boom.drop(boom.steer(s, 'right')).bombs).toHaveLength(1)
    s = { ...s, me: { x: 4, y: 8 } }
    s = run(boom.step, s, boom.FUSE - 1)
    expect(s.bombs).toHaveLength(1)
    s = boom.step(s, {}, never)
    expect(s.bombs).toHaveLength(0)
    expect(s.flames).toHaveLength(3) // en la esquina: centro, arriba y derecha
    expect(run(boom.step, s, boom.FLAME).flames).toHaveLength(0)
  })

  it('un petardo alcanzado explota en cadena', () => {
    const s = boom.step(game({ me: { x: 0, y: 0 }, bombs: [{ id: 1, x: 4, y: 4, fuse: 1, range: 2 }, { id: 2, x: 6, y: 4, fuse: 100, range: 1 }] }), {}, never)
    expect(s.bombs).toHaveLength(0)
    expect(cells(s.flames)).toContain('7,4')
  })

  it('el fuego y las pelusas cuestan una vida; con escudo no; sin vidas, fin', () => {
    const flames = [{ x: 4, y: 4, t: 10 }]
    const me = { x: 4, y: 4 }
    expect(boom.step(game({ me, flames }), {}, never)).toMatchObject({ lives: 2, me: HOME, shield: boom.SHIELD })
    expect(boom.step(game({ me, foes: [foe(4, 4)] }), {}, never).lives).toBe(2)
    expect(boom.steer(game({ me, foes: [foe(4, 5)] }), 'down').lives).toBe(2)
    expect(boom.step(game({ me, flames, shield: 9 }), {}, never).lives).toBe(3)
    const over = boom.step(game({ me, flames, lives: 1 }), {}, never)
    expect(over).toMatchObject({ lives: 0, status: 'over' })
    expect(boom.step(over)).toBe(over)
    expect(boom.drop(over)).toBe(over)
    expect(boom.steer(over, 'up')).toBe(over)
  })

  it('al volver a la salida, las pelusas cercanas regresan a su rincón', () => {
    const s = boom.step(game({ me: { x: 4, y: 4 }, flames: [{ x: 4, y: 4, t: 10 }], foes: [foe(2, 10)] }), {}, never)
    expect(s.foes[0]).toMatchObject({ x: 10, y: 0 })
  })

  it('un ladrillo puede esconder un premio: más petardos o más alcance, con tope', () => {
    const lucky = boom.step(game({ me: { x: 0, y: 0 }, bricks: withBricks([5, 4]), bombs: [{ id: 1, x: 4, y: 4, fuse: 1, range: 1 }] }), {}, () => 0)
    expect(lucky.gifts).toEqual([{ x: 5, y: 4, kind: 'bomb' }])
    const take = (kind, patch) => boom.steer(game({ gifts: [{ x: 1, y: 10, kind }], ...patch }), 'right')
    expect(take('bomb')).toMatchObject({ maxBombs: 2, range: 1, gifts: [], gifted: 1, score: boom.GIFT_POINTS })
    expect(take('range')).toMatchObject({ maxBombs: 1, range: 2 })
    expect(take('range', { range: boom.MAX_RANGE }).range).toBe(boom.MAX_RANGE)
    expect(take('bomb', { maxBombs: boom.MAX_BOMBS }).maxBombs).toBe(boom.MAX_BOMBS)
  })

  it('despejar la arena pasa de nivel con las mejoras puestas', () => {
    const s = game({ me: { x: 0, y: 0 }, foes: [foe(5, 4)], lives: 2, range: 2, maxBombs: 3, bombs: [{ id: 1, x: 4, y: 4, fuse: 1, range: 1 }] })
    const won = boom.step(s, {}, seeded(3))
    expect(won).toMatchObject({ level: 2, lives: 2, range: 2, maxBombs: 3, kills: 1, me: HOME, score: boom.FOE_POINTS + boom.CLEAR_POINTS })
    expect(won.foes).toHaveLength(boom.foeCount(2))
    for (let level = 1; level < 15; level++) expect(boom.foeMoveEvery(level + 1)).toBeLessThanOrEqual(boom.foeMoveEvery(level))
  })

  it.each([1, 2, 3, 4])('semilla %i: se puede ganar (quien se aleja de su petardo llega al nivel 3)', (seed) => {
    const rng = seeded(seed)
    let s = boom.newBoom(1, {}, rng)
    const near = (c, d) => s.foes.some((f) => Math.abs(f.x - c.x) + Math.abs(f.y - c.y) <= d)
    const hot = (state) => new Set([...state.flames, ...state.bombs.flatMap((b) => boom.blastCells(state, b))].map((c) => `${c.x},${c.y}`))
    const around = (gap) => (c) => Object.entries(boom.DIRS).map(([dir, [dx, dy]]) => ({ dir, x: c.x + dx, y: c.y + dy })).filter((n) => boom.canEnter(s, n.x, n.y) && !near(n, gap))
    const go = (dir) => { if (dir) s = boom.steer(s, dir) }
    for (let i = 0; i < 60 * 600 && s.level < 3 && s.status === 'playing'; i++) {
      if (i % 10 === 0) {
        const danger = hot(s)
        const safe = (c) => !danger.has(`${c.x},${c.y}`)
        const reach = (c) => boom.blastCells(s, { ...c, range: s.range })
        const foeInReach = (c) => reach(c).some((b) => near(b, 0))
        const brickInReach = (c) => reach(c).some((b) => boom.hasBrick(s, b.x, b.y))
        const calm = (c) => around(1)(c).filter(safe)
        const armed = boom.drop(s)
        const armedDanger = hot(armed)
        const canFlee = !s.bombs.length && !s.flames.length && firstStep(s.me, (c) => !armedDanger.has(`${c.x},${c.y}`), around(1))
        if (!safe(s.me)) go(firstStep(s.me, safe, around(1)) ?? firstStep(s.me, safe, around(0)))
        else if (canFlee && foeInReach(s.me)) s = armed
        else if (near(s.me, 1)) go(calm(s.me)[0]?.dir)
        else if (!s.bombs.length && !s.flames.length) {
          const hunt = firstStep(s.me, foeInReach, calm)
          if (canFlee && !hunt && brickInReach(s.me)) s = armed
          else go(hunt ?? firstStep(s.me, (c) => (c.x !== s.me.x || c.y !== s.me.y) && brickInReach(c), calm))
        }
      }
      s = boom.step(s, {}, rng)
    }
    expect(s.level).toBe(3)
  })
})

describe('los dos en la consola', () => {
  const status = () => screen.getByTestId('arcade-screen').dataset.status
  const key = (k) => fireEvent.keyDown(document.activeElement, { key: k })
  const keyUp = (k) => fireEvent.keyUp(document.activeElement, { key: k })
  const tap = (k) => { key(k); keyUp(k) }
  const tick = (ms) => act(() => vi.advanceTimersByTime(ms))
  const lives = () => screen.getByTestId('arcade-lives').querySelector('[data-lives]')
  const vin = () => { const { x, y } = screen.getByTestId('maze-vin').dataset; return [Number(x), Number(y)] }
  const me = () => { const { x, y } = screen.getByTestId('boom-me').dataset; return [Number(x), Number(y)] }
  const swipe = (board, dx, dy) => {
    // jsdom no tiene PointerEvent: sin esto se pierden las coordenadas
    const point = (type, x, y) => fireEvent(board, new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, buttons: 1 }))
    point('pointerdown', 100, 100)
    if (dx || dy) point('pointermove', 100 + dx, 100 + dy)
    point('pointerup', 100 + dx, 100 + dy)
  }
  const open = (id) => {
    renderOn(<Arcade />)
    fireEvent.click(screen.getByTestId(`arcade-game-${id}`))
    tap('Enter')
    expect(status()).toBe('playing')
  }

  beforeEach(() => {
    localStorage.clear()
    forgetRecords()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
    vi.spyOn(Math, 'random').mockReturnValue(0.999)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('Come-Fichas: flechas, WASD, cruceta y deslizar mueven a Vin; comer suma; el botón pausa', () => {
    open('maze')
    expect(lives()).toHaveAttribute('data-lives', '3')
    tick(1000)
    const coins = screen.getAllByTestId('maze-coin').length
    tap('ArrowLeft')
    tick(500)
    expect(vin()[0]).toBeLessThan(maze.START.x)
    expect(screen.getAllByTestId('maze-coin').length).toBeLessThan(coins)
    expect(Number(screen.getByTestId('arcade-score').textContent)).toBeGreaterThan(0)
    const [x] = vin()
    tap('d')
    tick(300)
    expect(vin()[0]).toBeGreaterThan(x)
    const [x2] = vin()
    swipe(screen.getByTestId('maze-board'), -40, 3)
    tick(300)
    expect(vin()[0]).toBeLessThan(x2)
    tap(' ')
    expect(status()).toBe('paused')
    const at = vin()
    tick(3000)
    expect(vin()).toEqual(at)
    tap(' ')
    expect(status()).toBe('playing')
  })

  it('Come-Fichas: sin vidas termina, guarda el récord local', () => {
    Math.random.mockImplementation(seeded(5))
    open('maze')
    tick(1000)
    tap('ArrowLeft')
    for (let i = 0; i < 300 && status() === 'playing'; i++) tick(1000)
    expect(status()).toBe('over')
    expect(localStorage.getItem('vv:arcade:maze')).toBe(screen.getByTestId('arcade-score').textContent)
  })

  it('Muro Boom: la cruceta mueve, el botón deja un petardo que parpadea y explota en cruz', () => {
    open('boom')
    expect(me()).toEqual([0, 10])
    tap(' ')
    expect(screen.getAllByTestId('boom-bomb')).toHaveLength(1)
    tap('ArrowRight')
    tap('d')
    expect(me()).toEqual([2, 10])
    tick(1700)
    expect(screen.getByTestId('boom-bomb')).toHaveAttribute('data-hot')
    tick(600)
    expect(screen.queryByTestId('boom-bomb')).toBeNull()
    expect(screen.getAllByTestId('boom-flame')).toHaveLength(3)
    expect(lives()).toHaveAttribute('data-lives', '3')
    tap('p')
    expect(status()).toBe('paused')
  })

  it('Muro Boom: deslizar mueve y tocar deja el petardo; quedarse encima cuesta la partida y guarda el récord', () => {
    open('boom')
    swipe(screen.getByTestId('boom-board'), 40, 0)
    expect(me()).toEqual([1, 10])
    expect(screen.queryByTestId('boom-bomb')).toBeNull()
    swipe(screen.getByTestId('boom-board'), 0, 0)
    expect(screen.getAllByTestId('boom-bomb')).toHaveLength(1)
    tick(2300)
    expect(lives()).toHaveAttribute('data-lives', '2')
    for (let i = 0; i < 40 && status() === 'playing'; i++) {
      tap(' ')
      tick(1000)
    }
    expect(status()).toBe('over')
    expect(localStorage.getItem('vv:arcade:boom')).toBeNull() // 0 puntos no es récord
  })
})
