import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const sql = readFileSync(resolve(process.cwd(), 'supabase/schema.sql'), 'utf8')
const flat = sql.replace(/\s+/g, ' ').toLowerCase()

describe('supabase/schema.sql', () => {
  it.each([
    'id uuid primary key default gen_random_uuid()',
    'code text not null unique',
    'code_is_temp boolean not null default false',
    'title text not null',
    'price numeric(10,2)',
    'discount_percent smallint not null default 0',
    'category text not null',
    'is_original boolean',
    'era text',
    'condition text',
    "tags text[] not null default '{}'",
    'editorial text',
    'year smallint',
    'extras text',
    "variants jsonb not null default '[]'",
    'featured_rank smallint',
    'stock integer not null default 1',
    'is_preorder boolean not null default false',
    'preorder_eta text',
    "images jsonb not null default '[]'",
    'image_url text',
    "status text not null default 'draft'",
    'raw_ocr_text text',
    "ocr_warnings text[] not null default '{}'",
    "source_files text[] not null default '{}'",
    "file_hashes text[] not null default '{}'",
    'source_key text',
    'admin_edited boolean not null default false',
    'created_at timestamptz not null default now()',
    'updated_at timestamptz not null default now()',
    'published_at timestamptz',
  ])('declares column: %s', (col) => {
    expect(flat).toContain(col)
  })

  it('constrains status, era, discount and stock', () => {
    expect(flat).toContain("check (status in ('draft','published','sold','hidden'))")
    expect(flat).toContain("check (era in ('retro','moderna'))")
    expect(flat).toContain('check (discount_percent between 0 and 90)')
    expect(flat).toContain('check (stock >= 0)')
  })

  it('enables RLS and public read only for published/sold', () => {
    expect(flat).toContain('alter table public.products enable row level security')
    expect(flat).toContain("using (status in ('published','sold'))")
  })

  it('restricts writes to is_admin()', () => {
    for (const op of ['insert', 'update', 'delete']) {
      expect(flat).toMatch(new RegExp(`on public\.products for ${op} to authenticated .*?is_admin\(\)`))
    }
    expect(flat).toContain('security definer')
  })

  it('creates the public catalog bucket with admin-only writes', () => {
    expect(flat).toContain("values ('catalog', 'catalog', true)")
    expect(flat).toMatch(/on storage\.objects for insert to authenticated with check \(bucket_id = 'catalog' and public\.is_admin\(\)\)/)
  })

  it('solo el admin puede listar el bucket catalog (las fotos se ven por su URL pública)', () => {
    expect(flat).toContain('drop policy if exists "catalog_public_select" on storage.objects')
    expect(flat).not.toContain('create policy "catalog_public_select"')
    const selects = [...flat.matchAll(/on storage\.objects for select ([^;]*);/g)].map((m) => m[1])
    expect(selects).toEqual(["to authenticated using (bucket_id = 'catalog' and public.is_admin())"])
  })

  it('is idempotent', () => {
    expect(flat).toContain('create table if not exists public.products')
    const policies = [...flat.matchAll(/create policy ("[^"]+") on (\S+)/g)]
    expect(policies.length).toBe((flat.match(/create policy/g) || []).length)
    for (const [create, name, table] of policies) {
      const drop = flat.indexOf(`drop policy if exists ${name} on ${table};`)
      expect(drop, `falta el drop previo de ${name}`).toBeGreaterThan(-1)
      expect(drop).toBeLessThan(flat.indexOf(create))
    }
  })

  it('admin_users es la fuente de is_admin() y no acepta escrituras desde el cliente', () => {
    expect(flat).toContain('create table if not exists public.admin_users')
    expect(flat).toContain('alter table public.admin_users enable row level security')
    expect(flat).toContain('select exists (select 1 from public.admin_users where user_id = auth.uid())')
    expect(flat).toContain('revoke all on public.admin_users from anon, authenticated')
    expect(flat).not.toMatch(/on public\.admin_users for (insert|update|delete)/)
    expect(flat).not.toContain('public.admins ')
  })

  it('banners: "Llenar el marco" y texto opcional, aditivo y reversible', () => {
    const migration = readFileSync('supabase/migrations/20261230180000_banner_cover_show_text.sql', 'utf8').replace(/\r\n/g, '\n')
    const undo = readFileSync('supabase/rollbacks/20261230180000_banner_cover_show_text.sql', 'utf8')
    expect(readFileSync('supabase/schema.sql', 'utf8').replace(/\r\n/g, '\n')).toContain(migration.trim())
    // un solo check en schema.sql: volver a correrlo no puede chocar con banners en 'cover'
    expect(flat.match(/add constraint banners_edge_style_check/g)).toHaveLength(1)
    expect(migration).toContain("check (edge_style in ('blur', 'solid', 'cover'))")
    expect(migration).toContain('add column if not exists show_text boolean not null default true')
    expect(migration).not.toMatch(/^\s*(update|delete|insert|drop table)/im)
    expect(undo.indexOf("set edge_style = 'blur' where edge_style = 'cover'")).toBeLessThan(undo.indexOf('add constraint'))
    expect(undo).toContain('drop column if exists show_text')
  })
  it('banners: lectura pública solo de activos y escritura exclusiva de is_admin()', () => {
    expect(flat).toContain('create table if not exists public.banners')
    for (const col of ['title text', 'subtitle text', 'image_url text not null', 'link_url text', 'is_active boolean not null default true', 'sort_order integer not null default 0']) {
      expect(flat).toContain(col)
    }
    expect(flat).toContain('alter table public.banners enable row level security')
    expect(flat).toMatch(/on public\.banners for select to anon, authenticated using \(is_active = true\)/)
    for (const op of ['insert', 'update', 'delete']) {
      expect(flat).toMatch(new RegExp(`on public\\.banners for ${op} to authenticated .*?is_admin\\(\\)`))
    }
  })

  it('set_updated_at tiene search_path fijo', () => {
    expect(flat).toMatch(/function public\.set_updated_at\(\) returns trigger language plpgsql set search_path = public/)
  })

  it('store_settings: fila única, lectura pública y solo is_admin() actualiza', () => {
    expect(flat).toContain('create table if not exists public.store_settings')
    expect(flat).toContain('id int primary key default 1 check (id = 1)')
    expect(flat).toContain('usd_exchange_rate numeric(10,4) not null default 3.75 check (usd_exchange_rate > 0)')
    expect(flat).toMatch(/insert into public\.store_settings \(id, usd_exchange_rate\) values \(1, 3\.75\) on conflict \(id\) do nothing/)
    expect(flat).toContain('alter table public.store_settings enable row level security')
    expect(flat).toContain('revoke insert, delete, truncate on public.store_settings from anon, authenticated')
    expect(flat).toMatch(/on public\.store_settings for select to anon, authenticated using \(true\)/)
    expect(flat).toMatch(/on public\.store_settings for update to authenticated using \(public\.is_admin\(\)\) with check \(public\.is_admin\(\)\)/)
    expect(flat).not.toMatch(/on public\.store_settings for (insert|delete)/)
  })

  it('products tiene las traducciones opcionales al inglés', () => {
    for (const col of ['title_en', 'extras_en', 'condition_en']) {
      expect(flat).toContain(`alter table public.products add column if not exists ${col} text`)
    }
  })

  it('la migración de la Fase 3 coincide con schema.sql', () => {
    const migration = readFileSync(resolve(process.cwd(), 'supabase/migrations/20261128150000_store_settings_i18n.sql'), 'utf8')
      .replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').toLowerCase()
    for (const piece of [
      'create table if not exists public.store_settings',
      'revoke insert, delete, truncate on public.store_settings from anon, authenticated',
      'create policy "store_settings_admin_update" on public.store_settings for update to authenticated using (public.is_admin()) with check (public.is_admin())',
      'alter table public.products add column if not exists title_en text',
    ]) {
      expect(migration).toContain(piece)
      expect(flat).toContain(piece)
    }
  })
})
