// Autopista: 4 carriles y tráfico que baja cada vez más rápido. Tablero de 100 × 100, un paso = 1/60 s.
export const LANES = 4
export const CAR = { y: 80, h: 15 }
/** Distancia entre filas de tráfico: sobra sitio para cambiar de carril. */
export const ROW_GAP = 42
export const LIVES = 3
export const CARS_PER_LEVEL = 12
export const CAR_POINTS = 10
export const TURBO = 1.7

/** Desde el nivel 1 ya va ágil (antes partía en 0,5); sube parejo hasta el mismo tope de siempre. */
export const START_SPEED = 0.72
export const MAX_SPEED = 1.15
export const roadSpeed = (level) => Math.min(MAX_SPEED, START_SPEED + (level - 1) * 0.055)
/** Probabilidad de que una fila traiga dos autos en vez de uno: ya en el nivel 1 hay filas dobles. */
export const doubleChance = (level) => Math.min(0.75, 0.38 + (level - 1) * 0.06)

export const newRoad = () => ({ lane: 1, cars: [], travel: ROW_GAP, safe: 1, offset: 0, passed: 0, level: 1, score: 0, lives: LIVES, status: 'playing' })

export const toLane = (state, lane) => (
  state.status === 'playing' && lane >= 0 && lane < LANES && lane !== state.lane ? { ...state, lane } : state
)

/** Siempre queda libre un carril a lo más a un paso del anterior: nunca hay un muro imposible. */
export function trafficRow(safe, level, rng = Math.random) {
  const free = Math.min(LANES - 1, Math.max(0, safe + Math.floor(rng() * 3) - 1))
  const others = [0, 1, 2, 3].filter((l) => l !== free)
  const count = rng() < doubleChance(level) ? 2 : 1
  while (others.length > count) others.splice(Math.floor(rng() * others.length), 1)
  return { safe: free, cars: others.map((lane) => ({ lane, y: -CAR.h, kind: Math.floor(rng() * 3) })) }
}

const overlaps = (car, lane) => car.lane === lane && car.y + CAR.h > CAR.y + 1 && car.y < CAR.y + CAR.h - 1

/** held.action o ↑ mantenidos: turbo (el doble de puntos por auto). */
export function step(state, held = {}, rng = Math.random) {
  if (state.status !== 'playing') return state
  const turbo = Boolean(held.action || held.dir === 'up')
  const speed = roadSpeed(state.level) * (turbo ? TURBO : 1)
  const moved = state.cars.map((c) => ({ ...c, y: c.y + speed }))
  const offset = (state.offset + speed) % 20
  if (moved.some((c) => overlaps(c, state.lane))) {
    const lives = state.lives - 1
    // tras un choque la pista queda despejada
    return lives > 0 ? { ...state, cars: [], travel: 0, offset, turbo: false, lives } : { ...state, cars: moved, turbo: false, lives, status: 'over' }
  }
  let cars = moved.filter((c) => c.y < 100)
  const gone = moved.length - cars.length
  const passed = state.passed + gone
  let { safe } = state
  let travel = state.travel + speed
  if (travel >= ROW_GAP) {
    travel -= ROW_GAP
    const row = trafficRow(safe, state.level, rng)
    safe = row.safe
    cars = [...cars, ...row.cars]
  }
  return {
    ...state, cars, travel, safe, offset, turbo, passed,
    score: state.score + gone * CAR_POINTS * (turbo ? 2 : 1),
    level: 1 + Math.floor(passed / CARS_PER_LEVEL),
  }
}
