// Bloques: reglas puras del tablero clásico de 10 × 18.
export const COLS = 10
export const ROWS = 18
export const SHAPES = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  O: [[1, 1], [1, 1]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
}
export const LINE_POINTS = [0, 100, 300, 500, 800]
export const LINES_PER_LEVEL = 10

export const emptyBoard = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null))

/** Bolsa de 7: cada figura sale una vez antes de repetirse. */
export function newBag(rng = Math.random) {
  const bag = Object.keys(SHAPES)
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[bag[i], bag[j]] = [bag[j], bag[i]]
  }
  return bag
}

export const spawn = (type) => {
  const shape = SHAPES[type]
  return { type, shape, x: Math.floor((COLS - shape[0].length) / 2), y: type === 'I' ? -1 : 0 }
}

export const rotateShape = (shape) => shape[0].map((_, c) => shape.map((row) => row[c]).reverse())

export function collides(board, piece) {
  return piece.shape.some((row, r) => row.some((on, c) => {
    if (!on) return false
    const x = piece.x + c
    const y = piece.y + r
    return x < 0 || x >= COLS || y >= ROWS || (y >= 0 && board[y][x] !== null)
  }))
}

/** Filas llenas fuera; entran vacías por arriba. */
export function clearLines(board) {
  const kept = board.filter((row) => row.some((c) => c === null))
  const lines = ROWS - kept.length
  return { board: [...Array.from({ length: lines }, () => Array(COLS).fill(null)), ...kept], lines }
}

export function newBlocks(rng = Math.random) {
  const [type, next, ...bag] = newBag(rng)
  return { board: emptyBoard(), piece: spawn(type), next, bag, score: 0, lines: 0, level: 1, cleared: 0, status: 'playing' }
}

const tryPiece = (state, piece) => (collides(state.board, piece) ? null : { ...state, piece })

export const move = (state, dx) =>
  (state.status === 'playing' && tryPiece(state, { ...state.piece, x: state.piece.x + dx })) || state

/** Gira a la derecha; pegada a una pared o a otra pieza, se corre lo justo para caber. */
export function rotate(state) {
  if (state.status !== 'playing') return state
  const shape = rotateShape(state.piece.shape)
  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0]]) {
    const turned = tryPiece(state, { ...state.piece, shape, x: state.piece.x + dx, y: state.piece.y + dy })
    if (turned) return turned
  }
  return state
}

function lock(state, rng) {
  const board = state.board.map((row) => [...row])
  const { piece } = state
  let above = false
  piece.shape.forEach((row, r) => row.forEach((on, c) => {
    if (!on) return
    if (piece.y + r < 0) above = true
    else board[piece.y + r][piece.x + c] = piece.type
  }))
  const { board: clean, lines } = clearLines(board)
  const total = state.lines + lines
  const bag = state.bag.length ? state.bag : newBag(rng)
  const next = {
    ...state,
    board: clean,
    piece: spawn(state.next),
    next: bag[0],
    bag: bag.slice(1),
    score: state.score + LINE_POINTS[lines] * state.level,
    lines: total,
    level: 1 + Math.floor(total / LINES_PER_LEVEL),
    cleared: lines,
  }
  return above || collides(clean, next.piece) ? { ...next, status: 'over' } : next
}

/** Baja una fila; si no puede, la pieza se fija. `soft`: bajada rápida del jugador (1 punto por fila). */
export function drop(state, { soft = false, rng = Math.random } = {}) {
  if (state.status !== 'playing') return state
  const down = tryPiece(state, { ...state.piece, y: state.piece.y + 1 })
  if (down) return soft ? { ...down, score: down.score + 1 } : down
  return lock(state, rng)
}

/** Fila donde caería la pieza (sombra). */
export function ghostY({ board, piece }) {
  let y = piece.y
  while (!collides(board, { ...piece, y: y + 1 })) y++
  return y
}

export function hardDrop(state, rng = Math.random) {
  if (state.status !== 'playing') return state
  const y = ghostY(state)
  return lock({ ...state, piece: { ...state.piece, y }, score: state.score + 2 * (y - state.piece.y) }, rng)
}

/** Celdas para pintar: tablero + sombra + pieza. Cada una: null, { type } o { type, ghost: true }. */
export function paint(state) {
  const cells = state.board.map((row) => row.map((type) => type && { type }))
  const { piece } = state
  const put = (y0, cell) => piece.shape.forEach((row, r) => row.forEach((on, c) => {
    if (on && y0 + r >= 0 && y0 + r < ROWS) cells[y0 + r][piece.x + c] ??= cell
  }))
  put(piece.y, { type: piece.type })
  if (state.status === 'playing') put(ghostY(state), { type: piece.type, ghost: true })
  return cells
}

export const blocksDelay = (level) => Math.max(90, 760 - (level - 1) * 70)
