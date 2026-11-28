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
  .insert({ code: 'RLS-TEST', title: 'rls', category: 'variado' })
if (!insert.error) failures.push('anon pudo insertar en products')

const drafts = await supabase.from('products').select('code').eq('status', 'draft')
if (drafts.error) failures.push(`select de drafts devolvió error inesperado: ${drafts.error.message}`)
else if (drafts.data.length > 0) failures.push(`anon ve ${drafts.data.length} borradores`)

const banner = await supabase.from('banners').insert({ title: 'rls', image_url: 'https://x.test/rls.webp' })
if (!banner.error) failures.push('anon pudo insertar en banners')

const hiddenBanners = await supabase.from('banners').select('id').eq('is_active', false)
if (hiddenBanners.error) failures.push(`select de banners devolvió error inesperado: ${hiddenBanners.error.message}`)
else if (hiddenBanners.data.length > 0) failures.push(`anon ve ${hiddenBanners.data.length} banners inactivos`)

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

if (failures.length) {
  console.error('RLS FALLÓ:\n- ' + failures.join('\n- '))
  process.exit(1)
}
console.log('RLS OK')
