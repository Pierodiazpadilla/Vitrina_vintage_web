// Direcciones guardadas del cliente con sesión (customer_addresses): las usan /cuenta y el carrito.
import { useCallback, useEffect, useState } from 'react'
import { useCustomer } from './customer.jsx'

const EMPTY = { loading: false, rows: [], error: false }

/** Sin sesión devuelve una lista vacía y no consulta nada. */
export function useAddresses() {
  const { status, user, listAddresses, saveAddress, deleteAddress, setDefaultAddress } = useCustomer()
  const userId = status === 'signed-in' ? user?.id ?? null : null
  // `owner` evita mostrar un instante las direcciones de la cuenta anterior
  const [state, setState] = useState({ ...EMPTY, loading: Boolean(userId), owner: userId })

  useEffect(() => {
    if (!userId) {
      setState({ ...EMPTY, owner: null })
      return undefined
    }
    let alive = true
    setState({ ...EMPTY, loading: true, owner: userId })
    listAddresses(userId).then(
      (rows) => alive && setState({ loading: false, rows, error: false, owner: userId }),
      () => alive && setState({ loading: false, rows: [], error: true, owner: userId }),
    )
    return () => {
      alive = false
    }
  }, [userId, listAddresses])

  const reload = useCallback(async () => {
    const rows = await listAddresses(userId)
    setState((s) => (s.owner === userId ? { loading: false, rows, error: false, owner: userId } : s))
  }, [userId, listAddresses])

  const save = useCallback(async (row, id = null) => {
    await saveAddress(userId, row, id)
    await reload().catch(() => {}) // el cambio ya quedó guardado
  }, [userId, saveAddress, reload])
  const remove = useCallback(async (id) => {
    await deleteAddress(userId, id)
    await reload().catch(() => {}) // el cambio ya quedó guardado
  }, [userId, deleteAddress, reload])
  const makeDefault = useCallback(async (id) => {
    await setDefaultAddress(userId, id)
    await reload().catch(() => {}) // el cambio ya quedó guardado
  }, [userId, setDefaultAddress, reload])

  const current = state.owner === userId ? state : { ...EMPTY, loading: Boolean(userId) }
  return { userId, loading: current.loading, rows: current.rows, error: current.error, save, remove, makeDefault }
}
