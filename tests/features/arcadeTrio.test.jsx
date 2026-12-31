// Tanques, Barreras y Salto con Vin: reglas puras (colisiones, oleadas, aberturas, salto y separación justa) y su
// integración con la consola (menú de 16, controles, vidas, récords).
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Arcade, { GAMES, MENU_COLS } from '../../src/features/arcade/Arcade.jsx'
import { GAME_ICONS } from '../../src/features/arcade/ArcadeIcons.jsx'
import { moveMenu } from '../../src/features/arcade/hooks.js'
import { RECORD_KIND, forgetRecords } from '../../src/features/arcade/records.js'
import * as tanks from '../../src/features/arcade/logic/tanks.js'
import * as cross from '../../src/features/arcade/logic/cross.js'
import * as jump from '../../src/features/arcade/logic/jump.js'
import { BRAND } from '../../src/shared/brand.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'
import { renderOn } from './arcadeHelpers.jsx'

const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const never = () => 0.999 // rng que no gira, no dispara al azar ni hace aparecer obstáculos dobles

describe('Tanques', () => {
  const quiet = (patch = {}) => ({ ...tanks.newTanks(), pending: 0, spawnCool: 999, shield: 0, ...patch })
  const foe = (x, y, dir = 'down', extra = {}) => ({ id: x * 100 + y, x, y, dir, wait: 999, cool: 999, ...extra })

  it('empieza con 3 vidas, nivel 1 y la oleada esperando', () => {
    const s = tanks.newTanks()
    expect(s).toMatchObject({ lives: 3, level: 1, score: 0, status: 'playing', me: { ...tanks.HOME, dir: 'up' } })
    expect(s.pending).toBe(tanks.waveSize(1))
  })

  it('la cruceta gira y avanza una casilla; los bordes no se cruzan', () => {
    let s = quiet()
    s = tanks.steer(s, 'left')
    expect(s.me).toMatchObject({ x: tanks.HOME.x - 1, y: tanks.HOME.y, dir: 'left' })
    s = tanks.steer(s, 'down') // ya está en la fila de abajo: solo gira
    expect(s.me).toMatchObject({ y: tanks.HOME.y, dir: 'down' })
  })

  it('una bala propia destruye al enemigo: puntos, explosión y conteo', () => {
    let s = quiet({ foes: [foe(6, 8)], pending: 3 }) // quedan más en la oleada: no hay bono todavía
    s = tanks.fire(s)
    expect(s.bullets).toHaveLength(1)
    expect(tanks.fire(s).bullets).toHaveLength(1) // una bala a la vez
    for (let i = 0; i < 40 && s.kills === 0; i++) s = tanks.step(s, {}, never)
    expect(s.kills).toBe(1)
    expect(s.foes).toHaveLength(0)
    expect(s.score).toBe(tanks.FOE_POINTS)
    expect(s.booms.length).toBeGreaterThan(0)
  })

  it('con el cañón contra el borde no sale ninguna bala', () => {
    const s = quiet({ me: { x: 6, y: 0, dir: 'up' } })
    expect(tanks.fire(s).bullets).toHaveLength(0)
  })

  it('un disparo enemigo quita una vida, devuelve a la base con escudo; con escudo no pasa nada', () => {
    const shot = { x: 6, y: 11, dir: 'down', from: 'foe', wait: 1 }
    const hit = tanks.step(quiet({ bullets: [shot] }), {}, never)
    expect(hit.lives).toBe(2)
    expect(hit.me).toMatchObject(tanks.HOME)
    expect(hit.shield).toBeGreaterThan(0)
    expect(hit.booms).toHaveLength(1)
    const safe = tanks.step(quiet({ bullets: [shot], shield: 50 }), {}, never)
    expect(safe.lives).toBe(3)
  })

  it('chocar contra un tanque enemigo también cuesta una vida; sin vidas, fin', () => {
    const crash = tanks.steer(quiet({ foes: [foe(6, 11)] }), 'up')
    expect(crash.lives).toBe(2)
    expect(crash.foes).toHaveLength(0) // la base queda despejada
    const last = tanks.steer(quiet({ lives: 1, foes: [foe(6, 11)] }), 'up')
    expect(last).toMatchObject({ lives: 0, status: 'over' })
  })

  it('dos balas que se cruzan se anulan', () => {
    const s = tanks.step(quiet({
      bullets: [{ x: 6, y: 5, dir: 'up', from: 'me', wait: 1 }, { x: 6, y: 3, dir: 'down', from: 'foe', wait: 1 }],
    }), {}, never)
    expect(s.bullets).toHaveLength(0)
  })

  it('limpiar la oleada sube de nivel con bono y trae una oleada más grande', () => {
    const s = tanks.step(quiet({ score: 40 }), {}, never)
    expect(s.level).toBe(2)
    expect(s.score).toBe(40 + tanks.WAVE_BONUS)
    expect(s.pending).toBe(tanks.waveSize(2))
    expect(s.lives).toBe(3)
  })

  it('la dificultad sube pareja: más enemigos, más a la vez y más rápidos', () => {
    for (let level = 1; level < 12; level++) {
      expect(tanks.waveSize(level + 1)).toBeGreaterThanOrEqual(tanks.waveSize(level))
      expect(tanks.maxOnBoard(level + 1)).toBeGreaterThanOrEqual(tanks.maxOnBoard(level))
      expect(tanks.foeMoveEvery(level + 1)).toBeLessThanOrEqual(tanks.foeMoveEvery(level))
    }
    expect(tanks.foeMoveEvery(99)).toBe(10)
  })

  it('nunca hay dos tanques en la misma casilla ni enemigos que aparezcan pegados al jugador', () => {
    const rng = seeded(5)
    let s = { ...tanks.newTanks(3), shield: 1e9 } // con escudo eterno para observar mucho rato
    for (let i = 0; i < 60 * 120; i++) {
      const before = s.foes.length
      s = tanks.step(s, { action: i % 30 === 0, dir: ['left', 'up', 'right', null][Math.floor(i / 90) % 4] }, rng)
      const cells = [s.me, ...s.foes].map((t) => `${t.x},${t.y}`)
      expect(new Set(cells).size).toBe(cells.length)
      s.foes.forEach((f) => expect(f.x >= 0 && f.x < tanks.SIZE && f.y >= 0 && f.y < tanks.SIZE).toBe(true))
      if (s.foes.length > before) {
        const born = s.foes.at(-1)
        expect(Math.abs(born.x - s.me.x) + Math.abs(born.y - s.me.y)).toBeGreaterThan(2)
      }
    }
    expect(s.kills).toBeGreaterThan(0)
  })
})

describe('Barreras', () => {
  /** Jugador que espera en la fila de descanso a que el hueco de arriba quede (y siga) abierto, y sube. */
  function bot(s) {
    const { x, y } = s
    if (cross.isWallRow(y)) return 'up'
    const w = s.walls[y - 1]
    if (!w) return 'up'
    const stays = !w.solid[(x - w.dir + cross.SIZE) % cross.SIZE]
    if (!w.solid[x] && (stays || w.wait > 7)) return 'up'
    for (let d = 1; d < cross.SIZE; d++) {
      for (const c of [x - d, x + d]) if (c >= 0 && c < cross.SIZE && !w.solid[c]) return c < x ? 'left' : 'right'
    }
    return null
  }
  /** Ancho de cada hueco de un muro (casillas abiertas contiguas, contando la vuelta por el borde). */
  const gaps = (solid) => solid.flatMap((block, i) => {
    if (block || !solid.at(i - 1)) return []
    let n = 1
    while (!solid[(i + n) % solid.length]) n++
    return [n]
  })

  it('4 vidas, nivel 01 y muros en las filas impares entre la salida y la meta', () => {
    const s = cross.newCross()
    expect(s).toMatchObject({ lives: 4, level: 1, y: cross.START, status: 'playing' })
    expect(cross.levelLabel(1)).toBe('01')
    expect(cross.levelLabel(12)).toBe('12')
    expect(cross.WALL_ROWS).toEqual([1, 3, 5, 7, 9])
  })

  it('todo muro, en cualquier nivel y en cualquier momento, tiene huecos de exactamente 2 casillas', () => {
    const rng = seeded(9)
    for (let level = 1; level <= 30; level++) {
      for (let n = 0; n < 50; n++) {
        let solid = cross.makeWall(level, rng)
        expect(solid.filter(Boolean).length).toBeGreaterThanOrEqual(cross.SIZE / 2) // es un muro, no ladrillos sueltos
        for (let k = 0; k < cross.SIZE; k++) {
          expect(gaps(solid)).toEqual(Array(cross.gapCount(level)).fill(2))
          solid = [solid.at(-1), ...solid.slice(0, -1)]
        }
      }
    }
  })

  it('↑ a una abertura avanza y suma; ↑ contra un bloque cuesta una vida y vuelve a la salida', () => {
    const open = Array(cross.SIZE).fill(true)
    open[5] = false
    open[6] = false
    let s = cross.newCross()
    s = { ...s, walls: { ...s.walls, 9: { ...s.walls[9], solid: open, wait: 999 } } }
    const up = cross.move(s, 'up')
    expect(up).toMatchObject({ y: 9, score: cross.ROW_POINTS, lives: 4 })
    const hit = cross.move({ ...s, x: 2 }, 'up')
    expect(hit).toMatchObject({ y: cross.START, lives: 3 })
    expect(hit.flash.kind).toBe('hit')
  })

  it('↓ retrocede sin salir del tablero y ← → no cruzan los bordes', () => {
    const s = cross.newCross()
    expect(cross.move(s, 'down')).toBe(s)
    expect(cross.move({ ...s, x: 0 }, 'left').x).toBe(0)
    expect(cross.move({ ...s, x: cross.SIZE - 1 }, 'right').x).toBe(cross.SIZE - 1)
    const open = { ...s.walls[9], solid: Array(cross.SIZE).fill(false) }
    const mid = { ...s, y: 8, walls: { ...s.walls, 9: open } }
    expect(cross.move(mid, 'down')).toMatchObject({ y: 9, lives: 4 }) // retroceder un paso también vale
  })

  it('el muro que se corre encima del bloque lo alcanza', () => {
    const s = cross.newCross()
    const solid = Array(cross.SIZE).fill(false)
    solid[s.x - 1] = true // a la izquierda; el muro de la fila 9 avanza a la derecha
    const inGap = { ...s, y: 9, walls: { ...s.walls, 9: { ...s.walls[9], solid, dir: 1, wait: 1 } } }
    const after = cross.step(inGap)
    expect(after).toMatchObject({ lives: 3, y: cross.START })
  })

  it('llegar arriba celebra: nivel siguiente, puntos de cruce y vuelta a la salida', () => {
    let s = cross.newCross()
    s = { ...s, y: 1, best: 1, walls: { ...s.walls, 1: { ...s.walls[1], solid: Array(cross.SIZE).fill(false) } } }
    const won = cross.move(s, 'up')
    expect(won).toMatchObject({ level: 2, y: cross.START, crossed: 1, lives: 4 })
    expect(won.score).toBe(cross.ROW_POINTS + cross.CROSS_POINTS)
    expect(won.flash.kind).toBe('win')
  })

  it('sin vidas, fin de la partida', () => {
    const s = { ...cross.newCross(), lives: 1, x: 0 }
    const solid = Array(cross.SIZE).fill(true)
    const over = cross.move({ ...s, walls: { ...s.walls, 9: { ...s.walls[9], solid } } }, 'up')
    expect(over).toMatchObject({ lives: 0, status: 'over' })
  })

  it('los muros se aceleran con el nivel, con tope', () => {
    for (let level = 1; level < 15; level++) expect(cross.shiftEvery(level + 1)).toBeLessThanOrEqual(cross.shiftEvery(level))
    expect(cross.shiftEvery(99)).toBe(9)
  })

  it.each([1, 2, 3])('semilla %i: siempre hay paso (quien espera su hueco cruza 10 niveles sin chocar)', (seed) => {
    const rng = seeded(seed)
    let s = cross.newCross(1, 0, cross.LIVES, rng)
    let frames = 0
    while (s.level <= 10 && frames < 60 * 600) {
      frames++
      if (frames % 6 === 0) {
        const dir = bot(s)
        if (dir) s = cross.move(s, dir)
      }
      s = cross.step(s)
      expect(s.lives).toBe(cross.LIVES)
    }
    expect(s.level).toBeGreaterThan(10)
  })
})

describe('Salto con Vin', () => {
  const run = (s, n, held = {}) => {
    let next = s
    for (let i = 0; i < n; i++) next = jump.step(next, held, never)
    return next
  }
  /** Salta cada cactus a tiempo y se agacha bajo cada sobre. */
  function bot(s) {
    const speed = jump.runSpeed(s.score)
    const next = s.obstacles.find((o) => o.x + jump.OBSTACLES[o.kind].w > jump.VIN.x)
    if (!next) return {}
    const center = next.x + jump.OBSTACLES[next.kind].w / 2 - (jump.VIN.x + jump.VIN.w / 2)
    if (next.kind === 'flyer') return center < 40 ? { dir: 'down' } : {}
    return center <= speed * (jump.JUMP_V / jump.GRAVITY) ? { dir: 'up' } : {}
  }

  it('salta solo desde el suelo, sube hasta v²/2g y vuelve al suelo tras un salto completo', () => {
    const s = jump.jump(jump.newJump())
    expect(jump.jump(run(s, 3)).jumps).toBe(1) // en el aire no hay doble salto
    let peak = 0
    let air = run(s, 1)
    let frames = 1
    while (air.h > 0 && frames < 200) {
      peak = Math.max(peak, air.h)
      air = run(air, 1)
      frames++
    }
    const apex = (jump.JUMP_V ** 2) / (2 * jump.GRAVITY) // en pasos discretos queda apenas por debajo
    expect(peak).toBeLessThanOrEqual(apex)
    expect(peak).toBeGreaterThan(apex - jump.JUMP_V)
    expect(Math.abs(frames - jump.AIR)).toBeLessThanOrEqual(2)
  })

  it('↓ en el aire hace caer más rápido; en el suelo, agacharse achica a Vin', () => {
    const s = jump.jump(jump.newJump())
    const time = (held) => {
      let n = 0
      let x = run(s, 15)
      while (x.h > 0 && n < 200) {
        x = jump.step(x, held, never)
        n++
      }
      return n
    }
    expect(time({ dir: 'down' })).toBeLessThan(time({}))
    const ducked = jump.step(jump.newJump(), { dir: 'down' }, never)
    expect(ducked.ducking).toBe(true)
    expect(jump.vinBox(ducked).top).toBeLessThan(jump.vinBox(jump.newJump()).top)
  })

  it('los dos obstáculos son distintos: el cactus se salta, el sobre se pasa agachado', () => {
    const at = (kind) => ({ kind, x: jump.VIN.x })
    const standing = jump.newJump()
    const ducking = { ...standing, ducking: true }
    const high = { ...standing, h: 20, vy: 1 }
    expect(jump.hits(standing, at('cactus'))).toBe(true)
    expect(jump.hits(ducking, at('cactus'))).toBe(true)
    expect(jump.hits(high, at('cactus'))).toBe(false)
    expect(jump.hits(standing, at('flyer'))).toBe(true)
    expect(jump.hits(ducking, at('flyer'))).toBe(false)
    expect(jump.OBSTACLES.flyer.lift).toBeGreaterThanOrEqual(jump.VIN.duckH)
    expect(jump.OBSTACLES.flyer.lift).toBeLessThan(jump.VIN.h)
  })

  it('el salto alcanza para el cactus doble desde la velocidad inicial', () => {
    const { w, h } = jump.OBSTACLES.cactus2
    const v = jump.JUMP_V
    const g = jump.GRAVITY
    const above = (2 * Math.sqrt(v * v - 2 * g * h)) / g // pasos por encima de la altura del cactus
    expect(above * jump.START_SPEED).toBeGreaterThan(w + jump.VIN.w)
  })

  it('el hueco entre obstáculos nunca baja del mínimo saltable', () => {
    const rng = seeded(4)
    for (let i = 0; i < 2000; i++) {
      const speed = jump.START_SPEED + (i % 50) * 0.02
      const { gap, kind } = jump.nextObstacle(speed, i, rng)
      expect(gap).toBeGreaterThanOrEqual(jump.minGap(speed))
      expect(jump.OBSTACLES[kind]).toBeDefined()
    }
    let s = jump.newJump()
    const seen = new Set()
    for (let i = 0; i < 60 * 60; i++) {
      s = jump.step(s, bot(s), rng)
      s.obstacles.forEach((o) => seen.add(o.kind))
      const sorted = [...s.obstacles].sort((a, b) => a.x - b.x)
      for (let k = 1; k < sorted.length; k++) {
        const prev = sorted[k - 1]
        expect(sorted[k].x - (prev.x + jump.OBSTACLES[prev.kind].w)).toBeGreaterThanOrEqual(jump.minGap(jump.START_SPEED) - 1)
      }
    }
    expect(seen).toEqual(new Set(['cactus', 'cactus2', 'flyer']))
  })

  it('la velocidad crece con los puntos y tiene tope', () => {
    expect(jump.runSpeed(0)).toBe(jump.START_SPEED)
    expect(jump.runSpeed(200)).toBeGreaterThan(jump.runSpeed(100))
    expect(jump.runSpeed(1e6)).toBe(jump.MAX_SPEED)
  })

  it.each([1, 2, 3, 4])('semilla %i: nunca hay una secuencia imposible (quien juega bien aguanta 3 minutos)', (seed) => {
    const rng = seeded(seed)
    let s = jump.newJump()
    for (let i = 0; i < 60 * 180; i++) s = jump.step(s, bot(s), rng)
    expect(s.status).toBe('playing')
    expect(jump.runSpeed(s.score)).toBe(jump.MAX_SPEED)
  })

  it('chocar termina la partida', () => {
    const s = { ...jump.newJump(), obstacles: [{ kind: 'cactus', x: jump.VIN.x + 2 }] }
    expect(jump.step(s, {}, never).status).toBe('over')
  })
})

describe('menú de 16 juegos', () => {
  it('16 juegos en 4 columnas; la cruceta también recorre una fila incompleta', () => {
    expect(GAMES.map((g) => g.id)).toEqual(['snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill', 'maze', 'boom', 'echo', 'soccer'])
    expect(MENU_COLS).toBe(4)
    expect([8, 9, 10, 11].map((i) => moveMenu(i, 'down', 16, 4))).toEqual([12, 13, 14, 15])
    // el cursor sirve para cualquier cantidad de teclas
    expect([9, 10, 11].map((i) => moveMenu(i, 'down', 15, 3))).toEqual([12, 13, 14])
    // con 14: la última fila son dos teclas centradas
    expect([9, 10, 11].map((i) => moveMenu(i, 'down', 14, 3))).toEqual([12, 12, 13])
    expect([12, 13].map((i) => moveMenu(i, 'up', 14, 3))).toEqual([9, 10])
    expect([6, 7, 8].map((i) => moveMenu(i, 'down', 12, 3))).toEqual([9, 10, 11])
    expect(moveMenu(11, 'up', 12, 3)).toBe(8)
    // con 11: ↓ desde cada columna de la 3.ª fila: izquierda y centro → 9; derecha → 10
    expect([6, 7, 8].map((i) => moveMenu(i, 'down', 11, 3))).toEqual([9, 9, 10])
    expect(moveMenu(9, 'up', 11, 3)).toBe(6)
    expect(moveMenu(10, 'up', 11, 3)).toBe(7)
    expect(moveMenu(9, 'left', 11, 3)).toBe(9)
    expect(moveMenu(10, 'right', 11, 3)).toBe(10)
    expect(moveMenu(10, 'down', 11, 3)).toBe(10)
    expect(moveMenu(2, 'right', 11, 3)).toBe(2)
    expect(moveMenu(0, 'up', 11, 3)).toBe(0)
  })

  it('cada juego nuevo tiene ícono, nombre, ayuda, botón y récord de "más alto"', () => {
    for (const id of ['tanks', 'cross', 'jump', 'fill', 'maze', 'boom', 'echo']) {
      expect(GAME_ICONS[id]).toBeTruthy()
      expect(RECORD_KIND[id]).toBe('high')
      for (const lang of ['es', 'en']) {
        expect(MESSAGES[lang][`arcade.${id}`]).toBeTruthy()
        expect(MESSAGES[lang][`arcade.${id}.hint`]).toBeTruthy()
      }
    }
    const keys = (lang) => Object.keys(MESSAGES[lang]).filter((k) => /^arcade\.(tanks|cross|jump|fill|maze|boom|echo)/.test(k)).sort()
    expect(keys('en')).toEqual(keys('es'))
    expect(keys('es')).toHaveLength(23)
  })

  it('4 filas completas de 4', () => {
    renderOn(<Arcade />)
    const items = screen.getAllByTestId(/^arcade-game-/).map((b) => b.closest('li'))
    expect(items).toHaveLength(16)
    const grid = items[0].closest('ul').style
    expect([grid.gridTemplateColumns, grid.gridTemplateRows]).toEqual(['repeat(4, minmax(0, 1fr))', 'repeat(4, minmax(0, 1fr))'])
    expect(within(screen.getByTestId('arcade-game-echo')).getByText('Eco de Luz')).toBeInTheDocument()
    expect(within(screen.getByTestId('arcade-game-maze')).getByText('Come-Fichas')).toBeInTheDocument()
    expect(within(screen.getByTestId('arcade-game-boom')).getByText('Muro Boom')).toBeInTheDocument()
    expect(within(screen.getByTestId('arcade-game-fill')).getByText('Relleno')).toBeInTheDocument()
    expect(within(screen.getByTestId('arcade-game-jump')).getByText('Salto con Vin')).toBeInTheDocument()
  })
})

describe('los tres en la consola', () => {
  const status = () => screen.getByTestId('arcade-screen').dataset.status
  const key = (k) => fireEvent.keyDown(document.activeElement, { key: k })
  const keyUp = (k) => fireEvent.keyUp(document.activeElement, { key: k })
  const tick = (ms) => act(() => vi.advanceTimersByTime(ms))
  const lives = () => screen.getByTestId('arcade-lives').querySelector('[data-lives]')
  const open = (id) => {
    renderOn(<Arcade />)
    fireEvent.click(screen.getByTestId(`arcade-game-${id}`))
    key('Enter')
    keyUp('Enter')
    expect(status()).toBe('playing')
  }

  beforeEach(() => {
    localStorage.clear()
    forgetRecords()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('Tanques: 3 vidas en el marcador, la cruceta gira el tanque y el botón dispara', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999)
    open('tanks')
    expect(lives()).toHaveAttribute('data-lives', '3')
    expect(lives().querySelectorAll('svg')).toHaveLength(3)
    key('ArrowLeft')
    keyUp('ArrowLeft')
    expect(screen.getByTestId('tanks-me')).toHaveAttribute('data-dir', 'left')
    key(' ')
    keyUp(' ')
    expect(screen.getAllByTestId('tanks-bullet')).toHaveLength(1)
    tick(3000)
    expect(screen.getAllByTestId('tanks-foe').length).toBeGreaterThan(0)
    key('p')
    expect(status()).toBe('paused')
  })

  it('Barreras: 4 vidas, nivel 01, ↑ contra un bloque cuesta una vida y Vin se asusta', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.65) // huecos en las casillas 7-8 y 1-2: el centro queda tapado
    renderOn(<Arcade />)
    fireEvent.click(screen.getByTestId('arcade-game-cross'))
    tick(2000) // en la pantalla de inicio (los muros quietos): el saludo de encendido de Vin no se deja interrumpir
    key('Enter')
    keyUp('Enter')
    expect(status()).toBe('playing')
    expect(lives()).toHaveAttribute('data-lives', '4')
    expect(lives().querySelectorAll('svg')).toHaveLength(4)
    expect(screen.getByTestId('arcade-level')).toHaveTextContent('01')
    // el jugador es Vin (la mascota activa), en su casilla de salida
    const me = screen.getByTestId('cross-me')
    expect(me.tagName).toBe('IMG')
    expect(Object.values(BRAND.mascots)).toContain(me.getAttribute('src'))
    expect(me).toHaveAttribute('data-x', '5')
    expect(me).toHaveAttribute('data-y', String(cross.START))
    expect(parseFloat(me.style.width)).toBeCloseTo(100 / cross.SIZE)
    tick(400) // termina el sonido de inicio (350 ms), antes de que el muro de abajo se corra
    key('ArrowUp')
    keyUp('ArrowUp')
    expect(lives()).toHaveAttribute('data-lives', '3')
    expect(screen.getByTestId('cross-flash')).toHaveAttribute('data-kind', 'hit')
    expect(screen.getByTestId('vin-line')).toHaveTextContent('¡Uy, casi!')
  })

  it('Salto con Vin: tocar la pantalla salta, ↓ agacha, chocar termina y guarda el récord', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999)
    open('jump')
    const vin = () => screen.getByTestId('jump-vin')
    fireEvent.pointerDown(screen.getByTestId('jump-board'))
    tick(100)
    expect(vin()).toHaveAttribute('data-air')
    tick(1500)
    expect(vin()).not.toHaveAttribute('data-air')
    key('ArrowDown')
    tick(100)
    expect(vin()).toHaveAttribute('data-ducking')
    keyUp('ArrowDown')
    tick(100)
    expect(vin()).not.toHaveAttribute('data-ducking')
    for (let i = 0; i < 100 && status() === 'playing'; i++) tick(200)
    expect(status()).toBe('over')
    const score = Number(screen.getByTestId('arcade-score').textContent)
    expect(score).toBeGreaterThan(0)
    expect(localStorage.getItem('vv:arcade:jump')).toBe(String(score))
  })

  it('un récord guardado roto no rompe el juego', () => {
    localStorage.setItem('vv:arcade:tanks', '{roto')
    localStorage.setItem('vv:arcade:cross', '-5')
    open('tanks')
    expect(status()).toBe('playing')
  })
})
