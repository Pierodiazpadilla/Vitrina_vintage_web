// Categorías públicas (public.categories, solo activas): menú "Colecciones" y "Explora tu vitrina".
// Una consulta con caché en localStorage (stale-while-revalidate), como banners y configuración.
// Sin red ni caché, las categorías fijas del importador (fallbackTaxonomy) mantienen la tienda navegable.
import { createContext, createElement, useContext, useEffect, useState } from 'react'
import { safeStorage } from './storage.js'
import { fallbackTaxonomy, isSlug } from '../shared/taxonomy.js'

export const CATEGORIES_CACHE_KEY = 'vv:categories:v1'
export const CATEGORY_COLUMNS = 'id,slug,name_es,name_en,image_url,sort_order'

export const defaultCategories = () => fallbackTaxonomy().categories

/** Filas válidas, en orden (sort_order y nombre). */
export function normalizeCategories(rows) {
  if (!Array.isArray(rows)) return []
  return rows
    .filter((c) => c && isSlug(c.slug) && String(c.name_es ?? '').trim() && c.is_active !== false)
    .map((c) => ({
      id: c.id ?? c.slug,
      slug: c.slug,
      name_es: String(c.name_es).trim(),
      name_en: String(c.name_en ?? '').trim() || null,
      image_url: c.image_url || null,
      sort_order: Number(c.sort_order) || 0,
    }))
    .sort((a, b) => a.sort_order - b.sort_order || a.name_es.localeCompare(b.name_es, 'es'))
}

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchCategories(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return defaultCategories()
  const { data, error } = await client
    .from('categories')
    .select(CATEGORY_COLUMNS)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  const list = normalizeCategories(data)
  return list.length ? list : defaultCategories()
}

const fixturesByEnv = import.meta.env.VITE_USE_FIXTURES === 'true'

export function useCategories({ client, useFixtures = fixturesByEnv } = {}) {
  const [categories, setCategories] = useState(() => {
    if (useFixtures) return defaultCategories()
    const cached = normalizeCategories(safeStorage.get(CATEGORIES_CACHE_KEY, []))
    return cached.length ? cached : defaultCategories()
  })

  useEffect(() => {
    if (useFixtures) return undefined
    let cancelled = false
    fetchCategories(client).then(
      (list) => {
        if (cancelled) return
        safeStorage.set(CATEGORIES_CACHE_KEY, list)
        setCategories(list)
      },
      () => {}, // sin red: caché o las fijas
    )
    return () => {
      cancelled = true
    }
  }, [client, useFixtures])

  return categories
}

const CategoriesContext = createContext(defaultCategories())

function LiveCategories({ children }) {
  return createElement(CategoriesContext.Provider, { value: useCategories() }, children)
}

/** `value` inyecta las categorías (pruebas) sin tocar la red. */
export function CategoriesProvider({ value, children }) {
  if (value) return createElement(CategoriesContext.Provider, { value: normalizeCategories(value) }, children)
  return createElement(LiveCategories, null, children)
}

export const useCategoryList = () => useContext(CategoriesContext)
