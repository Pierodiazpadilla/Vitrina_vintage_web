// Eco de Luz: la consola enciende una secuencia de luces y hay que repetirla. Cada ronda suma una.
// Las cuatro luces son los brazos de la cruceta; desde la ronda 5 entra la del centro, el botón A. Un paso = 1/60 s.
export const LIVES = 3
export const ROUND_POINTS = 10
export const CENTER = 'a'
export const CENTER_FROM = 5
const ARMS = ['up', 'right', 'down', 'left']

/** Antes de la primera luz de cada secuencia: da tiempo a leer «¡Mira!» y a que calle el sonido anterior. */
export const LEAD = 55
/** Cuánto se queda encendida la luz que pulsa quien juega. */
export const TAP = 14
/** Cuánto se ve la luz correcta tras un error. */
export const MISS = 50

/** Pasos por luz: más corta en cada ronda, con piso. */
export const beat = (round) => Math.max(18, 40 - (round - 1) * 2)
export const lightsFor = (round) => (round >= CENTER_FROM ? [...ARMS, CENTER] : ARMS)

/** Una luz más. Nunca tres iguales seguidas: se distinguirían mal. */
export function grow(sequence, round, rng = Math.random) {
  const [a, b] = sequence.slice(-2)
  const options = lightsFor(round).filter((l) => !(a && a === b && l === a))
  return [...sequence, options[Math.floor(rng() * options.length)]]
}

const showing = { phase: 'show', t: 0, index: 0, lit: null }

/** beeps cuenta cada luz que se enciende (cada una, su nota). */
export const newEcho = (rng = Math.random) => ({
  ...showing, sequence: grow([], 1, rng), round: 1, score: 0, lives: LIVES, beeps: 0, status: 'playing',
})

/** Una luz pulsada (cruceta, botón A o tocándola). Mientras se muestra la secuencia no cuenta. */
export function press(state, light, rng = Math.random) {
  if (state.status !== 'playing' || state.phase !== 'input' || !lightsFor(state.round).includes(light)) return state
  const expected = state.sequence[state.index]
  if (light !== expected) {
    const lives = state.lives - 1
    return { ...state, lives, phase: 'miss', t: 0, lit: expected, status: lives > 0 ? 'playing' : 'over' }
  }
  const hit = { ...state, lit: light, t: 0, beeps: state.beeps + 1 }
  if (state.index + 1 < state.sequence.length) return { ...hit, index: state.index + 1 }
  const round = state.round + 1
  return { ...hit, phase: 'show', index: 0, score: state.score + ROUND_POINTS * state.round, round, sequence: grow(state.sequence, round, rng) }
}

/** Muestra la secuencia y apaga las luces. En el turno de quien juega, sin nada encendido, no cambia nada. */
export function step(state) {
  if (state.status !== 'playing') return state
  if (state.phase === 'input') {
    if (!state.lit) return state
    return state.t + 1 < TAP ? { ...state, t: state.t + 1 } : { ...state, t: 0, lit: null }
  }
  const t = state.t + 1
  if (state.phase === 'miss') return t < MISS ? { ...state, t } : { ...state, ...showing }
  // la última luz pulsada se apaga antes de empezar la secuencia siguiente
  if (t < LEAD) return { ...state, t, lit: t < TAP ? state.lit : null }
  const length = beat(state.round)
  const index = Math.floor((t - LEAD) / length)
  if (index >= state.sequence.length) return { ...state, phase: 'input', t: 0, index: 0, lit: null }
  const at = (t - LEAD) % length
  // el hueco entre luces separa dos iguales seguidas
  if (at === 0) return { ...state, t, lit: state.sequence[index], beeps: state.beeps + 1 }
  return { ...state, t, lit: at < length * 0.7 ? state.lit : null }
}
