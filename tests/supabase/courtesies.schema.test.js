import { readFileSync } from 'node:fs'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const flat = flatten(readFileSync('supabase/schema.sql', 'utf8'))
const migration = flatten(readFileSync('supabase/migrations/20261218120000_product_badge_courtesies.sql', 'utf8')).trim()

describe('Etiqueta bajo el precio y cortesías (SQL)', () => {
  it('schema.sql incluye la migración tal cual', () => {
    expect(flat).toContain(migration)
  })

  it('products: modo con 4 valores y textos opcionales', () => {
    expect(migration).toContain("add column if not exists badge_mode text not null default 'auto'")
    expect(migration).toContain("badge_mode in ('auto', 'preorder', 'custom', 'none')")
    expect(migration).toContain('add column if not exists badge_label text')
    expect(migration).toContain('add column if not exists badge_label_en text')
  })

  it('courtesies: columnas, una por producto y updated_at automático', () => {
    for (const c of [
      'id uuid primary key default gen_random_uuid()',
      'product_id uuid references public.products (id) on delete set null',
      'title_es text not null', 'title_en text',
      "conditions_es text not null default ''", 'conditions_en text', 'image_url text',
      'sort_order integer not null default 0', 'is_active boolean not null default true',
      'created_at timestamptz not null default now()', 'updated_at timestamptz not null default now()',
      'on public.courtesies (product_id) where product_id is not null',
      'before update on public.courtesies for each row execute function public.set_updated_at()',
    ]) expect(migration).toContain(c)
  })

  it('RLS: pública solo activas; lectura completa y escritura solo is_admin()', () => {
    expect(migration).toContain('alter table public.courtesies enable row level security')
    expect(migration).toContain('revoke all on public.courtesies from anon, authenticated')
    expect(migration).toMatch(/on public\.courtesies for select to anon, authenticated using \(is_active = true\)/)
    expect(migration).toMatch(/on public\.courtesies for select to authenticated using \(public\.is_admin\(\)\)/)
    expect(migration).toMatch(/for insert to authenticated with check \(public\.is_admin\(\)\)/)
    expect(migration).toMatch(/for update to authenticated using \(public\.is_admin\(\)\) with check \(public\.is_admin\(\)\)/)
    expect(migration).toMatch(/for delete to authenticated using \(public\.is_admin\(\)\)/)
  })
})

describe('Código corto de cada cortesía (SQL)', () => {
  const sql = flatten(readFileSync('supabase/migrations/20261230190000_courtesy_code.sql', 'utf8')).trim()
  const rollback = flatten(readFileSync('supabase/rollbacks/20261230190000_courtesy_code.sql', 'utf8'))

  it('schema.sql incluye la migración tal cual', () => expect(flat).toContain(sql))

  it('lo asigna la base (no se edita ni se repite), es aditiva y no toca la RLS', () => {
    expect(sql).toContain('add column if not exists code_no integer generated always as identity')
    expect(sql).toMatch(/add column if not exists code text generated always as \(.*\) stored/)
    expect(sql).toContain('create unique index if not exists courtesies_code_key on public.courtesies (code)')
    expect(sql).not.toMatch(/\b(drop|delete|update|policy|grant|revoke)\b/)
  })

  it('la reversión quita solo lo que agrega', () => {
    expect(rollback.match(/drop [^;]+/g)).toEqual(['drop index if exists public.courtesies_code_key', 'drop column if exists code', 'drop column if exists code_no'])
  })
})
