// Tarifas DHL activas. Se piden al abrir "Mi lista" (no en cada visita), con caché en localStorage.
import { createContext, createElement, useContext, useEffect, useState } from 'react'
import { safeStorage } from './storage.js'
import { normalizeRates } from '../shared/dhl.js'

export const DHL_CACHE_KEY = 'vv:dhl:v1'
export const DHL_COLUMNS = 'id,country_code,country_name_es,country_name_en,zone,price_pen,is_active'

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchDhlRates(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return []
  const { data, error } = await client.from('dhl_shipping_rates').select(DHL_COLUMNS).eq('is_active', true)
  if (error) throw new Error(error.message)
  return normalizeRates(data)
}

const InjectedRates = createContext(null)

/** `value` inyecta tarifas (pruebas) sin tocar la red; sin `value`, se cargan de Supabase. */
export function DhlRatesProvider({ value, children }) {
  return createElement(InjectedRates.Provider, { value: value ?? null }, children)
}

const fixturesByEnv = import.meta.env.VITE_USE_FIXTURES === 'true'

/**
 * @returns {{ rates: object[], loading: boolean }}
 * Sin tarifas (red caída o tabla vacía) el checkout sigue funcionando con el envío "a cotizar".
 */
export function useDhlRates() {
  const injected = useContext(InjectedRates)
  const skip = injected != null || fixturesByEnv
  const [state, setState] = useState(() => ({ rates: skip ? [] : normalizeRates(safeStorage.get(DHL_CACHE_KEY, [])), loading: !skip }))

  useEffect(() => {
    if (skip) return undefined
    let cancelled = false
    fetchDhlRates().then(
      (rates) => {
        if (cancelled) return
        safeStorage.set(DHL_CACHE_KEY, rates)
        setState({ rates, loading: false })
      },
      () => !cancelled && setState((s) => ({ ...s, loading: false })),
    )
    return () => {
      cancelled = true
    }
  }, [skip])

  if (injected) return { rates: normalizeRates(injected), loading: false }
  return state
}
