// Configuración pública de la tienda (store_settings, fila única): hoy, el tipo de cambio fijo PEN → USD.
// Una consulta con caché en localStorage (stale-while-revalidate), como el catálogo y los banners.
import { createContext, createElement, useContext, useEffect, useState } from 'react'
import { safeStorage } from './storage.js'
import { DEFAULT_USD_RATE, isValidRate } from '../shared/currency.js'

export const SETTINGS_CACHE_KEY = 'vv:settings:v1'
export const DEFAULT_SETTINGS = Object.freeze({ usd_exchange_rate: DEFAULT_USD_RATE })

/** Normaliza una fila (numeric llega como texto); un valor inválido cae al default. */
export function normalizeSettings(row) {
  const rate = Number(row?.usd_exchange_rate)
  return { usd_exchange_rate: isValidRate(rate) ? rate : DEFAULT_USD_RATE }
}

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchStoreSettings(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return { ...DEFAULT_SETTINGS }
  const { data, error } = await client.from('store_settings').select('usd_exchange_rate').eq('id', 1).maybeSingle()
  if (error) throw new Error(error.message)
  return normalizeSettings(data)
}

const fixturesByEnv = import.meta.env.VITE_USE_FIXTURES === 'true'

export function useStoreSettings({ client, useFixtures = fixturesByEnv } = {}) {
  const [settings, setSettings] = useState(() =>
    (useFixtures ? { ...DEFAULT_SETTINGS } : normalizeSettings(safeStorage.get(SETTINGS_CACHE_KEY, DEFAULT_SETTINGS))))

  useEffect(() => {
    if (useFixtures) return undefined
    let cancelled = false
    fetchStoreSettings(client).then(
      (next) => {
        if (cancelled) return
        safeStorage.set(SETTINGS_CACHE_KEY, next)
        setSettings(next)
      },
      () => {}, // sin red: se queda con el caché o el default
    )
    return () => {
      cancelled = true
    }
  }, [client, useFixtures])

  return settings
}

const SettingsContext = createContext(DEFAULT_SETTINGS)

function LiveSettings({ children }) {
  return createElement(SettingsContext.Provider, { value: useStoreSettings() }, children)
}

/** `value` inyecta la configuración (pruebas) sin tocar la red. */
export function StoreSettingsProvider({ value, children }) {
  if (value) return createElement(SettingsContext.Provider, { value: normalizeSettings(value) }, children)
  return createElement(LiveSettings, null, children)
}

export const useSettings = () => useContext(SettingsContext)
