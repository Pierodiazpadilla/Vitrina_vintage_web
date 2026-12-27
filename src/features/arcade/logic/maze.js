// Come-Fichas: laberinto propio de 15 × 15. Vin junta todas las fichas mientras lo rondan las polillas del papel; una
// cápsula las asusta un rato y entonces es él quien las atrapa. Un paso = 1/60 s.
// Cada personaje está en una casilla (x, y) y avanza hacia la vecina en `dir`: `p` (0 a 1) es cuánto lleva recorrido.
export const SIZE = 15
export const LIVES = 3
export const COIN_POINTS = 10
export const CAPSULE_POINTS = 50
export const CATCH_POINTS = 100
export const BONUS_POINTS = 200
export const CLEAR_POINTS = 100
/** Respiro al empezar, al cambiar de nivel y tras perder una vida: nada se mueve. */
export const HOLD = 50
/** Pasos en el nido: antes de la primera salida, entre una polilla y la siguiente, y al volver atrapada. */
export const FIRST_OUT = 40
export const NEXT_OUT = 110
export const BACK_OUT = 180
/** Pasos que se queda el premio, y dónde aparece (al juntar la mitad de las fichas). */
export const BONUS_STEPS = 540
export const BONUS_AT = { x: 7, y: 11 }
export const START = { x: 7, y: 9 }
export const NEST = { x: 7, y: 7 }
/** Chocan cuando de verdad se enciman: a menos de esta distancia, en casillas. */
export const TOUCH = 0.6

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' }
const NAMES = Object.keys(DIRS)

// Mitad izquierda con la columna central; la derecha es su espejo. # muro, . ficha, o cápsula, - puerta, _ nido.
// La fila 7 sale por un costado y entra por el otro. Sin callejones sin salida: siempre se puede escapar.
const HALVES = [
  ['########', '#.......', '#o#.###.', '#...#...', '#.###.##', '#.......', '###.#.#-', '....#.#_', '###.#.##', '#.......', '#.#.###.', '#o#...#.', '#.###.#.', '#.......', '########'],
  ['########', '#.....##', '#.#.#.##', '#o......', '###.#.#.', '#...#...', '#.#.#.#-', '..#.#.#_', '#.#.#.##', '#.......', '#.###.#.', '#o..#...', '#.#.#.##', '#.....##', '########'],
]
export const MAPS = HALVES.map((half) => half.map((row) => row + [...row.slice(0, -1)].reverse().join('')))
export const mapFor = (level) => MAPS[(level - 1) % MAPS.length]
export const isWall = (map, x, y) => map[y][x] === '#'

/** Casillas por paso. La polilla acelera más, pero nunca alcanza la velocidad de Vin. */
export const vinSpeed = (level) => Math.min(0.15, 0.125 + (level - 1) * 0.003)
export const foeSpeed = (level) => Math.min(0.135, 0.07 + (level - 1) * 0.007)
export const powerSteps = (level) => Math.max(150, 390 - (level - 1) * 30)
export const foeCount = (level) => (level === 1 ? 2 : level < 4 ? 3 : 4)
/** Probabilidad de ir hacia Vin en cada cruce; el resto del tiempo patrulla al azar. La primera es la más insistente. */
export const chaseChance = (level, i) => Math.min(0.85, 0.15 + level * 0.06 + (i === 0 ? 0.15 : 0))

const wrap = (n) => (n + SIZE) % SIZE
const nextCell = (x, y, dir) => ({ x: wrap(x + DIRS[dir][0]), y: y + DIRS[dir][1] })
/** La puerta y el nido son solo de las polillas, y solo de salida. */
const canGo = (map, x, y, dir, foe = false) => {
  const to = nextCell(x, y, dir)
  const tile = map[to.y][to.x]
  if (tile === '#' || tile === '_') return false
  return tile !== '-' || (foe && map[y][x] === '_')
}
/** Posición exacta, entre casillas. */
export const place = ({ x, y, dir, p }) => (dir ? { x: x + DIRS[dir][0] * p, y: y + DIRS[dir][1] * p } : { x, y })

const newFoes = (level) => Array.from({ length: foeCount(level) }, (_, id) => ({ id, ...NEST, dir: null, p: 0, out: FIRST_OUT + id * NEXT_OUT, scared: false }))
const newVin = () => ({ ...START, dir: null, p: 0 })

export function newMaze(level = 1, score = 0, lives = LIVES) {
  // tiles: '.', 'o' o null (ya comida), en una sola lista
  const tiles = mapFor(level).flatMap((row) => [...row].map((c) => (c === '.' || c === 'o' ? c : null)))
  tiles[START.y * SIZE + START.x] = null
  const left = tiles.filter(Boolean).length
  return {
    tiles, left, total: left, vin: newVin(), want: null, facing: 'right', foes: newFoes(level), hold: HOLD,
    power: 0, chain: 0, bonus: 0, level, score, lives, eaten: 0, powered: 0, caught: 0, treats: 0, status: 'playing',
  }
}

/** Cruceta o dedo: Vin girará en cuanto el camino lo permita. */
export const steer = (state, dir) => (state.status === 'playing' && DIRS[dir] ? { ...state, want: dir } : state)

function eat(state) {
  const { x, y } = state.vin
  const i = y * SIZE + x
  const tile = state.tiles[i]
  let next = state
  if (tile) {
    const tiles = state.tiles.slice()
    tiles[i] = null
    next = { ...next, tiles, left: state.left - 1, eaten: state.eaten + 1, score: state.score + (tile === 'o' ? CAPSULE_POINTS : COIN_POINTS) }
    if (tile === 'o') {
      next = { ...next, power: powerSteps(state.level), chain: 0, powered: state.powered + 1, foes: state.foes.map((f) => ({ ...f, scared: true })) }
    }
    if (next.left === Math.floor(state.total / 2)) next = { ...next, bonus: BONUS_STEPS }
  }
  if (next.bonus > 0 && x === BONUS_AT.x && y === BONUS_AT.y) {
    next = { ...next, bonus: 0, treats: next.treats + 1, score: next.score + BONUS_POINTS * next.level }
  }
  return next
}

function moveVin(state) {
  const map = mapFor(state.level)
  let vin = { ...state.vin }
  const { want } = state
  // media vuelta: al instante, también a mitad de casilla
  if (vin.dir && want === OPPOSITE[vin.dir] && vin.p > 0) {
    vin = { ...nextCell(vin.x, vin.y, vin.dir), dir: want, p: 1 - vin.p }
  }
  const choose = () => {
    if (want && canGo(map, vin.x, vin.y, want)) vin.dir = want
    else if (vin.dir && !canGo(map, vin.x, vin.y, vin.dir)) vin.dir = null
  }
  if (vin.p === 0) choose()
  let next = state
  if (vin.dir) {
    vin.p += vinSpeed(state.level)
    if (vin.p >= 1) {
      const rest = vin.p - 1
      Object.assign(vin, nextCell(vin.x, vin.y, vin.dir), { p: 0 })
      next = eat({ ...state, vin })
      choose()
      if (vin.dir) vin.p = rest
    }
  }
  return { ...next, vin, facing: vin.dir === 'left' || vin.dir === 'right' ? vin.dir : state.facing }
}

/** En cada cruce elige camino sin dar media vuelta: hacia Vin, lejos de él (asustada) o al azar. */
function chooseFoeDir(foe, state, rng) {
  const map = mapFor(state.level)
  const open = NAMES.filter((d) => canGo(map, foe.x, foe.y, d, true))
  const ahead = open.filter((d) => d !== OPPOSITE[foe.dir])
  const options = ahead.length ? ahead : open
  if (options.length < 2 || rng() >= (foe.scared ? 0.7 : chaseChance(state.level, foe.id))) {
    return options[Math.min(options.length - 1, Math.floor(rng() * options.length))]
  }
  const far = (d) => {
    const to = nextCell(foe.x, foe.y, d)
    return Math.hypot(to.x - state.vin.x, to.y - state.vin.y) * (foe.scared ? -1 : 1)
  }
  return options.reduce((best, d) => (far(d) < far(best) ? d : best))
}

function moveFoe(foe, state, rng) {
  if (foe.out > 0) return { ...foe, out: foe.out - 1 }
  const f = { ...foe }
  if (!f.dir) f.dir = chooseFoeDir(f, state, rng)
  f.p += foeSpeed(state.level) * (f.scared ? 0.55 : 1)
  if (f.p >= 1) {
    Object.assign(f, nextCell(f.x, f.y, f.dir), { p: f.p - 1 })
    f.dir = chooseFoeDir(f, state, rng)
  }
  return f
}

export function touches(a, b) {
  const p = place(a)
  const q = place(b)
  const dx = Math.abs(p.x - q.x)
  return Math.hypot(Math.min(dx, SIZE - dx), p.y - q.y) < TOUCH
}

/** Atrapa a las asustadas (cada una vale más que la anterior) o pierde una vida; lo ya comido se conserva. */
function meet(state) {
  let next = state
  for (const foe of state.foes) {
    if (foe.out > 0 || !touches(foe, next.vin)) continue
    if (!foe.scared) {
      const lives = next.lives - 1
      if (lives <= 0) return { ...next, lives: 0, status: 'over' }
      return { ...next, lives, vin: newVin(), want: null, foes: newFoes(next.level), hold: HOLD, power: 0, chain: 0 }
    }
    const chain = next.chain + 1
    next = {
      ...next, chain, caught: next.caught + 1, score: next.score + CATCH_POINTS * chain,
      foes: next.foes.map((f) => (f.id === foe.id ? { ...f, ...NEST, dir: null, p: 0, out: BACK_OUT, scared: false } : f)),
    }
  }
  return next
}

export function step(state, held = {}, rng = Math.random) {
  if (state.status !== 'playing') return state
  if (state.hold > 0) return { ...state, hold: state.hold - 1 }
  const power = Math.max(0, state.power - 1)
  let next = { ...state, power, bonus: Math.max(0, state.bonus - 1) }
  if (state.power > 0 && !power) next = { ...next, chain: 0, foes: next.foes.map((f) => ({ ...f, scared: false })) }
  next = meet(moveVin(next))
  if (next.status !== 'playing' || next.hold > 0) return next
  if (next.left === 0) {
    const { eaten, powered, caught, treats } = next
    return { ...newMaze(next.level + 1, next.score + CLEAR_POINTS * next.level, next.lives), eaten, powered, caught, treats }
  }
  return meet({ ...next, foes: next.foes.map((f) => moveFoe(f, next, rng)) })
}
