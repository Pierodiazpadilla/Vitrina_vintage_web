// Panel "Filtros" para la tienda: grupos (public.filter_groups) y opciones (public.catalog_filters) del gestor de
// /admin, incluidos los ocultos: no salen en el panel lateral, pero la ficha y los enlaces antiguos usan sus nombres.
// Una carga con caché en localStorage, como las categorías. Sin red ni caché, la estructura de respaldo (DEFAULT_PANEL).
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { safeStorage } from './storage.js'
import { useCategoryList } from './categories.js'
import { useTaxonomyRefresh } from './taxonomyRefresh.js'
import { DEFAULT_PANEL, buildPanel, withCategories } from '../shared/filterPanel.js'
import { licenseFilters } from '../shared/taxonomy.js'

export const FILTER_PANEL_CACHE_KEY = 'vv:filter-panel:v1'

/** @param {object|null} [client]  sin argumento carga supabase-js en un chunk aparte; null = sin configurar. */
export async function fetchFilterPanel(client) {
  if (client === undefined) client = (await import('./supabase.js')).supabase
  if (!client) return null
  const [groups, filters] = await Promise.all([
    client.from('filter_groups').select('slug,name_es,name_en,source,is_system,sort_order,in_panel').order('sort_order', { ascending: true }),
    client.from('catalog_filters')
      .select('id,filter_group,parent_id,slug,name_es,name_en,sort_order,range_min,range_max,in_panel,is_active')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ])
  const error = groups.error ?? filters.error
  if (error) throw new Error(error.message)
  return { groups: groups.data ?? [], filters: filters.data ?? [] }
}

const toPanel = (data) => (data?.groups?.length ? buildPanel(data.groups, data.filters ?? []) : DEFAULT_PANEL)

const FilterPanelContext = createContext(DEFAULT_PANEL)

function LiveFilterPanel({ children }) {
  const [data, setData] = useState(() => safeStorage.get(FILTER_PANEL_CACHE_KEY, null))
  const request = useRef(0)
  const load = useCallback(() => {
    const id = ++request.current // solo vale la última petición
    fetchFilterPanel().then(
      (next) => {
        if (id !== request.current || !next?.groups.length) return
        safeStorage.set(FILTER_PANEL_CACHE_KEY, next)
        setData(next)
      },
      () => {}, // sin red: el caché o el respaldo
    )
  }, [])
  useEffect(() => {
    load()
    return () => { request.current++ }
  }, [load])
  useTaxonomyRefresh(FILTER_PANEL_CACHE_KEY, load, setData)
  const panel = useMemo(() => toPanel(data), [data])
  return createElement(FilterPanelContext.Provider, { value: panel }, children)
}

/** `value` ({ groups, filters }) inyecta el panel (pruebas) sin tocar la red. */
export function FilterPanelProvider({ value, children }) {
  if (value) return createElement(FilterPanelContext.Provider, { value: toPanel(value) }, children)
  return createElement(LiveFilterPanel, null, children)
}

/** El panel completo, con las categorías públicas en su grupo. */
export function useFilterPanel() {
  const panel = useContext(FilterPanelContext)
  const categories = useCategoryList()
  return useMemo(() => withCategories(panel, categories), [panel, categories])
}

const optionsOf = (panel, source) => panel.find((g) => g.source === source)?.options ?? []

/** Opciones de "Edición" (licencias) en su orden, con las ocultas. */
export const useLicenseFilters = () => licenseFilters(optionsOf(useContext(FilterPanelContext), 'license'))
/** Opciones de "Estado" (products.tags) en su orden, con las ocultas. */
export const useTagFilters = () => optionsOf(useContext(FilterPanelContext), 'tags')
/** Grupo del sistema por su tipo (para titular la ficha con el nombre del gestor). */
export const useFilterGroup = (source) => useContext(FilterPanelContext).find((g) => g.source === source)
