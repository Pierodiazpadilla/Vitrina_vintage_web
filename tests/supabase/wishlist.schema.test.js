import { readFileSync } from 'node:fs'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const flat = flatten(readFileSync('supabase/schema.sql', 'utf8'))
const migration = flatten(readFileSync('supabase/migrations/20261209130000_wishlist_items.sql', 'utf8')).trim()
const verify = readFileSync('scripts/verify-rls.mjs', 'utf8')

describe('Fase 3: favoritos (wishlist_items)', () => {
  it('schema.sql incluye la migración tal cual', () => {
    expect(flat).toContain(migration)
  })

  it('tabla con dueño, producto, fecha y sin duplicados', () => {
    for (const c of [
      'user_id uuid not null references auth.users (id) on delete cascade',
      'product_id uuid not null references public.products (id) on delete cascade',
      'created_at timestamptz not null default now()',
      'unique (user_id, product_id)',
    ]) expect(migration).toContain(c)
  })

  it('RLS: solo authenticated, solo sus filas, sin UPDATE ni acceso anónimo', () => {
    expect(migration).toContain('alter table public.wishlist_items enable row level security')
    expect(migration).toContain('revoke all on public.wishlist_items from anon, authenticated')
    expect(migration).toContain('grant select, insert, delete on public.wishlist_items to authenticated')
    expect(migration).not.toMatch(/grant [^;]*update[^;]*wishlist_items/)
    expect(migration).not.toMatch(/to anon/)
    for (const cmd of ['select', 'insert', 'delete']) {
      expect(migration).toMatch(new RegExp(`for ${cmd} to authenticated (using|with check) \\(\\(select auth.uid\\(\\)\\) = user_id\\)`))
    }
  })

  it('verify-rls revisa favoritos con anon y con cliente', () => {
    expect(verify).toContain("anon puede leer wishlist_items")
    expect(verify).toContain("un cliente ve favoritos de otros clientes")
    expect(verify).toContain("un cliente pudo crear un favorito a nombre de otra cuenta")
  })
})
