import { readFileSync } from 'node:fs'

const flatten = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
const flat = flatten(readFileSync('supabase/schema.sql', 'utf8'))
const migration = flatten(readFileSync('supabase/migrations/20261208120000_taxonomy_appearance.sql', 'utf8')).trim()
const verify = readFileSync('scripts/verify-rls.mjs', 'utf8')

describe('Fase 1: taxonomía y apariencia', () => {
  it('schema.sql incluye la migración tal cual', () => {
    expect(flat).toContain(migration)
  })

  it('categorías: columnas pedidas, sin "Anime" y "Fútbol" renombrado', () => {
    for (const c of ['create table if not exists public.categories', 'name_es text not null', 'name_en text', 'slug text not null unique',
      'image_url text', 'sort_order integer not null default 0', 'is_active boolean not null default true']) expect(migration).toContain(c)
    expect(migration).toContain("('futbol', 'fútbol', 'football', 50)")
    expect(migration).not.toMatch(/\('anime',/)
    expect(migration).toContain("delete from public.categories where slug = 'anime'")
    expect(migration).toContain("update public.products set category = 'variado' where category not in (select slug from public.categories)")
    expect(migration).toContain('references public.categories (slug) on update cascade on delete restrict')
  })

  it('subcategorías y filtros con sus vínculos', () => {
    expect(migration).toContain('category_id uuid not null references public.categories (id) on delete cascade')
    expect(migration).toContain('create table if not exists public.catalog_filters')
    expect(migration).toContain('filter_group text not null')
    expect(migration).toContain("('estado', 'sellado', 'sellado', 'sealed', 10)")
  })

  it('products: subcategoría, filtros, tipo y más solicitados', () => {
    expect(migration).toContain('add column if not exists subcategory_id uuid references public.subcategories (id) on delete set null')
    expect(migration).toContain("add column if not exists filter_ids uuid[] not null default '{}'")
    expect(migration).toContain("add column if not exists product_type text not null default 'album' check (product_type in ('album', 'tazo', 'carta', 'otro'))")
    expect(migration).toContain('add column if not exists is_most_requested boolean not null default false')
  })

  it('store_settings: mascota y fondo global', () => {
    expect(migration).toContain("add column if not exists mascot_variant text not null default 'christmas' check (mascot_variant in ('christmas', 'normal'))")
    expect(migration).toContain('add column if not exists background_image_url text')
  })

  it('RLS: lectura pública de activos y escritura exclusiva de is_admin()', () => {
    for (const table of ['categories', 'subcategories', 'catalog_filters']) {
      expect(migration).toContain(`alter table public.${table} enable row level security`)
      expect(migration).toMatch(new RegExp(`on public\\.${table} for select to anon, authenticated using \\(is_active = true`))
      for (const op of ['select', 'insert', 'update', 'delete']) {
        expect(migration).toMatch(new RegExp(`on public\\.${table} for ${op} to authenticated (using|with check) \\(public\\.is_admin\\(\\)\\)`))
      }
    }
    expect(migration).toContain('revoke all on public.categories, public.subcategories, public.catalog_filters from anon, authenticated')
    expect((migration.match(/create policy/g) || []).length).toBe((migration.match(/drop policy if exists/g) || []).length)
  })

  it('las funciones nuevas tienen search_path fijo', () => {
    expect(migration).toMatch(/function public\.products_check_subcategory\(\) returns trigger language plpgsql set search_path = public/)
    expect(migration).toMatch(/function public\.catalog_filters_cleanup\(\) returns trigger language plpgsql security definer set search_path = public/)
  })

  it('verify-rls revisa las tablas nuevas y la apariencia', () => {
    for (const table of ['categories', 'subcategories', 'catalog_filters']) expect(verify).toContain(`'${table}'`)
    expect(verify).toContain('mascot_variant')
  })
})

describe('Variados: Musicales, TV y Películas e Infantiles', () => {
  const variados = flatten(readFileSync('supabase/migrations/20261209120000_variados_subcategories.sql', 'utf8')).trim()
  it('schema.sql incluye la migración y deja solo esas tres activas', () => {
    expect(flat).toContain(variados)
    for (const s of ["('musicales', 'musicales', 'music', 10)", "('tv-y-peliculas', 'tv y películas', 'tv & movies', 20)", "('infantiles', 'infantiles', 'kids', 30)"]) {
      expect(variados).toContain(s)
    }
    expect(variados).toContain("set is_active = false")
    expect(variados).not.toMatch(/delete from public\.subcategories/)
  })
})
