// Cortesías activas: las usan la franja de la portada y /politicas#cortesias, con caché en localStorage.
import { createContext, createElement, useContext, useEffect, useState } from 'react'
import { safeStorage } from './storage.js'
import { activeCourtesies } from '../shared/courtesies.js'

export const COURTESIES_CACHE_KEY = 'vv:courtesies:v2'
export const COURTESY_COLUMNS = 'id,title_es,title_en,conditions_es,conditions_en,image_url,sort_order,is_active,created_at,extra_price_pen,max_free_qty'

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchCourtesies(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return []
  const { data, error } = await client
    .from('courtesies')
    .select(COURTESY_COLUMNS)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  return activeCourtesies(data)
}

const InjectedCourtesies = createContext(null)

/** `value` inyecta cortesías (pruebas) sin tocar la red. */
export function CourtesiesProvider({ value, children }) {
  return createElement(InjectedCourtesies.Provider, { value: value ?? null }, children)
}

/** @returns {{ courtesies: object[], loading: boolean }}  si la red falla, queda el caché o el estado vacío. */
export function useCourtesies() {
  const injected = useContext(InjectedCourtesies)
  const skip = injected != null
  const [state, setState] = useState(() => ({
    courtesies: skip ? [] : activeCourtesies(safeStorage.get(COURTESIES_CACHE_KEY, [])),
    loading: !skip,
  }))

  useEffect(() => {
    if (skip) return undefined
    let cancelled = false
    fetchCourtesies().then(
      (courtesies) => {
        if (cancelled) return
        safeStorage.set(COURTESIES_CACHE_KEY, courtesies)
        setState({ courtesies, loading: false })
      },
      () => !cancelled && setState((s) => ({ ...s, loading: false })),
    )
    return () => {
      cancelled = true
    }
  }, [skip])

  if (injected) return { courtesies: activeCourtesies(injected), loading: false }
  return state
}
