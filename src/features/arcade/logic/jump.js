// Salto con Vin: Vin corre por el desierto y salta cactus de píxel o se agacha bajo sobres de figuritas voladores.
// Tablero de 100 × 100 (x hacia la derecha, alturas desde el suelo). Un paso = 1/60 s.
export const GROUND = 80
export const VIN = { x: 9, w: 12, h: 17, duckH: 9 }
export const JUMP_V = 3.64
export const GRAVITY = 0.182
/** Con ↓ en el aire, cae así de más rápido. */
export const FAST_FALL = 3
export const START_SPEED = 0.8
export const MAX_SPEED = 1.75
/** Pasos en el aire de un salto completo. */
export const AIR = (2 * JUMP_V) / GRAVITY
/** Margen para reaccionar entre un obstáculo y el siguiente, en pasos. */
export const REACT = 16
export const MILESTONE = 100

/** Los dos obstáculos: el cactus va en el suelo (se salta); el sobre vuela a media altura (se pasa agachado). */
export const OBSTACLES = {
  cactus: { w: 7, h: 12, lift: 0 },
  cactus2: { w: 12, h: 12, lift: 0 },
  flyer: { w: 10, h: 8, lift: 12 },
}

/** Más rápido a medida que suma puntos, con tope. */
export const runSpeed = (score) => Math.min(MAX_SPEED, START_SPEED + score * 0.0018)

/**
 * Distancia mínima (en el tablero) entre el final de un obstáculo y el comienzo del siguiente: lo que avanza la
 * pista durante un salto entero más el margen de reacción. Así nunca hay una secuencia imposible.
 */
export const minGap = (speed) => Math.ceil(speed * (AIR + REACT) + VIN.w)

/** El siguiente obstáculo: tipo y hueco hasta él (aleatorio, nunca por debajo del mínimo). */
export function nextObstacle(speed, score, rng = Math.random) {
  const roll = rng()
  // los sobres aparecen desde el principio, pero los cactus son más frecuentes
  const kind = roll < 0.3 ? 'flyer' : roll < 0.55 && score > 40 ? 'cactus2' : 'cactus'
  const gap = minGap(speed) + Math.floor(rng() * (40 + speed * 20))
  return { kind, gap }
}

export const newJump = () => ({
  h: 0, vy: 0, ducking: false, obstacles: [], until: 60, dist: 0, score: 0, ground: 0, jumps: 0, status: 'playing',
})

const onGround = (s) => s.h <= 0 && s.vy <= 0

/** Salta si está en el suelo (en el aire, no hace nada). */
export function jump(state) {
  if (state.status !== 'playing' || !onGround(state)) return state
  return { ...state, vy: JUMP_V, ducking: false, jumps: state.jumps + 1 }
}

/** Caja de choque de Vin, con un pequeño perdón en los bordes. */
export function vinBox(state) {
  const h = state.ducking && onGround(state) ? VIN.duckH : VIN.h
  return { x: VIN.x + 1, w: VIN.w - 2, bottom: state.h, top: state.h + h - 1 }
}

export function hits(state, o) {
  const v = vinBox(state)
  const kind = OBSTACLES[o.kind]
  const overlapX = v.x < o.x + kind.w && v.x + v.w > o.x
  const overlapY = v.bottom < kind.lift + kind.h && v.top > kind.lift
  return overlapX && overlapY
}

/** held.dir 'up' o held.action: salta; held.dir 'down': agacharse (o caer más rápido en el aire). */
export function step(state, held = {}, rng = Math.random) {
  if (state.status !== 'playing') return state
  let next = held.action || held.dir === 'up' ? jump(state) : state
  const down = held.dir === 'down'
  const speed = runSpeed(next.score)

  // física: sube, frena y cae; ↓ en el aire acelera la caída
  let { h, vy } = next
  if (!onGround(next) || vy > 0) {
    vy -= GRAVITY * (down && vy < JUMP_V * 0.6 ? FAST_FALL : 1)
    h += vy
    if (h <= 0) {
      h = 0
      vy = 0
    }
  }
  const ducking = down && h <= 0

  // la pista avanza; aparece el siguiente obstáculo cuando se recorrió su hueco
  let obstacles = next.obstacles.map((o) => ({ ...o, x: o.x - speed })).filter((o) => o.x + OBSTACLES[o.kind].w > 0)
  let until = next.until - speed
  if (until <= 0) {
    const o = nextObstacle(speed, next.score, rng)
    obstacles = [...obstacles, { kind: o.kind, x: 100 }]
    until = OBSTACLES[o.kind].w + o.gap
  }
  const dist = next.dist + speed
  next = {
    ...next, h, vy, ducking, obstacles, until, dist,
    score: Math.floor(dist / 5.2),
    ground: (next.ground + speed) % 20,
  }
  return obstacles.some((o) => hits(next, o)) ? { ...next, status: 'over' } : next
}
