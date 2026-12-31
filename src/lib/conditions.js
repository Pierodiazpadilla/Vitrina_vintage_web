// Opciones de "Estado" (public.product_conditions) para la ficha: una carga con caché en localStorage, como las categorías.
// Sin red ni caché, Nuevo y Usado.
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { safeStorage } from './storage.js'
import { useTaxonomyRefresh } from './taxonomyRefresh.js'
import { DEFAULT_CONDITIONS } from '../shared/condition.js'

export const CONDITIONS_CACHE_KEY = 'vv:conditions:v1'

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchConditions(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return DEFAULT_CONDITIONS
  const { data, error } = await client.from('product_conditions').select('slug,name_es,name_en,sort_order').order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  return data ?? []
}

const ConditionsContext = createContext(DEFAULT_CONDITIONS)

function LiveConditions({ children }) {
  const [rows, setRows] = useState(() => {
    const cached = safeStorage.get(CONDITIONS_CACHE_KEY, null)
    return Array.isArray(cached) ? cached : DEFAULT_CONDITIONS
  })
  const request = useRef(0)
  const apply = useCallback((list) => { if (Array.isArray(list)) setRows(list) }, [])
  const load = useCallback(() => {
    const id = ++request.current // solo vale la última petición
    fetchConditions().then(
      (list) => {
        if (id !== request.current) return
        safeStorage.set(CONDITIONS_CACHE_KEY, list)
        setRows(list)
      },
      () => {}, // sin red: el caché o el respaldo
    )
  }, [])
  useEffect(() => {
    load()
    return () => { request.current++ }
  }, [load])
  useTaxonomyRefresh(CONDITIONS_CACHE_KEY, load, apply)
  return createElement(ConditionsContext.Provider, { value: rows }, children)
}

/** `value` inyecta las opciones (pruebas) sin tocar la red. */
export function ConditionsProvider({ value, children }) {
  if (value) return createElement(ConditionsContext.Provider, { value }, children)
  return createElement(LiveConditions, null, children)
}

export const useConditions = () => useContext(ConditionsContext)
