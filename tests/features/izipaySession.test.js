import { cancelIzipayPayment, createIzipayPayment } from '../../src/features/cart/izipayClient.js'

const invoke = vi.fn()
let session = { access_token: 'tok' }
vi.mock('../../src/lib/supabase.js', () => ({
  supabase: { supabaseKey: 'anon', functions: { invoke: (...a) => invoke(...a) }, auth: { getSession: async () => ({ data: { session } }) } },
}))

const http = (status, body) => ({ data: null, error: { name: 'FunctionsHttpError', context: { status, json: async () => body } } })
const auth = (n) => invoke.mock.calls[n][1].headers?.Authorization

describe('Izipay y la sesión del comprador', () => {
  beforeEach(() => { invoke.mockReset(); session = { access_token: 'tok' } })

  it('con sesión manda el access_token; como invitado no manda cabecera propia', async () => {
    invoke.mockResolvedValue({ data: { orderCode: 'VV-2026-0001' }, error: null })
    await createIzipayPayment({})
    expect(auth(0)).toBe('Bearer tok')
    session = null
    await createIzipayPayment({})
    expect(auth(1)).toBeUndefined()
  })

  it('si el gateway rechaza el token (401), repite una sola vez como invitado', async () => {
    invoke.mockResolvedValueOnce(http(401, { code: 401, message: 'Invalid JWT' })).mockResolvedValueOnce({ data: { orderCode: 'X' }, error: null })
    expect(await createIzipayPayment({})).toEqual({ orderCode: 'X' })
    expect(auth(1)).toBe('Bearer anon')
    invoke.mockReset()
    invoke.mockResolvedValue(http(401, { code: 401, message: 'Invalid JWT' }))
    await expect(cancelIzipayPayment({ orderCode: 'X', cancelToken: 'c' })).rejects.toMatchObject({ code: 'server_error' })
    expect(invoke).toHaveBeenCalledTimes(2)
  })

  it('un error propio de la función no se reintenta', async () => {
    invoke.mockResolvedValue(http(409, { error: 'items_unavailable' }))
    await expect(createIzipayPayment({})).rejects.toMatchObject({ code: 'items_unavailable' })
    expect(invoke).toHaveBeenCalledTimes(1)
  })
})
