// Verificación de la firma de Izipay (kr-hash) con Web Crypto: funciona igual en Deno (Edge Functions) y en Node.
// kr-hash = HMAC-SHA-256(kr-answer) en hexadecimal. La clave depende de quién envía la respuesta:
//   · kr-hash-key = "sha256_hmac" → respuesta del navegador (KR.onSubmit): clave HMAC-SHA-256 (IZIPAY_HMAC_KEY)
//   · kr-hash-key = "password"    → notificación IPN servidor a servidor: contraseña REST (IZIPAY_REST_PASSWORD)
// Nada se procesa sin pasar por aquí.

export const HASH_ALGORITHM = 'sha256_hmac'

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

/** HMAC-SHA-256 en hexadecimal (minúsculas). */
export async function hmacSha256Hex(key, message, subtle = globalThis.crypto?.subtle) {
  if (!subtle) throw new Error('Web Crypto no disponible')
  const enc = new TextEncoder()
  const cryptoKey = await subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toHex(await subtle.sign('HMAC', cryptoKey, enc.encode(message)))
}

/** Comparación en tiempo constante (para no filtrar por tiempos cuántos caracteres coinciden). */
export function safeEqual(a, b) {
  const x = String(a ?? '')
  const y = String(b ?? '')
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0)
  return diff === 0
}

/** Clave que corresponde a kr-hash-key; sin kr-hash-key se asume la respuesta del navegador (clave HMAC). */
export function keyFor(hashKey, { hmacKey, restPassword }) {
  if (hashKey === 'password') return restPassword || null
  if (hashKey == null || hashKey === '' || hashKey === HASH_ALGORITHM) return hmacKey || null
  return null
}

/**
 * Campos kr-* (de un formulario IPN o del JSON del navegador) → ¿firma válida?
 * @param {{ 'kr-answer': string, 'kr-hash': string, 'kr-hash-algorithm': string, 'kr-hash-key'?: string }} fields
 * @param {{ hmacKey: string, restPassword: string }} keys
 * @returns {Promise<{ ok: true, answer: object } | { ok: false, reason: string }>}
 */
export async function verifyKrAnswer(fields, keys, subtle) {
  const answer = fields?.['kr-answer']
  const hash = fields?.['kr-hash']
  const algorithm = fields?.['kr-hash-algorithm']
  if (typeof answer !== 'string' || !answer || typeof hash !== 'string' || !hash) return { ok: false, reason: 'missing_fields' }
  if (algorithm !== HASH_ALGORITHM) return { ok: false, reason: 'unsupported_algorithm' }
  const key = keyFor(fields['kr-hash-key'], keys ?? {})
  if (!key) return { ok: false, reason: 'missing_key' }
  const expected = await hmacSha256Hex(key, answer, subtle)
  if (!safeEqual(expected, hash.toLowerCase())) return { ok: false, reason: 'bad_signature' }
  try {
    return { ok: true, answer: JSON.parse(answer) }
  } catch {
    return { ok: false, reason: 'bad_answer' }
  }
}

/** Token para que el comprador cancele su propio pedido pendiente (HMAC del código, separado del kr-hash). */
export const cancelTokenFor = (secret, orderCode, subtle) => hmacSha256Hex(secret, `vv-cancel:${orderCode}`, subtle)
