// Gol Retro (el juego 16): reglas de patear y atajar, y su integración con la consola.
import { act, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Arcade, { GAMES, MENU_COLS } from '../../src/features/arcade/Arcade.jsx'
import * as soccer from '../../src/features/arcade/logic/soccer.js'
import { SCORE_LIMITS, forgetRecords } from '../../src/features/arcade/records.js'
import { SOUNDS } from '../../src/features/arcade/retroAudio.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'
import { renderOn } from './arcadeHelpers.jsx'

const { COLS, LIVES, RESULT, act: press, moveTo, newSoccer, sweetZone, steer } = soccer
/** Avanza hasta que se cumpla la condición. */
const until = (state, done, rng = () => 0) => {
  let s = state
  for (let i = 0; i < 2000 && !done(s); i++) s = soccer.step(s, null, rng)
  expect(done(s)).toBe(true)
  return s
}
const result = (s, rng) => until(s, (g) => g.phase === 'result', rng)
const middle = (level = 1) => { const z = sweetZone(level); return (z.from + z.to) / 2 }
/** guess: el arquero adivina el lado (azar 0) o no (azar 0.99). */
const kickAt = (s, power, { keeper = COLS[0], aim = 2, guess = false } = {}) => result(press({ ...s, power, keeper, aim }, () => (guess ? 0 : 0.99)))
const shoot = (s, power = middle(s.level)) => kickAt(until(s, (g) => g.phase === 'shoot'), power)
/** Ataja el tiro siguiente (o lo deja pasar). */
const defend = (s, { stop = true, dive = true } = {}) => {
  let g = until(s, (x) => x.phase === 'tell')
  g = moveTo(g, stop ? g.target : (g.target + 1) % 3)
  g = until(g, (x) => x.phase === 'shot')
  if (dive) g = press(until(g, soccer.canDive))
  return result(g)
}
/** El turno siguiente al `turn` dado, con los azares en ese orden (después, 0.99). */
const nextTurn = (turn, rolls = [], extra = {}) => {
  const queue = [...rolls]
  return soccer.step({ ...newSoccer(), turn, phase: 'result', t: RESULT - 1, outcome: 'goal', ...extra }, null, () => queue.shift() ?? 0.99)
}
/** Un turno de atajar del nivel pedido (turno impar). */
const saveTurn = (level, rolls, extra) => { const turn = (level - 1) * 3; return nextTurn(turn % 2 ? turn + 1 : turn, rolls, extra) }
const shootTurn = (level, rolls, extra) => { const turn = (level - 1) * 3; return nextTurn(turn % 2 ? turn : turn + 1, rolls, extra) }
const LEVELS = Array.from({ length: 25 }, (_, i) => i + 1)

describe('Gol Retro: patear', () => {
  it('empieza pateando, con 3 vidas; la barra sube y baja y el arquero recorre el arco', () => {
    let s = newSoccer()
    expect(s).toMatchObject({ phase: 'shoot', lives: 3, level: 1, score: 0, aim: 1 })
    const powers = []
    const keepers = []
    for (let i = 0; i < 290; i++) { s = soccer.step(s); powers.push(s.power); keepers.push(s.keeper) }
    expect([Math.min(...powers), Math.max(...powers)]).toEqual([0, 100])
    expect(Math.min(...keepers)).toBeCloseTo(COLS[0], 0)
    expect(Math.max(...keepers)).toBeCloseTo(COLS[2], 0)
  })

  it('el reloj va de 5 s a 3 s en el nivel 6; avisa al final y, si llega a 0, cuesta turno y vida', () => {
    expect([1, 6, 20].map((l) => soccer.clockTime(l) / 60)).toEqual([5, 3, 3])
    let s = newSoccer()
    expect(soccer.secondsLeft(s)).toBe(5)
    s = until(s, (g) => g.t === soccer.clockTime(1) - 1)
    expect(s).toMatchObject({ phase: 'shoot', ticks: 2, lives: 3 })
    expect(soccer.secondsLeft(s)).toBe(1)
    s = soccer.step(s)
    expect(s).toMatchObject({ phase: 'result', outcome: 'timeout', lives: 2, streak: 0, kicks: 0 })
    expect(press(s)).toBe(s)
    expect(until(s, (g) => g.phase !== 'result')).toMatchObject({ phase: 'tell', turn: 1 })
  })

  it('la cruceta elige el lado sin salirse del arco; ya pateada, no cambia', () => {
    let s = steer(newSoccer(), 'left')
    expect(s.aim).toBe(0)
    expect(steer(s, 'left')).toBe(s)
    expect(steer(s, 'up')).toBe(s)
    s = press(s)
    expect(s).toMatchObject({ phase: 'kick', target: 0, kicks: 1 })
    expect(steer(s, 'right')).toBe(s)
    expect(press(s)).toBe(s)
  })

  it('potencia: floja, buena, perfecta o por encima; la barra acelera y sus zonas se estrechan, la ámbar más', () => {
    const { lo, hi, from, to } = sweetZone(1)
    expect([lo - 1, lo, from, to, hi, hi + 1].map((p) => soccer.shotKind(p, 1))).toEqual(['weak', 'good', 'perfect', 'perfect', 'good', 'over'])
    const green = (l) => sweetZone(l).hi - sweetZone(l).lo
    const amber = (l) => sweetZone(l).to - sweetZone(l).from
    for (const l of LEVELS) {
      expect(soccer.barTime(l + 1)).toBeLessThanOrEqual(soccer.barTime(l))
      expect(green(l + 1)).toBeLessThanOrEqual(green(l))
      expect(amber(l + 1)).toBeLessThanOrEqual(amber(l))
      expect(amber(l)).toBeLessThan(green(l) / 2)
      // aun en lo más difícil, el ámbar dura más de dos cuadros
      expect(amber(l) / (100 / soccer.barTime(l))).toBeGreaterThan(2)
    }
    expect(green(5)).toBeLessThan(green(1) * 0.8)
    expect(amber(5)).toBeLessThan(amber(1) * 0.8)
  })

  it('hasta el nivel 3 la barra arranca en 0; desde el 4, en un punto y sentido al azar', () => {
    expect(shootTurn(3, [0.3]).power).toBe(0)
    const [rising, falling] = [0.2, 0.7].map((r) => shootTurn(4, [r]))
    expect(rising).toMatchObject({ level: 4, phase: 'shoot' })
    expect([rising.power, falling.power].map(Math.round)).toEqual([40, 60])
    expect(soccer.step(rising).power).toBeGreaterThan(rising.power)
    expect(soccer.step(falling).power).toBeLessThan(falling.power)
  })

  it('verde: gol, salvo que el arquero adivine y llegue; ámbar a una esquina: siempre gol', () => {
    const green = sweetZone(1).lo + 1
    expect(kickAt(newSoccer(), green)).toMatchObject({ outcome: 'goal', score: 10, goals: 1, streak: 1, lives: 3, perfect: false })
    expect(kickAt(newSoccer(), green, { keeper: 50, guess: true })).toMatchObject({ outcome: 'blocked', lives: 2, score: 0, goals: 0 })
    expect(kickAt(newSoccer(), green, { keeper: 50 }).outcome).toBe('goal')
    for (const level of [1, 12]) for (const aim of [0, 2]) {
      expect(kickAt({ ...newSoccer(), level }, middle(level), { keeper: COLS[aim], aim, guess: true })).toMatchObject({ outcome: 'goal', perfect: true })
    }
    // al centro, ni el perfecto es seguro
    expect(kickAt(newSoccer(), middle(), { keeper: 50, aim: 1, guess: true }).outcome).toBe('blocked')
    expect(kickAt(newSoccer(), 100)).toMatchObject({ outcome: 'over', lives: 2 })
  })

  it('el arquero lee más a quien repite lado, tira flojo o le patea encima; nunca lo sabe todo', () => {
    const at = (kicked, kind = 'good', keeper = 50, level = 1) => soccer.readChance({ level, keeper, kicked }, 2, kind)
    expect(at([2, 2])).toBeGreaterThan(at([2]) + 0.3)
    expect(at([0, 2])).toBe(at([]))
    expect(at([], 'weak')).toBeGreaterThan(at([]))
    expect(at([], 'good', COLS[2])).toBeGreaterThan(at([]))
    expect(at([], 'good', 50, 9)).toBeGreaterThan(at([]))
    expect(at([2, 2], 'weak', COLS[2], 99)).toBeLessThanOrEqual(0.95)
    // recuerda solo los dos últimos
    const s = [2, 0, 0].reduce((g, aim) => ({ ...press({ ...g, phase: 'shoot', aim }) }), newSoccer())
    expect(s.kicked).toEqual([0, 0])
  })

  it('viento desde el nivel 5: desvía los tiros flojos y tardíos, nunca los perfectos', () => {
    expect(shootTurn(4, [0.5, 0]).wind).toBe(0)
    expect([0, 0.5, 0.99].map((r) => shootTurn(5, [0.5, r]).wind)).toEqual([-1, 0, 1])
    const s = { ...newSoccer(), level: 5, wind: 1 }
    const { lo, to } = sweetZone(5)
    const drift = (power) => press({ ...s, power, aim: 2 }, () => 0.99).drift
    expect([lo - 2, lo + 1, middle(5), to + 1].map(drift)).toEqual([soccer.WIND_DRIFT, 0, 0, soccer.WIND_DRIFT])
    expect(kickAt(s, to + 1).outcome).toBe('over') // se abre por el costado
    expect(kickAt({ ...s, wind: -1 }, to + 1).outcome).toBe('blocked') // y en contra, la acerca al arquero
    expect(kickAt({ ...s, wind: 0 }, to + 1).outcome).toBe('goal')
    expect(kickAt(s, middle(5)).outcome).toBe('goal')
  })
})

describe('Gol Retro: atajar', () => {
  it('después de patear toca atajar, y así por turnos; cada turno, un silbato', () => {
    let s = until(shoot(newSoccer()), (g) => g.phase !== 'result')
    expect(s).toMatchObject({ phase: 'tell', turn: 1, whistles: 1, aim: 1 })
    s = until(defend(s), (g) => g.phase !== 'result')
    expect(s).toMatchObject({ phase: 'shoot', turn: 2, whistles: 2 })
  })

  it('en su lado, Vin ataja; en otro es gol rival. Lanzarse a tiempo es perfecto; pronto o repetido, no', () => {
    const s = shoot(newSoccer())
    expect(defend(s, { dive: false })).toMatchObject({ outcome: 'save', saves: 1, streak: 2, lives: 3, perfect: false })
    expect(defend(s, { stop: false })).toMatchObject({ outcome: 'conceded', saves: 0, streak: 0, lives: 2 })
    expect(defend(s).score - s.score).toBe(15)
    let early = until(s, (g) => g.phase === 'tell')
    expect(press(early)).toBe(early) // en la carrera del rival todavía no
    early = press(until(moveTo(early, early.target), (g) => g.phase === 'shot'))
    expect(early.dive).toBe('early')
    expect(press(early)).toBe(early)
    expect(result(early)).toMatchObject({ outcome: 'save', perfect: false })
  })

  it('tiros fuertes a las esquinas desde el nivel 3: en el carril no basta, hay que lanzarse a tiempo', () => {
    expect([1, 2].map(soccer.strongChance)).toEqual([0, 0])
    expect(soccer.strongChance(3)).toBeGreaterThan(0)
    expect(saveTurn(3, [0.5, 0, 0]).strong).toBe(false) // al centro, nunca
    const s = saveTurn(3, [0, 0])
    expect(s).toMatchObject({ phase: 'tell', level: 3, target: 0, strong: true })
    expect(defend(s, { dive: false })).toMatchObject({ outcome: 'late', lives: 2 })
    expect(defend(s)).toMatchObject({ outcome: 'save', perfect: true, lives: 3 })
    const early = press(until(moveTo(s, s.target), (g) => g.phase === 'shot'))
    expect(result(early).outcome).toBe('late')
  })

  it('con el dedo: tocar otro lado mueve a Vin y tocar donde ya está lo lanza', () => {
    const s = until(saveTurn(3, [0, 0]), (g) => g.phase === 'shot')
    expect(soccer.touch(s, 0)).toMatchObject({ aim: 0, dive: null })
    expect(soccer.touch(until(soccer.touch(s, 0), soccer.canDive), 0).dive).toBe('timed')
  })

  it('amaga desde el nivel 2; desde el 5, dos veces o por sorpresa; lo último que señala es la verdad', () => {
    expect(soccer.feintChance(1)).toBe(0)
    expect(soccer.feintChance(2)).toBeGreaterThan(0)
    const shown = (s) => {
      const seen = []
      until(s, (g) => { const l = soccer.leanNow(g); if (l !== null && l !== seen.at(-1)) seen.push(l); return g.phase === 'shot' })
      return seen
    }
    expect(shown(saveTurn(1, [0.5, 0, 0]))).toEqual([1])
    expect(shown(saveTurn(2, [0.5, 0, 0]))).toEqual([0, 1])
    // nivel 4: amago simple aunque el azar pida doble; nivel 5: doble
    expect(shown(saveTurn(4, [0.5, 0, 0, 0, 0]))).toEqual([0, 1])
    const double = saveTurn(5, [0.5, 0, 0, 0, 0.99])
    expect(shown(double)).toEqual([2, 0, 1])
    const quick = saveTurn(5, [0.5, 0.99, 0])
    expect(quick.leans).toEqual([1])
    expect(quick.tell).toBeLessThan(double.tell)
    expect(quick.shot).toBeLessThan(double.shot)
  })

  it('nunca patea tres veces seguidas al mismo lado', () => {
    let s = newSoccer()
    const sides = []
    let seed = 7
    const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    for (let i = 0; i < 300; i++) { s = saveTurn(1 + (i % 9), [rng(), 0.99], { faced: s.faced }); sides.push(s.target) }
    expect(new Set(sides).size).toBe(3)
    expect(sides.some((x, i) => x === sides[i + 1] && x === sides[i + 2])).toBe(false)
    expect(saveTurn(1, [0], { faced: [0, 0] }).target).not.toBe(0)
  })
})

describe('Gol Retro: racha, nivel y final', () => {
  it('cada 5 aciertos seguidos hay premio; sube de nivel cada 3 turnos y los puntos valen más', () => {
    let s = newSoccer()
    const gains = []
    const levels = []
    for (let i = 0; i < 6; i++) {
      const before = s.score
      s = i % 2 ? defend(s, { dive: false }) : shoot(s, sweetZone(s.level).lo + 0.5)
      gains.push(s.score - before)
      levels.push(s.level)
    }
    expect(levels).toEqual([1, 1, 1, 2, 2, 2])
    expect(gains).toEqual([10, 10, 10, 20, 20 + soccer.STREAK_BONUS, 20])
    expect(s).toMatchObject({ streak: 6, bonuses: 1, lives: 3 })
  })

  it('a la tercera falla termina, después de mostrar qué pasó; ya no avanza', () => {
    let s = newSoccer()
    for (let i = 0; i < LIVES; i++) s = i % 2 ? defend(s, { stop: false }) : shoot(s, 100)
    expect(s).toMatchObject({ lives: 0, status: 'playing', phase: 'result' })
    s = until(s, (g) => g.status === 'over')
    expect(soccer.step(s)).toBe(s)
    expect(press(s)).toBe(s)
    expect(steer(s, 'left')).toBe(s)
  })

  it('cada nivel aprieta un poco más, pero siempre se puede', () => {
    for (const l of LEVELS) {
      for (const f of ['tellTime', 'shotTime', 'diveWindow']) expect(soccer[f](l + 1)).toBeLessThanOrEqual(soccer[f](l))
      expect(soccer.keeperSpeed(l + 1)).toBeGreaterThanOrEqual(soccer.keeperSpeed(l))
      // de poste a poste, con el tiro sorpresa, Vin llega saliendo cuando el rival lo señala
      const quick = saveTurn(Math.max(l, 5), [0, 0.99, 0.99, 0])
      expect((COLS[2] - COLS[0] - soccer.REACH) / soccer.VIN_SPEED).toBeLessThan(quick.shot)
    }
  })

  it('el tope de la base cubre de sobra una partida perfecta', () => {
    const perTurn = 10 * 15 + soccer.STREAK_BONUS / soccer.STREAK_EVERY
    expect(SCORE_LIMITS.soccer).toBe(500000)
    // más de 3000 turnos seguidos sin tres fallas: más de una hora perfecta
    expect(SCORE_LIMITS.soccer / perTurn).toBeGreaterThan(3000)
    expect((SCORE_LIMITS.soccer / perTurn) * RESULT / 3600).toBeGreaterThan(50)
  })
})

describe('Gol Retro en la consola', () => {
  const status = () => screen.getByTestId('arcade-screen').dataset.status
  const board = () => screen.getByTestId('soccer-board')
  const action = () => screen.getByTestId('arcade-action')
  const arm = (dir) => document.querySelector(`.vv-dpad-arm[data-dir="${dir}"]`)
  const down = (el) => fireEvent.pointerDown(el, { button: 0 })
  // jsdom no tiene PointerEvent: sin esto se pierden las coordenadas
  const point = (type, clientX, clientY) => fireEvent(board(), new MouseEvent(type, { bubbles: true, clientX, clientY, buttons: 1 }))
  const key = (k) => fireEvent.keyDown(document.activeElement, { key: k })
  const tick = (ms) => act(() => vi.advanceTimersByTime(ms))
  const aim = () => Number(screen.getByTestId('soccer-aim').dataset.col)
  const start = () => {
    renderOn(<Arcade />)
    fireEvent.click(screen.getByTestId('arcade-game-soccer'))
    down(action())
    fireEvent.pointerUp(action())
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

  it('el menú muestra los 16 juegos en 4 × 4, cada uno con ícono y nombre en los dos idiomas', () => {
    renderOn(<Arcade />)
    const cards = screen.getAllByTestId(/^arcade-game-/)
    expect(cards).toHaveLength(16)
    expect([GAMES.length / MENU_COLS, MENU_COLS]).toEqual([4, 4])
    for (const c of cards) expect(c.querySelector('svg').innerHTML).not.toBe('')
    expect(screen.getByRole('button', { name: 'Gol Retro' })).toBe(cards[15])
    for (const { id } of GAMES) for (const l of ['es', 'en']) expect(MESSAGES[l][`arcade.${id}`], `${l} ${id}`).toBeTruthy()
  })

  it('cruceta y A responden en pointerdown; también teclado y toque directo', () => {
    start()
    expect(action()).toHaveTextContent('Patear')
    down(arm('left'))
    expect(aim()).toBe(0)
    fireEvent.pointerUp(arm('left'))
    key('d')
    expect(aim()).toBe(1)
    board().getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 300 })
    point('pointerdown', 280, 90) // el arco: elige el lado
    expect(aim()).toBe(2)
    expect(board().dataset.phase).toBe('shoot')
    point('pointerdown', 20, 240) // la cancha: patea
    expect(board().dataset.phase).toBe('kick')
  })

  it('el reloj se ve, apura al final y al agotarse quita una vida; al atajar no está', () => {
    start()
    expect(screen.getByTestId('soccer-clock')).toHaveTextContent('5 s')
    tick(3400)
    expect(screen.getByTestId('soccer-clock')).toHaveAttribute('data-hurry')
    for (let i = 0; i < 40 && !screen.queryByTestId('soccer-message'); i++) tick(50)
    expect(screen.getByTestId('soccer-message')).toHaveTextContent('¡Tiempo!')
    expect(screen.getByTestId('arcade-lives').firstChild.dataset.lives).toBe('2')
    expect(screen.queryByTestId('soccer-clock')).toBeNull()
  })

  it('A patea sin esperar a soltar; Enter y Espacio también', () => {
    for (const go of [() => down(action()), () => key('Enter'), () => key(' ')]) {
      start()
      go()
      expect(board().dataset.phase).toBe('kick')
      document.body.innerHTML = ''
    }
  })

  it('atajando, el dedo lleva a Vin; B pausa y la casita vuelve al menú', () => {
    start()
    tick(400)
    down(action())
    fireEvent.pointerUp(action())
    for (let i = 0; i < 100 && board().dataset.turn !== 'save'; i++) tick(50)
    expect(screen.getByTestId('soccer-prompt')).toHaveTextContent('¡Ataja!')
    expect(action()).toHaveTextContent('Atajar')
    board().getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 300 })
    point('pointermove', 10, 250)
    expect(aim()).toBe(0)
    down(screen.getByTestId('arcade-second'))
    expect(status()).toBe('paused')
    down(document.querySelector('[data-icon="home"]'))
    expect(status()).toBe('menu')
  })

  it('tres tiros a las nubes: termina, guarda solo si hay puntos y sobrevive a un almacenamiento roto', () => {
    localStorage.setItem('vv:arcade:soccer', '{roto')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('lleno') })
    start()
    // sin mover a Vin ni acertar: patear apenas empieza la barra es un tiro flojo al centro
    for (let i = 0; i < 400 && status() !== 'over'; i++) {
      if (board().dataset.phase === 'shoot') { down(action()); fireEvent.pointerUp(action()) }
      tick(100)
    }
    expect(status()).toBe('over')
    expect(screen.getByTestId('arcade-lives').firstChild.dataset.lives).toBe('0')
  })

  it('un gol suma, Vin lo celebra y queda como récord', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    start()
    down(arm('right'))
    fireEvent.pointerUp(arm('right'))
    // espera la zona verde con el arquero lejos
    for (let i = 0; i < 4000; i++) {
      const needle = parseFloat(document.querySelector('.vv-arc-power-needle').style.left)
      if (needle > 60 && needle < 86 && Number(screen.getByTestId('soccer-keeper').dataset.x) < 45) break
      tick(17)
    }
    down(action())
    fireEvent.pointerUp(action())
    for (let i = 0; i < 60 && !screen.queryByTestId('soccer-message'); i++) tick(17)
    expect(screen.getByTestId('soccer-message').textContent).toMatch(/GOL|PERFECTO/)
    expect(screen.getByTestId('vin-line')).toHaveTextContent('¡Golazo!')
    expect(Number(screen.getByTestId('arcade-score').textContent)).toBeGreaterThanOrEqual(10)
    for (let i = 0; i < 600 && status() !== 'over'; i++) {
      if (board().dataset.phase === 'shoot') { down(action()); fireEvent.pointerUp(action()) }
      tick(100)
    }
    expect(Number(localStorage.getItem('vv:arcade:soccer'))).toBeGreaterThanOrEqual(10)
  })

  it('sonidos propios y textos ES/EN en paridad', () => {
    for (const s of ['whistle', 'kick', 'goal', 'save']) expect(SOUNDS[s].notes.length).toBeGreaterThan(1)
    const keys = (l) => Object.keys(MESSAGES[l]).filter((k) => k.startsWith('arcade.')).sort()
    expect(keys('es')).toEqual(keys('en'))
    expect(keys('es').filter((k) => k.startsWith('arcade.soccer')).length).toBe(18)
  })
})
