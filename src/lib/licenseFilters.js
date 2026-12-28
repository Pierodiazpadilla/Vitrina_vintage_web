// Licencias activas del gestor de filtros (catalog_filters, grupo "licencia") para la tienda: filtro del catálogo y
// ficha. Una consulta con caché en localStorage, como las categorías. Sin red ni caché, [] = los valores anteriores.
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { safeStorage } from './storage.js'
import { useTaxonomyRefresh } from './taxonomyRefresh.js'
import { licenseFilters } from '../shared/taxonomy.js'

export const LICENSE_FILTERS_CACHE_KEY = 'vv:license-filters:v1'

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchLicenseFilters(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return []
  const { data, error } = await client
    .from('catalog_filters')
    .select('id,filter_group,slug,name_es,name_en,sort_order,is_active')
    .eq('filter_group', 'licencia')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
  if (error) throw new Error(error.message)
  return licenseFilters(data)
}

const LicenseFiltersContext = createContext([])

function LiveLicenseFilters({ children }) {
  const [filters, setFilters] = useState(() => licenseFilters(safeStorage.get(LICENSE_FILTERS_CACHE_KEY, [])))
  const request = useRef(0)
  const load = useCallback(() => {
    const id = ++request.current // solo vale la última petición
    fetchLicenseFilters().then(
      (list) => {
        if (id !== request.current) return
        safeStorage.set(LICENSE_FILTERS_CACHE_KEY, list)
        setFilters(list)
      },
      () => {}, // sin red: el caché
    )
  }, [])
  const apply = useCallback((rows) => setFilters(licenseFilters(rows)), [])
  useEffect(() => {
    load()
    return () => { request.current++ }
  }, [load])
  useTaxonomyRefresh(LICENSE_FILTERS_CACHE_KEY, load, apply)
  return createElement(LicenseFiltersContext.Provider, { value: filters }, children)
}

/** `value` inyecta las licencias (pruebas) sin tocar la red. */
export function LicenseFiltersProvider({ value, children }) {
  if (value) return createElement(LicenseFiltersContext.Provider, { value: licenseFilters(value) }, children)
  return createElement(LiveLicenseFilters, null, children)
}

export const useLicenseFilters = () => useContext(LicenseFiltersContext)
