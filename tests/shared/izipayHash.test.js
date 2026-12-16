// @vitest-environment node
import { webcrypto } from 'node:crypto'
import { cancelTokenFor, hmacSha256Hex, keyFor, safeEqual, verifyKrAnswer } from '../../src/shared/izipayHash.js'

const subtle = webcrypto.subtle
const KEYS = { hmacKey: 'hmac-test-key', restPassword: 'testpassword_rest' }
const ANSWER = JSON.stringify({
  orderStatus: 'PAID',
  orderDetails: { orderId: 'VV-2026-0001', orderTotalAmount: 25000, orderCurrency: 'PEN' },
  transactions: [{ uuid: 'u1', detailedStatus: 'AUTHORISED' }],
})

async function signed(key, answer = ANSWER, hashKey = 'sha256_hmac') {
  return {
    'kr-answer': answer,
    'kr-hash': await hmacSha256Hex(key, answer, subtle),
    'kr-hash-algorithm': 'sha256_hmac',
    'kr-hash-key': hashKey,
  }
}

describe('HMAC-SHA-256 de Izipay', () => {
  it('coincide con el vector de prueba RFC 4231 (caso 2)', async () => {
    expect(await hmacSha256Hex('Jefe', 'what do ya want for nothing?', subtle))
      .toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843')
  })

  it('safeEqual compara sin cortar en el primer carácter distinto', () => {
    expect(safeEqual('abc', 'abc')).toBe(true)
    expect(safeEqual('abc', 'abd')).toBe(false)
    expect(safeEqual('abc', 'abcd')).toBe(false)
    expect(safeEqual(null, '')).toBe(true)
  })

  it('elige la clave según kr-hash-key: navegador → HMAC, IPN → contraseña REST', () => {
    expect(keyFor('sha256_hmac', KEYS)).toBe('hmac-test-key')
    expect(keyFor(undefined, KEYS)).toBe('hmac-test-key')
    expect(keyFor('password', KEYS)).toBe('testpassword_rest')
    expect(keyFor('otra', KEYS)).toBe(null)
  })
})

describe('verifyKrAnswer', () => {
  it('acepta la respuesta del navegador firmada con la clave HMAC', async () => {
    const r = await verifyKrAnswer(await signed(KEYS.hmacKey), KEYS, subtle)
    expect(r.ok).toBe(true)
    expect(r.answer.orderDetails.orderId).toBe('VV-2026-0001')
  })

  it('acepta la IPN firmada con la contraseña REST', async () => {
    const r = await verifyKrAnswer(await signed(KEYS.restPassword, ANSWER, 'password'), KEYS, subtle)
    expect(r.ok).toBe(true)
  })

  it('acepta el hash en mayúsculas', async () => {
    const fields = await signed(KEYS.hmacKey)
    fields['kr-hash'] = fields['kr-hash'].toUpperCase()
    expect((await verifyKrAnswer(fields, KEYS, subtle)).ok).toBe(true)
  })

  it('rechaza una respuesta alterada (p. ej. otro monto) aunque el hash sea de la original', async () => {
    const fields = await signed(KEYS.hmacKey)
    fields['kr-answer'] = fields['kr-answer'].replace('25000', '100')
    expect(await verifyKrAnswer(fields, KEYS, subtle)).toEqual({ ok: false, reason: 'bad_signature' })
  })

  it('rechaza una IPN firmada con la clave equivocada', async () => {
    const fields = await signed(KEYS.hmacKey, ANSWER, 'password')
    expect(await verifyKrAnswer(fields, KEYS, subtle)).toEqual({ ok: false, reason: 'bad_signature' })
  })

  it('rechaza otro algoritmo, campos faltantes o sin clave configurada', async () => {
    const fields = await signed(KEYS.hmacKey)
    expect(await verifyKrAnswer({ ...fields, 'kr-hash-algorithm': 'sha1' }, KEYS, subtle)).toEqual({ ok: false, reason: 'unsupported_algorithm' })
    expect(await verifyKrAnswer({ ...fields, 'kr-hash': '' }, KEYS, subtle)).toEqual({ ok: false, reason: 'missing_fields' })
    expect(await verifyKrAnswer({}, KEYS, subtle)).toEqual({ ok: false, reason: 'missing_fields' })
    expect(await verifyKrAnswer(fields, { hmacKey: '', restPassword: 'x' }, subtle)).toEqual({ ok: false, reason: 'missing_key' })
  })

  it('una firma válida sobre un texto que no es JSON no se procesa', async () => {
    expect(await verifyKrAnswer(await signed(KEYS.hmacKey, 'no-json'), KEYS, subtle)).toEqual({ ok: false, reason: 'bad_answer' })
  })
})

describe('cancelTokenFor', () => {
  it('es estable por pedido y distinto entre pedidos y del kr-hash', async () => {
    const a = await cancelTokenFor('secret', 'VV-2026-0001', subtle)
    expect(await cancelTokenFor('secret', 'VV-2026-0001', subtle)).toBe(a)
    expect(await cancelTokenFor('secret', 'VV-2026-0002', subtle)).not.toBe(a)
    expect(await hmacSha256Hex('secret', 'VV-2026-0001', subtle)).not.toBe(a)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
  })
})
