// Récords en localStorage (vv:arcade:*). Si el navegador lo bloquea, duran lo que la visita.
import { useCallback, useState } from 'react'
import { safeStorage } from '../../lib/storage.js'

/** high: gana el puntaje más alto; low: menos segundos o menos movimientos. */
export const RECORD_KIND = {
  snake: 'high', blocks: 'high', mines: 'low', memory: 'low', bricks: 'high', road: 'high', defense: 'high', duel: 'high',
  tanks: 'high', cross: 'high', jump: 'high', fill: 'high',
}
export const recordKey = (game) => `vv:arcade:${game}`

const memory = new Map()

export function readRecord(game) {
  const value = memory.get(game) ?? safeStorage.get(recordKey(game), null)
  return Number.isFinite(value) && value > 0 ? value : null
}

/** Guarda si mejora. @returns {boolean} true si es récord nuevo */
export function saveRecord(game, value) {
  if (!Number.isFinite(value) || value <= 0) return false
  const best = readRecord(game)
  const better = best == null || (RECORD_KIND[game] === 'high' ? value > best : value < best)
  if (!better) return false
  memory.set(game, value)
  safeStorage.set(recordKey(game), value)
  return true
}

/** Solo pruebas: olvida lo guardado en memoria. */
export const forgetRecords = () => memory.clear()

/** @returns {{ record: number|null, isNew: boolean, submit: (value: number) => void, forgetNew: () => void }} forgetNew: al empezar otra partida */
export function useRecord(game) {
  const [state, setState] = useState(() => ({ record: readRecord(game), isNew: false }))
  const submit = useCallback((value) => {
    const isNew = saveRecord(game, value)
    setState({ record: readRecord(game), isNew })
  }, [game])
  const forgetNew = useCallback(() => setState((s) => ({ ...s, isNew: false })), [])
  return { ...state, submit, forgetNew }
}
