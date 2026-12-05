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
  it('precarga destinos sin pisar ediciones y es igual a schema.sql', () => {
    for (const c of ['us', 'mx', 'cl', 'co', 'ar', 'es', 'it', 'jp', 'ca', 'gb']) expect(migration).toContain(`('${c}',`)
    expect(migration).toContain('on conflict (country_code) do nothing')
    expect(flat).toContain(migration)
  })
  it('verify-rls revisa la tabla', () => expect(verify).toContain("from('dhl_shipping_rates')"))
})
