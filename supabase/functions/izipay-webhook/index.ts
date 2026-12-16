// Público (--no-verify-jwt). Recibe:
//   · la notificación IPN de Izipay (application/x-www-form-urlencoded: kr-hash, kr-hash-algorithm, kr-hash-key, kr-answer)
//   · la verificación síncrona del navegador tras KR.onSubmit (JSON con los mismos campos)
// Verifica SIEMPRE la firma HMAC-SHA-256 de kr-answer antes de tocar nada. PAID → confirm_izipay_order_paid
// (idempotente: IPN y navegador pueden llegar en cualquier orden); UNPAID / ABANDONED → libera la reserva.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, env, json } from '../_shared/http.ts'
import { verifyKrAnswer } from '../../../src/shared/izipayHash.js'
import { ORDER_CODE_RE, actionForStatus, parseKrAnswer } from '../../../src/shared/izipay.js'

const FIELDS = ['kr-answer', 'kr-hash', 'kr-hash-algorithm', 'kr-hash-key', 'kr-answer-type']

async function readFields(req: Request): Promise<Record<string, string>> {
  const type = req.headers.get('content-type') ?? ''
  const out: Record<string, string> = {}
  if (type.includes('application/json')) {
    const body = await req.json()
    for (const k of FIELDS) if (typeof body?.[k] === 'string') out[k] = body[k]
  } else {
    const form = await req.formData()
    for (const k of FIELDS) {
      const v = form.get(k)
      if (typeof v === 'string') out[k] = v
    }
  }
  return out
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const hmacKey = env('IZIPAY_HMAC_KEY')
  const restPassword = env('IZIPAY_REST_PASSWORD')
  const supabaseUrl = env('SUPABASE_URL')
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')
  if (!hmacKey || !restPassword || !supabaseUrl || !serviceKey) {
    console.error('izipay-webhook: faltan secretos (IZIPAY_HMAC_KEY / IZIPAY_REST_PASSWORD)')
    return json({ error: 'not_configured' }, 503)
  }

  let fields: Record<string, string>
  try {
    fields = await readFields(req)
  } catch {
    return json({ error: 'bad_request' }, 400)
  }

  const verified = await verifyKrAnswer(fields, { hmacKey, restPassword })
  if (!verified.ok) {
    console.warn('izipay-webhook: firma rechazada', verified.reason)
    return json({ error: 'invalid_signature' }, 401)
  }

  const info = parseKrAnswer(verified.answer)
  if (!ORDER_CODE_RE.test(info.orderCode)) return json({ error: 'unknown_order' }, 404)

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
  const action = actionForStatus(info.orderStatus)

  if (action === 'confirm') {
    const { data, error } = await admin.rpc('confirm_izipay_order_paid', {
      p_order_code: info.orderCode,
      p_amount_cents: info.amountCents,
      p_currency: info.currency,
      p_transaction_id: info.transactionId,
      p_uuid: info.uuid,
      p_raw_status: info.rawStatus,
    })
    if (error) {
      console.error('izipay-webhook: confirmación', info.orderCode, error.message)
      const known = /order_not_found|amount_mismatch/.exec(error.message)?.[0]
      return json({ error: known ?? 'server_error', orderCode: info.orderCode }, known ? 409 : 500)
    }
    if (data?.oversold?.length) console.warn('izipay-webhook: pagado con reserva vencida', info.orderCode, data.oversold)
    return json({ ok: true, orderCode: info.orderCode, status: 'paid' })
  }

  if (action === 'failed' || action === 'cancelled') {
    const { data, error } = await admin.rpc('release_order_reservation', {
      p_order_code: info.orderCode,
      p_status: action,
      p_raw_status: info.rawStatus,
    })
    if (error) {
      console.error('izipay-webhook: liberar', info.orderCode, error.message)
      const notFound = /order_not_found/.test(error.message)
      return json({ error: notFound ? 'order_not_found' : 'server_error' }, notFound ? 404 : 500)
    }
    return json({ ok: true, orderCode: info.orderCode, status: data?.status ?? action })
  }

  // RUNNING / PARTIALLY_PAID: aún no hay resultado final
  return json({ ok: true, orderCode: info.orderCode, status: 'pending_payment' })
})
