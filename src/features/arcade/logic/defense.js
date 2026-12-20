// Defensa espacial: oleadas que bajan en bloque y una nave en la base. Tablero de 100 × 100, un paso = 1/60 s.
export const SHIP = { y: 89, w: 11, h: 8, speed: 1.3 }
export const FOE = { w: 8, h: 6, gapX: 12, gapY: 8.5 }
export const COLS = 6
export const LIVES = 3
export const MAX_SHOTS = 3
export const COOLDOWN = 16
/** Pasos de respiro (parpadeando) tras perder una vida. */
export const SHIELD = 90
export const FOE_POINTS = 10

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
export const waveRows = (wave) => Math.min(5, 2 + Math.ceil(wave / 2))

export function newWave(wave) {
  const foes = []
  for (let r = 0; r < waveRows(wave); r++) {
    for (let c = 0; c < COLS; c++) foes.push({ x: 10 + c * FOE.gapX, y: 6 + r * FOE.gapY, kind: r % 3 })
  }
  return foes
}

export const newDefense = () => ({
  ship: 50, foes: newWave(1), total: newWave(1).length, dir: 1, shots: [], bombs: [], cooldown: 0, shield: 0,
  wave: 1, score: 0, fired: 0, lives: LIVES, status: 'playing',
})

export const moveShip = (state, x) => (state.status === 'playing' ? { ...state, ship: clamp(x, SHIP.w / 2, 100 - SHIP.w / 2) } : state)

export function fire(state) {
  if (state.status !== 'playing' || state.cooldown > 0 || state.shots.length >= MAX_SHOTS) return state
  return { ...state, shots: [...state.shots, { x: state.ship, y: SHIP.y }], cooldown: COOLDOWN, fired: state.fired + 1 }
}

/** Más rápido en cada oleada y mientras menos quedan. */
export const foeSpeed = ({ wave, foes, total }) => Math.min(0.9, (0.1 + wave * 0.025) * (1 + 2 * (1 - foes.length / total)))

/** held.action o ↑ mantenidos: disparo continuo. */
export function step(state, held = {}, rng = Math.random) {
  if (state.status !== 'playing') return state
  let next = { ...state, cooldown: Math.max(0, state.cooldown - 1), shield: Math.max(0, state.shield - 1) }
  if (held.dir === 'left' || held.dir === 'right') next = moveShip(next, next.ship + (held.dir === 'left' ? -1 : 1) * SHIP.speed)
  if (held.action || held.dir === 'up') next = fire(next)

  // la oleada va de lado y baja un escalón en cada borde
  let dx = next.dir * foeSpeed(next)
  const edge = next.foes.some((f) => f.x + dx < 1 || f.x + FOE.w + dx > 99)
  if (edge) {
    next.dir = -next.dir
    dx = 0
  }
  let foes = next.foes.map((f) => ({ ...f, x: f.x + dx, y: f.y + (edge ? 4 : 0) }))

  const shots = []
  for (const shot of next.shots) {
    const y = shot.y - 2
    const i = foes.findIndex((f) => shot.x > f.x - 0.8 && shot.x < f.x + FOE.w + 0.8 && y < f.y + FOE.h && y + 4 > f.y)
    if (i >= 0) {
      foes = foes.filter((_, n) => n !== i)
      next.score += FOE_POINTS * next.wave
    } else if (y > -4) shots.push({ ...shot, y })
  }
  let bombs = next.bombs.map((b) => ({ ...b, y: b.y + 0.65 })).filter((b) => b.y < 100)
  if (foes.length && bombs.length < 2 + Math.min(3, next.wave) && rng() < 0.008 + next.wave * 0.002) {
    const from = foes[Math.min(foes.length - 1, Math.floor(rng() * foes.length))]
    bombs.push({ x: from.x + FOE.w / 2, y: from.y + FOE.h })
  }
  next = { ...next, foes, shots, bombs }

  if (!foes.length) {
    const wave = next.wave + 1
    const fresh = newWave(wave)
    return { ...next, wave, foes: fresh, total: fresh.length, dir: 1, shots: [], bombs: [] }
  }
  if (foes.some((f) => f.y + FOE.h >= SHIP.y)) return { ...next, lives: 0, status: 'over' }
  const struck = !next.shield && bombs.some((b) => Math.abs(b.x - next.ship) < SHIP.w / 2 && b.y + 3 > SHIP.y && b.y < SHIP.y + SHIP.h)
  if (struck) {
    const lives = next.lives - 1
    bombs = []
    return { ...next, bombs, lives, shield: SHIELD, status: lives > 0 ? 'playing' : 'over' }
  }
  return next
}
