// Categorías públicas (public.categories, solo activas) con sus subcategorías activas (public.subcategories):
// menú "Colecciones", "Explora tu vitrina" y los filtros del catálogo (Variados → Musicales, TV y Películas…).
// Una consulta con caché en localStorage (stale-while-revalidate), como banners y configuración.
// Sin red ni caché, las categorías fijas del importador (fallbackTaxonomy) mantienen la tienda navegable.
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { safeStorage } from './storage.js'
import { useTaxonomyRefresh } from './taxonomyRefresh.js'
import { fallbackTaxonomy, isSlug } from '../shared/taxonomy.js'

export const CATEGORIES_CACHE_KEY = 'vv:categories:v2'
export const CATEGORY_COLUMNS = 'id,slug,name_es,name_en,image_url,sort_order,subcategories(id,slug,name_es,name_en,sort_order,is_active)'

/** Subcategorías fijas (sin red ni caché): las mismas que la base para Variados. */
export const FALLBACK_SUBCATEGORIES = {
  variado: [
    { id: 'musicales', slug: 'musicales', name_es: 'Musicales', name_en: 'Music', sort_order: 10 },
    { id: 'tv-y-peliculas', slug: 'tv-y-peliculas', name_es: 'TV y Películas', name_en: 'TV & Movies', sort_order: 20 },
    { id: 'infantiles', slug: 'infantiles', name_es: 'Infantiles', name_en: 'Kids', sort_order: 30 },
  ],
}

export const defaultCategories = () =>
  normalizeCategories(fallbackTaxonomy().categories.map((c) => ({ ...c, subcategories: FALLBACK_SUBCATEGORIES[c.slug] ?? [] })))

const byOrder = (a, b) => a.sort_order - b.sort_order || a.name_es.localeCompare(b.name_es, 'es')

/** Subcategorías activas y válidas de una categoría, en orden. */
export function normalizeSubcategories(rows) {
  if (!Array.isArray(rows)) return []
  return rows
    .filter((s) => s && isSlug(s.slug) && String(s.name_es ?? '').trim() && s.is_active !== false)
    .map((s) => ({
      id: s.id ?? s.slug,
      slug: s.slug,
      name_es: String(s.name_es).trim(),
      name_en: String(s.name_en ?? '').trim() || null,
      sort_order: Number(s.sort_order) || 0,
    }))
    .sort(byOrder)
}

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
      subcategories: normalizeSubcategories(c.subcategories),
    }))
    .sort(byOrder)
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

export function useCategories({ client } = {}) {
  const [categories, setCategories] = useState(() => {
    const cached = normalizeCategories(safeStorage.get(CATEGORIES_CACHE_KEY, []))
    return cached.length ? cached : defaultCategories()
  })

  const request = useRef(0)
  const load = useCallback(() => {
    const id = ++request.current // solo vale la última petición
    fetchCategories(client).then(
      (list) => {
        if (id !== request.current) return
        safeStorage.set(CATEGORIES_CACHE_KEY, list)
        setCategories(list)
      },
      () => {}, // sin red: caché o las fijas
    )
  }, [client])
  const apply = useCallback((rows) => {
    const list = normalizeCategories(rows)
    if (list.length) setCategories(list)
  }, [])

  useEffect(() => {
    load()
    return () => { request.current++ }
  }, [load])
  useTaxonomyRefresh(CATEGORIES_CACHE_KEY, load, apply)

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

/** id de subcategoría → { slug, category } (para filtrar productos por subcategoría). */
export function subcategoryIndex(categories) {
  const index = new Map()
  for (const c of categories) for (const s of c.subcategories ?? []) index.set(s.id, { ...s, category: c.slug })
  return index
}

/** Cada producto con `subcategory` (slug) a partir de su subcategory_id; sin subcategoría activa → null. */
export function withSubcategorySlugs(products, index) {
  return products.map((p) => {
    const slug = p.subcategory_id ? index.get(p.subcategory_id)?.slug ?? null : null
    return p.subcategory === slug ? p : { ...p, subcategory: slug }
  })
}
