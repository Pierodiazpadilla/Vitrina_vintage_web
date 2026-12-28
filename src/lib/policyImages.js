// Láminas activas de /politicas (public.policy_images), con caché en localStorage.
import { createContext, createElement, useContext, useEffect, useMemo, useState } from 'react'
import { safeStorage } from './storage.js'
import { activePolicyImages } from '../shared/policyImages.js'

export const POLICY_IMAGES_CACHE_KEY = 'vv:policy-images:v1'
export const POLICY_IMAGE_COLUMNS = 'id,section_key,label,alt_text,image_url,sort_order,is_active,created_at'

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchPolicyImages(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return []
  const { data, error } = await client
    .from('policy_images')
    .select(POLICY_IMAGE_COLUMNS)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  return activePolicyImages(data)
}

const InjectedPolicyImages = createContext(null)

/** `value` inyecta láminas (pruebas) sin tocar la red. */
export function PolicyImagesProvider({ value, children }) {
  return createElement(InjectedPolicyImages.Provider, { value: value ?? null }, children)
}

/**
 * Láminas en orden. Si la red falla queda el caché; sin caché, [] y la guía se lee en texto.
 * @returns {{ images: object[], loading: boolean }}
 */
export function usePolicyImages() {
  const injected = useContext(InjectedPolicyImages)
  const skip = injected != null
  const [images, setImages] = useState(() => (skip ? [] : activePolicyImages(safeStorage.get(POLICY_IMAGES_CACHE_KEY, []))))

  const [loading, setLoading] = useState(!skip)

  useEffect(() => {
    if (skip) return undefined
    let cancelled = false
    fetchPolicyImages().then(
      (list) => {
        if (cancelled) return
        safeStorage.set(POLICY_IMAGES_CACHE_KEY, list)
        setImages(list)
        setLoading(false)
      },
      () => !cancelled && setLoading(false),
    )
    return () => {
      cancelled = true
    }
  }, [skip])

  return useMemo(
    () => (injected ? { images: activePolicyImages(injected), loading: false } : { images, loading }),
    [injected, images, loading],
  )
}
