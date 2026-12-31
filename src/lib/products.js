// Carga del catálogo público: una sola consulta, caché en localStorage (stale-while-revalidate).
import { useEffect, useState } from 'react'
import { safeStorage } from './storage.js'

// v10: origin_country (Procedencia); v9: publisher_label (Editorial / Marca); v8: video_url ("Ver video"); v7: is_in_promo (campaña); v6: varias etiquetas (custom_badges, show_auto_badge, auto_badge_variant); v5: etiqueta bajo el precio (badge_*); v4: filas con weight (peso); v3 sumó product_type, is_most_requested, subcategory_id y filter_ids
export const CACHE_KEY = 'vv:products:v10'

export const PUBLIC_COLUMNS = [
  'id', 'code', 'title', 'price', 'discount_percent', 'category', 'is_original', 'license_type', 'era', 'condition', 'tags',
  'editorial', 'year', 'weight', 'extras', 'variants', 'stock', 'featured_rank', 'is_preorder', 'preorder_eta',
  'images', 'status', 'published_at', 'title_en', 'extras_en', 'condition_en', 'complementary_product_ids',
  'product_type', 'is_most_requested', 'subcategory_id', 'filter_ids', 'badge_mode', 'badge_label', 'badge_label_en',
  'custom_badges', 'show_auto_badge', 'auto_badge_variant', 'is_in_promo', 'video_url', 'publisher_label', 'origin_country',
].join(',')

/**
 * @param {object|null} [client]  sin argumento carga el cliente de Supabase en un chunk aparte
 *   (supabase-js no entra en el bundle inicial); null = sin configurar.
 */
export async function fetchPublicProducts(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) throw new Error('Supabase no está configurado (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY)')
  const { data, error } = await client.from('products').select(PUBLIC_COLUMNS).in('status', ['published', 'sold'])
  if (error) throw new Error(error.message)
  return data ?? []
}

/**
 * @param {{ client?: object }} [options]  (inyectable para pruebas)
 * @returns {{ products: object[], loading: boolean, error: Error | null }}
 */
export function useProducts({ client } = {}) {
  const [state, setState] = useState(() => {
    const cached = safeStorage.get(CACHE_KEY, [])
    // un caché viejo o corrupto puede ser JSON válido que no es una lista
    return { products: Array.isArray(cached) ? cached : [], loading: true, error: null }
  })

  useEffect(() => {
    let cancelled = false
    fetchPublicProducts(client).then(
      (products) => {
        if (cancelled) return
        safeStorage.set(CACHE_KEY, products)
        setState({ products, loading: false, error: null })
      },
      (error) => {
        if (cancelled) return
        setState((s) => ({ ...s, loading: false, error }))
      },
    )
    return () => {
      cancelled = true
    }
  }, [client])

  return state
}
