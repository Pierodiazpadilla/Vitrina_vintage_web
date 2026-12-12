import { readFileSync } from 'node:fs'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const flat = flatten(readFileSync('supabase/schema.sql', 'utf8'))
const migration = flatten(readFileSync('supabase/migrations/20261212120000_site_backgrounds.sql', 'utf8')).trim()

describe('Fondos globales (site_backgrounds)', () => {
  it('schema.sql incluye la migración tal cual', () => {
    expect(flat).toContain(migration)
  })

  it('columnas pedidas y como mucho un fondo activo', () => {
    for (const c of [
      'create table if not exists public.site_backgrounds',
      'id uuid primary key default gen_random_uuid()',
      'label text not null',
      'image_url text not null unique',
      'is_active boolean not null default false',
      'is_preset boolean not null default false',
      'created_at timestamptz not null default now()',
      'create unique index if not exists site_backgrounds_one_active_idx on public.site_backgrounds (is_active) where is_active',
    ]) expect(migration).toContain(c)
  })

  it('precarga los dos fondos de public/images/ con el nombre exacto del archivo', () => {
    expect(migration).toContain("('fondo navidad', '/images/fondo%20navidad.webp', true)")
    expect(migration).toContain("('fondo nieve', '/images/fondo%20nieve.webp', true)")
    expect(migration).toContain('on conflict (image_url) do nothing')
    // el enlace distingue mayúsculas en Cloudflare: debe coincidir con el archivo real
    const raw = readFileSync('supabase/migrations/20261212120000_site_backgrounds.sql', 'utf8')
    expect(raw).toContain('/images/FONDO%20NAVIDAD.webp')
    expect(raw).toContain('/images/FONDO%20NIEVE.webp')
  })

  it('RLS: lectura pública solo del activo, escritura solo is_admin() y predeterminados indelebles', () => {
    expect(migration).toContain('alter table public.site_backgrounds enable row level security')
    expect(migration).toContain('revoke all on public.site_backgrounds from anon, authenticated')
    expect(migration).toMatch(/on public\.site_backgrounds for select to anon, authenticated using \(is_active = true\)/)
    expect(migration).toMatch(/on public\.site_backgrounds for select to authenticated using \(public\.is_admin\(\)\)/)
    expect(migration).toMatch(/for insert to authenticated with check \(public\.is_admin\(\) and is_preset = false\)/)
    expect(migration).toMatch(/for update to authenticated using \(public\.is_admin\(\)\) with check \(public\.is_admin\(\)\)/)
    expect(migration).toMatch(/for delete to authenticated using \(public\.is_admin\(\) and is_preset = false\)/)
  })

  it('activar es una sola transacción, exclusiva del admin y sin acceso anónimo', () => {
    expect(migration).toContain('create or replace function public.set_active_site_background(p_id uuid)')
    expect(migration).toContain('security invoker')
    expect(migration).toContain('if not public.is_admin() then')
    expect(migration).toContain('revoke execute on function public.set_active_site_background(uuid) from public, anon')
    expect(migration).toContain('grant execute on function public.set_active_site_background(uuid) to authenticated')
  })
})
