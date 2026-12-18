// Memoria de pares 4 × 4: reglas puras.
export const SIZE = 4
export const PAIRS = (SIZE * SIZE) / 2

export function shuffle(list, rng = Math.random) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * 8 caras: la mascota y portadas de álbumes publicados (sin repetir foto); si faltan, íconos retro.
 * Cada cara lleva su ícono de respaldo, por si la foto no carga.
 */
export function memoryFaces(products = [], mascot = null, rng = Math.random) {
  const covers = [...new Set(products.filter((p) => p.status === 'published').map((p) => p.images?.[0]?.thumb).filter(Boolean))]
  const images = [...(mascot ? [mascot] : []), ...shuffle(covers, rng)].slice(0, PAIRS)
  return Array.from({ length: PAIRS }, (_, icon) => ({ id: icon, icon, image: images[icon] ?? null }))
}

export const newMemory = (faces, rng = Math.random) => ({
  cards: shuffle([...faces, ...faces], rng).map((face) => ({ face, up: false, done: false })),
  moves: 0,
  status: 'playing',
})

const upCards = (state) => state.cards.flatMap((c, i) => (c.up && !c.done ? [i] : []))

/** Dos cartas distintas a la vista, esperando taparse. */
export const pendingPair = (state) => upCards(state).length === 2

/** Voltea una carta. La segunda cuenta un movimiento; si hacen par, se quedan. */
export function flip(state, i) {
  const card = state.cards[i]
  if (state.status !== 'playing' || !card || card.up || card.done || pendingPair(state)) return state
  const cards = state.cards.map((c, n) => (n === i ? { ...c, up: true } : c))
  const [first] = upCards(state)
  if (first === undefined) return { ...state, cards }
  const moves = state.moves + 1
  if (cards[first].face.id !== card.face.id) return { ...state, cards, moves }
  for (const n of [first, i]) cards[n] = { ...cards[n], done: true }
  return { ...state, cards, moves, status: cards.every((c) => c.done) ? 'won' : 'playing' }
}

/** Tapa el par que no coincidió. */
export const hidePair = (state) =>
  (pendingPair(state) ? { ...state, cards: state.cards.map((c) => (c.up && !c.done ? { ...c, up: false } : c)) } : state)
