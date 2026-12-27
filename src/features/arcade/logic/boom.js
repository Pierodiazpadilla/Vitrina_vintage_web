// Muro Boom: arena de 11 × 11 con pilares fijos y ladrillos que se rompen. Vin deja petardos cuya explosión sale en cruz
// y despeja las pelusas. Un paso = 1/60 s.
export const SIZE = 11
export const LIVES = 3
export const HOME = { x: 0, y: SIZE - 1 }
/** Alrededor de la salida (en pasos de cruceta): sin ladrillos hasta SAFE_BRICKS y sin pelusas hasta SAFE_FOES. */
export const SAFE_BRICKS = 2
export const SAFE_FOES = 7
export const MOVE_EVERY = 9
export const FUSE = 130
/** Los últimos pasos de la mecha: parpadea más rápido. */
export const HOT = 45
export const FLAME = 26
export const SHIELD = 110
export const MAX_BOMBS = 4
export const MAX_RANGE = 4
export const BRICK_POINTS = 10
export const FOE_POINTS = 100
export const GIFT_POINTS = 50
export const CLEAR_POINTS = 200
export const GIFT_CHANCE = 0.25

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const NAMES = Object.keys(DIRS)

export const foeCount = (level) => Math.min(7, 2 + level)
export const foeMoveEvery = (level) => Math.max(14, 42 - (level - 1) * 3)
export const brickChance = (level) => Math.min(0.55, 0.4 + level * 0.02)
/** Probabilidad de acercarse a Vin al elegir camino. */
export const chaseChance = (level) => Math.min(0.6, (level - 1) * 0.07)

const key = (x, y) => y * SIZE + x
export const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE
export const isPillar = (x, y) => x % 2 === 1 && y % 2 === 1
const fromHome = (x, y) => Math.abs(x - HOME.x) + Math.abs(y - HOME.y)
const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]
const CELLS = Array.from({ length: SIZE * SIZE }, (_, i) => ({ x: i % SIZE, y: Math.floor(i / SIZE) }))
export const PILLARS = CELLS.filter((c) => isPillar(c.x, c.y))

/** Lo que pasa de un nivel a otro: puntos, vidas, mejoras y contadores de los sonidos. */
const FRESH = { score: 0, lives: LIVES, maxBombs: 1, range: 1, placed: 0, blasts: 0, kills: 0, gifted: 0, nextId: 1 }

export function newBoom(level = 1, keep = {}, rng = Math.random) {
  const bricks = CELLS.map(({ x, y }) => !isPillar(x, y) && fromHome(x, y) > SAFE_BRICKS && rng() < brickChance(level))
  const spots = CELLS.filter((c) => !isPillar(c.x, c.y) && fromHome(c.x, c.y) >= SAFE_FOES)
  const foes = Array.from({ length: foeCount(level) }, (_, id) => {
    const at = pick(spots, rng)
    spots.splice(spots.indexOf(at), 1)
    bricks[key(at.x, at.y)] = false
    // al menos una casilla libre al lado: ninguna nace emparedada
    const beside = NAMES.map((d) => ({ x: at.x + DIRS[d][0], y: at.y + DIRS[d][1] })).filter((c) => inside(c.x, c.y) && !isPillar(c.x, c.y))
    if (beside.every((c) => bricks[key(c.x, c.y)])) {
      const door = pick(beside, rng)
      bricks[key(door.x, door.y)] = false
    }
    return { id, ...at, from: at, dir: pick(NAMES, rng), wait: foeMoveEvery(level) + id * 5 }
  })
  return { ...FRESH, ...keep, level, bricks, foes, me: { ...HOME }, bombs: [], flames: [], gifts: [], moveCool: 0, shield: SHIELD, status: 'playing' }
}

export const hasBrick = (state, x, y) => state.bricks[key(x, y)]
const hasBomb = (state, x, y) => state.bombs.some((b) => b.x === x && b.y === y)
const burning = (state, x, y) => state.flames.some((f) => f.x === x && f.y === y)
/** Muros, ladrillos y petardos cierran el paso (del petardo donde uno está parado sí se puede salir). */
export const canEnter = (state, x, y) => inside(x, y) && !isPillar(x, y) && !hasBrick(state, x, y) && !hasBomb(state, x, y)

/** Pierde una vida: vuelve a la salida con escudo, sin petardos, y las pelusas cercanas regresan a su rincón. */
function hurt(state) {
  const lives = state.lives - 1
  if (lives <= 0) return { ...state, lives: 0, status: 'over' }
  return {
    ...state, lives, me: { ...HOME }, bombs: [], flames: [], shield: SHIELD,
    foes: state.foes.map((f) => (fromHome(f.x, f.y) < SAFE_FOES ? { ...f, ...f.from, wait: foeMoveEvery(state.level) } : f)),
  }
}

/** Tras cada movimiento: fuego y pelusas lastiman a Vin (salvo con escudo). */
function check(state) {
  if (state.shield || state.status !== 'playing') return state
  const { x, y } = state.me
  return burning(state, x, y) || state.foes.some((f) => f.x === x && f.y === y) ? hurt(state) : state
}

/** Cruceta: una casilla. Pisar un premio lo recoge. */
export function steer(state, dir) {
  if (state.status !== 'playing' || !DIRS[dir]) return state
  const x = state.me.x + DIRS[dir][0]
  const y = state.me.y + DIRS[dir][1]
  if (!canEnter(state, x, y)) return state
  let next = { ...state, me: { x, y }, moveCool: MOVE_EVERY }
  const gift = state.gifts.find((g) => g.x === x && g.y === y)
  if (gift) {
    next = {
      ...next,
      gifts: state.gifts.filter((g) => g !== gift),
      gifted: state.gifted + 1,
      score: state.score + GIFT_POINTS,
      maxBombs: Math.min(MAX_BOMBS, state.maxBombs + (gift.kind === 'bomb' ? 1 : 0)),
      range: Math.min(MAX_RANGE, state.range + (gift.kind === 'range' ? 1 : 0)),
    }
  }
  return check(next)
}

/** Botón: deja un petardo donde está Vin, si le quedan y no hay otro ahí. */
export function drop(state) {
  if (state.status !== 'playing' || state.bombs.length >= state.maxBombs || hasBomb(state, state.me.x, state.me.y)) return state
  return { ...state, bombs: [...state.bombs, { id: state.nextId, ...state.me, fuse: FUSE, range: state.range }], nextId: state.nextId + 1, placed: state.placed + 1 }
}

/** Casillas de la cruz: un pilar la detiene antes; un ladrillo se rompe y también la detiene. */
export function blastCells(state, { x, y, range }) {
  const cells = [{ x, y }]
  for (const [dx, dy] of Object.values(DIRS)) {
    for (let k = 1; k <= range; k++) {
      const cx = x + dx * k
      const cy = y + dy * k
      if (!inside(cx, cy) || isPillar(cx, cy)) break
      cells.push({ x: cx, y: cy })
      if (hasBrick(state, cx, cy)) break
    }
  }
  return cells
}

/** Explotan los petardos sin mecha y, en cadena, los que alcance su fuego. */
function explode(state, rng) {
  const queue = state.bombs.filter((b) => b.fuse <= 0)
  if (!queue.length) return state
  const done = new Set(queue.map((b) => b.id))
  const lit = new Map()
  for (let i = 0; i < queue.length; i++) {
    for (const c of blastCells(state, queue[i])) {
      lit.set(key(c.x, c.y), c)
      const other = state.bombs.find((b) => b.x === c.x && b.y === c.y && !done.has(b.id))
      if (other) {
        done.add(other.id)
        queue.push(other)
      }
    }
  }
  const broken = [...lit.values()].filter((c) => hasBrick(state, c.x, c.y))
  const gifts = broken.filter(() => rng() < GIFT_CHANCE).map((c) => ({ ...c, kind: rng() < 0.5 ? 'bomb' : 'range' }))
  return {
    ...state,
    bombs: state.bombs.filter((b) => !done.has(b.id)),
    bricks: state.bricks.map((b, i) => b && !lit.has(i)),
    gifts: [...state.gifts, ...gifts],
    flames: [...state.flames.filter((f) => !lit.has(key(f.x, f.y))), ...[...lit.values()].map((c) => ({ ...c, t: FLAME }))],
    score: state.score + broken.length * BRICK_POINTS,
    blasts: state.blasts + 1,
  }
}

/** Las pelusas que toca el fuego desaparecen; varias a la vez valen cada una más. */
function burnFoes(state) {
  const foes = state.foes.filter((f) => !burning(state, f.x, f.y))
  const n = state.foes.length - foes.length
  return n ? { ...state, foes, kills: state.kills + n, score: state.score + (FOE_POINTS * n * (n + 1)) / 2 } : state
}

function moveFoe(foe, state, rng) {
  if (foe.wait > 1) return { ...foe, wait: foe.wait - 1 }
  const f = { ...foe, wait: foeMoveEvery(state.level) }
  const to = (d) => ({ x: f.x + DIRS[d][0], y: f.y + DIRS[d][1] })
  const open = NAMES.filter((d) => canEnter(state, to(d).x, to(d).y))
  if (!open.length) return f
  const far = (d) => Math.abs(to(d).x - state.me.x) + Math.abs(to(d).y - state.me.y)
  if (rng() < chaseChance(state.level)) f.dir = open.reduce((best, d) => (far(d) < far(best) ? d : best))
  else if (!open.includes(f.dir) || rng() < 0.25) f.dir = pick(open, rng)
  return { ...f, ...to(f.dir) }
}

/** held.dir: la cruceta mantenida sigue avanzando. */
export function step(state, held = {}, rng = Math.random) {
  if (state.status !== 'playing') return state
  let next = {
    ...state,
    moveCool: Math.max(0, state.moveCool - 1),
    shield: Math.max(0, state.shield - 1),
    bombs: state.bombs.map((b) => ({ ...b, fuse: b.fuse - 1 })),
    flames: state.flames.map((f) => ({ ...f, t: f.t - 1 })).filter((f) => f.t > 0),
  }
  if (held.dir && next.moveCool === 0) next = steer(next, held.dir)
  next = burnFoes(explode(next, rng))
  next = burnFoes({ ...next, foes: next.foes.map((f) => moveFoe(f, next, rng)) })
  next = check(next)
  if (next.status !== 'playing' || next.foes.length) return next
  const { lives, maxBombs, range, placed, blasts, kills, gifted, nextId } = next
  return newBoom(next.level + 1, { score: next.score + CLEAR_POINTS * next.level, lives, maxBombs, range, placed, blasts, kills, gifted, nextId }, rng)
}
