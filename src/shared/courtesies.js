// Cortesías (tabla public.courtesies): regalos de la tienda, independientes o ligados a un producto.

/** Cortesías visibles en la tienda, en su orden. */
export function activeCourtesies(list = []) {
  return (Array.isArray(list) ? list : [])
    .filter((c) => c && c.is_active && String(c.title_es ?? '').trim())
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))
}

/** Título o condiciones en el idioma activo; sin traducción, el español. field: 'title' | 'conditions' */
export function courtesyText(courtesy, field, lang) {
  const en = lang === 'en' ? String(courtesy?.[`${field}_en`] ?? '').trim() : ''
  return en || String(courtesy?.[`${field}_es`] ?? '').trim()
}

// ───────────── Enlace directo: /politicas?cortesia=ct0001#cortesias ─────────────

export const COURTESY_PARAM = 'cortesia'

/** Lo que identifica a la cortesía en su enlace: su código único (o el id, que también lo es, si aún no tiene código). */
export const courtesyRef = (c) => String(c?.code || c?.id || '').toLowerCase()

export const courtesyPath = (c) => `/politicas?${COURTESY_PARAM}=${encodeURIComponent(courtesyRef(c))}#cortesias`

/** La cortesía exacta de un enlace (código o id, sin distinguir mayúsculas) o null. Nunca busca por título. */
export function findCourtesy(list, ref) {
  const key = String(ref ?? '').trim().toLowerCase()
  if (!key) return null
  return (list ?? []).find((c) => [c.code, c.id].some((v) => v && String(v).toLowerCase() === key)) ?? null
}

/** Lo que edita el formulario de producto sobre su cortesía (fila ligada o ninguna). */
export const courtesyForm = (row) => ({
  enabled: !!row?.is_active,
  conditions_es: row?.conditions_es ?? '',
  conditions_en: row?.conditions_en ?? '',
})

/** Foto subida a mano en Cortesías (carpeta catalog/courtesies/): no la pisa la del producto. */
export const isOwnCourtesyImage = (url) => String(url ?? '').includes('/courtesies/')

const trim = (v) => String(v ?? '').trim()

/**
 * Cambios que deja un producto en su cortesía al guardar (null = nada que hacer).
 * Encendida: crea o reactiva; título y foto siguen al producto salvo que se hayan personalizado en Cortesías.
 * Apagada: solo is_active = false, sin borrar nada.
 * @param {object} product   producto ya guardado
 * @param {object} form      courtesyForm editado
 * @param {object|null} row  cortesía ligada que hay en la base
 * @param {object} [before]  producto antes de guardar (para saber si el título era el suyo)
 */
export function courtesyPatch(product, form, row, before = {}) {
  if (!form.enabled) return row?.is_active ? { is_active: false } : null
  const follows = (es, productTitle) => !trim(es) || [productTitle, product.title].some((x) => trim(x) === trim(es))
  const patch = { is_active: true, conditions_es: trim(form.conditions_es), conditions_en: trim(form.conditions_en) || null }
  if (!row || follows(row.title_es, before?.title)) {
    patch.title_es = trim(product.title)
    patch.title_en = !row || follows(row.title_en, before?.title_en) ? trim(product.title_en) || null : row.title_en
  }
  if (!isOwnCourtesyImage(row?.image_url)) patch.image_url = product.images?.[0]?.full ?? product.image_url ?? null
  return patch
}

/** Limpia y valida el formulario de la pestaña Cortesías (parcial: solo las claves presentes). Lanza Error. */
export function toCourtesyPatch(form) {
  const patch = {}
  if ('title_es' in form) {
    patch.title_es = trim(form.title_es)
    if (!patch.title_es) throw new Error('Escribe el título de la cortesía.')
  }
  if ('conditions_es' in form) patch.conditions_es = trim(form.conditions_es)
  for (const k of ['title_en', 'conditions_en']) if (k in form) patch[k] = trim(form[k]) || null
  if ('is_active' in form) patch.is_active = !!form.is_active
  if ('sort_order' in form) patch.sort_order = Math.max(0, Math.floor(Number(form.sort_order) || 0))
  if ('extra_price_pen' in form) {
    // vacío = "Adicional por confirmar"
    const raw = String(form.extra_price_pen ?? '').trim().replace(',', '.')
    if (!raw) patch.extra_price_pen = null
    else {
      const n = Number(raw)
      if (!Number.isFinite(n) || n < 0 || n > 99999) throw new Error('El precio por unidad adicional debe ser un monto válido (o déjalo vacío).')
      patch.extra_price_pen = Math.round(n * 100) / 100
    }
  }
  if ('max_free_qty' in form) {
    const n = Number(String(form.max_free_qty ?? '').trim() || 1)
    if (!Number.isInteger(n) || n < 1 || n > COURTESY_MAX_QTY) throw new Error(`"Máximo gratis" debe ser un número entero entre 1 y ${COURTESY_MAX_QTY}.`)
    patch.max_free_qty = n
  }
  return patch
}

// ───────────── Regla oficial: GRATIS por compra mínima (lo usan carrito, WhatsApp e izipay-create-payment) ─────────────

/** Umbral por defecto en soles (store_settings.courtesy_min_purchase_pen). */
export const COURTESY_MIN_DEFAULT = 40
/** Cortesías gratis por pedido: una sola en total (1 póster gigante o el pack de 4 armables A4). */
export const COURTESY_FREE_PER_ORDER = 1
export const COURTESY_MAX_QTY = 20
export const COURTESY_MAX_LINES = 20

const cents = (n) => Math.round((Number(n) || 0) * 100)
const pen = (c) => Math.round(c) / 100

/** Compra mínima en soles; un valor inválido cae al default (nunca deja la cortesía gratis sin umbral por error). */
export function courtesyMinPen(settings) {
  const v = settings?.courtesy_min_purchase_pen
  const n = Number(v)
  return v == null || v === '' || !Number.isFinite(n) || n < 0 ? COURTESY_MIN_DEFAULT : Math.round(n * 100) / 100
}

/** Precio por unidad adicional en soles, o null = "Adicional por confirmar". 0 cuenta como sin precio. */
export function courtesyExtraPrice(c) {
  const v = c?.extra_price_pen
  const n = Number(v)
  return v == null || v === '' || !Number.isFinite(n) || n <= 0 ? null : Math.round(n * 100) / 100
}

/** Unidades del modelo que cubre la cortesía gratis (póster 1, armables A4 4). */
export function courtesyMaxFree(c) {
  const n = Math.floor(Number(c?.max_free_qty))
  return Number.isFinite(n) && n >= 1 ? n : 1
}

/** Lo que falta (en soles) para llegar al mínimo; 0 si ya llegó. */
export const courtesyMissingPen = (productsPen, minPen) => Math.max(0, pen(cents(minPen) - cents(productsPen)))

/** Elecciones del navegador → [{ id, qty }] limpias, sin repetidos (los repetidos se suman). */
export function sanitizeCourtesyPicks(raw) {
  const merged = new Map()
  for (const p of (Array.isArray(raw) ? raw : []).slice(0, COURTESY_MAX_LINES)) {
    const id = typeof p?.id === 'string' ? p.id.trim().slice(0, 64) : ''
    const qty = Number(p?.qty)
    if (!id || !Number.isInteger(qty) || qty < 1) continue
    merged.set(id, Math.min((merged.get(id) ?? 0) + qty, COURTESY_MAX_QTY))
  }
  return [...merged].map(([id, qty]) => ({ id, qty }))
}

/**
 * Cuánto es GRATIS y cuánto adicional pagado. Nunca confía en precios ni flags del navegador: solo en ids y cantidades
 * y en las filas de public.courtesies (activas) y el mínimo de store_settings.
 * - Por debajo del mínimo (monto de productos en soles, sin envío ni comisión), ninguna cortesía (problema 'min').
 * - Una sola cortesía gratis en total: cada unidad de un modelo consume 1/max_free_qty de ella. Primero se cubren los
 *   modelos que la llenan con menos unidades (el póster antes que los armables) y, a igualdad, en el orden elegido.
 * - Lo que no entra en la gratis se cobra a extra_price_pen c/u; sin precio → problema 'unpriced' (no se vende).
 * @param {Array<{id, qty}>} picks
 * @param {object[]} courtesies  filas activas (id, title_es, title_en, extra_price_pen, max_free_qty)
 * @param {{ productsPen: number, minPen: number }} opts
 * @returns {{ ok: boolean, eligible: boolean, missingPen: number, lines: Array<{ id, title_es, title_en, qty, freeQty,
 *   paidQty, unitExtraPen: number|null, extraPen: number }>, freeUnits: number, extraTotalPen: number,
 *   problems: Array<{ id?: string, reason: 'min'|'unavailable'|'unpriced' }> }}
 */
export function courtesyQuote(picks, courtesies, { productsPen = 0, minPen = COURTESY_MIN_DEFAULT } = {}) {
  const clean = sanitizeCourtesyPicks(picks)
  const missingPen = courtesyMissingPen(productsPen, minPen)
  const eligible = missingPen === 0
  const empty = { eligible, missingPen, lines: [], freeUnits: 0, extraTotalPen: 0 }
  if (!clean.length) return { ok: true, ...empty, problems: [] }
  if (!eligible) return { ok: false, ...empty, problems: [{ reason: 'min' }] }
  const byId = new Map((courtesies ?? []).filter((c) => c?.is_active !== false).map((c) => [c.id, c]))
  const problems = clean.filter((p) => !byId.has(p.id)).map((p) => ({ id: p.id, reason: 'unavailable' }))
  if (problems.length) return { ok: false, ...empty, problems }

  // La cortesía gratis, en fracciones enteras: denominador común = mcm de los max_free_qty elegidos.
  const gcd = (a, b) => (b ? gcd(b, a % b) : a)
  const den = clean.reduce((d, p) => (d * courtesyMaxFree(byId.get(p.id))) / gcd(d, courtesyMaxFree(byId.get(p.id))), 1)
  let left = den * COURTESY_FREE_PER_ORDER
  const order = clean.map((p, i) => ({ ...p, i, max: courtesyMaxFree(byId.get(p.id)) }))
    .sort((a, b) => a.max - b.max || a.i - b.i)
  const free = new Map()
  for (const p of order) {
    const share = den / p.max // lo que consume cada unidad
    const n = Math.min(p.qty, Math.floor(left / share))
    free.set(p.id, n)
    left -= n * share
  }

  let extraCents = 0
  let freeUnits = 0
  const lines = clean.map((p) => {
    const c = byId.get(p.id)
    const freeQty = free.get(p.id) ?? 0
    const paidQty = p.qty - freeQty
    const unitExtraPen = courtesyExtraPrice(c)
    if (paidQty > 0 && unitExtraPen == null) problems.push({ id: p.id, reason: 'unpriced' })
    const extra = paidQty > 0 && unitExtraPen != null ? cents(unitExtraPen) * paidQty : 0
    extraCents += extra
    freeUnits += freeQty
    return {
      id: c.id, title_es: c.title_es ?? '', title_en: c.title_en ?? null,
      qty: p.qty, freeQty, paidQty, unitExtraPen, extraPen: pen(extra),
    }
  })
  return { ok: problems.length === 0, eligible, missingPen, lines, freeUnits, extraTotalPen: pen(extraCents), problems }
}

/** ¿Se puede sumar otra unidad de este modelo? (false si pasaría a adicional sin precio). */
export function canAddCourtesy(picks, courtesies, id, opts) {
  const list = sanitizeCourtesyPicks(picks)
  const next = list.some((p) => p.id === id) ? list.map((p) => (p.id === id ? { ...p, qty: p.qty + 1 } : p)) : [...list, { id, qty: 1 }]
  if ((next.find((p) => p.id === id)?.qty ?? 0) > COURTESY_MAX_QTY) return false
  return courtesyQuote(next, courtesies, opts).ok
}

/** Cortesías validadas para orders.delivery_details (snake_case). Vacío si no eligió ninguna. */
export function courtesyDetails(quote) {
  if (!quote?.lines?.length) return {}
  return {
    courtesies: quote.lines.map((l) => ({
      id: l.id, title: l.title_es, qty: l.qty, free_qty: l.freeQty, paid_qty: l.paidQty,
      unit_extra_pen: l.unitExtraPen, extra_pen: l.extraPen,
    })),
    courtesies_extra_pen: quote.extraTotalPen,
  }
}

/** Compra mínima escrita en /admin → { ok, value } en soles (0 = siempre aplica). */
export function parseCourtesyMin(input) {
  const raw = String(input ?? '').trim().replace(',', '.')
  const n = Number(raw)
  if (!raw || !Number.isFinite(n) || n < 0 || n > 99999) return { ok: false, error: 'Escribe un monto válido en soles (por ejemplo 40.00).' }
  return { ok: true, value: Math.round(n * 100) / 100 }
}
