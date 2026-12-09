// Banners activos de la portada: una consulta, caché en localStorage (stale-while-revalidate) como el catálogo.
import { createContext, createElement, useContext, useEffect, useState } from 'react'
import { safeStorage } from './storage.js'
import { activeBanners } from '../shared/banners.js'

export const BANNERS_CACHE_KEY = 'vv:banners:v1'
export const BANNER_COLUMNS = 'id,title,subtitle,image_url,link_url,is_active,sort_order,edge_style,created_at'

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchActiveBanners(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return []
  const { data, error } = await client
    .from('banners')
    .select(BANNER_COLUMNS)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  return activeBanners(data ?? [])
}

const fixturesByEnv = import.meta.env.VITE_USE_FIXTURES === 'true'

/** @returns {object[]} banners activos (vacío mientras carga o si falla: la portada no se rompe por un banner). */
export function useBanners({ client, useFixtures = fixturesByEnv } = {}) {
  const [banners, setBanners] = useState(() => (useFixtures ? [] : activeBanners(safeStorage.get(BANNERS_CACHE_KEY, []))))

  useEffect(() => {
    if (useFixtures) return undefined
    let cancelled = false
    fetchActiveBanners(client).then(
      (list) => {
        if (cancelled) return
        safeStorage.set(BANNERS_CACHE_KEY, list)
        setBanners(list)
      },
      () => {}, // sin banners: se queda con el caché (o nada)
    )
    return () => {
      cancelled = true
    }
  }, [client, useFixtures])

  return banners
}

const BannersContext = createContext([])

function LiveBanners({ children }) {
  return createElement(BannersContext.Provider, { value: useBanners() }, children)
}

/** `value` inyecta banners (pruebas) sin tocar la red. */
export function BannersProvider({ value, children }) {
  if (value) return createElement(BannersContext.Provider, { value }, children)
  return createElement(LiveBanners, null, children)
}

export const useBannerList = () => useContext(BannersContext)
