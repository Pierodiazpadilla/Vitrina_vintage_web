// Taxonomía del panel (categorías, subcategorías, filtros y sus grupos) compartida por todas las pantallas.
// Una carga al entrar al panel; el gestor de taxonomía la recarga tras cada cambio.
// Sin listTaxonomy (pruebas) o si la carga falla, usa las categorías fijas para no bloquear la revisión.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAdminApi } from './adminApi.js'
import { fallbackTaxonomy } from '../../shared/taxonomy.js'

const TaxonomyContext = createContext(null)

export function TaxonomyProvider({ children }) {
  const api = useAdminApi()
  const [state, setState] = useState({ ...fallbackTaxonomy(), loading: true, error: null, live: false })

  const reload = useCallback(async () => {
    if (typeof api.listTaxonomy !== 'function') {
      setState({ ...fallbackTaxonomy(), loading: false, error: null, live: false })
      return
    }
    try {
      const data = await api.listTaxonomy()
      setState({ ...data, loading: false, error: null, live: true })
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e.message }))
    }
  }, [api])

  useEffect(() => {
    reload()
  }, [reload])

  const value = useMemo(() => ({ ...state, reload }), [state, reload])
  return <TaxonomyContext.Provider value={value}>{children}</TaxonomyContext.Provider>
}

const FALLBACK = { ...fallbackTaxonomy(), loading: false, error: null, live: false, reload: async () => {} }

export const useTaxonomy = () => useContext(TaxonomyContext) ?? FALLBACK
