// Barreras (cruce vertical): un bloque sube desde abajo cruzando muros con huecos que se corren de lado.
// Matriz de 11 × 11: fila 10 la salida, fila 0 la meta, muros en las filas impares y descanso en las pares.
// Un paso = 1/60 s.
export const SIZE = 11
export const START = SIZE - 1
export const LIVES = 4
export const ROW_POINTS = 5
export const CROSS_POINTS = 100
/** Pasos que se queda a la vista el aviso de choque o de cruce. */
export const FLASH = 30

/** Nivel con dos cifras, como en la consola de bolsillo: 01, 02… */
export const levelLabel = (level) => String(level).padStart(2, '0')

export const isWallRow = (y) => y > 0 && y < START && y % 2 === 1
export const WALL_ROWS = Array.from({ length: SIZE }, (_, y) => y).filter(isWallRow)

/** Cada cuántos pasos se corre un muro (más rápido en cada nivel, con tope). */
export const shiftEvery = (level, row = 0) => Math.max(9, 34 - (level - 1) * 3 - (row % 3) * 2)
/** Huecos por muro: 2 en los niveles 1 y 2; desde el 3, uno solo. */
export const gapCount = (level) => (level < 3 ? 2 : 1)
/** Ancho de cada hueco: 2 casillas, salvo el hueco único de los niveles 3 y 4 (3). Nunca menos de 2. */
export const gapWidth = (level) => (level >= 3 && level < 5 ? 3 : 2)

/**
 * Un muro: `solid[x]` dice si la casilla tiene bloque. Siempre deja al menos un hueco del ancho pedido, y los
 * huecos nunca se tocan (así siempre se ve dónde está la abertura).
 */
export function makeWall(level, rng = Math.random) {
  const width = gapWidth(level)
  const count = gapCount(level)
  const solid = Array(SIZE).fill(true)
  const stride = Math.floor(SIZE / count)
  const base = Math.floor(rng() * SIZE)
  for (let g = 0; g < count; g++) {
    const start = base + g * stride
    for (let k = 0; k < width; k++) solid[(start + k) % SIZE] = false
  }
  return solid
}

const rotate = (solid, dir) => (dir > 0 ? [solid.at(-1), ...solid.slice(0, -1)] : [...solid.slice(1), solid[0]])

export function newCross(level = 1, score = 0, lives = LIVES, rng = Math.random) {
  const walls = {}
  WALL_ROWS.forEach((y, i) => {
    walls[y] = { solid: makeWall(level, rng), dir: i % 2 ? -1 : 1, every: shiftEvery(level, i), wait: shiftEvery(level, i) }
  })
  return { x: Math.floor(SIZE / 2), y: START, best: START, walls, level, score, lives, flash: null, crossed: 0, status: 'playing' }
}

/** Choca: pierde una vida y vuelve a la salida. */
function crash(state) {
  const lives = state.lives - 1
  const flash = { kind: 'hit', x: state.x, y: state.y, t: FLASH }
  if (lives <= 0) return { ...state, lives: 0, flash, status: 'over' }
  return { ...state, lives, flash, x: Math.floor(SIZE / 2), y: START, best: START }
}

const blocked = (state, x, y) => isWallRow(y) && state.walls[y].solid[x]

/** Cruceta: ← → alinean, ↑ sube una fila, ↓ baja una (sin salir del tablero). Entrar en un bloque es chocar. */
export function move(state, dir) {
  if (state.status !== 'playing') return state
  const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0
  const dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0
  const x = state.x + dx
  const y = state.y + dy
  if (x < 0 || x >= SIZE || y > START) return state
  if (blocked(state, x, y)) return crash(state)
  let next = { ...state, x, y }
  if (y < state.best) next = { ...next, best: y, score: next.score + ROW_POINTS * next.level }
  if (y === 0) {
    // ¡cruzó! siguiente nivel, muros nuevos y de vuelta abajo
    const score = next.score + CROSS_POINTS * next.level
    return { ...newCross(next.level + 1, score, next.lives), flash: { kind: 'win', x, y, t: FLASH }, crossed: next.crossed + 1 }
  }
  return next
}

/** Los muros se corren solos; el bloque solo se mueve con la cruceta. */
export function step(state) {
  if (state.status !== 'playing') return state
  const walls = {}
  let hit = false
  for (const y of WALL_ROWS) {
    const w = state.walls[y]
    if (w.wait > 1) {
      walls[y] = { ...w, wait: w.wait - 1 }
      continue
    }
    const solid = rotate(w.solid, w.dir)
    walls[y] = { ...w, solid, wait: w.every }
    // el muro que se corre encima del bloque lo alcanza
    if (y === state.y && solid[state.x]) hit = true
  }
  const flash = state.flash && state.flash.t > 1 ? { ...state.flash, t: state.flash.t - 1 } : null
  const next = { ...state, walls, flash }
  return hit ? crash(next) : next
}
