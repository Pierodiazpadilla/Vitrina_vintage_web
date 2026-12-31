// Parlante de consola Brick Game, sintetizado con Web Audio: ondas cuadradas o triangulares cortas, sin archivos.
// Es monofónico como el original: un sonido nuevo corta al anterior, salvo que el que suena importe más.
import { useSyncExternalStore } from 'react'
import { openAudio } from '../../lib/audioContext.js'
import { safeStorage } from '../../lib/storage.js'

export const VOLUME_KEY = 'vv:arcade:volume'
export const MUTED_KEY = 'vv:arcade:muted'
export const DEFAULT_VOLUME = 50
/** Ganancia al 100 %: una onda cuadrada a tope aturde. */
const MAX_GAIN = 0.32
/** Un sonido que esperaba a que el navegador desbloquee el audio ya no viene al caso después de esto. */
const PENDING_MS = 1200

/**
 * notes: [frecuencia en Hz (0 = silencio), duración en ms]. level: fuerza relativa.
 * priority: 0 toques, 1 jugadas, 2 puntos y vidas, 3 menú, inicio, pausa y finales (lo último que
 * pasó manda), 4 el saludo: el toque que enciende la consola no lo corta.
 */
export const SOUNDS = {
  boot: { priority: 4, notes: [[330, 80], [392, 80], [523, 80], [659, 80], [0, 40], [523, 80], [784, 240]] },
  // encendido desde la portada: prueba de pantalla, gusanito e inversión (duran lo que su fase; saltarla los corta)
  'boot-test': { priority: 3, level: 0.7, notes: [[262, 70], [0, 50], [523, 70], [0, 50], [1047, 110], [0, 90], [1047, 60], [0, 60], [1319, 140]] },
  'boot-worm': { priority: 3, level: 0.45, notes: Array.from({ length: 32 }, (_, i) => [[262, 330, 392, 523][i % 4] * (1 + Math.floor(i / 8) / 4), 48]) },
  'boot-invert': { priority: 3, level: 0.8, notes: [[1568, 60], [784, 60], [1568, 60], [0, 60], [1047, 90], [1568, 90], [2093, 220]] },
  // Eco de Luz: una nota por luz
  'echo-up': { priority: 2, level: 0.8, notes: [[659, 170]] },
  'echo-right': { priority: 2, level: 0.8, notes: [[523, 170]] },
  'echo-down': { priority: 2, level: 0.8, notes: [[392, 170]] },
  'echo-left': { priority: 2, level: 0.8, notes: [[440, 170]] },
  'echo-a': { priority: 2, level: 0.8, notes: [[880, 170]] },
  // Gol Retro: silbato corto, patada, gol y atajada
  whistle: { priority: 1, level: 0.4, notes: [[2093, 45], [1976, 25], [2093, 45], [1976, 25], [2093, 80]] },
  tick: { priority: 1, level: 0.35, notes: [[1319, 35]] },
  kick: { priority: 1, level: 0.7, notes: [[392, 18], [294, 24], [196, 40]] },
  goal: { priority: 2, level: 0.9, notes: [[523, 55], [659, 55], [784, 55], [1047, 90], [784, 45], [1047, 170]] },
  save: { priority: 2, level: 0.8, notes: [[294, 30], [587, 45], [880, 100]] },
  move: { priority: 0, level: 0.3, wave: 'triangle', notes: [[660, 22]] },
  rotate: { priority: 0, level: 0.35, wave: 'triangle', notes: [[880, 18], [1175, 22]] },
  bounce: { priority: 0, level: 0.4, notes: [[440, 26]] },
  turbo: { priority: 1, level: 0.4, notes: [[220, 30], [294, 30], [392, 50]] },
  shoot: { priority: 1, level: 0.4, notes: [[1568, 18], [1047, 18], [587, 26]] },
  coin: { priority: 0, level: 0.35, notes: [[988, 18], [1319, 26]] },
  blast: { priority: 1, level: 0.8, notes: [[523, 25], [349, 35], [277, 45], [196, 90]] },
  tap: { priority: 1, level: 0.5, notes: [[740, 30]] },
  flag: { priority: 1, level: 0.5, notes: [[520, 30], [780, 40]] },
  drop: { priority: 1, level: 0.6, notes: [[330, 25], [220, 25], [147, 45]] },
  miss: { priority: 1, level: 0.6, notes: [[247, 70], [185, 110]] },
  safe: { priority: 2, level: 0.6, notes: [[988, 35], [1319, 50]] },
  eat: { priority: 2, level: 0.8, notes: [[784, 40], [1047, 70]] },
  match: { priority: 2, level: 0.8, notes: [[784, 60], [988, 60], [1319, 110]] },
  line: { priority: 2, level: 0.9, notes: [[523, 45], [659, 45], [784, 45], [1047, 110]] },
  level: { priority: 2, level: 0.9, notes: [[523, 50], [784, 50], [1047, 50], [1568, 130]] },
  hurt: { priority: 2, level: 0.8, notes: [[392, 60], [277, 80], [185, 140]] },
  bonus: { priority: 2, notes: [[1047, 50], [1319, 50], [1568, 50], [1319, 50], [1568, 50], [2093, 120]] },
  select: { priority: 3, level: 0.7, notes: [[523, 50], [784, 80]] },
  back: { priority: 3, level: 0.7, notes: [[784, 50], [523, 80]] },
  start: { priority: 3, level: 0.8, notes: [[523, 70], [0, 30], [523, 70], [0, 30], [1047, 150]] },
  pause: { priority: 3, level: 0.7, notes: [[659, 70], [0, 40], [440, 120]] },
  resume: { priority: 3, level: 0.7, notes: [[440, 70], [0, 40], [659, 120]] },
  over: { priority: 3, notes: [[523, 120], [494, 120], [466, 120], [440, 160], [349, 120], [262, 140], [196, 360]] },
  win: { priority: 3, notes: [[523, 90], [659, 90], [784, 90], [1047, 160], [0, 30], [784, 90], [1047, 300]] },
  record: { priority: 3, notes: [[784, 80], [1047, 80], [1319, 80], [1568, 160], [0, 30], [1319, 80], [1568, 80], [2093, 340]] },
}

export const soundLength = (name) => SOUNDS[name].notes.reduce((ms, [, d]) => ms + d, 0)

// ───────────── Volumen y silencio ─────────────
const clamp = (n) => Math.min(100, Math.max(0, Math.round(n)))

/** Lo guardado puede faltar, estar roto o venir de otra versión: se usa el valor de fábrica. */
function readSettings() {
  const volume = safeStorage.get(VOLUME_KEY, null)
  return {
    volume: typeof volume === 'number' && Number.isFinite(volume) ? clamp(volume) : DEFAULT_VOLUME,
    muted: safeStorage.get(MUTED_KEY, false) === true,
  }
}

let settings = readSettings()
const listeners = new Set()
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function update(next) {
  settings = next
  safeStorage.set(VOLUME_KEY, next.volume)
  safeStorage.set(MUTED_KEY, next.muted)
  applyVolume()
  listeners.forEach((fn) => fn())
}

export const getSettings = () => settings
/** Mover la barra vuelve a activar el sonido; en 0 equivale a silencio. */
export const setVolume = (value) => update({ volume: Number.isFinite(value) ? clamp(value) : settings.volume, muted: false })
export const isSilent = ({ volume, muted } = settings) => muted || volume === 0
/** Activar el sonido con la barra en 0 la devuelve a un nivel que se oye. */
export const toggleMuted = () => update(isSilent() ? { volume: settings.volume || DEFAULT_VOLUME, muted: false } : { ...settings, muted: true })
export const useAudioSettings = () => useSyncExternalStore(subscribe, getSettings)

// ───────────── Síntesis ─────────────
let graph = null // { ctx, out }
let playing = { priority: -1, until: 0, oscillators: [] }
let pending = null

/** El oído no es lineal: al cuadrado, la mitad de la barra suena a la mitad. */
const gainFor = ({ volume, muted }) => (muted ? 0 : MAX_GAIN * (volume / 100) ** 2)

function applyVolume() {
  if (graph) graph.out.gain.value = gainFor(settings)
}

function speaker(ctx) {
  if (graph?.ctx !== ctx) {
    const out = ctx.createGain()
    // sin graves, como un parlante de 2 cm
    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 280
    out.connect(filter)
    filter.connect(ctx.destination)
    graph = { ctx, out }
    playing = { priority: -1, until: 0, oscillators: [] }
    applyVolume()
  }
  return graph.out
}

function schedule(ctx, name) {
  const out = speaker(ctx)
  const { notes, priority, wave = 'square', level = 1 } = SOUNDS[name]
  const now = ctx.currentTime
  if (now < playing.until && priority < playing.priority) return
  for (const o of playing.oscillators) {
    try { o.stop(now) } catch { /* ya había terminado */ }
  }
  const oscillators = []
  let at = now + 0.005
  for (const [frequency, ms] of notes) {
    const end = at + ms / 1000
    if (frequency) {
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.type = wave
      osc.frequency.value = frequency
      // ataque y caída cortos: sin ellos se oye un clic en cada nota
      env.gain.setValueAtTime(0, at)
      env.gain.linearRampToValueAtTime(level, at + 0.003)
      env.gain.setValueAtTime(level, at + (end - at) * 0.6)
      env.gain.linearRampToValueAtTime(0, end)
      osc.connect(env)
      env.connect(out)
      osc.start(at)
      osc.stop(end)
      oscillators.push(osc)
    }
    at = end
  }
  playing = { priority, until: at, oscillators }
}

/** Toca un efecto. Sin Web Audio, en silencio o con la pestaña oculta no hace nada; nunca lanza error. */
export function playSound(name) {
  if (isSilent() || document.hidden) return
  try {
    const ctx = openAudio()
    if (!ctx) return
    if (ctx.state === 'running') {
      schedule(ctx, name)
      return
    }
    // aún bloqueado: suena en cuanto el navegador lo permita, si no pasó demasiado
    if (pending && SOUNDS[pending.name].priority > SOUNDS[name].priority && Date.now() - pending.at < PENDING_MS) return
    const request = { name, at: Date.now() }
    pending = request
    ctx.resume()?.then?.(() => {
      if (pending !== request) return
      pending = null
      if (ctx.state === 'running' && !isSilent() && Date.now() - request.at < PENDING_MS) schedule(ctx, name)
    }).catch(() => {})
  } catch {
    // el juego sigue sin sonido
  }
}

const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']

/** Cada gesto dentro de la consola abre o reanuda el audio (nunca antes: cargar la página no suena). Devuelve la limpieza. */
export function keepAudioAwake(el) {
  const wake = () => { if (!isSilent()) openAudio() }
  GESTURES.forEach((type) => el.addEventListener(type, wake, { capture: true, passive: true }))
  return () => GESTURES.forEach((type) => el.removeEventListener(type, wake, { capture: true }))
}
