// Tarifario DHL Emprende: destinos activos con su zona y tramos de peso por zona (USD).
// Se piden al abrir "Mi lista" (no en cada visita), con caché en localStorage.
import { createContext, createElement, useContext, useEffect, useState } from 'react'
import { safeStorage } from './storage.js'
import { normalizeRates, normalizeZoneRates } from '../shared/dhl.js'

export const DHL_CACHE_KEY = 'vv:dhl:v2'
export const DHL_COLUMNS = 'id,country_code,country_name_es,country_name_en,zone,is_active'
export const DHL_ZONE_COLUMNS = 'weight_kg,zone_1_usd,zone_2_usd,zone_3_usd,zone_4_usd'

const EMPTY = { rates: [], zoneRates: [] }

/** Valor guardado o inyectado → { rates, zoneRates } normalizados (un arreglo solo trae destinos). */
export function normalizeTariff(value) {
  if (Array.isArray(value)) return { rates: normalizeRates(value), zoneRates: [] }
  if (!value || typeof value !== 'object') return EMPTY
  return { rates: normalizeRates(value.rates), zoneRates: normalizeZoneRates(value.zoneRates) }
}

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchDhlRates(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return EMPTY
  const [rates, zones] = await Promise.all([
    client.from('dhl_shipping_rates').select(DHL_COLUMNS).eq('is_active', true),
    client.from('dhl_zone_rates').select(DHL_ZONE_COLUMNS).order('weight_kg', { ascending: true }),
  ])
  if (rates.error) throw new Error(rates.error.message)
  if (zones.error) throw new Error(zones.error.message)
  return { rates: normalizeRates(rates.data), zoneRates: normalizeZoneRates(zones.data) }
}

const InjectedRates = createContext(null)

/** `value` inyecta el tarifario (pruebas) sin tocar la red: { rates, zoneRates } o solo el arreglo de destinos. */
export function DhlRatesProvider({ value, children }) {
  return createElement(InjectedRates.Provider, { value: value ?? null }, children)
}

/**
 * @returns {{ rates: object[], zoneRates: object[], loading: boolean }}
 * Sin tarifario (red caída o tablas vacías) el checkout sigue funcionando con el envío "a cotizar".
 */
export function useDhlRates() {
  const injected = useContext(InjectedRates)
  const skip = injected != null
  const [state, setState] = useState(() => ({ ...(skip ? EMPTY : normalizeTariff(safeStorage.get(DHL_CACHE_KEY, null))), loading: !skip }))

  useEffect(() => {
    if (skip) return undefined
    let cancelled = false
    fetchDhlRates().then(
      (tariff) => {
        if (cancelled) return
        safeStorage.set(DHL_CACHE_KEY, tariff)
        setState({ ...tariff, loading: false })
      },
      () => !cancelled && setState((s) => ({ ...s, loading: false })),
    )
    return () => {
      cancelled = true
    }
  }, [skip])

  if (injected) return { ...normalizeTariff(injected), loading: false }
  return state
}
