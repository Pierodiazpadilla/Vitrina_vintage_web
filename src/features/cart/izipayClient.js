// Navegador ↔ Izipay: pide el formToken a la Edge Function, carga el SDK Krypton solo cuando hace falta
// y valida el resultado del pago contra izipay-webhook (firma HMAC verificada en el servidor).
export const KRYPTON_BASE = 'https://static.micuentaweb.pe/static/js/krypton-client/V4.0'
export const KRYPTON_SRC = `${KRYPTON_BASE}/stable/kr-payment-form.min.js`
/** Tema clásico de Krypton V4: el CSS va primero; classic.js necesita a KR ya cargado. */
export const KRYPTON_THEME_CSS = `${KRYPTON_BASE}/ext/classic-reset.min.css`
export const KRYPTON_THEME_JS = `${KRYPTON_BASE}/ext/classic.js`

export const IZIPAY_PUBLIC_KEY = import.meta.env.VITE_IZIPAY_PUBLIC_KEY ?? ''

export class IzipayError extends Error {
  constructor(code, details = {}) {
    super(code)
    this.code = code
    this.details = details
  }
}

async function client() {
  const { supabase } = await import('../../lib/supabase.js')
  if (!supabase) throw new IzipayError('not_configured')
  return supabase
}

/** Token de la sesión (renovado si hacía falta) o null si compra como invitado. */
async function accessToken(supabase) {
  try {
    return (await supabase.auth.getSession()).data.session?.access_token ?? null
  } catch {
    return null
  }
}

async function errorPayload(error) {
  try {
    return await error.context?.json?.()
  } catch {
    return null
  }
}

/** Respuesta de supabase.functions.invoke → datos o IzipayError con el código del servidor. */
async function invoke(name, body, { withSession = false } = {}) {
  const supabase = await client()
  const token = withSession ? await accessToken(supabase) : null
  const send = (auth) => supabase.functions.invoke(name, { body, ...(auth ? { headers: { Authorization: `Bearer ${auth}` } } : {}) })
  let { data, error } = await send(token)
  let payload = error ? await errorPayload(error) : null
  // Sesión vencida o revocada: el gateway de Supabase responde 401 sin llegar a la función (sin `error` propio, así
  // que no hay pedido creado). No se pierde la venta: se repite una vez como invitado, con la anon key.
  if (error?.context?.status === 401 && !payload?.error && supabase.supabaseKey) {
    ({ data, error } = await send(supabase.supabaseKey))
    payload = error ? await errorPayload(error) : null
  }
  if (!error) return data
  if (payload?.error) throw new IzipayError(payload.error, payload)
  throw new IzipayError(error.name === 'FunctionsFetchError' ? 'network' : 'server_error')
}

/**
 * Con sesión viaja el access_token: el servidor lo verifica y vincula el pedido a la cuenta ("Mis pedidos").
 * @param {{ lines: Array<{code, variant, qty}>, checkout: object, couponCode: string|null, currency: 'PEN'|'USD', lang: string }} order
 * @returns {Promise<{ formToken, orderCode, amountCharged, currency, cancelToken }>}
 */
export const createIzipayPayment = (order) => invoke('izipay-create-payment', order, { withSession: true })

/** Libera la reserva de un pedido que el comprador dejó sin pagar (volvió atrás o cerró). */
export const cancelIzipayPayment = ({ orderCode, cancelToken }) =>
  invoke('izipay-create-payment', { action: 'cancel', orderCode, cancelToken })

/** paymentData de KR.onSubmit → { ok, orderCode, status } validado con la firma. */
export const verifyIzipayPayment = (paymentData) => invoke('izipay-webhook', {
  'kr-answer': paymentData?.rawClientAnswer ?? JSON.stringify(paymentData?.clientAnswer ?? null),
  'kr-hash': paymentData?.hash,
  'kr-hash-algorithm': paymentData?.hashAlgorithm,
  'kr-hash-key': paymentData?.hashKey,
})

function addStylesheet(href) {
  if (document.head.querySelector(`link[href="${href}"]`)) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = href
  document.head.appendChild(link)
}

/** Inserta un <script> (o reutiliza el que ya cargó) y espera a que termine. */
function loadScript(src, attrs = {}) {
  const existing = document.head.querySelector(`script[src="${src}"]`)
  if (existing?.dataset.loaded === 'true') return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = existing ?? document.createElement('script')
    script.addEventListener('load', () => {
      script.dataset.loaded = 'true'
      resolve()
    }, { once: true })
    script.addEventListener('error', () => {
      script.remove()
      reject(new IzipayError('sdk_error'))
    }, { once: true })
    if (!existing) {
      for (const [k, v] of Object.entries(attrs)) script.setAttribute(k, v)
      script.src = src
      document.head.appendChild(script)
    }
  })
}

let loading = null

/**
 * Carga Krypton V4 una sola vez y en orden: classic-reset.min.css → kr-payment-form.min.js (con kr-public-key)
 * → classic.js. Modo SPA: el SDK no escanea el DOM al cargar (el cajón se abre después); el formulario se monta a mano.
 */
export function loadKrypton(publicKey = IZIPAY_PUBLIC_KEY) {
  if (typeof window === 'undefined') return Promise.reject(new IzipayError('not_configured'))
  if (!publicKey) return Promise.reject(new IzipayError('not_configured'))
  if (loading) return loading
  loading = (async () => {
    addStylesheet(KRYPTON_THEME_CSS)
    await loadScript(KRYPTON_SRC, { 'kr-public-key': publicKey, 'kr-spa-mode': 'true' })
    await loadScript(KRYPTON_THEME_JS)
    if (!window.KR) throw new IzipayError('sdk_error')
    return window.KR
  })().catch((e) => {
    loading = null
    throw e
  })
  return loading
}
