// Buscaminas 8 × 8 con 10 minas: reglas puras.
export const SIZE = 8
export const MINES = 10
const CELLS = SIZE * SIZE

export function neighbors(i) {
  const x = i % SIZE
  const y = Math.floor(i / SIZE)
  const out = []
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx
      const ny = y + dy
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE) out.push(ny * SIZE + nx)
    }
  }
  return out
}

const blank = () => Array.from({ length: CELLS }, () => ({ mine: false, adj: 0, open: false, flag: false }))

/** Tablero con las minas en esas casillas (conserva las banderas ya puestas). */
export function withMines(cells, mines) {
  const set = new Set(mines)
  return cells.map((c, i) => ({ ...c, mine: set.has(i), adj: neighbors(i).filter((n) => set.has(n)).length }))
}

export const newMines = () => ({ cells: blank(), placed: false, status: 'playing', hit: null })

/** Las minas se reparten con la primera apertura: esa casilla y sus vecinas siempre están libres. */
function place(cells, first, rng) {
  const safe = new Set([first, ...neighbors(first)])
  const pool = cells.map((_, i) => i).filter((i) => !safe.has(i))
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return withMines(cells, pool.slice(0, MINES))
}

/** Abre una casilla; si no tiene minas alrededor, abre en cascada. Una con bandera no se abre. */
export function open(state, i, rng = Math.random) {
  if (state.status !== 'playing' || !state.cells[i] || state.cells[i].open || state.cells[i].flag) return state
  const cells = (state.placed ? state.cells : place(state.cells, i, rng)).map((c) => ({ ...c }))
  if (cells[i].mine) {
    for (const c of cells) if (c.mine) c.open = true
    return { ...state, cells, placed: true, status: 'over', hit: i }
  }
  const stack = [i]
  while (stack.length) {
    const at = stack.pop()
    const cell = cells[at]
    if (cell.open || cell.flag) continue
    cell.open = true
    if (cell.adj === 0) stack.push(...neighbors(at).filter((n) => !cells[n].open))
  }
  const won = cells.every((c) => c.open || c.mine)
  return { ...state, cells, placed: true, status: won ? 'won' : 'playing' }
}

export function toggleFlag(state, i) {
  if (state.status !== 'playing' || !state.cells[i] || state.cells[i].open) return state
  return { ...state, cells: state.cells.map((c, n) => (n === i ? { ...c, flag: !c.flag } : c)) }
}

export const flagsLeft = (state) => MINES - state.cells.filter((c) => c.flag).length
