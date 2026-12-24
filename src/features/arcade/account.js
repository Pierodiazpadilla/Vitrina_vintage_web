// Récords en la cuenta: al entrar sube los de invitado y carga los de la base; al terminar cada partida, la envía.
// Mismo patrón que los favoritos (lib/wishlist.jsx): lo de invitado se borra solo cuando ya está a salvo en la cuenta.
// Una marca que no se pudo enviar (sin señal, pestaña cerrada) espera en una clave propia de esa cuenta y se reintenta
// en el próximo ingreso.
import { useCallback, useRef, useState, useSyncExternalStore } from 'react'
import { safeStorage } from '../../lib/storage.js'
import { fetchMyScores, submitScore } from './leaderboardApi.js'
import {
  RECORD_KIND, accountId, isAccountReady, isBetter, isValidScore, mergeAccountScores, readGuestRecord, readRecord,
  removeGuestRecord, saveRecord, setAccount, subscribeRecords,
} from './records.js'

const GAME_IDS = Object.keys(RECORD_KIND)
export const pendingKey = (userId) => `vv:arcade:pending:${userId}`

function readPending(userId) {
  const saved = safeStorage.get(pendingKey(userId), null)
  if (!saved || typeof saved !== 'object') return {}
  return Object.fromEntries(GAME_IDS.filter((g) => isValidScore(g, saved[g])).map((g) => [g, saved[g]]))
}
function writePending(userId, scores) {
  if (Object.keys(scores).length) safeStorage.set(pendingKey(userId), scores)
  else safeStorage.remove(pendingKey(userId))
}
function addPending(userId, game, value) {
  const saved = readPending(userId)
  if (isValidScore(game, value) && isBetter(game, value, saved[game])) writePending(userId, { ...saved, [game]: value })
}
/** La base ya tiene `best`: lo pendiente que no lo supera sobra. */
function clearPending(userId, game, best) {
  const { [game]: value, ...rest } = readPending(userId)
  if (value != null && !isBetter(game, value, best)) writePending(userId, rest)
}

/** Envía a nombre de `userId` (nunca de otra cuenta que haya entrado mientras tanto). null = no se guardó. */
async function send(userId, game, value) {
  const result = await submitScore(game, value, { userId })
  if (result) {
    clearPending(userId, game, result.bestScore)
    mergeAccountScores(userId, { [game]: result.bestScore })
  }
  return result
}

let syncing = null

async function sync(userId, pending) {
  const uploads = GAME_IDS.flatMap((game) => {
    const jobs = []
    if (pending[game]) jobs.push(send(userId, game, pending[game]))
    const value = readGuestRecord(game)
    if (isValidScore(game, value)) {
      jobs.push(send(userId, game, value).then((ok) => {
        // si mientras subía cerró sesión y mejoró como invitado, esa marca nueva no se toca
        if (ok && readGuestRecord(game) === value) removeGuestRecord(game)
      }))
    }
    return jobs
  })
  const scores = await fetchMyScores({ userId })
  if (scores) mergeAccountScores(userId, scores, { ready: true })
  await Promise.all(uploads)
}

/** Quién juega ahora: id de la cuenta o null (invitado). Repetirlo no hace nada, salvo reintentar una carga fallida. */
export function enterAccount(userId) {
  const id = userId ?? null
  if (id === accountId() && (!id || isAccountReady() || syncing === id)) return
  const pending = id ? readPending(id) : {}
  if (id !== accountId()) setAccount(id, pending)
  if (!id) return
  syncing = id
  sync(id, pending).finally(() => { if (syncing === id) syncing = null })
}

const sends = new Map()
/** El último envío de ese juego: el ranking lo espera para salir ya con la partida recién terminada. */
export const lastSend = (game) => sends.get(game) ?? Promise.resolve(null)

/** @returns {{ record: number|null, isNew: boolean, submit: (value: number) => void, forgetNew: () => void }} forgetNew: al empezar otra partida */
export function useRecord(game) {
  const record = useSyncExternalStore(subscribeRecords, () => readRecord(game))
  const [isNew, setIsNew] = useState(false)
  const round = useRef({ sent: false })

  /** Una vez por partida, aunque el efecto que la llama se repita. */
  const submit = useCallback((value) => {
    const mine = round.current
    if (mine.sent) return
    mine.sent = true
    const userId = accountId()
    const better = saveRecord(game, value)
    // sin los récords de la base todavía no se sabe si es nuevo: lo dirá su respuesta
    setIsNew(better && (!userId || isAccountReady()))
    if (!userId || !isValidScore(game, value)) return
    if (better) addPending(userId, game, value)
    const job = send(userId, game, value)
    sends.set(game, job)
    job.then((result) => {
      if (result && round.current === mine) setIsNew(result.isNewRecord)
    })
  }, [game])

  const forgetNew = useCallback(() => {
    round.current = { sent: false }
    setIsNew(false)
  }, [])
  return { record, isNew, submit, forgetNew }
}
