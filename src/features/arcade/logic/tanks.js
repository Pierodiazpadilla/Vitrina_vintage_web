// Tanques: matriz de 13 × 13 casillas, un tanque por casilla. Oleadas que entran por arriba y los lados, disparan y
// se mueven cada vez más rápido. Un paso = 1/60 s; todo lo demás se cuenta en pasos.
export const SIZE = 13
export const LIVES = 3
/** Pasos entre casilla y casilla al mantener la cruceta. */
export const MOVE_EVERY = 9
/** Pasos entre casilla y casilla de las balas (≈ 15 casillas por segundo). */
export const BULLET_EVERY = 4
export const FIRE_COOLDOWN = 14
/** Pasos de invulnerabilidad (parpadeando) tras perder una vida o empezar una oleada. */
export const SHIELD = 100
export const BOOM = 24
export const FOE_POINTS = 20
export const WAVE_BONUS = 50
export const SPAWN_EVERY = 70

export const HOME = { x: 6, y: 12 }
/** Entradas de los enemigos: la fila de arriba y lo alto de los costados, lejos de la base. */
export const SPAWNS = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 12, y: 0 }, { x: 0, y: 4 }, { x: 12, y: 4 }]
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const DIR_NAMES = Object.keys(DIRS)

/** Enemigos de la oleada, cuántos a la vez, y cada cuántos pasos se mueven. */
export const waveSize = (level) => Math.min(12, 3 + level)
export const maxOnBoard = (level) => Math.min(5, 2 + Math.floor(level / 2))
export const foeMoveEvery = (level) => Math.max(10, 30 - (level - 1) * 3)
/** Probabilidad, en cada paso, de que un enemigo dispare sin tener a quién apuntar. */
export const foeFireChance = (level) => Math.min(0.02, 0.006 + level * 0.0015)

/** Probabilidad, en cada paso, de que dispare si tiene al jugador en su fila o columna. */
export const aimChance = (level) => Math.min(0.1, 0.03 + level * 0.01)

const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE
const at = (list, x, y) => list.findIndex((t) => t.x === x && t.y === y)
const ahead = ({ x, y, dir }) => ({ x: x + DIRS[dir][0], y: y + DIRS[dir][1] })

export const newTanks = (level = 1, score = 0, lives = LIVES) => ({
  me: { ...HOME, dir: 'up' }, foes: [], bullets: [], booms: [],
  pending: waveSize(level), spawnCool: 20, moveCool: 0, fireCool: 0, shield: SHIELD,
  level, score, lives, fired: 0, kills: 0, nextId: 1, status: 'playing',
})

/** Puede entrar en una casilla: dentro, sin otro tanque. */
function free(state, x, y, self) {
  if (!inside(x, y)) return false
  if (self !== 'me' && state.me.x === x && state.me.y === y) return false
  return state.foes.every((f) => f === self || f.x !== x || f.y !== y)
}

/** Pierde una vida: explosión, base despejada y un respiro. */
function hurt(state) {
  const lives = state.lives - 1
  const booms = [...state.booms, { x: state.me.x, y: state.me.y, t: BOOM }]
  if (lives <= 0) return { ...state, lives: 0, booms, status: 'over' }
  // si un enemigo ocupa la base, se va (sin puntos): volver nunca es chocar
  const foes = state.foes.filter((f) => Math.abs(f.x - HOME.x) + Math.abs(f.y - HOME.y) > 1)
  return { ...state, lives, booms, foes, me: { ...HOME, dir: 'up' }, bullets: state.bullets.filter((b) => b.from === 'me'), shield: SHIELD }
}

/** Cruceta: mira hacia `dir` y avanza una casilla si está libre. Meterse en un enemigo es chocar. */
export function steer(state, dir) {
  if (state.status !== 'playing' || !DIRS[dir]) return state
  const me = { ...state.me, dir }
  const to = ahead(me)
  const next = { ...state, me, moveCool: MOVE_EVERY }
  if (at(state.foes, to.x, to.y) >= 0) return state.shield ? next : hurt(next)
  return free(state, to.x, to.y, 'me') ? { ...next, me: { ...me, ...to } } : next
}

/** Botón: una bala a la vez desde el cañón (si el cañón da contra el borde, no sale). */
export function fire(state) {
  if (state.status !== 'playing' || state.fireCool > 0 || state.bullets.some((b) => b.from === 'me')) return state
  const from = ahead(state.me)
  if (!inside(from.x, from.y)) return state
  const bullet = { ...from, dir: state.me.dir, from: 'me', wait: BULLET_EVERY }
  return checkHits({ ...state, bullets: [...state.bullets, bullet], fireCool: FIRE_COOLDOWN, fired: state.fired + 1 })
}

/** Una bala en la casilla de un tanque lo destruye; dos balas que se cruzan se anulan. */
function checkHits(state) {
  let next = state
  const bullets = []
  for (const b of state.bullets) {
    if (!inside(b.x, b.y)) continue
    if (b.from === 'me') {
      const i = at(next.foes, b.x, b.y)
      if (i >= 0) {
        next = {
          ...next,
          foes: next.foes.filter((_, n) => n !== i),
          booms: [...next.booms, { x: b.x, y: b.y, t: BOOM }],
          score: next.score + FOE_POINTS * next.level,
          kills: next.kills + 1,
        }
        continue
      }
    } else if (b.x === next.me.x && b.y === next.me.y) {
      if (!next.shield) return hurt(next)
      continue
    }
    const clash = bullets.findIndex((o) => o.from !== b.from && o.x === b.x && o.y === b.y)
    if (clash >= 0) bullets.splice(clash, 1)
    else bullets.push(b)
  }
  return { ...next, bullets }
}

/** El enemigo mira hacia el jugador si lo tiene en su fila o columna. */
function aim(foe, me) {
  if (foe.x === me.x) return me.y > foe.y ? 'down' : 'up'
  if (foe.y === me.y) return me.x > foe.x ? 'right' : 'left'
  return null
}

function moveFoes(state, rng) {
  let next = state
  for (const { id } of state.foes) {
    const foe = next.foes.find((o) => o.id === id)
    if (next.status !== 'playing') break
    if (!foe) continue // se fue al despejar la base
    const f = { ...foe, wait: foe.wait - 1, cool: Math.max(0, foe.cool - 1) }
    const put = (s, patch = {}) => ({ ...s, ...patch, foes: s.foes.map((o) => (o.id === id ? f : o)) })
    if (f.wait <= 0) {
      f.wait = foeMoveEvery(next.level)
      // a veces se gira (con preferencia hacia abajo, donde está la base)
      if (rng() < 0.3) f.dir = rng() < 0.4 ? 'down' : DIR_NAMES[Math.floor(rng() * 4)]
      const to = ahead(f)
      if (to.x === next.me.x && to.y === next.me.y) {
        if (!next.shield) {
          next = hurt(put(next))
          continue
        }
      } else if (free(next, to.x, to.y, foe)) Object.assign(f, to)
      else f.dir = DIR_NAMES[Math.floor(rng() * 4)]
    }
    const target = aim(f, next.me)
    const shoot = f.cool === 0 && (target ? rng() < aimChance(next.level) : rng() < foeFireChance(next.level))
    let { bullets } = next
    if (shoot) {
      if (target) f.dir = target
      const from = ahead(f)
      if (inside(from.x, from.y) && bullets.filter((b) => b.from === 'foe').length < 2 + next.level) {
        bullets = [...bullets, { ...from, dir: f.dir, from: 'foe', wait: BULLET_EVERY }]
        f.cool = Math.max(40, 120 - next.level * 8)
      }
    }
    next = put(next, { bullets })
  }
  return next
}

/** Entra un enemigo por una entrada libre (no pegada al jugador) mientras quede oleada y haya sitio. */
function spawn(state, rng) {
  if (state.spawnCool > 0) return { ...state, spawnCool: state.spawnCool - 1 }
  if (!state.pending || state.foes.length >= maxOnBoard(state.level)) return state
  const open = SPAWNS.filter((p) => free(state, p.x, p.y, null) && Math.abs(p.x - state.me.x) + Math.abs(p.y - state.me.y) > 2)
  if (!open.length) return state
  const p = open[Math.floor(rng() * open.length)]
  const foe = { ...p, id: state.nextId, dir: p.y === 0 ? 'down' : p.x === 0 ? 'right' : 'left', wait: foeMoveEvery(state.level), cool: 60 }
  return { ...state, foes: [...state.foes, foe], nextId: state.nextId + 1, pending: state.pending - 1, spawnCool: SPAWN_EVERY }
}

/** held.dir: la cruceta mantenida sigue avanzando; held.action: disparo seguido. */
export function step(state, held = {}, rng = Math.random) {
  if (state.status !== 'playing') return state
  let next = {
    ...state,
    moveCool: Math.max(0, state.moveCool - 1),
    fireCool: Math.max(0, state.fireCool - 1),
    shield: Math.max(0, state.shield - 1),
    booms: state.booms.map((b) => ({ ...b, t: b.t - 1 })).filter((b) => b.t > 0),
  }
  if (held.dir && next.moveCool === 0) next = steer(next, held.dir)
  if (next.status !== 'playing') return next
  if (held.action) next = fire(next)

  // las balas avanzan casilla a casilla
  next = checkHits({
    ...next,
    bullets: next.bullets.map((b) => (b.wait > 1 ? { ...b, wait: b.wait - 1 } : { ...ahead(b), dir: b.dir, from: b.from, wait: BULLET_EVERY })),
  })
  if (next.status !== 'playing') return next
  next = moveFoes(next, rng)
  if (next.status !== 'playing') return next
  next = checkHits(next)
  if (next.status !== 'playing') return next
  next = spawn(next, rng)

  if (!next.pending && !next.foes.length) {
    const level = next.level + 1
    return { ...newTanks(level, next.score + WAVE_BONUS * next.level, next.lives), me: next.me, booms: next.booms, kills: next.kills, fired: next.fired, nextId: next.nextId }
  }
  return next
}
