import { readFileSync } from 'node:fs'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase().trim()
const FILE = '20261231180000_site_popups.sql'
const migration = flatten(readFileSync(`supabase/migrations/${FILE}`, 'utf8'))
const rollback = flatten(readFileSync(`supabase/rollbacks/${FILE}`, 'utf8'))

describe('Anuncio emergente (site_popups)', () => {
  it('schema.sql incluye la migración tal cual', () => {
    expect(flatten(readFileSync('supabase/schema.sql', 'utf8'))).toContain(migration)
  })

  it('columnas pedidas, frecuencias válidas y fechas en orden', () => {
    for (const c of [
      'create table if not exists public.site_popups', 'id uuid primary key default gen_random_uuid()', 'image_url text not null',
      'alt_text text', 'link_url text', "frequency text not null default 'session' check (frequency in ('session', 'daily', 'always'))",
      'is_active boolean not null default false', 'starts_at timestamptz', 'ends_at timestamptz',
      'created_at timestamptz not null default now()', 'updated_at timestamptz not null default now()', 'ends_at > starts_at',
    ]) expect(migration).toContain(c)
  })

  it('como mucho uno activo: índice único y trigger que apaga el anterior', () => {
    expect(migration).toContain('create unique index if not exists site_popups_one_active_idx on public.site_popups (is_active) where is_active')
    expect(migration).toContain('update public.site_popups set is_active = false where is_active and id <> new.id')
    expect(migration).toContain('security invoker')
  })

  it('RLS: el público lee solo el activo y vigente; escribe solo el admin', () => {
    expect(migration).toContain('alter table public.site_popups enable row level security')
    expect(migration).toContain('revoke all on public.site_popups from anon, authenticated')
    expect(migration).toContain('using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))')
    expect(migration).toContain('for insert to authenticated with check (public.is_admin())')
    expect(migration).toContain('for update to authenticated using (public.is_admin()) with check (public.is_admin())')
    expect(migration).toContain('for delete to authenticated using (public.is_admin())')
    expect(migration).not.toMatch(/grant (insert|update|delete)[^;]*to anon/)
  })

  it('la reversión quita solo lo que creó la migración', () => {
    expect(rollback).toBe('begin; drop table if exists public.site_popups; drop function if exists public.site_popups_single_active(); commit;')
  })

  it('verify-rls.mjs lo revisa como anónimo y como cliente', () => {
    const script = readFileSync('scripts/verify-rls.mjs', 'utf8')
    expect(script).toContain("await checkPopups(supabase, 'anon')")
    expect(script).toContain("await checkPopups(client, 'un cliente')")
  })
})
