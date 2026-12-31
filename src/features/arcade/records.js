// Récords que ve la consola. Invitado: localStorage (vv:arcade:<juego>); si el navegador lo bloquea, duran lo que la
// visita. Con sesión: solo en memoria, y la base manda (ver account.js). Una cuenta nunca lee ni escribe las claves de
// invitado desde aquí: así dos personas en el mismo navegador no mezclan sus récords.
import { safeStorage } from '../../lib/storage.js'

/** high: gana el puntaje más alto; low: menos segundos o menos movimientos. */
export const RECORD_KIND = {
  snake: 'high', blocks: 'high', mines: 'low', memory: 'low', bricks: 'high', road: 'high', defense: 'high', duel: 'high',
  tanks: 'high', cross: 'high', jump: 'high', fill: 'high',
  maze: 'high', boom: 'high', echo: 'high', soccer: 'high',
}
/** Los mismos topes que arcade_score_limit() en la base. */
export const SCORE_LIMITS = {
  snake: 5000, mines: 999, memory: 999, duel: 200, jump: 100000, road: 500000, bricks: 500000, defense: 500000,
  tanks: 500000, cross: 500000, blocks: 1000000, fill: 1000000, maze: 1000000, boom: 1000000,
  echo: 100000, soccer: 500000,
}
export const recordKey = (game) => `vv:arcade:${game}`

export const isBetter = (game, value, best) => best == null || (RECORD_KIND[game] === 'high' ? value > best : value < best)
/** Lo que la base aceptaría: entero, positivo y dentro del tope del juego. */
export const isValidScore = (game, value) => Number.isInteger(value) && value > 0 && value <= (SCORE_LIMITS[game] ?? 0)

const guest = new Map()
/** null = invitado. ready: ya llegaron los récords de la base. */
let account = null
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())
export const subscribeRecords = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function readGuestRecord(game) {
  const value = guest.get(game) ?? safeStorage.get(recordKey(game), null)
  return Number.isFinite(value) && value > 0 ? value : null
}
export function removeGuestRecord(game) {
  guest.delete(game)
  safeStorage.remove(recordKey(game))
  emit()
}

export const accountId = () => account?.id ?? null
export const isAccountReady = () => Boolean(account?.ready)
export function setAccount(id, scores = {}) {
  account = id ? { id, scores, ready: false } : null
  emit()
}
/** Suma lo que se sabe de la cuenta `id` (de la base o recién jugado) sin empeorar nada; si ya no es la activa, lo ignora. */
export function mergeAccountScores(id, scores, { ready = false } = {}) {
  if (!id || accountId() !== id) return
  const next = { ...account.scores }
  for (const [game, value] of Object.entries(scores)) {
    if (isValidScore(game, value) && isBetter(game, value, next[game])) next[game] = value
  }
  account = { id, scores: next, ready: account.ready || ready }
  emit()
}

export const readRecord = (game) => (account ? account.scores[game] ?? null : readGuestRecord(game))

/** Guarda si mejora. @returns {boolean} true si es récord nuevo */
export function saveRecord(game, value) {
  if (!Number.isFinite(value) || value <= 0 || !isBetter(game, value, readRecord(game))) return false
  if (account) {
    account = { ...account, scores: { ...account.scores, [game]: value } }
  } else {
    guest.set(game, value)
    safeStorage.set(recordKey(game), value)
  }
  emit()
  return true
}

/** Solo pruebas: olvida lo guardado en memoria. */
export const forgetRecords = () => {
  guest.clear()
  account = null
  emit()
}
