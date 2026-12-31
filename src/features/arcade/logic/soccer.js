// Gol Retro: tanda de penales. Un turno pateas (lado + barra de potencia, contra el reloj) y el siguiente atajas con Vin.
// Tablero de 100 × 100 con el arco siempre arriba. Un paso = 1/60 s.
export const LIVES = 3
/** Centro de cada lado del arco: izquierda, centro y derecha. */
export const COLS = [26, 50, 74]
export const SPOT = { x: 50, y: 80 }
export const NET_Y = 32
/** El tiro perfecto a una esquina entra por el ángulo, por encima de los guantes. */
const TOP = { x: [17, 50, 83], y: 18.5 }
/** Distancia entre arquero y pelota que cuenta como atajada: la misma a la que se tocan en pantalla. */
export const REACH = 13
/** Pasos que se ve el resultado antes del turno siguiente. */
export const RESULT = 62
export const STREAK_EVERY = 5
export const STREAK_BONUS = 50
/** Turnos (patear o atajar) por nivel. */
export const TURNS_PER_LEVEL = 3

const down = (from, by, min) => (level) => Math.max(min, from - (level - 1) * by)
const up = (from, by, max) => (level) => Math.min(max, from + (level - 1) * by)

// ── Patear ──
/** Reloj de tiro: 5 s en el nivel 1 y 3 s desde el 6. */
export const clockTime = down(300, 24, 180)
/** Pasos que tarda la barra en subir (y otros tantos en bajar). */
export const barTime = down(60, 4, 36)
/** Desde este nivel la barra arranca en cualquier punto y sentido: no se puede memorizar el tiempo. */
export const RANDOM_BAR_FROM = 4
const greenWidth = down(31, 1.8, 17)
const amberWidth = down(10, 0.7, 6.5)
/** Zona buena (verde) y, en su centro, la perfecta (ámbar). Por encima, la pelota se va; por debajo, sale floja. */
export const sweetZone = (level) => {
  const hi = 88
  const lo = hi - greenWidth(level)
  const middle = (lo + hi) / 2
  return { lo, hi, from: middle - amberWidth(level) / 2, to: middle + amberWidth(level) / 2 }
}
export const FLIGHT = { perfect: 16, good: 20, weak: 34, over: 22 }
/** El arquero rival tarda este instante en reaccionar. */
export const REACTION = 5
/** Al principio, aun adivinando, no cruza todo el arco; desde el nivel 10 sí. */
export const keeperSpeed = up(1, 0.16, 2.4)
const patrolTime = down(84, 5, 44)
const readBase = up(0.1, 0.025, 0.35)
/** Probabilidad de que el arquero se tire al lado del tiro. Sube si ya está ahí, si sale flojo o si repites lado. */
export function readChance({ level, keeper, kicked }, side, kind) {
  const near = Math.abs(keeper - COLS[side]) <= REACH ? 0.3 : 0
  const repeated = kicked.length === 2 && kicked.every((k) => k === side) ? 0.35 : 0
  return Math.min(0.95, readBase(level) + near + repeated + (kind === 'weak' ? 0.35 : 0))
}
/** Viento: desvía los tiros flojos y los verdes tardíos (pasado el ámbar), nunca los perfectos. */
export const WIND_FROM = 5
export const WIND_DRIFT = 14

// ── Atajar ──
export const tellTime = down(60, 4, 32)
export const shotTime = down(46, 2.3, 24)
export const VIN_SPEED = 3
/** El rival amaga desde el nivel 2; desde el 5 puede amagar dos veces o rematar por sorpresa. */
export const feintChance = (level) => (level < 2 ? 0 : up(0.3, 0.06, 0.7)(level - 1))
export const TRICKS_FROM = 5
/** Tiros fuertes a una esquina, desde el nivel 3: solo se atajan lanzándose a tiempo. */
export const strongChance = (level) => (level < 3 ? 0 : up(0.4, 0.08, 0.8)(level - 2))
/** Pulsar A en este último tramo del tiro cuenta como lanzarse a tiempo. */
export const diveWindow = down(15, 0.8, 10)

/** Sube y baja entre 0 y 1. */
const wave = (t, half) => 1 - Math.abs(((t / half) % 2) - 1)
const toward = (from, to, by) => (Math.abs(to - from) <= by ? to : from + Math.sign(to - from) * by)

/** offset: de 0 a 2, en qué punto del vaivén arranca la barra. */
export const powerAt = (t, level, offset = 0) => 100 * wave(t + offset * barTime(level), barTime(level))
/** El arquero rival recorre el arco de lado a lado, empezando por el centro. */
export const patrolAt = (t, level) => COLS[0] + (COLS[2] - COLS[0]) * wave(t + patrolTime(level) / 2, patrolTime(level))

export function shotKind(power, level) {
  const { lo, hi, from, to } = sweetZone(level)
  if (power > hi) return 'over'
  if (power < lo) return 'weak'
  return power >= from && power <= to ? 'perfect' : 'good'
}

const freshTurn = {
  phase: 'shoot', t: 0, aim: 1, power: 0, offset: 0, wind: 0, drift: 0, kind: null, keeper: 50, guess: null, ball: SPOT, target: null,
  leans: [], strong: false, tell: 0, shot: 0, dive: null, outcome: null, perfect: false,
}

/**
 * whistles, kicks, ticks: cuentan para el sonido. kicked / faced: los dos últimos lados a los que pateaste / te patearon.
 * outcome: 'goal' | 'over' | 'blocked' | 'timeout' (al patear) · 'save' | 'conceded' | 'late' (al atajar; late: fuerte y sin lanzarse a tiempo).
 */
export const newSoccer = () => ({
  ...freshTurn, status: 'playing', level: 1, score: 0, lives: LIVES, streak: 0, goals: 0, saves: 0, bonuses: 0, turn: 0,
  whistles: 0, kicks: 0, ticks: 0, kicked: [], faced: [],
})

const pick = (options, rng) => options[Math.floor(rng() * options.length)]
const others = (side) => [0, 1, 2].filter((s) => s !== side)
const remember = (list, side) => [...list, side].slice(-2)

/** El tiro del rival: a dónde va, qué lados señala antes (el último siempre es el verdadero), si es fuerte y su ritmo. */
function rivalShot(state, level, rng) {
  // nunca tres veces seguidas al mismo lado
  const [a, b] = state.faced
  const target = pick(a !== undefined && a === b ? others(a) : [0, 1, 2], rng)
  const strong = target !== 1 && rng() < strongChance(level)
  const leans = [target]
  let pace = 1
  if (rng() < feintChance(level)) {
    leans.unshift(pick(others(target), rng))
    if (level >= TRICKS_FROM && rng() < 0.5) leans.unshift(pick(others(leans[0]), rng))
  } else if (level >= TRICKS_FROM && rng() < 0.45) pace = 0.78
  return { target, strong, leans, tell: Math.round(tellTime(level) * pace), shot: Math.round(shotTime(level) * pace), faced: remember(state.faced, target) }
}

function nextTurn(state, rng) {
  const turn = state.turn + 1
  const level = 1 + Math.floor(turn / TURNS_PER_LEVEL)
  const base = { ...state, ...freshTurn, turn, level, whistles: state.whistles + 1 }
  if (turn % 2 === 1) return { ...base, phase: 'tell', ...rivalShot(state, level, rng) }
  const offset = level >= RANDOM_BAR_FROM ? rng() * 2 : 0
  const wind = level >= WIND_FROM ? pick([-1, 0, 1], rng) : 0
  return { ...base, offset, power: powerAt(0, level, offset), wind }
}

export const isShooting = (state) => state.turn % 2 === 0
/** Segundos que quedan en el reloj de tiro. */
export const secondsLeft = (state) => Math.ceil((clockTime(state.level) - state.t) / 60)
/** Lado que señala el rival en este momento de su carrera; null si aún no se perfila. */
export function leanNow({ phase, t, tell, leans }) {
  if (phase !== 'tell') return null
  const k = (t / tell - 0.35) / 0.65
  return k < 0 ? null : leans[Math.min(leans.length - 1, Math.floor(k * leans.length))]
}
export const canDive = (state) => state.phase === 'shot' && state.shot - state.t <= diveWindow(state.level)

/** Lado elegido: hacia dónde pateas o dónde se para Vin. */
export function moveTo(state, col) {
  if (state.status !== 'playing' || !['shoot', 'tell', 'shot'].includes(state.phase)) return state
  const aim = Math.min(2, Math.max(0, col))
  return aim === state.aim ? state : { ...state, aim }
}
export function steer(state, dir) {
  if (dir !== 'left' && dir !== 'right') return state
  return moveTo(state, state.aim + (dir === 'left' ? -1 : 1))
}

function kick(state, rng) {
  const { power, level, aim, wind } = state
  const kind = shotKind(power, level)
  const late = kind === 'good' && power > sweetZone(level).to
  const guess = rng() < readChance(state, aim, kind) ? aim : pick(others(aim), rng)
  return {
    ...state, phase: 'kick', t: 0, kind, target: aim, guess, drift: kind === 'weak' || late ? wind * WIND_DRIFT : 0,
    kicks: state.kicks + 1, kicked: remember(state.kicked, aim),
  }
}

/** Botón A: patea con la potencia del momento o, atajando, se lanza a la pelota (una vez por tiro). */
export function act(state, rng = Math.random) {
  if (state.status !== 'playing') return state
  if (state.phase === 'shoot') return kick(state, rng)
  if (state.phase !== 'shot' || state.dive !== null) return state
  return { ...state, dive: canDive(state) ? 'timed' : 'early' }
}

/** Atajando con el dedo: tocar otro lado lleva a Vin; tocar donde ya está es lanzarse. */
export const touch = (state, col) => (state.phase === 'shot' && col === state.aim ? act(state) : moveTo(state, col))

function finish(state, outcome, perfect = false) {
  const done = { ...state, phase: 'result', t: 0, outcome }
  if (outcome !== 'goal' && outcome !== 'save') return { ...done, streak: 0, lives: state.lives - 1 }
  const streak = state.streak + 1
  const extra = streak % STREAK_EVERY === 0
  const unit = Math.min(state.level, 10)
  return {
    ...done,
    perfect,
    streak,
    goals: state.goals + (outcome === 'goal' ? 1 : 0),
    saves: state.saves + (outcome === 'save' ? 1 : 0),
    bonuses: state.bonuses + (extra ? 1 : 0),
    score: state.score + unit * (perfect ? 15 : 10) + (extra ? STREAK_BONUS : 0),
  }
}

const flying = (x, y, k) => ({ x: SPOT.x + (x - SPOT.x) * k, y: SPOT.y + (y - SPOT.y) * k })

function stepShoot(state, t) {
  const { level } = state
  const left = clockTime(level) - t
  const next = { ...state, t, power: powerAt(t, level, state.offset), keeper: patrolAt(t, level) }
  if (left <= 0) return finish(next, 'timeout')
  return left === 120 || left === 60 ? { ...next, ticks: state.ticks + 1 } : next
}

function stepKick(state, t) {
  const { kind, target, guess, drift, level } = state
  const corner = kind === 'perfect' && target !== 1
  const x = corner ? TOP.x[target] : COLS[target] + drift
  const y = kind === 'over' ? 3 : corner ? TOP.y : NET_Y
  const keeper = t > REACTION ? toward(state.keeper, COLS[guess], keeperSpeed(level)) : state.keeper
  const next = { ...state, t, keeper, ball: flying(x, y, Math.min(1, t / FLIGHT[kind])) }
  if (t < FLIGHT[kind]) return next
  // el viento a favor de la esquina saca la pelota por un costado
  if (kind === 'over' || x > COLS[2] + 1 && !corner || x < COLS[0] - 1 && !corner) return finish(next, 'over')
  if (!corner && Math.abs(keeper - x) <= REACH) return finish(next, 'blocked')
  return finish(next, 'goal', kind === 'perfect')
}

export function step(state, _held, rng = Math.random) {
  if (state.status !== 'playing') return state
  const t = state.t + 1
  if (state.phase === 'shoot') return stepShoot(state, t)
  if (state.phase === 'kick') return stepKick(state, t)
  if (state.phase === 'result') {
    if (t < RESULT) return { ...state, t }
    return state.lives > 0 ? nextTurn(state, rng) : { ...state, t, status: 'over' }
  }
  // Atajar: Vin va hacia el lado elegido mientras el rival toma carrera (tell) y mientras vuela la pelota (shot)
  const keeper = toward(state.keeper, COLS[state.aim], VIN_SPEED)
  if (state.phase === 'tell') {
    return t < state.tell ? { ...state, t, keeper } : { ...state, t: 0, keeper, phase: 'shot', kicks: state.kicks + 1 }
  }
  const x = COLS[state.target]
  const next = { ...state, t, keeper, ball: flying(x, NET_Y, Math.min(1, t / state.shot)) }
  if (t < state.shot) return next
  if (Math.abs(keeper - x) > REACH) return finish(next, 'conceded')
  const timed = state.dive === 'timed'
  return state.strong && !timed ? finish(next, 'late') : finish(next, 'save', timed)
}
