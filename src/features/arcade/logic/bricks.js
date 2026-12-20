// Rompebloques: reglas puras sobre un tablero de 100 × 100. Un paso = 1/60 s.
export const PADDLE = { y: 92, w: 22, h: 3, speed: 1.5 }
export const RADIUS = 1.7
export const COLS = 8
export const BRICK = { w: 100 / COLS, h: 5, top: 10 }
export const LIVES = 3
export const BRICK_POINTS = 10
/** Ángulo de salida en la punta de la paleta; en el centro sale recta. */
export const MAX_ANGLE = Math.PI / 3

/** Niveles en bucle: '.' vacío, '1' normal, '2' resistente (dos golpes). */
export const LEVELS = [
  ['11111111', '11111111', '11111111'],
  ['11.11.11', '11111111', '.111111.', '..1111..'],
  ['22222222', '1.1.1.1.', '.1.1.1.1', '11111111'],
  ['2.1111.2', '11.22.11', '1.1111.1', '11.11.11', '22....22'],
]

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const clampPaddle = (x) => clamp(x, PADDLE.w / 2, 100 - PADDLE.w / 2)
export const ballSpeed = (level) => Math.min(1.5, 0.85 + (level - 1) * 0.07)

export function levelBricks(level) {
  return LEVELS[(level - 1) % LEVELS.length].flatMap((row, r) => [...row].flatMap((hits, c) => (
    hits === '.' ? [] : [{ x: c * BRICK.w, y: BRICK.top + r * BRICK.h, hits: Number(hits), row: r }]
  )))
}

/** La pelota espera pegada a la paleta hasta que se lanza. */
const serve = (state) => ({ ...state, held: true, ball: { x: state.paddle, y: PADDLE.y - RADIUS, vx: 0, vy: 0 } })

export const newBricks = () => serve({ paddle: 50, bricks: levelBricks(1), level: 1, score: 0, lives: LIVES, bounces: 0, status: 'playing' })

export function movePaddle(state, x) {
  if (state.status !== 'playing') return state
  const paddle = clampPaddle(x)
  return { ...state, paddle, ball: state.held ? { ...state.ball, x: paddle } : state.ball }
}

export function launch(state, rng = Math.random) {
  if (state.status !== 'playing' || !state.held) return state
  const angle = (rng() < 0.5 ? -1 : 1) * 0.35
  const speed = ballSpeed(state.level)
  return { ...state, held: false, ball: { ...state.ball, vx: speed * Math.sin(angle), vy: -speed * Math.cos(angle) } }
}

const brickAt = (bricks, x, y) => bricks.findIndex((b) => x + RADIUS > b.x && x - RADIUS < b.x + BRICK.w && y + RADIUS > b.y && y - RADIUS < b.y + BRICK.h)

/** held.dir: cruceta o flechas mantenidas. */
export function step(state, held = {}) {
  if (state.status !== 'playing') return state
  let next = held.dir === 'left' || held.dir === 'right' ? movePaddle(state, state.paddle + (held.dir === 'left' ? -1 : 1) * PADDLE.speed) : state
  if (next.held) return next
  let { x, y, vx, vy } = next.ball
  let { bricks, score, bounces } = next
  const hit = (i) => {
    const brick = bricks[i]
    bricks = brick.hits > 1 ? bricks.map((b, n) => (n === i ? { ...b, hits: b.hits - 1 } : b)) : bricks.filter((_, n) => n !== i)
    if (brick.hits > 1) bounces++
    else score += BRICK_POINTS * next.level
  }
  // un eje a la vez: así se sabe qué cara del bloque tocó
  x += vx
  if (x < RADIUS || x > 100 - RADIUS) {
    x = clamp(x, RADIUS, 100 - RADIUS)
    vx = -vx
    bounces++
  }
  let i = brickAt(bricks, x, y)
  if (i >= 0) {
    hit(i)
    x -= vx
    vx = -vx
  }
  const before = y
  y += vy
  if (y < RADIUS) {
    y = RADIUS
    vy = Math.abs(vy)
    bounces++
  }
  i = brickAt(bricks, x, y)
  if (i >= 0) {
    hit(i)
    y -= vy
    vy = -vy
  }
  if (vy > 0 && before + RADIUS <= PADDLE.y + PADDLE.h && y + RADIUS >= PADDLE.y && Math.abs(x - next.paddle) <= PADDLE.w / 2 + RADIUS) {
    const angle = clamp((x - next.paddle) / (PADDLE.w / 2), -1, 1) * MAX_ANGLE
    const speed = ballSpeed(next.level)
    vx = speed * Math.sin(angle)
    vy = -speed * Math.cos(angle)
    y = PADDLE.y - RADIUS
    bounces++
  }
  next = { ...next, bricks, score, bounces, ball: { x, y, vx, vy } }
  if (!bricks.length) return serve({ ...next, level: next.level + 1, bricks: levelBricks(next.level + 1) })
  if (y - RADIUS > 100) {
    const lives = next.lives - 1
    return lives > 0 ? serve({ ...next, lives }) : { ...next, lives, status: 'over' }
  }
  return next
}
