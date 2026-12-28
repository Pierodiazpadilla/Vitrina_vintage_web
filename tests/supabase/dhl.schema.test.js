import { readFileSync } from 'node:fs'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const flat = flatten(readFileSync('supabase/schema.sql', 'utf8'))
const migration = flatten(readFileSync('supabase/migrations/20261203120000_dhl_shipping_rates.sql', 'utf8')).trim()
const verify = readFileSync('scripts/verify-rls.mjs', 'utf8')

describe('dhl_shipping_rates', () => {
  it('columnas pedidas', () => {
    for (const c of ['id uuid primary key default gen_random_uuid()', 'country_code text unique not null', 'country_name_es text not null',
      'country_name_en text not null', 'zone text', 'price_pen numeric(10,2) not null check (price_pen >= 0)',
      'is_active boolean not null default true', 'updated_at timestamptz default now()']) expect(migration).toContain(c)
    expect(migration).toContain('before update on public.dhl_shipping_rates for each row execute function public.set_updated_at()')
  })
  it('RLS: público solo activos; lo demás is_admin()', () => {
    expect(migration).toContain('alter table public.dhl_shipping_rates enable row level security')
    expect(migration).toContain('for select to anon, authenticated using (is_active = true)')
    for (const op of ['select', 'insert', 'update', 'delete']) {
      expect(migration).toMatch(new RegExp(`for ${op} to authenticated (using|with check) \\(public\\.is_admin\\(\\)\\)`))
    }
  })
  it('schema.sql lleva la tabla original; la precarga de precios la reemplaza DHL Emprende', () => {
    expect(flat).toContain(migration.slice(0, migration.indexOf('insert into public.dhl_shipping_rates')).trim())
    expect(flat).not.toContain("('us', 'estados unidos', 'united states', 'norteamérica', 240")
  })
  it('verify-rls revisa la tabla', () => expect(verify).toContain("from('dhl_shipping_rates')"))
})

const emprende = flatten(readFileSync('supabase/migrations/20261216130000_dhl_emprende_zones.sql', 'utf8')).trim()

describe('DHL Emprende: tarifas por peso y zona', () => {
  it('dhl_zone_rates: 4 zonas en USD, tramos de 0.5 kg entre 0.5 y 25', () => {
    expect(emprende).toContain('create table if not exists public.dhl_zone_rates')
    expect(emprende).toContain('weight_kg numeric(4,1) primary key check (weight_kg >= 0.5 and weight_kg <= 25.0)')
    for (const z of [1, 2, 3, 4]) expect(emprende).toContain(`zone_${z}_usd numeric(10,2) not null check (zone_${z}_usd >= 0)`)
    expect(emprende).toContain('check (weight_kg * 2 = trunc(weight_kg * 2))')
  })
  it('RLS: lectura pública, escritura solo is_admin()', () => {
    expect(emprende).toContain('alter table public.dhl_zone_rates enable row level security')
    expect(emprende).toContain('for select to anon, authenticated using (true)')
    expect(emprende).toContain('for insert to authenticated with check (public.is_admin())')
    expect(emprende).toContain('for update to authenticated using (public.is_admin()) with check (public.is_admin())')
    expect(emprende).toContain('for delete to authenticated using (public.is_admin())')
  })
  it('precarga los 50 tramos oficiales (0.5 → 25.0 kg)', () => {
    const tramos = emprende.match(/\((\d+\.\d), \d+\.\d{2}, \d+\.\d{2}, \d+\.\d{2}, \d+\.\d{2}\)/g)
    expect(tramos).toHaveLength(50)
    expect(emprende).toContain('(0.5, 49.63, 58.20, 67.01, 76.60)')
    expect(emprende).toContain('(25.0, 281.02, 276.51, 286.00, 332.54)')
  })
  it('países con zona entera 1–4 y precio por país opcional', () => {
    expect(emprende).toContain('check (zone in (1, 2, 3, 4))')
    expect(emprende).toContain('alter column price_pen drop not null')
    for (const [c, z] of [['us', 1], ['mx', 1], ['es', 2], ['gb', 2], ['jp', 3], ['cn', 3], ['au', 4], ['ae', 4]]) {
      expect(emprende).toMatch(new RegExp(`\\('${c}', '[^']+', '[^']+', ${z}, true\\)`))
    }
    expect(emprende).toContain('on conflict (country_code) do update set')
  })
  it('store_settings: Fuel 43 %, IGV 18 % y peso por defecto 0.35 kg', () => {
    expect(emprende).toContain('add column if not exists dhl_fuel_surcharge_pct numeric(6,2) not null default 43.00')
    expect(emprende).toContain('add column if not exists dhl_igv_pct numeric(6,2) not null default 18.00')
    expect(emprende).toContain('add column if not exists dhl_default_item_weight_kg numeric(6,3) not null default 0.35')
  })
  it('está en schema.sql y verify-rls revisa dhl_zone_rates', () => {
    expect(flat).toContain(emprende)
    expect(verify).toContain("from('dhl_zone_rates')")
  })
})

describe('margen de envío: privado', () => {
  const read = (f) => flatten(readFileSync(f, 'utf8')).trim()
  const step1 = read('supabase/migrations/20261228150000_dhl_settings_margin.sql')
  const step2 = read('supabase/migrations/20261228160000_dhl_private_rates.sql')
  const fn = readFileSync('supabase/functions/izipay-create-payment/index.ts', 'utf8')

  it('las dos migraciones están en schema.sql, en orden', () => {
    expect(flat).toContain(step1)
    expect(flat.indexOf(step2)).toBeGreaterThan(flat.indexOf(step1))
  })
  it('margin_pct arranca en 0 y va de 0 a 200; los recargos se copian de la fila viva', () => {
    expect(step1).toContain('margin_pct numeric(6,2) not null default 0 check (margin_pct >= 0 and margin_pct <= 200)')
    expect(step1).toContain('select 1, dhl_fuel_surcharge_pct, dhl_igv_pct from public.store_settings where id = 1')
  })
  it('dhl_settings: solo is_admin() lee y edita; anon no tiene permisos', () => {
    expect(step1).toContain('alter table public.dhl_settings enable row level security')
    expect(step1).toContain('revoke all on public.dhl_settings from anon, authenticated')
    expect(step1).toMatch(/on public\.dhl_settings for select to authenticated using \(public\.is_admin\(\)\)/)
    expect(step1).not.toMatch(/on public\.dhl_settings (for|to) [^;]*anon/)
  })
  it('el paso 1 no quita nada de lo que usa la web publicada; el paso 2 cierra la lectura pública', () => {
    expect(step1).not.toMatch(/drop column|dhl_zone_rates_public_read/)
    expect(step2).toContain('drop policy if exists "dhl_zone_rates_public_read" on public.dhl_zone_rates')
    for (const c of ['dhl_fuel_surcharge_pct', 'dhl_igv_pct']) expect(step2).toContain(`drop column if exists ${c}`)
  })
  it('la Edge Function calcula con dhl_settings y no cobra DHL sin tarifas', () => {
    expect(fn).toContain("from('dhl_settings').select('fuel_pct, igv_pct, margin_pct')")
    expect(fn).toContain('finalZoneRates(zonesRes.data, dhlRes.data)')
    expect(fn).toContain("checkout.deliveryId === 'dhl' && !zoneRateRows.length")
  })
})
