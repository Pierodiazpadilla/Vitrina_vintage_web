// POST { lines: [{ code, variant, qty }], checkout: {...}, couponCode?, currency: 'PEN'|'USD', lang? }
// → { formToken, orderCode, amountCharged, paymentFeePct, currency, cancelToken }
// POST { action: 'cancel', orderCode, cancelToken } → libera la reserva de un pedido aún sin pagar
// (el comprador volvió atrás). cancelToken = HMAC del código: solo quien creó el pedido puede cancelarlo.
//
// Nunca confía en montos del navegador: recalcula precios desde public.products, envío DHL, cupón y tipo de cambio
// (y las cortesías: GRATIS solo desde store_settings.courtesy_min_purchase_pen, una en total, adicionales a extra_price_pen)
// con las mismas reglas del carrito (src/shared/*), suma la comisión de tarjeta (IZIPAY_FEE_PCT), crea la orden 'pending_payment', separa el stock 15 minutos
// (reserve_order_stock) y pide el formToken a Izipay (Basic Auth con la contraseña REST, solo en el servidor).
//
// Provincia / distrito, dirección desglosada y documento los validan y arman sanitizePaymentRequest y deliveryDetails:
// el mismo código del checkout, así que front y función se publican juntos.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders, env, izipayApiUrl, json } from '../_shared/http.ts'
import {
  RESERVATION_MINUTES,
  createPaymentBody,
  deliveryDetails,
  orderAmounts,
  paymentFeeDetails,
  priceLines,
  sanitizePaymentRequest,
} from '../../../src/shared/izipay.js'
import { finalZoneRates } from '../../../src/shared/dhlMargin.js'
import { normalizeValidation } from '../../../src/shared/coupons.js'
import { courtesyDetails, courtesyMinPen, courtesyQuote } from '../../../src/shared/courtesies.js'
import { cancelTokenFor, safeEqual } from '../../../src/shared/izipayHash.js'

const PRODUCT_COLUMNS = 'id, code, title, price, discount_percent, variants, stock, is_preorder, status, weight'
const SETTINGS_COLUMNS = 'usd_exchange_rate, dhl_default_item_weight_kg, courtesy_min_purchase_pen'
const COURTESY_COLUMNS = 'id, title_es, title_en, extra_price_pen, max_free_qty, is_active'

/**
 * Comprador con sesión: el id sale SOLO del JWT verificado por Supabase Auth, nunca del body.
 * Invitado (viaja la anon key), token vencido o Auth caído → null: el pedido sigue sin vincularse.
 */
async function verifiedUserId(admin: ReturnType<typeof createClient>, req: Request, anonKey: string): Promise<string | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!token || token === anonKey) return null
  try {
    const { data, error } = await admin.auth.getUser(token)
    return error ? null : data.user?.id ?? null
  } catch {
    return null
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const shopId = env('IZIPAY_SHOP_ID')
  const restPassword = env('IZIPAY_REST_PASSWORD')
  const supabaseUrl = env('SUPABASE_URL')
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')
  const anonKey = env('SUPABASE_ANON_KEY')
  if (!shopId || !restPassword || !supabaseUrl || !serviceKey) {
    console.error('izipay-create-payment: faltan secretos (IZIPAY_SHOP_ID / IZIPAY_REST_PASSWORD)')
    return json({ error: 'not_configured' }, 503)
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  if ((body as { action?: string })?.action === 'cancel') {
    const { orderCode, cancelToken } = body as { orderCode?: unknown; cancelToken?: unknown }
    const secret = env('IZIPAY_HMAC_KEY') || restPassword
    if (typeof orderCode !== 'string' || typeof cancelToken !== 'string' ||
        !safeEqual(await cancelTokenFor(secret, orderCode), cancelToken)) {
      return json({ error: 'forbidden' }, 403)
    }
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })
    const { data, error } = await admin.rpc('release_order_reservation', {
      p_order_code: orderCode, p_status: 'cancelled', p_raw_status: 'CANCELLED_BY_BUYER',
    })
    if (error) return json({ error: 'server_error' }, 500)
    return json({ ok: true, orderCode, status: data?.status ?? 'cancelled' })
  }

  const parsed = sanitizePaymentRequest(body)
  if (!parsed.ok) return json({ error: 'invalid_checkout', missing: parsed.errors }, 422)
  const { lines, checkout, currency, couponCode, lang, courtesies: courtesyPicks } = parsed.value

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })

  // Pedidos abandonados ya no separan stock.
  await admin.rpc('release_expired_reservations')

  const codes = [...new Set(lines.map((l) => l.code))]
  const courtesyIds = courtesyPicks.map((p) => p.id)
  const [productsRes, ratesRes, zonesRes, dhlRes, settingsRes, courtesiesRes] = await Promise.all([
    admin.from('products').select(PRODUCT_COLUMNS).in('code', codes),
    admin.from('dhl_shipping_rates').select('country_code, country_name_es, country_name_en, zone, is_active').eq('is_active', true),
    admin.from('dhl_zone_rates').select('weight_kg, zone_1_usd, zone_2_usd, zone_3_usd, zone_4_usd'),
    // recargos y margen: solo para calcular; no se guardan en el pedido ni se devuelven
    admin.from('dhl_settings').select('fuel_pct, igv_pct, margin_pct').eq('id', 1).maybeSingle(),
    admin.from('store_settings').select(SETTINGS_COLUMNS).eq('id', 1).maybeSingle(),
    // solo las activas: una desactivada (o un id inventado) se rechaza como no disponible
    courtesyIds.length
      ? admin.from('courtesies').select(COURTESY_COLUMNS).eq('is_active', true).in('id', courtesyIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (productsRes.error || ratesRes.error || zonesRes.error || settingsRes.error || courtesiesRes.error) {
    console.error('izipay-create-payment: lectura', productsRes.error ?? ratesRes.error ?? zonesRes.error ?? settingsRes.error ?? courtesiesRes.error)
    return json({ error: 'server_error' }, 500)
  }

  const zoneRateRows = finalZoneRates(zonesRes.data, dhlRes.data)
  // sin tarifas no se cobra un pedido DHL (saldría sin envío); los demás destinos no dependen de esto
  if (checkout.deliveryId === 'dhl' && !zoneRateRows.length) {
    console.error('izipay-create-payment: dhl_settings', dhlRes.error)
    return json({ error: 'server_error' }, 500)
  }

  const priced = priceLines(lines, productsRes.data)
  if (!priced.ok) return json({ error: 'items_unavailable', items: priced.problems }, 409)

  // Cortesías: el mínimo se mide sobre los productos con precio del servidor (sin envío ni comisión).
  const courtesy = courtesyQuote(courtesyPicks, courtesiesRes.data ?? [], {
    productsPen: priced.subtotalPen,
    minPen: courtesyMinPen(settingsRes.data),
  })
  if (!courtesy.ok) {
    return json({ error: 'courtesy_invalid', problems: courtesy.problems, min_purchase_pen: courtesyMinPen(settingsRes.data) }, 409)
  }

  const userId = await verifiedUserId(admin, req, anonKey)

  // Cupón: el mismo RPC del carrito, con la sesión del comprador (requires_login usa auth.uid()).
  // Un token que no se pudo verificar no se reenvía (PostgREST respondería 401): se valida como invitado.
  let coupon: { code: string; discountPen: number } | null = null
  if (couponCode) {
    const userClient = createClient(supabaseUrl, anonKey || serviceKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: (userId && req.headers.get('Authorization')) || `Bearer ${anonKey}` } },
    })
    const { data, error } = await userClient.rpc('validate_coupon', { p_code: couponCode, p_subtotal_pen: priced.subtotalPen })
    if (error) {
      console.error('izipay-create-payment: cupón', error)
      return json({ error: 'server_error' }, 500)
    }
    const result = normalizeValidation(data)
    if (!result.valid) return json({ error: 'coupon_invalid', reason: result.reason, min_purchase_pen: result.min_purchase_pen ?? null }, 409)
    coupon = { code: result.code, discountPen: result.discount_pen }
  }

  const amounts = orderAmounts({
    lines: priced.lines,
    checkout,
    rateRows: ratesRes.data,
    zoneRateRows,
    settings: settingsRes.data ?? {},
    usdRate: settingsRes.data?.usd_exchange_rate,
    coupon,
    currency,
    courtesyExtraPen: courtesy.extraTotalPen,
  })
  // Más de 25 kg: DHL Emprende no lo cubre; se coordina por WhatsApp como carga pesada.
  if (amounts.shipping?.exceedsMaxWeight) return json({ error: 'dhl_too_heavy', total_weight_kg: amounts.shipping.totalWeightKg }, 422)
  if (!(amounts.amount_cents > 0)) return json({ error: 'zero_total' }, 422)

  const { data: order, error: insertError } = await admin
    .from('orders')
    .insert({
      user_id: userId,
      customer_name: checkout.name,
      customer_email: checkout.email,
      customer_phone: checkout.phone,
      delivery_method: checkout.deliveryId,
      delivery_details: {
        ...deliveryDetails(checkout, amounts.shipping, amounts.weight_kg),
        ...paymentFeeDetails(amounts),
        ...courtesyDetails(courtesy),
      },
      items: priced.snapshot,
      currency: amounts.currency,
      exchange_rate: amounts.exchange_rate,
      subtotal_pen: amounts.subtotal_pen,
      shipping_pen: amounts.shipping_pen,
      discount_pen: amounts.discount_pen,
      total_pen: amounts.total_pen,
      total_charged: amounts.total_charged,
      coupon_code: amounts.coupon_code,
    })
    .select('id, order_code')
    .single()
  if (insertError || !order) {
    console.error('izipay-create-payment: insert', insertError)
    return json({ error: 'server_error' }, 500)
  }

  const { data: reservation, error: reserveError } = await admin.rpc('reserve_order_stock', {
    p_order_id: order.id,
    p_minutes: RESERVATION_MINUTES,
  })
  if (reserveError) {
    console.error('izipay-create-payment: reserva', reserveError)
    await admin.from('orders').update({ status: 'failed' }).eq('id', order.id)
    return json({ error: 'server_error' }, 500)
  }
  if (!reservation?.ok) {
    const items = (reservation?.items ?? []).map((i: { code: string | null; available: number }) => ({
      code: i.code, reason: 'stock', available: i.available,
    }))
    return json({ error: 'items_unavailable', items }, 409)
  }

  const ipnTargetUrl = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/izipay-webhook`
  let formToken: string | null = null
  try {
    const res = await fetch(`${izipayApiUrl()}/api-payment/V4/Charge/CreatePayment`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${shopId}:${restPassword}`)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(createPaymentBody({ amounts, orderCode: order.order_code, checkout, ipnTargetUrl, lang })),
    })
    const payload = await res.json().catch(() => null)
    if (res.ok && payload?.status === 'SUCCESS' && payload.answer?.formToken) {
      formToken = payload.answer.formToken
    } else {
      console.error('izipay-create-payment: Izipay', res.status, payload?.answer?.errorCode, payload?.answer?.errorMessage)
    }
  } catch (err) {
    console.error('izipay-create-payment: fetch', err)
  }

  if (!formToken) {
    await admin.rpc('release_order_reservation', { p_order_code: order.order_code, p_status: 'failed', p_raw_status: 'CREATE_PAYMENT_ERROR' })
    return json({ error: 'gateway_error' }, 502)
  }

  return json({
    formToken,
    orderCode: order.order_code,
    amountCharged: amounts.total_charged,
    paymentFeePct: amounts.payment_fee_pct,
    currency: amounts.currency,
    cancelToken: await cancelTokenFor(env('IZIPAY_HMAC_KEY') || restPassword, order.order_code),
  })
})
