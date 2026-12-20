// Rebote vs Vin: paletas uno contra uno. Vin arriba, quien juega abajo. Tablero de 100 × 100, un paso = 1/60 s.
export const TARGET = 5
export const PADDLE = { w: 22, h: 3, speed: 1.5 }
export const VIN_Y = 11
export const PLAYER_Y = 92
export const RADIUS = 1.9
export const SERVE_STEPS = 45
export const MAX_ANGLE = 0.95

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const clampPaddle = (x) => clamp(x, PADDLE.w / 2, 100 - PADDLE.w / 2)

/** Vin corre un poco más en cada nivel, pero siempre menos que una pelota bien angulada. */
export const vinSpeed = (level) => Math.min(0.85, 0.42 + level * 0.06)
export const startSpeed = (level) => Math.min(1.25, 0.85 + level * 0.05)
const TOP_SPEED = 1.7

const serve = (state, toPlayer) => ({ ...state, wait: SERVE_STEPS, toPlayer, ball: { x: 50, y: 50, vx: 0, vy: 0 } })

export const newDuel = (level = 1) => serve({ level, player: 50, vin: 50, aim: 0, speed: startSpeed(level), points: 0, vinPoints: 0, bounces: 0, status: 'playing' }, true)

export const movePlayer = (state, x) => (state.status === 'playing' ? { ...state, player: clampPaddle(x) } : state)

function point(state, mine) {
  const next = { ...state, points: state.points + (mine ? 1 : 0), vinPoints: state.vinPoints + (mine ? 0 : 1), speed: startSpeed(state.level) }
  if (next.points >= TARGET) return { ...next, status: 'won' }
  if (next.vinPoints >= TARGET) return { ...next, status: 'over' }
  return serve(next, !mine) // saca hacia quien perdió el punto
}

/** Vin persigue la pelota solo cuando va hacia él, con un error de puntería que cambia en cada golpe. */
export function moveVin(state) {
  const target = state.ball.vy < 0 ? state.ball.x + state.aim : 50
  const max = state.ball.vy < 0 ? vinSpeed(state.level) : 0.25
  return clampPaddle(state.vin + clamp(target - state.vin, -max, max))
}

export function step(state, held = {}, rng = Math.random) {
  if (state.status !== 'playing') return state
  let next = held.dir === 'left' || held.dir === 'right' ? movePlayer(state, state.player + (held.dir === 'left' ? -1 : 1) * PADDLE.speed) : state
  next = { ...next, vin: moveVin(next) }
  if (next.wait > 0) {
    const wait = next.wait - 1
    if (wait) return { ...next, wait }
    const angle = (rng() - 0.5) * 0.9
    return { ...next, wait, ball: { ...next.ball, vx: next.speed * Math.sin(angle), vy: (next.toPlayer ? 1 : -1) * next.speed * Math.cos(angle) } }
  }
  let { x, y, vx, vy } = next.ball
  let { speed, bounces, aim } = next
  const before = y
  x += vx
  y += vy
  if (x < RADIUS || x > 100 - RADIUS) {
    x = clamp(x, RADIUS, 100 - RADIUS)
    vx = -vx
    bounces++
  }
  const bounce = (paddle, up) => {
    speed = Math.min(TOP_SPEED, speed * 1.04)
    const angle = clamp((x - paddle) / (PADDLE.w / 2), -1, 1) * MAX_ANGLE
    vx = speed * Math.sin(angle)
    vy = (up ? -1 : 1) * speed * Math.cos(angle)
    bounces++
  }
  const reaches = (paddle) => Math.abs(x - paddle) <= PADDLE.w / 2 + RADIUS
  if (vy > 0 && before + RADIUS <= PLAYER_Y + PADDLE.h && y + RADIUS >= PLAYER_Y && reaches(next.player)) {
    bounce(next.player, true)
    y = PLAYER_Y - RADIUS
    aim = (rng() - 0.5) * PADDLE.w * 1.1
  } else if (vy < 0 && before - RADIUS >= VIN_Y - PADDLE.h && y - RADIUS <= VIN_Y && reaches(next.vin)) {
    bounce(next.vin, false)
    y = VIN_Y + RADIUS
  }
  next = { ...next, speed, bounces, aim, ball: { x, y, vx, vy } }
  if (y < -RADIUS) return point(next, true)
  if (y > 100 + RADIUS) return point(next, false)
  return next
}
