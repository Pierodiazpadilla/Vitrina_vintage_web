// Rompebloques, Autopista, Defensa espacial y Rebote vs Vin: reglas puras y su integración con la consola.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Arcade from '../../src/features/arcade/Arcade.jsx'
import { forgetRecords } from '../../src/features/arcade/records.js'
import * as bricks from '../../src/features/arcade/logic/bricks.js'
import * as road from '../../src/features/arcade/logic/road.js'
import * as defense from '../../src/features/arcade/logic/defense.js'
import * as duel from '../../src/features/arcade/logic/duel.js'
import { renderOn } from './arcadeHelpers.jsx'

const run = (step, state, n, held, rng) => {
  let s = state
  for (let i = 0; i < n && s.status === 'playing'; i++) s = step(s, held, rng)
  return s
}
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

describe('Rompebloques', () => {
  const flying = (ball, extra) => ({ ...bricks.newBricks(), held: false, ball: { vx: 0, vy: 0, ...ball }, ...extra })

  it('la pelota espera en la paleta, la sigue y sale al lanzarla', () => {
    let s = bricks.step(bricks.newBricks(), { dir: 'right' })
    expect(s.paddle).toBeGreaterThan(50)
    expect(s.ball.x).toBe(s.paddle)
    s = bricks.launch(s, () => 0)
    expect(s.held).toBe(false)
    expect(s.ball.vy).toBeLessThan(0)
    expect(bricks.launch(s)).toBe(s)
  })

  it('el ángulo depende de dónde pega en la paleta', () => {
    const hit = (dx) => run(bricks.step, flying({ x: 50 + dx, y: 85, vy: 1 }), 8).ball
    expect(hit(0).vx).toBeCloseTo(0)
    expect(hit(8).vx).toBeGreaterThan(hit(3).vx)
    expect(hit(3).vx).toBeGreaterThan(0)
    expect(hit(-8).vx).toBeLessThan(0)
    expect(hit(8).vy).toBeLessThan(0)
  })

  it('rebota en paredes y techo', () => {
    expect(bricks.step(flying({ x: 2, y: 60, vx: -1, vy: 0.1 })).ball.vx).toBe(1)
    expect(bricks.step(flying({ x: 98, y: 60, vx: 1, vy: 0.1 })).ball.vx).toBe(-1)
    expect(bricks.step(flying({ x: 50, y: 2, vy: -1 })).ball.vy).toBe(1)
  })

  it('rompe un bloque, rebota y suma; el resistente pide dos golpes', () => {
    const under = (hits) => flying({ x: 6, y: 18, vy: -1 }, { bricks: [{ x: 0, y: 10, hits, row: 0 }, { x: 80, y: 10, hits: 1, row: 0 }] })
    const broke = run(bricks.step, under(1), 3)
    expect(broke.bricks).toHaveLength(1)
    expect(broke.score).toBe(bricks.BRICK_POINTS)
    expect(broke.ball.vy).toBeGreaterThan(0)
    const tough = run(bricks.step, under(2), 3)
    expect(tough.bricks).toHaveLength(2)
    expect(tough.score).toBe(0)
  })

  it('el último bloque pasa de nivel: más rápido, otra forma y la pelota otra vez en la paleta', () => {
    const s = run(bricks.step, flying({ x: 6, y: 18, vy: -1 }, { bricks: [{ x: 0, y: 10, hits: 1, row: 0 }] }), 3)
    expect(s).toMatchObject({ level: 2, held: true, status: 'playing' })
    expect(s.bricks).toEqual(bricks.levelBricks(2))
    expect(bricks.ballSpeed(2)).toBeGreaterThan(bricks.ballSpeed(1))
    expect(bricks.levelBricks(99).length).toBeGreaterThan(0)
  })

  it('dejarla caer quita una vida; sin vidas termina', () => {
    const falling = { x: 5, y: 99, vy: 1 }
    expect(run(bricks.step, flying(falling), 4)).toMatchObject({ lives: 2, held: true, status: 'playing' })
    expect(run(bricks.step, flying(falling, { lives: 1 }), 4)).toMatchObject({ lives: 0, status: 'over' })
  })

  it('jugando bien siempre se puede terminar cada nivel', () => {
    const rng = seeded(7)
    let s = { ...bricks.newBricks(), lives: 99 }
    for (let i = 0; i < 400000 && s.level <= bricks.LEVELS.length; i++) {
      if (s.held) s = bricks.launch(s, rng)
      // sigue a la pelota, pegándole cada vez en un punto distinto
      if (s.ball.vy < 0 || s.held) s.aim = (rng() - 0.5) * 18
      s = bricks.step(bricks.movePaddle(s, s.ball.x + (s.aim ?? 0)))
    }
    expect(s.level).toBeGreaterThan(bricks.LEVELS.length)
  })
})

describe('Autopista', () => {
  it('cambia de carril sin salirse de la pista', () => {
    const s = road.newRoad()
    expect(road.toLane(s, 2).lane).toBe(2)
    expect(road.toLane(s, -1)).toBe(s)
    expect(road.toLane(s, road.LANES)).toBe(s)
  })

  it('siempre hay un carril libre a lo más a un paso del anterior', () => {
    const rng = seeded(3)
    let safe = 1
    for (let i = 0; i < 500; i++) {
      const row = road.trafficRow(safe, 9, rng)
      expect(Math.abs(row.safe - safe)).toBeLessThanOrEqual(1)
      expect(row.cars.map((c) => c.lane)).not.toContain(row.safe)
      expect(row.cars.length).toBeGreaterThan(0)
      safe = row.safe
    }
  })

  it('chocar quita una vida y despeja la pista; a la tercera termina', () => {
    const crash = { ...road.newRoad(), travel: 0, cars: [{ lane: 1, y: road.CAR.y - road.CAR.h + 1, kind: 0 }] }
    expect(road.step(crash)).toMatchObject({ lives: 2, cars: [], status: 'playing' })
    expect(road.step({ ...crash, lives: 1 })).toMatchObject({ lives: 0, status: 'over' })
    expect(road.step({ ...crash, lane: 2 }).lives).toBe(3)
  })

  it('suma por auto esquivado, el doble con turbo, y acelera por nivel', () => {
    const passing = { ...road.newRoad(), travel: 0, passed: road.CARS_PER_LEVEL - 1, cars: [{ lane: 3, y: 99.8, kind: 0 }] }
    expect(road.step(passing)).toMatchObject({ score: road.CAR_POINTS, level: 2 })
    expect(road.step(passing, { action: true })).toMatchObject({ score: road.CAR_POINTS * 2, turbo: true })
    expect(road.step(passing, { dir: 'up' }).turbo).toBe(true)
    expect(road.roadSpeed(5)).toBeGreaterThan(road.roadSpeed(1))
  })
})

describe('Defensa espacial', () => {
  const still = () => 0.999 // nadie dispara
  it('dispara con enfriamiento y tope, también al mantener', () => {
    let s = defense.fire(defense.newDefense())
    expect(s.shots).toHaveLength(1)
    expect(defense.fire(s)).toBe(s)
    s = run(defense.step, { ...s, ship: 99 }, defense.COOLDOWN + 1, { action: true }, still)
    expect(s.fired).toBe(2)
  })

  it('un láser derriba una nave; la última trae la siguiente oleada', () => {
    const foe = { x: 46, y: 20, kind: 0 }
    const s = { ...defense.newDefense(), foes: [foe, { x: 10, y: 20, kind: 0 }], shots: [{ x: 50, y: 27 }] }
    const hit = run(defense.step, s, 3, {}, still)
    expect(hit).toMatchObject({ score: defense.FOE_POINTS, wave: 1, shots: [] })
    expect(hit.foes).toHaveLength(1)
    const next = run(defense.step, { ...s, foes: [foe] }, 3, {}, still)
    expect(next.wave).toBe(2)
    expect(next.foes).toHaveLength(defense.newWave(2).length)
    expect(defense.waveRows(3)).toBeGreaterThan(defense.waveRows(1))
  })

  it('la oleada baja un escalón al tocar el borde y, si llega a la base, termina', () => {
    const s = { ...defense.newDefense(), foes: [{ x: 90.95, y: 20, kind: 0 }], total: 1 }
    expect(defense.step(s, {}, still)).toMatchObject({ dir: -1, foes: [{ y: 24 }] })
    expect(defense.step({ ...s, foes: [{ x: 40, y: 84, kind: 0 }] }, {}, still)).toMatchObject({ status: 'over', lives: 0 })
  })

  it('una bomba quita una vida y da un respiro', () => {
    const s = { ...defense.newDefense(), bombs: [{ x: 50, y: 88 }] }
    const hurt = defense.step(s, {}, still)
    expect(hurt).toMatchObject({ lives: 2, shield: defense.SHIELD, bombs: [], status: 'playing' })
    expect(defense.step({ ...hurt, bombs: [{ x: 50, y: 88 }] }, {}, still).lives).toBe(2)
    expect(defense.step({ ...s, lives: 1 }, {}, still)).toMatchObject({ lives: 0, status: 'over' })
  })
})

describe('Rebote vs Vin', () => {
  it('punto de cada lado, saque hacia quien lo perdió y partida a 5', () => {
    const out = (y, vy, extra) => duel.step({ ...duel.newDuel(), wait: 0, player: 89, vin: 89, ball: { x: 10, y, vx: 0, vy }, ...extra })
    expect(out(-1.5, -1)).toMatchObject({ points: 1, vinPoints: 0, toPlayer: false, wait: duel.SERVE_STEPS })
    expect(out(101.5, 1)).toMatchObject({ points: 0, vinPoints: 1, toPlayer: true })
    expect(out(-1.5, -1, { points: 4 }).status).toBe('won')
    expect(out(101.5, 1, { vinPoints: 4 }).status).toBe('over')
  })

  it('Vin persigue la pelota con velocidad limitada, que sube por nivel', () => {
    const s = { ...duel.newDuel(1), wait: 0, ball: { x: 90, y: 50, vx: 0, vy: -1 } }
    expect(duel.moveVin(s) - s.vin).toBeCloseTo(duel.vinSpeed(1))
    expect(duel.vinSpeed(3)).toBeGreaterThan(duel.vinSpeed(1))
    expect(duel.vinSpeed(99)).toBeLessThan(1)
  })

  it('el equilibrio es justo: quien apunta le gana a Vin y quien no se mueve pierde', () => {
    const play = (seed, aim) => {
      const rng = seeded(seed)
      let s = duel.newDuel(1)
      for (let i = 0; i < 60000 && s.status === 'playing'; i++) {
        if (aim) {
          const target = s.ball.x - (s.vin > 50 ? 1 : -1) * 9
          s = duel.movePlayer(s, s.player + Math.max(-1.5, Math.min(1.5, target - s.player)))
        }
        s = duel.step(s, {}, rng)
      }
      return s.status
    }
    const seeds = [11, 22, 33, 44, 55, 66]
    expect(seeds.filter((n) => play(n, true) === 'won').length).toBeGreaterThanOrEqual(4)
    expect(seeds.filter((n) => play(n, false) === 'over').length).toBeGreaterThanOrEqual(4)
  })
})

describe('Los cuatro en la consola', () => {
  const status = () => screen.getByTestId('arcade-screen').dataset.status
  const action = () => screen.getByTestId('arcade-action')
  const arm = (dir) => document.querySelector(`.vv-dpad-arm[data-dir="${dir}"]`)
  const key = (k) => fireEvent.keyDown(document.activeElement, { key: k })
  const keyUp = (k) => fireEvent.keyUp(document.activeElement, { key: k })
  const tick = (ms) => act(() => vi.advanceTimersByTime(ms))
  const left = (id) => parseFloat(screen.getByTestId(id).style.left)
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

  it.each([['bricks', 'bricks-paddle'], ['road', 'road-me'], ['defense', 'defense-ship'], ['duel', 'duel-paddle']])('%s: cruceta y teclado mueven, P congela y la casita no deja ciclos', (id, piece) => {
    open(id)
    const x0 = left(piece)
    key('ArrowRight')
    expect(arm('right')).toHaveAttribute('data-pressed')
    tick(200)
    keyUp('ArrowRight')
    const x1 = left(piece)
    expect(x1).toBeGreaterThan(x0)
    tick(200)
    expect(left(piece)).toBe(x1) // al soltar se detiene
    fireEvent.pointerDown(arm('left'), { button: 0 })
    tick(100)
    fireEvent.pointerUp(arm('left'))
    expect(left(piece)).toBeLessThan(x1)
    key(' ') // en Rompebloques, lanza la pelota
    keyUp(' ')
    if (status() === 'playing') key('p')
    expect(status()).toBe('paused')
    const frozen = screen.getByTestId(`${id}-board`).innerHTML
    tick(1000)
    expect(screen.getByTestId(`${id}-board`).innerHTML).toBe(frozen)
    key('p')
    tick(1000)
    expect(screen.getByTestId(`${id}-board`).innerHTML).not.toBe(frozen)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Volver al menú de juegos' }), { button: 0 })
    expect(status()).toBe('menu')
    tick(2000) // la frase pasajera de Vin
    expect(vi.getTimerCount()).toBe(0)
  })

  it('Rompebloques: el botón lanza, perder las 3 vidas termina, guarda el récord y reintentar empieza de cero', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1)
    open('bricks')
    for (let i = 0; i < 3; i++) {
      key('a') // la paleta se esconde en la esquina después de lanzar
      key(' ')
      keyUp(' ')
      const paddle = i % 2 ? 'd' : 'a'
      key(paddle)
      for (let n = 0; n < 60 && screen.getByTestId('arcade-lives').querySelector('[data-lives]').dataset.lives === String(3 - i); n++) tick(250)
      keyUp(paddle)
      keyUp('a')
    }
    for (let n = 0; n < 200 && status() === 'playing'; n++) {
      key(' ')
      keyUp(' ')
      tick(500)
    }
    expect(status()).toBe('over')
    expect(screen.getByTestId('vin-line')).toHaveTextContent(/¡Oh, no!|¡Qué récord!/)
    const score = Number(screen.getByTestId('arcade-score').textContent)
    expect(score).toBeGreaterThan(0)
    expect(localStorage.getItem('vv:arcade:bricks')).toBe(String(score))
    tick(600)
    key('Enter')
    expect(status()).toBe('playing')
    expect(screen.getByTestId('arcade-score')).toHaveTextContent('0')
  })

  it('Autopista: mantener el botón es turbo y al soltar vuelve a la normalidad', () => {
    open('road')
    fireEvent.pointerDown(action(), { button: 0 })
    tick(100)
    expect(screen.getByTestId('road-me')).toHaveAttribute('data-turbo')
    fireEvent.pointerUp(action())
    tick(100)
    expect(screen.getByTestId('road-me')).not.toHaveAttribute('data-turbo')
  })

  it('Defensa espacial: el botón dispara y arrastrar el dedo mueve la nave y dispara sola', () => {
    open('defense')
    fireEvent.pointerDown(action(), { button: 0 })
    fireEvent.pointerUp(action())
    expect(screen.getAllByTestId('defense-shot')).toHaveLength(1)
    const board = screen.getByTestId('defense-board')
    board.getBoundingClientRect = () => ({ left: 0, width: 200 })
    fireEvent(board, new MouseEvent('pointerdown', { bubbles: true, clientX: 160, buttons: 1 }))
    expect(left('defense-ship')).toBeCloseTo(80 - 5.5)
    tick(400)
    expect(screen.getAllByTestId('defense-shot').length).toBeGreaterThan(1)
  })

  it('Rebote vs Vin: ganar guarda el nivel y ofrece el siguiente', () => {
    open('duel')
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    // Vin no llega: la pelota sale siempre por la punta contraria a donde él está
    const ball = () => left('duel-ball') + duel.RADIUS
    const vin = () => left('duel-vin-paddle') + 11
    const me = () => left('duel-paddle') + 11
    const board = screen.getByTestId('duel-board')
    board.getBoundingClientRect = () => ({ left: 0, width: 100 })
    for (let n = 0; n < 20000 && status() === 'playing'; n++) {
      const target = ball() - (vin() > 50 ? 9 : -9)
      if (Math.abs(target - me()) > 0.5) fireEvent(board, new MouseEvent('pointerdown', { bubbles: true, clientX: target, buttons: 1 }))
      tick(32)
    }
    expect(status()).toBe('won')
    expect(localStorage.getItem('vv:arcade:duel')).toBe('1')
    expect(screen.getByTestId('arcade-notice')).toHaveTextContent('¡Nuevo récord!')
    expect(action()).toHaveTextContent('Siguiente nivel')
    tick(600)
    key('Enter')
    expect(screen.getByTestId('arcade-level')).toHaveTextContent('2')
    fireEvent.click(screen.getByRole('button', { name: 'Volver al menú de juegos' }))
    expect(screen.getByTestId('arcade-menu-line')).toHaveTextContent('Rebote vs Vin · Récord: Nivel 1')
  })
})
