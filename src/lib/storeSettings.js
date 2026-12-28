// Configuración pública de la tienda (store_settings, fila única): tipo de cambio fijo PEN → USD y apariencia
// (versión de la mascota e imagen de fondo global: la URL del fondo activo de public.site_backgrounds).
// Una consulta con caché en localStorage (stale-while-revalidate), como el catálogo y los banners.
import { createContext, createElement, useContext, useEffect, useState } from 'react'
import { safeStorage } from './storage.js'
import { DEFAULT_USD_RATE, isValidRate } from '../shared/currency.js'
import { DEFAULT_MASCOT_VARIANT, MASCOT_VARIANTS } from '../shared/taxonomy.js'
import { PROMO_DEFAULTS, normalizePromo } from '../shared/promo.js'
import { DHL_DEFAULTS, dhlParams } from '../shared/orderTotals.js'
import { COURTESY_MIN_DEFAULT, courtesyMinPen } from '../shared/courtesies.js'

export const SETTINGS_CACHE_KEY = 'vv:settings:v6'
export const DEFAULT_SETTINGS = Object.freeze({
  usd_exchange_rate: DEFAULT_USD_RATE,
  mascot_variant: DEFAULT_MASCOT_VARIANT,
  background_image_url: null,
  ...DHL_DEFAULTS,
  ...PROMO_DEFAULTS,
  courtesy_min_purchase_pen: COURTESY_MIN_DEFAULT,
})

/** Normaliza una fila (numeric llega como texto); un valor inválido cae al default. */
export function normalizeSettings(row) {
  const rate = Number(row?.usd_exchange_rate)
  const bg = typeof row?.background_image_url === 'string' ? row.background_image_url.trim() : ''
  return {
    usd_exchange_rate: isValidRate(rate) ? rate : DEFAULT_USD_RATE,
    mascot_variant: MASCOT_VARIANTS.includes(row?.mascot_variant) ? row.mascot_variant : DEFAULT_MASCOT_VARIANT,
    background_image_url: /^(https?:\/\/|\/)/.test(bg) ? bg : null,
    // envío DHL: peso por producto sin dato (inválido → default)
    dhl_default_item_weight_kg: dhlParams(row ?? {}).defaultItemKg,
    // campaña ("Ofertas"): si se muestra, su nombre y si suma los productos con descuento
    ...normalizePromo(row),
    // compra mínima (en soles, sobre los productos) para elegir la cortesía GRATIS
    courtesy_min_purchase_pen: courtesyMinPen(row),
  }
}

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchStoreSettings(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return { ...DEFAULT_SETTINGS }
  const [settings, background] = await Promise.all([
    client.from('store_settings').select('usd_exchange_rate, mascot_variant, dhl_default_item_weight_kg, promo_section_enabled, promo_section_title_es, promo_section_title_en, promo_include_discounted, courtesy_min_purchase_pen').eq('id', 1).maybeSingle(),
    // La RLS solo deja ver el activo; si la tabla falla, la tienda sigue con el fondo base.
    client.from('site_backgrounds').select('image_url').eq('is_active', true).limit(1).maybeSingle(),
  ])
  if (settings.error) throw new Error(settings.error.message)
  return normalizeSettings({ ...settings.data, background_image_url: background.error ? null : background.data?.image_url ?? null })
}

export function useStoreSettings({ client } = {}) {
  // Sin caché es DEFAULT_SETTINGS tal cual: así se distingue "aún sin respuesta" (AdminLogo)
  const [settings, setSettings] = useState(() => {
    const cached = safeStorage.get(SETTINGS_CACHE_KEY, null)
    return cached ? normalizeSettings(cached) : DEFAULT_SETTINGS
  })

  useEffect(() => {
    let cancelled = false
    fetchStoreSettings(client).then(
      (next) => {
        if (cancelled) return
        safeStorage.set(SETTINGS_CACHE_KEY, next)
        safeStorage.remove('vv:settings:v5') // guardaba los recargos de DHL
        setSettings(next)
      },
      () => {}, // sin red: se queda con el caché o el default
    )
    return () => {
      cancelled = true
    }
  }, [client])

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
