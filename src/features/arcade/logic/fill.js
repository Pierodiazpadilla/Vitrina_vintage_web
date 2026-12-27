// Relleno (el juego I del Brick Game): "Tetris al revés". Una masa con huecos cuelga del techo y baja de a una fila;
// el cañón dispara bloques que se pegan debajo de ella para completar filas. Un paso = 1/60 s.
// grid[fila][columna]: 0 vacío, MASS bloque de la masa, SHOT bloque disparado. La última fila es la del cañón.
export const COLS = 10
export const ROWS = 18
export const BASE = ROWS - 1
export const MASS = 1
export const SHOT = 2
export const LIVES = 3
export const START_ROWS = 5
/** Tras perder una vida solo quedan estas filas de arriba. */
export const KEEP_ROWS = 6
/** Pasos entre disparos al mantener el botón, y pasos por casilla de un bloque en vuelo. */
export const COOLDOWN = 10
export const SHOT_EVERY = 2
export const LINE_POINTS = 100
export const LINES_PER_LEVEL = 8
/** Completar otra fila antes de estos pasos encadena el combo. */
export const COMBO_WINDOW = 180
/** Pasos que se queda a la vista el aviso de golpe. */
export const FLASH = 30

/** Cada cuántos pasos baja la masa: 6 s en el nivel 1, medio segundo menos en cada nivel, con tope de 2.5 s (nivel 8). */
export const advanceEvery = (level) => Math.max(150, 360 - (level - 1) * 30)
export const levelFor = (lines) => 1 + Math.floor(lines / LINES_PER_LEVEL)

const emptyRow = () => Array(COLS).fill(0)
const isFull = (row) => row.every(Boolean)

/** Fila parcial al azar: de 2 a 4 huecos, así nunca sale completa ni vacía. */
export function makeRow(rng = Math.random) {
  const row = Array(COLS).fill(MASS)
  let holes = 2 + Math.min(2, Math.floor(rng() * 3))
  const free = row.map((_, x) => x)
  while (holes-- > 0) row[free.splice(Math.min(free.length - 1, Math.floor(rng() * free.length)), 1)[0]] = 0
  return row
}

export const newFill = (rng = Math.random) => ({
  grid: Array.from({ length: ROWS }, (_, y) => (y < START_ROWS ? makeRow(rng) : emptyRow())),
  x: Math.floor(COLS / 2),
  shots: [], cooldown: 0, wait: advanceEvery(1), advances: 0,
  score: 0, lines: 0, level: 1, combo: 0, comboLeft: 0, fired: 0, stuck: 0,
  lives: LIVES, flash: 0, status: 'playing',
})

/** Fila donde se pegaría un disparo por la columna x: justo debajo del bloque más bajo (0 = el techo). */
export function landingRow(grid, x) {
  let y = BASE
  while (y >= 0 && !grid[y][x]) y--
  return y + 1
}

export const moveTo = (state, x) => (state.status === 'playing' ? { ...state, x: Math.min(COLS - 1, Math.max(0, x)) } : state)

export function fire(state) {
  if (state.status !== 'playing' || state.cooldown > 0) return state
  return { ...state, shots: [...state.shots, { x: state.x, y: BASE, wait: SHOT_EVERY }], cooldown: COOLDOWN, fired: state.fired + 1 }
}

/** Quita las filas completas; las de abajo suben hacia el techo. */
export function clearLines(grid) {
  const kept = grid.filter((row) => !isFull(row))
  const cleared = grid.length - kept.length
  return cleared ? { grid: [...kept, ...Array.from({ length: cleared }, emptyRow)], cleared } : { grid, cleared }
}

/** Pega un bloque y, si completa una fila, la cobra: 100 × nivel × combo. */
function stick(state, x, y) {
  const placed = state.grid.map((row, r) => (r === y ? row.map((c, i) => (i === x ? SHOT : c)) : row))
  const { grid, cleared } = clearLines(placed)
  const next = { ...state, grid, stuck: state.stuck + 1 }
  if (!cleared) return next
  const combo = (state.comboLeft > 0 ? state.combo : 0) + 1
  const lines = state.lines + cleared
  return { ...next, lines, combo, comboLeft: COMBO_WINDOW, score: state.score + LINE_POINTS * cleared * state.level * combo, level: levelFor(lines) }
}

const invaded = (state) => state.grid[BASE].some(Boolean)

/** La masa llegó al cañón: una vida menos y se despeja la zona de abajo. */
function loseLife(state) {
  const lives = state.lives - 1
  const hit = { ...state, lives, shots: [], combo: 0, comboLeft: 0, flash: FLASH }
  if (lives <= 0) return { ...hit, status: 'over' }
  return { ...hit, grid: state.grid.map((row, y) => (y < KEEP_ROWS ? row : emptyRow())), wait: advanceEvery(state.level) }
}

/** Toda la masa baja una fila y entra otra por arriba. Un bloque en vuelo que quede tapado se pega debajo. */
export function advance(state, rng = Math.random) {
  let next = {
    ...state,
    grid: [makeRow(rng), ...state.grid.slice(0, -1)],
    shots: [],
    wait: advanceEvery(state.level),
    advances: state.advances + 1,
  }
  if (invaded(next)) return loseLife(next)
  for (const shot of state.shots) {
    if (!next.grid[shot.y][shot.x]) next.shots = [...next.shots, shot]
    else next = stick(next, shot.x, landingRow(next.grid, shot.x))
    if (invaded(next)) return loseLife(next)
  }
  return next
}

/** held.action o ↑ mantenidos: disparo continuo. */
export function step(state, held = {}, rng = Math.random) {
  if (state.status !== 'playing') return state
  let next = {
    ...state,
    cooldown: Math.max(0, state.cooldown - 1),
    comboLeft: Math.max(0, state.comboLeft - 1),
    flash: Math.max(0, state.flash - 1),
    wait: state.wait - 1,
  }
  if (held.action || held.dir === 'up') next = fire(next)

  // del más alto al más bajo (el orden en que salieron): cada uno encuentra ya pegado al de adelante
  const flying = next.shots
  next.shots = []
  for (const shot of flying) {
    if (shot.wait > 1) next.shots = [...next.shots, { ...shot, wait: shot.wait - 1 }]
    else if (shot.y > 0 && !next.grid[shot.y - 1][shot.x]) next.shots = [...next.shots, { ...shot, y: shot.y - 1, wait: SHOT_EVERY }]
    else next = stick(next, shot.x, shot.y)
    if (invaded(next)) return loseLife(next)
  }
  return next.wait <= 0 ? advance(next, rng) : next
}
