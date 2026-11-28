import { act, renderHook, waitFor } from '@testing-library/react'
import { useAdminSessionState } from '../../src/features/admin/auth.js'

function fakeClient({ isAdmin, rpcError = null }) {
  let listener = null
  let session = { user: { id: 'u1', email: 'cliente@example.com' } }
  const client = {
    rpc: vi.fn(async () => ({ data: rpcError ? null : isAdmin, error: rpcError })),
    auth: {
      getSession: vi.fn(async () => ({ data: { session } })),
      onAuthStateChange: vi.fn((cb) => {
        listener = cb
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      }),
      signOut: vi.fn(async () => {
        session = null
        listener?.('SIGNED_OUT', null)
      }),
      signInWithPassword: vi.fn(async () => ({ error: null })),
    },
  }
  return client
}

describe('useAdminSessionState', () => {
  it('consulta is_admin() y reconoce al admin', async () => {
    const client = fakeClient({ isAdmin: true })
    const { result } = renderHook(() => useAdminSessionState(client))
    await waitFor(() => expect(result.current.status).toBe('admin'))
    expect(client.rpc).toHaveBeenCalledWith('is_admin')
    expect(client.auth.signOut).not.toHaveBeenCalled()
  })

  it('a un usuario normal le cierra la sesión y queda como not-admin', async () => {
    const client = fakeClient({ isAdmin: false })
    const { result } = renderHook(() => useAdminSessionState(client))
    await waitFor(() => expect(client.auth.signOut).toHaveBeenCalled())
    await act(async () => {})
    expect(result.current.status).toBe('not-admin')
  })

  it('si la verificación falla, no concede acceso (fail-closed)', async () => {
    const client = fakeClient({ isAdmin: true, rpcError: { message: 'boom' } })
    const { result } = renderHook(() => useAdminSessionState(client))
    await waitFor(() => expect(result.current.status).toBe('not-admin'))
    expect(client.auth.signOut).toHaveBeenCalled()
  })
})
