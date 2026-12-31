// Vin, la mascota, acompaña cada sonido: cue() toca el efecto y a la vez cambia su gesto y lo que dice.
import { useSyncExternalStore } from 'react'
import { SOUNDS, playSound, soundLength } from './retroAudio.js'

/** Gesto y frase (arcade.vin.*) por sonido. Los que no están (cruceta, toques) no lo distraen. */
const REACTIONS = {
  boot: ['hello', 'hello'],
  select: ['happy', 'go'],
  back: ['hello', 'hello'],
  start: ['happy', 'go'],
  resume: ['happy', 'go'],
  pause: ['idle', 'wait'],
  eat: ['happy', 'yum'],
  bonus: ['happy', 'wow'],
  level: ['happy', 'level'],
  hurt: ['surprised', 'almost'],
  line: ['happy', 'nice'],
  goal: ['happy', 'goal'],
  save: ['happy', 'save'],
  match: ['happy', 'nice'],
  safe: ['happy', 'phew'],
  miss: ['surprised', 'almost'],
  over: ['sad', 'over'],
  win: ['happy', 'win'],
  record: ['happy', 'record'],
}
/** Estos se quedan hasta que pase otra cosa; los demás vuelven solos a la calma. */
const STAYS = new Set(['boot', 'back', 'pause', 'over', 'win', 'record'])
export const CALM_MS = 1400

const CALM = { mood: 'idle', line: 'cheer' }
const HELLO = { mood: 'hello', line: 'hello', n: 0 }
let state = HELLO
/** La consola ya sonó alguna vez en esta visita a la portada. */
let awake = false
let busy = { priority: -1, until: 0 }
let timer = null
const listeners = new Set()
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const set = (mood, line) => {
  state = { mood, line, n: state.n + 1 }
  listeners.forEach((fn) => fn())
}

export function cue(sound) {
  // cargar la portada no suena: el primer toque, sea cual sea, enciende la consola con su saludo
  const name = awake ? sound : 'boot'
  awake = true
  playSound(name)
  const reaction = REACTIONS[name]
  if (!reaction) return
  // misma regla que el parlante: lo menor no interrumpe a lo importante (el último par no tapa la victoria)
  const { priority } = SOUNDS[name]
  const now = Date.now()
  if (now < busy.until && priority < busy.priority) return
  busy = { priority, until: now + soundLength(name) }
  clearTimeout(timer)
  set(...reaction)
  if (!STAYS.has(name)) timer = setTimeout(() => set(CALM.mood, CALM.line), CALM_MS)
}

/** { mood, line, n }: n cambia con cada reacción, para repetir la animación. */
export const useVin = () => useSyncExternalStore(subscribe, () => state)

/** Al salir de la portada: la próxima vez saluda de nuevo. */
export function resetVin() {
  clearTimeout(timer)
  busy = { priority: -1, until: 0 }
  state = HELLO
  awake = false
}
