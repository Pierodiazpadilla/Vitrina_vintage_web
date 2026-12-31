// Comprueba que la anon key NO puede escribir ni leer borradores.
// Uso: node scripts/verify-rls.mjs   (lee VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY de .env.local o .env)
import dotenv from 'dotenv'

dotenv.config({ path: '.env.local', quiet: true })
dotenv.config({ quiet: true })
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const anonKey = process.env.VITE_SUPABASE_ANON_KEY
if (!url || !anonKey) {
  console.error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en .env')
  process.exit(1)
}

const supabase = createClient(url, anonKey, { auth: { persistSession: false } })
const failures = []

const insert = await supabase
  .from('products')
  .insert({ title: 'rls', category: 'variado' })
if (insert.error?.code !== '42501') failures.push(`anon pudo insertar en products (o no lo frenó la RLS): ${insert.error?.message ?? 'sin error'}`)

const productCode = await supabase.rpc('generate_product_code')
if (productCode.error?.code !== '42501') failures.push('anon pudo generar códigos de producto (generate_product_code)')
const nextCode = await supabase.rpc('next_product_code')
if (!nextCode.error) failures.push('anon pudo ejecutar next_product_code')

const videoRead = await supabase.from('products').select('code, video_url').limit(1)
if (videoRead.error) failures.push(`la tienda no puede leer products.video_url: ${videoRead.error.message}`)

const drafts = await supabase.from('products').select('code').eq('status', 'draft')
if (drafts.error) failures.push(`select de drafts devolvió error inesperado: ${drafts.error.message}`)
else if (drafts.data.length > 0) failures.push(`anon ve ${drafts.data.length} borradores`)

const banner = await supabase.from('banners').insert({ title: 'rls', image_url: 'https://x.test/rls.webp' })
if (!banner.error) failures.push('anon pudo insertar en banners')

const hiddenBanners = await supabase.from('banners').select('id').eq('is_active', false)
if (hiddenBanners.error) failures.push(`select de banners devolvió error inesperado: ${hiddenBanners.error.message}`)
else if (hiddenBanners.data.length > 0) failures.push(`anon ve ${hiddenBanners.data.length} banners inactivos`)

// Anuncio emergente: el público solo lee el que está activo y vigente; no crea, edita, borra ni ve los demás
async function checkPopups(client, who) {
  const read = await client.from('site_popups').select('id, is_active, starts_at, ends_at')
  if (read.error) failures.push(`${who} no puede leer site_popups: ${read.error.message}`)
  else if (read.data.length > 1) failures.push(`${who} ve ${read.data.length} anuncios: solo puede haber uno activo`)
  else if (read.data.some((p) => !p.is_active || new Date(p.starts_at ?? 0) > Date.now() + 6e4 || (p.ends_at && new Date(p.ends_at) < Date.now() - 6e4))) failures.push(`${who} ve un anuncio inactivo o fuera de fecha`)
  const insert = await client.from('site_popups').insert({ image_url: 'https://x.test/rls.webp' })
  if (insert.error?.code !== '42501') failures.push(`${who} pudo insertar en site_popups (o no lo frenó la RLS): ${insert.error?.message ?? 'sin error'}`)
  const nobody = '00000000-0000-0000-0000-000000000000'
  // sobre el anuncio visible, con su mismo valor: si la RLS fallara, no cambia nada
  const update = await client.from('site_popups').update({ is_active: true }).eq('id', read.data?.[0]?.id ?? nobody).select('id')
  if (who === 'anon' ? !update.error : update.data?.length) failures.push(`${who} pudo editar site_popups`)
  const del = await client.from('site_popups').delete().eq('id', nobody).select('id')
  if (who === 'anon' ? !del.error : del.data?.length) failures.push(`${who} pudo borrar en site_popups`)
}
await checkPopups(supabase, 'anon')

const settings = await supabase.from('store_settings').select('usd_exchange_rate').eq('id', 1).maybeSingle()
if (settings.error) failures.push(`select de store_settings devolvió error: ${settings.error.message}`)
else if (!(Number(settings.data?.usd_exchange_rate) > 0)) failures.push('store_settings no tiene un tipo de cambio público válido')

const settingsUpdate = await supabase.from('store_settings').update({ usd_exchange_rate: 1 }).eq('id', 1).select('id')
if (!settingsUpdate.error && settingsUpdate.data?.length) failures.push('anon pudo cambiar el tipo de cambio')

const settingsInsert = await supabase.from('store_settings').insert({ id: 1, usd_exchange_rate: 1 })
if (!settingsInsert.error) failures.push('anon pudo insertar en store_settings')

const settingsDelete = await supabase.from('store_settings').delete().eq('id', 1).select('id')
if (!settingsDelete.error && settingsDelete.data?.length) failures.push('anon pudo borrar store_settings')

const adminList = await supabase.from('admin_users').select('user_id')
if (!adminList.error && adminList.data.length > 0) failures.push('anon puede leer admin_users')

const upload = await supabase.storage
  .from('catalog')
  .upload('rls-test.txt', new Blob(['rls']), { upsert: true })
if (!upload.error) failures.push('anon pudo subir archivos al bucket catalog')

// Las fotos se ven por su URL pública, pero solo el admin puede listar el bucket (catalog_admin_select).
const photo = await supabase.from('products').select('images').eq('status', 'published').neq('images', '[]').limit(1).maybeSingle()
const photoUrl = photo.data?.images?.[0]?.full
const PUBLIC_PREFIX = '/storage/v1/object/public/catalog/'
// carpeta de una foto que existe: si el listado sale vacío es por la RLS, no porque no haya archivos
const photoFolder = photoUrl?.includes(PUBLIC_PREFIX)
  ? decodeURIComponent(new URL(photoUrl).pathname.split(PUBLIC_PREFIX)[1]).split('/').slice(0, -1).join('/')
  : null
if (!photoFolder) failures.push(`no se encontró una foto publicada para probar el bucket catalog${photo.error ? `: ${photo.error.message}` : ''}`)
else {
  const res = await fetch(photoUrl)
  await res.arrayBuffer()
  if (res.status !== 200) failures.push(`la URL pública de una foto devolvió HTTP ${res.status}`)
}
async function checkCatalogListing(client, who) {
  for (const folder of ['', 'products', photoFolder].filter((f) => f !== null)) {
    const list = await client.storage.from('catalog').list(folder, { limit: 1 })
    if (!list.error && list.data?.length) failures.push(`${who} puede listar el bucket catalog (/${folder})`)
  }
}
await checkCatalogListing(supabase, 'anon')

const anonIsAdmin = await supabase.rpc('is_admin')
if (!anonIsAdmin.error) failures.push('anon pudo ejecutar is_admin()')

// ─────────────── Fase 4: customer_profiles, coupons y validate_coupon ───────────────
const blocked = (res) => Boolean(res.error) || (Array.isArray(res.data) && res.data.length === 0)

const profilesRead = await supabase.from('customer_profiles').select('user_id, email').limit(1)
if (!blocked(profilesRead)) failures.push('anon puede leer customer_profiles (lista de correos expuesta)')

const profileInsert = await supabase.from('customer_profiles')
  .insert({ user_id: '00000000-0000-0000-0000-000000000000', email: 'rls@example.com', full_name: 'rls' })
if (!profileInsert.error) failures.push('anon pudo insertar en customer_profiles')

const aliasUpdate = await supabase.from('customer_profiles').update({ alias: 'x' })
  .eq('user_id', '00000000-0000-0000-0000-000000000000').select('alias')
if (!aliasUpdate.error) failures.push('anon tiene permiso para cambiar alias en customer_profiles')

const couponsRead = await supabase.from('coupons').select('code').limit(1)
if (!blocked(couponsRead)) failures.push('anon puede leer coupons (códigos privados expuestos)')

const couponInsert = await supabase.from('coupons')
  .insert({ code: 'RLSTEST', description_es: 'rls', discount_type: 'percentage', discount_value: 99 })
if (!couponInsert.error) failures.push('anon pudo crear un cupón')

const fakeCode = `RLS-${Date.now()}`
const validation = await supabase.rpc('validate_coupon', { p_code: fakeCode, p_subtotal_pen: 100 })
if (validation.error) failures.push(`validate_coupon devolvió error para anon: ${validation.error.message}`)
else if (validation.data?.valid !== false || validation.data?.reason !== 'not_found') {
  failures.push(`validate_coupon aceptó un código inexistente: ${JSON.stringify(validation.data)}`)
}

// ─────────────── dhl_shipping_rates ───────────────
const dhlActive = await supabase.from('dhl_shipping_rates').select('country_code, zone').limit(1)
if (dhlActive.error) failures.push(`select de dhl_shipping_rates devolvió error: ${dhlActive.error.message}`)
else if (!dhlActive.data.length) failures.push('anon no ve ningún destino DHL activo')

const dhlHidden = await supabase.from('dhl_shipping_rates').select('id').eq('is_active', false)
if (dhlHidden.error) failures.push(`select de destinos DHL inactivos devolvió error: ${dhlHidden.error.message}`)
else if (dhlHidden.data.length) failures.push(`anon ve ${dhlHidden.data.length} destinos DHL inactivos`)

const dhlRow = { country_code: 'RLS-TEST', country_name_es: 'rls', country_name_en: 'rls', zone: 1 }
/** Intenta escribir sin permiso, sin arriesgar las tarifas reales. */
async function checkDhlWrites(client, who) {
  const insert = await client.from('dhl_shipping_rates').insert(dhlRow)
  if (!insert.error) failures.push(`${who} pudo insertar en dhl_shipping_rates`)
  const sample = await client.from('dhl_shipping_rates').select('country_code, zone').limit(1).maybeSingle()
  if (!sample.data) return
  // misma zona: si la RLS fallara, el destino real no cambia
  const update = await client.from('dhl_shipping_rates').update({ zone: sample.data.zone }).eq('country_code', sample.data.country_code).select('id')
  if (!update.error && update.data?.length) failures.push(`${who} pudo editar dhl_shipping_rates`)
  const del = await client.from('dhl_shipping_rates').delete().eq('country_code', 'RLS-TEST').select('id')
  if (who === 'anon' ? !del.error : del.data?.length) failures.push(`${who} pudo borrar en dhl_shipping_rates`)

  // La tienda solo recibe tarifas finales por RPC; la tabla base, los recargos y el margen son del administrador
  const finals = await client.rpc('get_dhl_zone_rates')
  if (finals.error) failures.push(`${who}: get_dhl_zone_rates devolvió error: ${finals.error.message}`)
  else if (finals.data.length !== 50) failures.push(`${who} recibe ${finals.data.length} tramos de get_dhl_zone_rates (se esperaban 50)`)
  const hidden = (r) => (r.error ? ['42501', '42703', 'PGRST205'].includes(r.error.code) : !r.data?.length)
  if (!hidden(await client.from('dhl_zone_rates').select('weight_kg').limit(1))) failures.push(`${who} ve las tarifas base (dhl_zone_rates)`)
  if (!hidden(await client.from('dhl_settings').select('margin_pct').limit(1))) failures.push(`${who} ve los recargos y el margen (dhl_settings)`)
  if (!hidden(await client.from('store_settings').select('dhl_fuel_surcharge_pct, dhl_igv_pct').limit(1))) failures.push(`${who} ve los recargos de DHL en store_settings`)
  const mUpdate = await client.from('dhl_settings').update({ id: 1 }).eq('id', 1).select('id')
  if (!mUpdate.error && mUpdate.data?.length) failures.push(`${who} pudo editar dhl_settings`)
  const zInsert = await client.from('dhl_zone_rates').insert({ weight_kg: 25.5, zone_1_usd: 1, zone_2_usd: 1, zone_3_usd: 1, zone_4_usd: 1 })
  if (!zInsert.error) failures.push(`${who} pudo insertar en dhl_zone_rates`)
  // sin lectura no hay filas que editar; `updated_at` no toca la tarifa si la RLS fallara
  const zUpdate = await client.from('dhl_zone_rates').update({ updated_at: new Date().toISOString() }).eq('weight_kg', 0.5).select('weight_kg')
  if (!zUpdate.error && zUpdate.data?.length) failures.push(`${who} pudo editar dhl_zone_rates`)
  const zDelete = await client.from('dhl_zone_rates').delete().eq('weight_kg', 25.5).select('weight_kg')
  if (who === 'anon' ? !zDelete.error : zDelete.data?.length) failures.push(`${who} pudo borrar en dhl_zone_rates`)
}
await checkDhlWrites(supabase, 'anon')

// ─────────────── Fase 1: taxonomía (categories, subcategories, catalog_filters) y apariencia ───────────────
const TAXONOMY_TABLES = ['categories', 'subcategories', 'catalog_filters', 'filter_groups', 'product_conditions']
const taxonomyRows = {
  categories: { name_es: 'rls', slug: 'rls-test' },
  subcategories: { category_id: '00000000-0000-0000-0000-000000000000', name_es: 'rls', slug: 'rls-test' },
  // un grupo que existe: con uno inventado fallaría la clave foránea y taparía un hueco en la RLS
  catalog_filters: { name_es: 'rls', slug: 'rls-test', filter_group: 'estado' },
  filter_groups: { name_es: 'rls', slug: 'rls-test' },
  product_conditions: { name_es: 'rls', slug: 'rls-test' },
}
/** Lectura pública solo de activos; insertar, editar y borrar exclusivo de is_admin(). */
async function checkTaxonomy(client, who) {
  for (const table of TAXONOMY_TABLES) {
    if (!['filter_groups', 'product_conditions'].includes(table)) { // sin is_active: se leen todos (nombres de la ficha)
      const hidden = await client.from(table).select('id').eq('is_active', false)
      if (!blocked(hidden)) failures.push(`${who} ve ${hidden.data.length} registros inactivos de ${table}`)
    }
    const insert = await client.from(table).insert(taxonomyRows[table])
    if (insert.error?.code !== '42501') failures.push(`${who} pudo insertar en ${table} (o no lo frenó la RLS): ${insert.error?.message ?? 'sin error'}`)
    const sample = await client.from(table).select('id, sort_order').limit(1).maybeSingle()
    if (sample.data) {
      // mismo valor: si la RLS fallara, el registro real no cambia
      const update = await client.from(table).update({ sort_order: sample.data.sort_order }).eq('id', sample.data.id).select('id')
      if (!update.error && update.data?.length) failures.push(`${who} pudo editar ${table}`)
    }
    const del = await client.from(table).delete().eq('slug', 'rls-test').select('id')
    if (!del.error && del.data?.length) failures.push(`${who} pudo borrar en ${table}`)
  }
}

const publicCategories = await supabase.from('categories').select('slug').eq('is_active', true)
if (publicCategories.error) failures.push(`select de categories devolvió error: ${publicCategories.error.message}`)
else if (!publicCategories.data.length) failures.push('anon no ve ninguna categoría activa')
else if (publicCategories.data.some((c) => c.slug === 'anime')) failures.push('la categoría "anime" sigue existiendo')
await checkTaxonomy(supabase, 'anon')

// Panel de filtros: la tienda lee grupos y opciones; ningún subfiltro cuelga de otro ni de un grupo distinto
const panelGroups = await supabase.from('filter_groups').select('slug, in_panel')
const panelFilters = await supabase.from('catalog_filters').select('id, filter_group, parent_id, range_min, range_max, in_panel')
if (panelGroups.error || panelFilters.error) failures.push(`la tienda no puede leer el panel de filtros: ${(panelGroups.error ?? panelFilters.error).message}`)
else {
  for (const slug of ['categoria', 'licencia', 'epoca', 'anio', 'estado', 'compra', 'precio']) {
    if (!panelGroups.data.some((g) => g.slug === slug)) failures.push(`falta el grupo de filtros "${slug}"`)
  }
  const byId = new Map(panelFilters.data.map((f) => [f.id, f]))
  if (panelFilters.data.some((f) => f.parent_id && (byId.get(f.parent_id)?.parent_id || byId.get(f.parent_id)?.filter_group !== f.filter_group))) {
    failures.push('hay subfiltros fuera de los 3 niveles o en otro grupo')
  }
}
// Estado y Procedencia: la tienda lee las opciones y el país; nadie más que el administrador los cambia
const conditions = await supabase.from('product_conditions').select('slug, name_es, name_en')
if (conditions.error) failures.push(`la tienda no puede leer product_conditions: ${conditions.error.message}`)
const origins = await supabase.from('products').select('code, origin_country').limit(1)
if (origins.error) failures.push(`la tienda no puede leer products.origin_country: ${origins.error.message}`)
const conditionSlug = await supabase.rpc('condition_slug', { p_value: 'x' })
if (!conditionSlug.error) failures.push('anon pudo ejecutar condition_slug')
const usageRpc = await supabase.rpc('catalog_filter_usage', { p_filter: null })
if (!usageRpc.error) failures.push('anon pudo ejecutar catalog_filter_usage')

const appearance = await supabase.from('store_settings').select('mascot_variant, background_image_url').eq('id', 1).maybeSingle()
if (appearance.error) failures.push(`select de la apariencia devolvió error: ${appearance.error.message}`)
else if (!['christmas', 'normal'].includes(appearance.data?.mascot_variant)) failures.push('store_settings.mascot_variant no es válido')

// Campaña ("Ofertas"): el público lee los ajustes, pero ni los cambia ni agrega productos
const promo = await supabase.from('store_settings').select('promo_section_enabled, promo_section_title_es, promo_section_title_en, promo_include_discounted').eq('id', 1).maybeSingle()
if (promo.error) failures.push(`select de la campaña devolvió error: ${promo.error.message}`)
else if (!promo.data?.promo_section_title_es || !promo.data?.promo_section_title_en) failures.push('la campaña no tiene nombre en los dos idiomas')
const promoUpdate = await supabase.from('store_settings').update({ promo_section_title_es: 'RLS' }).eq('id', 1).select('id')
if (!promoUpdate.error && promoUpdate.data?.length) failures.push('anon pudo cambiar la campaña')
const promoRead = await supabase.from('products').select('is_in_promo, status')
if (promoRead.error) failures.push(`select de is_in_promo devolvió error: ${promoRead.error.message}`)
else if (promoRead.data.some((p) => !['published', 'sold'].includes(p.status))) failures.push('anon ve productos sin publicar')
// un código que no existe: si la RLS fallara, no se tocaría ningún producto real
const promoProduct = await supabase.from('products').update({ is_in_promo: true }).eq('code', 'RLS-NO-EXISTE').select('id')
if (!promoProduct.error && promoProduct.data?.length) failures.push('anon pudo agregar un producto a la campaña')

const mascotUpdate = await supabase.from('store_settings').update({ mascot_variant: 'normal' }).eq('id', 1).select('id')
if (!mascotUpdate.error && mascotUpdate.data?.length) failures.push('anon pudo cambiar la mascota')
const bgUpdate = await supabase.from('store_settings').update({ background_image_url: 'https://x.test/rls.webp' }).eq('id', 1).select('id')
if (!bgUpdate.error && bgUpdate.data?.length) failures.push('anon pudo cambiar la imagen de fondo')

const bgUpload = await supabase.storage.from('catalog').upload('backgrounds/rls-test.webp', new Blob(['rls']), { upsert: true })
if (!bgUpload.error) failures.push('anon pudo subir una imagen de fondo')

// ─────────────── Fase 4: consentimientos (Ley N° 29733) ───────────────
const TERMS_VERSION = '2026-12-v1' // = src/shared/legal.js
const serverVersion = await supabase.rpc('current_terms_version')
if (serverVersion.error) failures.push(`current_terms_version() devolvió error: ${serverVersion.error.message}`)
else if (serverVersion.data !== TERMS_VERSION) failures.push(`la versión de términos del servidor (${serverVersion.data}) no coincide con la web (${TERMS_VERSION})`)

const anonAccept = await supabase.rpc('accept_customer_terms', { p_accepts_marketing: true, p_full_name: 'rls', p_phone: null })
if (!anonAccept.error) failures.push('anon pudo ejecutar accept_customer_terms')

const anonConsentWrite = await supabase.from('customer_profiles')
  .insert({ user_id: '00000000-0000-0000-0000-000000000000', email: 'rls@example.com', full_name: 'rls', accepted_terms_at: '2020-01-01T00:00:00Z', terms_version: TERMS_VERSION })
if (!anonConsentWrite.error) failures.push('anon pudo insertar un perfil con fecha de aceptación')

// ─────────────── Fase 3: favoritos (wishlist_items) ───────────────
const wishRead = await supabase.from('wishlist_items').select('id').limit(1)
if (!blocked(wishRead)) failures.push('anon puede leer wishlist_items (favoritos de los clientes expuestos)')
const anyProduct = await supabase.from('products').select('id').in('status', ['published', 'sold']).limit(1).maybeSingle()
const wishInsert = await supabase.from('wishlist_items')
  .insert({ user_id: '00000000-0000-0000-0000-000000000000', product_id: anyProduct.data?.id ?? '00000000-0000-0000-0000-000000000000' })
if (!wishInsert.error) failures.push('anon pudo insertar en wishlist_items')
const wishDelete = await supabase.from('wishlist_items').delete().neq('id', '00000000-0000-0000-0000-000000000000').select('id')
if (!wishDelete.error && wishDelete.data?.length) failures.push('anon pudo borrar favoritos')

// ─────────────── Libreta de direcciones (customer_addresses) ───────────────
const addressRead = await supabase.from('customer_addresses').select('id').limit(1)
if (!blocked(addressRead)) failures.push('anon puede leer customer_addresses (direcciones de los clientes expuestas)')
const addressInsert = await supabase.from('customer_addresses')
  .insert({ user_id: '00000000-0000-0000-0000-000000000000', label: 'rls', destination: 'lima' })
if (!addressInsert.error) failures.push('anon pudo insertar en customer_addresses')
const addressUpdate = await supabase.from('customer_addresses').update({ label: 'rls' }).neq('id', '00000000-0000-0000-0000-000000000000').select('id')
if (!addressUpdate.error) failures.push('anon tiene permiso de UPDATE en customer_addresses')
const addressDelete = await supabase.from('customer_addresses').delete().neq('id', '00000000-0000-0000-0000-000000000000').select('id')
if (!addressDelete.error) failures.push('anon tiene permiso de DELETE en customer_addresses')

// ─────────────── Pagos Izipay: pedidos (orders) y RPC de stock ───────────────
const ordersRead = await supabase.from('orders').select('id, customer_email').limit(1)
if (!blocked(ordersRead)) failures.push('anon puede leer orders (datos de compradores expuestos)')
const orderInsert = await supabase.from('orders').insert({
  customer_name: 'rls', customer_email: 'rls@example.com', customer_phone: '999999999', delivery_method: 'punto-lima',
  items: [{ product_id: anyProduct.data?.id ?? null, code: 'RLS', qty: 1 }], currency: 'PEN', exchange_rate: 3.75,
  subtotal_pen: 1, shipping_pen: 0, discount_pen: 0, total_pen: 1, total_charged: 1,
})
if (!orderInsert.error) failures.push('anon pudo crear un pedido (solo las Edge Functions con service role)')
const orderUpdate = await supabase.from('orders').update({ status: 'paid' }).neq('id', '00000000-0000-0000-0000-000000000000').select('id')
if (!orderUpdate.error && orderUpdate.data?.length) failures.push('anon pudo marcar pedidos como pagados')
const orderDelete = await supabase.from('orders').delete().neq('id', '00000000-0000-0000-0000-000000000000').select('id')
if (!orderDelete.error && orderDelete.data?.length) failures.push('anon pudo borrar pedidos')
for (const [fn, args] of [
  ['confirm_izipay_order_paid', { p_order_code: 'VV-0000-0000', p_amount_cents: 1, p_currency: 'PEN', p_transaction_id: 'x', p_uuid: 'x', p_raw_status: 'x' }],
  ['reserve_order_stock', { p_order_id: '00000000-0000-0000-0000-000000000000', p_minutes: 15 }],
  ['release_order_reservation', { p_order_code: 'VV-0000-0000', p_status: 'cancelled', p_raw_status: 'x' }],
  ['release_expired_reservations', {}],
]) {
  const r = await supabase.rpc(fn, args)
  if (!r.error) failures.push(`anon pudo ejecutar ${fn} (debe ser solo service_role)`)
}

// ─────────────── courtesies: lectura pública solo de activas, escritura solo is_admin() ───────────────
async function checkCourtesies(client, who) {
  const read = await client.from('courtesies').select('id, is_active, sort_order, extra_price_pen, max_free_qty')
  if (read.error) return failures.push(`${who}: select de courtesies devolvió error: ${read.error.message}`)
  if (read.data.some((c) => !c.is_active)) failures.push(`${who} ve cortesías inactivas`)
  // inactiva: si la RLS fallara, no llegaría a verse en la tienda
  const insert = await client.from('courtesies').insert({ title_es: 'RLS-TEST', is_active: false })
  if (!insert.error) failures.push(`${who} pudo insertar en courtesies`)
  const sample = read.data[0]
  if (sample) {
    // mismo valor: si la RLS fallara, la cortesía real no cambia
    const update = await client.from('courtesies').update({ sort_order: sample.sort_order }).eq('id', sample.id).select('id')
    if (!update.error && update.data?.length) failures.push(`${who} pudo editar courtesies`)
  }
  const del = await client.from('courtesies').delete().eq('title_es', 'RLS-TEST').select('id')
  if (who === 'anon' ? !del.error : del.data?.length) failures.push(`${who} pudo borrar en courtesies`)
  if (sample) {
    // precio adicional: un id real con su mismo valor; si la RLS fallara, nada cambia
    const price = await client.from('courtesies').update({ extra_price_pen: sample.extra_price_pen, max_free_qty: sample.max_free_qty }).eq('id', sample.id).select('id')
    if (!price.error && price.data?.length) failures.push(`${who} pudo cambiar el precio adicional de una cortesía`)
  }
}

// Compra mínima de la cortesía: lectura pública (la usa el carrito), escritura solo admin
const courtesyMin = await supabase.from('store_settings').select('courtesy_min_purchase_pen').eq('id', 1).maybeSingle()
if (courtesyMin.error) failures.push(`select de courtesy_min_purchase_pen devolvió error: ${courtesyMin.error.message}`)
else if (!(Number(courtesyMin.data?.courtesy_min_purchase_pen) >= 0)) failures.push('store_settings.courtesy_min_purchase_pen no es válido')
const courtesyMinUpdate = await supabase.from('store_settings').update({ courtesy_min_purchase_pen: 0 }).eq('id', 1).select('id')
if (!courtesyMinUpdate.error && courtesyMinUpdate.data?.length) failures.push('anon pudo cambiar la compra mínima de la cortesía')
await checkCourtesies(supabase, 'anon')

// ─────────────── policy_images: lectura pública solo de activas, escritura solo is_admin() ───────────────
async function checkPolicyImages(client, who) {
  const read = await client.from('policy_images').select('id, is_active, sort_order')
  if (read.error) return failures.push(`${who}: select de policy_images devolvió error: ${read.error.message}`)
  if (read.data.some((p) => !p.is_active)) failures.push(`${who} ve láminas inactivas`)
  // inactiva: si la RLS fallara, no llegaría a verse en la tienda
  const insert = await client.from('policy_images').insert({ label: 'RLS-TEST', image_url: '/rls.webp', is_active: false })
  if (insert.error?.code !== '42501') failures.push(`${who} pudo insertar en policy_images (o no lo frenó la RLS)`)
  const sample = read.data[0]
  if (sample) {
    // mismo valor: si la RLS fallara, la lámina real no cambia
    const update = await client.from('policy_images').update({ sort_order: sample.sort_order }).eq('id', sample.id).select('id')
    if (!update.error && update.data?.length) failures.push(`${who} pudo editar policy_images`)
  }
  const del = await client.from('policy_images').delete().eq('label', 'RLS-TEST').select('id')
  if (who === 'anon' ? !del.error : del.data?.length) failures.push(`${who} pudo borrar en policy_images`)
}
await checkPolicyImages(supabase, 'anon')
const sheetUpload = await supabase.storage.from('catalog').upload('politicas/rls-test.webp', new Blob(['rls']), { upsert: true })
if (!sheetUpload.error) failures.push('anon pudo subir una lámina')

// ─────────────── Consola arcade: récords (arcade_scores) y ranking público ───────────────
// Ningún intento es válido aunque la RLS fallara (usuario inexistente, puntaje 0): no ensucia el ranking real.
const ARCADE_GAMES = ['snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill', 'maze', 'boom', 'echo', 'soccer']
const NO_USER = '00000000-0000-0000-0000-000000000000'
async function checkArcade(client, who) {
  const insert = await client.from('arcade_scores').insert({ user_id: NO_USER, game_id: 'snake', best_score: 1 })
  if (insert.error?.code !== '42501') failures.push(`${who} tiene permiso de INSERT en arcade_scores`)
  const update = await client.from('arcade_scores').update({ best_score: 1 }).eq('user_id', NO_USER).select('game_id')
  if (update.error?.code !== '42501') failures.push(`${who} tiene permiso de UPDATE en arcade_scores`)
  for (const [fn, args] of [
    ['arcade_ranking', { p_game_id: 'snake' }], // trae user_id
    ['arcade_display_name', { p_full_name: 'rls', p_meta: {} }],
    ['arcade_score_limit', { p_game_id: 'snake' }],
    ['arcade_rank_key', { p_game_id: 'snake', p_score: 1 }],
  ]) {
    const r = await client.rpc(fn, args)
    if (r.error?.code !== '42501') failures.push(`${who} pudo ejecutar ${fn} (función interna)`)
  }
  const boards = await Promise.all(ARCADE_GAMES.map((g) => client.rpc('get_arcade_leaderboard', { p_game_id: g })))
  boards.forEach(({ data, error }, i) => {
    const game = ARCADE_GAMES[i]
    if (error) return failures.push(`${who}: get_arcade_leaderboard(${game}) devolvió error: ${error.message}`)
    if (Object.keys(data).sort().join() !== 'me,top,total_players' || data.top.length > 5) failures.push(`el ranking de ${game} no tiene la forma esperada`)
    if (data.top.some((r) => Object.keys(r).sort().join() !== 'display_name,is_me,rank,score')) failures.push(`el ranking de ${game} expone campos de más`)
    if (data.me && Object.keys(data.me).sort().join() !== 'display_name,rank,score') failures.push(`el puesto propio en ${game} expone campos de más`)
    if ([...data.top, data.me].some((r) => r && (/[@\s]/.test(r.display_name) || r.display_name.length > 18))) failures.push(`el ranking de ${game} muestra algo más que un primer nombre`)
    if (who === 'anon' && (data.me || data.top.some((r) => r.is_me))) failures.push(`anon aparece como jugador en ${game}`)
  })
  const unknown = await client.rpc('get_arcade_leaderboard', { p_game_id: 'rls' })
  if (unknown.error?.code !== '22023') failures.push(`${who}: el ranking aceptó un juego que no existe`)
}
await checkArcade(supabase, 'anon')
const arcadeRead = await supabase.from('arcade_scores').select('user_id').limit(1)
if (arcadeRead.error?.code !== '42501') failures.push('anon tiene permiso de SELECT en arcade_scores (user_id expuestos)')
const arcadeDelete = await supabase.from('arcade_scores').delete().eq('user_id', NO_USER)
if (arcadeDelete.error?.code !== '42501') failures.push('anon tiene permiso de DELETE en arcade_scores')
const arcadeSubmit = await supabase.rpc('submit_arcade_score', { p_game_id: 'snake', p_score: 0 })
if (arcadeSubmit.error?.code !== '42501') failures.push('anon pudo ejecutar submit_arcade_score')
const arcadeMine = await supabase.rpc('get_my_arcade_scores')
if (arcadeMine.error?.code !== '42501') failures.push('anon pudo ejecutar get_my_arcade_scores')

// Opcional: con una cuenta de cliente de prueba (NO admin) se revisan las políticas de authenticated.
//   VERIFY_CUSTOMER_EMAIL=... VERIFY_CUSTOMER_PASSWORD=... node scripts/verify-rls.mjs
const customerEmail = process.env.VERIFY_CUSTOMER_EMAIL
const customerPassword = process.env.VERIFY_CUSTOMER_PASSWORD
if (customerEmail && customerPassword) {
  const client = createClient(url, anonKey, { auth: { persistSession: false } })
  const login = await client.auth.signInWithPassword({ email: customerEmail, password: customerPassword })
  if (login.error) failures.push(`no se pudo entrar con la cuenta de cliente de prueba: ${login.error.message}`)
  else {
    const uid = login.data.user.id
    const isAdmin = await client.rpc('is_admin')
    if (isAdmin.data === true) failures.push('la cuenta de prueba es admin: usa una cuenta de cliente normal')

    const own = await client.from('customer_profiles').select('user_id')
    if (own.error) failures.push(`el cliente no puede leer su perfil: ${own.error.message}`)
    else if (own.data.some((r) => r.user_id !== uid)) failures.push('un cliente ve perfiles de otros clientes')

    const emailChange = await client.from('customer_profiles').update({ email: 'otro@example.com' }).eq('user_id', uid).select('user_id')
    if (!emailChange.error && emailChange.data?.length) failures.push('un cliente pudo cambiar el correo de su perfil')

    // Alias: el cliente sí puede escribir el suyo (se deja como estaba) y la base rechaza los de más de 24.
    const before = await client.from('customer_profiles').select('alias').eq('user_id', uid).single()
    if (before.error) failures.push(`el cliente no puede leer su alias: ${before.error.message}`)
    else {
      const same = await client.from('customer_profiles').update({ alias: before.data.alias }).eq('user_id', uid).select('alias')
      if (same.error || same.data.length !== 1) failures.push('el cliente no puede guardar su alias')
      const long = await client.from('customer_profiles').update({ alias: 'x'.repeat(25) }).eq('user_id', uid).select('alias')
      if (!long.error) failures.push('la base aceptó un alias de más de 24 caracteres')
    }

    // Consentimientos: el cliente no puede escribir fechas ni versión; solo la RPC, con la hora del servidor.
    for (const [col, value] of [['accepted_terms_at', '2020-01-01T00:00:00Z'], ['terms_version', '2020-01-v1'], ['accepted_cookies_at', '2020-01-01T00:00:00Z'], ['marketing_consent_at', '2020-01-01T00:00:00Z']]) {
      const forged = await client.from('customer_profiles').update({ [col]: value }).eq('user_id', uid).select('user_id')
      if (!forged.error && forged.data?.length) failures.push(`un cliente pudo escribir ${col} directamente`)
    }
    const accepted = await client.rpc('accept_customer_terms', { p_accepts_marketing: false, p_full_name: null, p_phone: null })
    if (accepted.error) failures.push(`accept_customer_terms falló para el cliente: ${accepted.error.message}`)
    else {
      const row = Array.isArray(accepted.data) ? accepted.data[0] : accepted.data
      if (row?.terms_version !== TERMS_VERSION) failures.push('accept_customer_terms no registró la versión vigente')
      if (!row?.accepted_terms_at) failures.push('accept_customer_terms no registró la fecha de aceptación')
      if (row?.accepts_marketing !== false || row?.marketing_consent_at) failures.push('retirar la publicidad no limpió marketing_consent_at')
      // la fecha es del servidor: o es de ahora, o es la aceptación previa (nunca 2020 ni otra inventada)
      if (row?.accepted_terms_at && Date.parse(row.accepted_terms_at) < Date.parse('2026-12-01')) failures.push('la fecha de aceptación es anterior a la vigencia de los términos')
    }

    const del = await client.from('customer_profiles').delete().eq('user_id', uid).select('user_id')
    if (!del.error && del.data?.length) failures.push('un cliente pudo borrar su perfil')

    const visible = await client.from('coupons').select('code, is_active, show_to_members, expires_at, max_uses, used_count')
    if (visible.error) failures.push(`el cliente no puede ver los cupones de miembros: ${visible.error.message}`)
    else {
      const now = Date.now()
      const leaked = visible.data.filter((c) => !c.is_active || !c.show_to_members || (c.expires_at && Date.parse(c.expires_at) <= now))
      if (leaked.length) failures.push(`un cliente ve cupones ocultos o vencidos: ${leaked.map((c) => c.code).join(', ')}`)
    }

    const custCoupon = await client.from('coupons')
      .insert({ code: 'RLSTEST', description_es: 'rls', discount_type: 'percentage', discount_value: 99 })
    if (!custCoupon.error) failures.push('un cliente pudo crear un cupón')

    const custValidation = await client.rpc('validate_coupon', { p_code: fakeCode, p_subtotal_pen: 100 })
    if (custValidation.error || custValidation.data?.valid !== false) failures.push('validate_coupon no responde bien a un cliente con sesión')
    const custDhl = await client.from('dhl_shipping_rates').select('id').eq('is_active', false)
    if (!blocked(custDhl)) failures.push('un cliente ve destinos DHL inactivos')
    await checkDhlWrites(client, 'un cliente')
    await checkTaxonomy(client, 'un cliente')
    await checkPopups(client, 'un cliente')
    await checkCourtesies(client, 'un cliente')
    await checkPolicyImages(client, 'un cliente')
    await checkCatalogListing(client, 'un cliente')

    // Favoritos: solo los propios; no puede escribir a nombre de otro ni editar filas (sin UPDATE)
    const ownWish = await client.from('wishlist_items').select('user_id')
    if (ownWish.error) failures.push(`el cliente no puede leer sus favoritos: ${ownWish.error.message}`)
    else if (ownWish.data.some((r) => r.user_id !== uid)) failures.push('un cliente ve favoritos de otros clientes')
    if (anyProduct.data?.id) {
      const pid = anyProduct.data.id
      const had = ((await client.from('wishlist_items').select('id').eq('product_id', pid)).data ?? []).length > 0
      const forged = await client.from('wishlist_items').insert({ user_id: '00000000-0000-0000-0000-000000000000', product_id: pid })
      if (!forged.error) failures.push('un cliente pudo crear un favorito a nombre de otra cuenta')
      const mine = await client.from('wishlist_items').upsert({ user_id: uid, product_id: pid }, { onConflict: 'user_id,product_id', ignoreDuplicates: true })
      if (mine.error) failures.push(`el cliente no pudo guardar un favorito: ${mine.error.message}`)
      const edit = await client.from('wishlist_items').update({ created_at: '2020-01-01T00:00:00Z' }).eq('user_id', uid).select('id')
      if (!edit.error && edit.data?.length) failures.push('un cliente pudo editar un favorito (debe ser solo crear/borrar)')
      // deja la lista como estaba: solo borra el de prueba si no lo tenía antes
      if (!had) {
        const undo = await client.from('wishlist_items').delete().eq('user_id', uid).eq('product_id', pid).select('id')
        if (undo.error || !undo.data?.length) failures.push('el cliente no pudo quitar su propio favorito')
      }
    }
    // Pedidos: solo los suyos (user_id = auth.uid()) y solo lectura
    const customerOrders = await client.from('orders').select('user_id')
    if (customerOrders.error) failures.push(`el cliente no puede leer sus pedidos: ${customerOrders.error.message}`)
    else if (customerOrders.data.some((r) => r.user_id !== uid)) failures.push('un cliente ve pedidos que no son suyos')
    const customerUpdate = await client.from('orders').update({ status: 'paid' }).neq('id', '00000000-0000-0000-0000-000000000000').select('id')
    if (!customerUpdate.error && customerUpdate.data?.length) failures.push('un cliente (no admin) pudo marcar pedidos como pagados')
    const customerOrder = await client.from('orders').insert({ user_id: uid, customer_name: 'rls' })
    if (customerOrder.error?.code !== '42501') failures.push('un cliente tiene permiso de INSERT en orders')

    // Libreta: crea, edita y borra solo lo suyo; nunca a nombre de otro
    const nobody = '00000000-0000-0000-0000-000000000000'
    const ownAddresses = await client.from('customer_addresses').select('user_id')
    if (ownAddresses.error) failures.push(`el cliente no puede leer sus direcciones: ${ownAddresses.error.message}`)
    else if (ownAddresses.data.some((r) => r.user_id !== uid)) failures.push('un cliente ve direcciones de otros clientes')
    const forgedAddress = await client.from('customer_addresses').insert({ user_id: nobody, label: 'rls', destination: 'lima' })
    if (!forgedAddress.error) failures.push('un cliente pudo crear una dirección a nombre de otra cuenta')
    const myAddress = await client.from('customer_addresses').insert({ user_id: uid, label: 'RLS-TEST', destination: 'lima' }).select('id').single()
    if (myAddress.error) failures.push(`el cliente no pudo guardar una dirección: ${myAddress.error.message}`)
    else {
      const given = await client.from('customer_addresses').update({ user_id: nobody }).eq('id', myAddress.data.id).select('id')
      if (!given.error) failures.push('un cliente pudo traspasar una dirección a otra cuenta')
      const edited = await client.from('customer_addresses').update({ label: 'RLS-TEST 2' }).eq('id', myAddress.data.id).select('id')
      if (edited.error || !edited.data?.length) failures.push('el cliente no pudo editar su dirección')
      const erased = await client.from('customer_addresses').delete().eq('id', myAddress.data.id).select('id')
      if (erased.error || !erased.data?.length) failures.push('el cliente no pudo borrar su dirección de prueba (RLS-TEST)')
    }
    // Récords: solo los suyos, y nunca escribiendo la tabla
    await checkArcade(client, 'un cliente')
    const ownScores = await client.from('arcade_scores').select('user_id, game_id')
    if (ownScores.error) failures.push(`el cliente no puede leer sus récords: ${ownScores.error.message}`)
    else if (ownScores.data.some((r) => r.user_id !== uid)) failures.push('un cliente ve récords de otros clientes')
    const myScores = await client.rpc('get_my_arcade_scores')
    if (myScores.error || myScores.data.length !== ownScores.data?.length) failures.push('get_my_arcade_scores no devuelve los récords del cliente')
    const scoreErase = await client.from('arcade_scores').delete().eq('user_id', uid).select('game_id')
    if (scoreErase.error || scoreErase.data.length) failures.push('un cliente pudo borrar récords (solo el administrador)')
    for (const args of [{ p_game_id: 'snake', p_score: 0 }, { p_game_id: 'snake', p_score: 5001 }, { p_game_id: 'rls', p_score: 1 }]) {
      const bad = await client.rpc('submit_arcade_score', args)
      if (bad.error?.code !== '22023') failures.push(`submit_arcade_score aceptó ${args.p_game_id} con ${args.p_score}`)
    }

    const customerDelete = await client.from('orders').delete().neq('id', '00000000-0000-0000-0000-000000000000').select('id')
    if (!customerDelete.error && customerDelete.data?.length) failures.push('un cliente (no admin) pudo borrar pedidos')
    await client.auth.signOut()
  }
} else {
  console.log('(Sin VERIFY_CUSTOMER_EMAIL / VERIFY_CUSTOMER_PASSWORD: se omiten las pruebas con cuenta de cliente)')
}

if (failures.length) {
  console.error('RLS FALLÓ:\n- ' + failures.join('\n- '))
  process.exit(1)
}
console.log('RLS OK')
