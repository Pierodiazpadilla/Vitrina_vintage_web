// Gusanito: reglas puras. El estado nunca se muta; `rng` se inyecta en las pruebas.
export const SIZE = 15
/** Giros que se guardan entre tick y tick (↑ y enseguida → en una esquina: se hacen los dos). */
export const QUEUE_MAX = 2
export const FOOD_POINTS = 10
export const BONUS_POINTS = 50
/** Cada cuántos stickers aparece la mascota, y cuántos pasos se queda. */
export const BONUS_EVERY = 5
export const BONUS_STEPS = 45
export const FOOD_KINDS = 3

export const VECTORS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
export const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' }

const same = (a, b) => a && b && a.x === b.x && a.y === b.y

/** Casilla libre al azar (null si el tablero está lleno). */
export function freeCell(taken, rng = Math.random) {
  const used = new Set(taken.filter(Boolean).map((c) => c.y * SIZE + c.x))
  const free = []
  for (let i = 0; i < SIZE * SIZE; i++) if (!used.has(i)) free.push(i)
  if (!free.length) return null
  const i = free[Math.min(free.length - 1, Math.floor(rng() * free.length))]
  return { x: i % SIZE, y: Math.floor(i / SIZE) }
}

const newFood = (taken, rng) => {
  const cell = freeCell(taken, rng)
  return cell && { ...cell, kind: Math.min(FOOD_KINDS - 1, Math.floor(rng() * FOOD_KINDS)) }
}

export function newSnake(rng = Math.random) {
  const snake = [{ x: 6, y: 7 }, { x: 5, y: 7 }, { x: 4, y: 7 }]
  return { snake, dir: 'right', queue: [], food: newFood(snake, rng), bonus: null, eaten: 0, score: 0, status: 'playing' }
}

/** Pide un giro. Se compara con el último giro pendiente: dos giros rápidos nunca suman 180°. */
export function turn(state, dir) {
  if (state.status !== 'playing' || !VECTORS[dir] || state.queue.length >= QUEUE_MAX) return state
  const last = state.queue.at(-1) ?? state.dir
  if (dir === last || dir === OPPOSITE[last]) return state
  return { ...state, queue: [...state.queue, dir] }
}

/** Un paso: como mucho un giro de la cola, avanzar, comer o chocar. */
export function step(state, rng = Math.random) {
  if (state.status !== 'playing') return state
  const [dir = state.dir, ...queue] = state.queue
  const [dx, dy] = VECTORS[dir]
  const head = { x: state.snake[0].x + dx, y: state.snake[0].y + dy }
  const ate = same(head, state.food)
  // sin comer, la cola se mueve: entrar en la casilla que deja es válido
  const body = ate ? state.snake : state.snake.slice(0, -1)
  const crash = head.x < 0 || head.y < 0 || head.x >= SIZE || head.y >= SIZE || body.some((c) => same(c, head))
  if (crash) return { ...state, dir, queue: [], status: 'over' }

  const snake = [head, ...body]
  const gotBonus = same(head, state.bonus)
  let bonus = gotBonus ? null : state.bonus && { ...state.bonus, steps: state.bonus.steps - 1 }
  if (bonus && bonus.steps <= 0) bonus = null
  const eaten = state.eaten + (ate ? 1 : 0)
  const score = state.score + (ate ? FOOD_POINTS : 0) + (gotBonus ? BONUS_POINTS : 0)
  let food = state.food
  if (ate) {
    food = newFood([...snake, bonus], rng)
    if (!food) return { ...state, snake, dir, queue, bonus, food, eaten, score, status: 'won' }
    if (eaten % BONUS_EVERY === 0 && !bonus) {
      const cell = freeCell([...snake, food], rng)
      bonus = cell && { ...cell, steps: BONUS_STEPS }
    }
  }
  return { ...state, snake, dir, queue, food, bonus, eaten, score }
}

/** Milisegundos por paso: acelera con cada sticker. */
export const snakeDelay = (eaten) => Math.max(75, 180 - eaten * 5)
