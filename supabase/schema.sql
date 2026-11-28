-- Vitrina Vintage — esquema de Supabase
-- Idempotente: se puede ejecutar varias veces en el SQL editor.
-- Spec: docs/superpowers/specs/2026-11-24-vitrina-vintage-web-design.md §5

create extension if not exists pgcrypto;

-- ─────────────────────────── products ───────────────────────────
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  code_is_temp boolean not null default false,
  title text not null,
  price numeric(10,2),
  discount_percent smallint not null default 0 check (discount_percent between 0 and 90),
  category text not null,
  is_original boolean,
  era text check (era in ('retro','moderna')),
  condition text,
  tags text[] not null default '{}',
  editorial text,
  year smallint,
  extras text,
  variants jsonb not null default '[]',
  featured_rank smallint,
  stock integer not null default 1 check (stock >= 0),
  is_preorder boolean not null default false,
  preorder_eta text,
  images jsonb not null default '[]',
  image_url text,
  status text not null default 'draft' check (status in ('draft','published','sold','hidden')),
  raw_ocr_text text,
  ocr_warnings text[] not null default '{}',
  source_files text[] not null default '{}',
  file_hashes text[] not null default '{}',
  source_key text,
  admin_edited boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  -- Traducciones opcionales al inglés (vacías = la tienda muestra el español)
  title_en text,
  extras_en text,
  condition_en text
);

-- Bases creadas antes de la Fase 3 (supabase/migrations/20261128150000_store_settings_i18n.sql)
alter table public.products add column if not exists title_en text;
alter table public.products add column if not exists extras_en text;
alter table public.products add column if not exists condition_en text;

create index if not exists products_file_hashes_idx on public.products using gin (file_hashes);
create index if not exists products_source_key_idx on public.products (source_key);
create index if not exists products_status_idx on public.products (status);
create index if not exists products_category_idx on public.products (category);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ─────────────────────────── admin_users ───────────────────────────
-- Única fuente de verdad de quién es admin. Sin políticas de escritura: nadie se auto-registra desde la web.
-- Ver supabase/migrations/20261128120000_admin_users.sql
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ─────────────────────────── RLS ───────────────────────────
alter table public.products enable row level security;
alter table public.admin_users enable row level security;

drop policy if exists "products_public_read" on public.products;
create policy "products_public_read" on public.products
  for select to anon, authenticated
  using (status in ('published','sold'));

drop policy if exists "products_admin_read" on public.products;
create policy "products_admin_read" on public.products
  for select to authenticated
  using (public.is_admin());

drop policy if exists "catalog_public_select" on storage.objects;
create policy "catalog_public_select" on storage.objects
  for select
  using (bucket_id = 'catalog');
  
drop policy if exists "products_admin_insert" on public.products;
create policy "products_admin_insert" on public.products
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "products_admin_update" on public.products;
create policy "products_admin_update" on public.products
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "products_admin_delete" on public.products;
create policy "products_admin_delete" on public.products
  for delete to authenticated
  using (public.is_admin());

drop policy if exists "admin_users_self_read" on public.admin_users;
create policy "admin_users_self_read" on public.admin_users
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ─────────────────────────── banners ───────────────────────────
-- Banners promocionales (/admin/banners). Imágenes en catalog/banners/ (políticas de Storage de abajo).
create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  title text,
  subtitle text,
  image_url text not null,
  link_url text check (link_url is null or link_url ~ '^(/[^/]|/$|https?://)'),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists banners_active_order_idx on public.banners (is_active, sort_order);

drop trigger if exists banners_set_updated_at on public.banners;
create trigger banners_set_updated_at
  before update on public.banners
  for each row execute function public.set_updated_at();

alter table public.banners enable row level security;

-- Visitantes: solo lectura (la RLS además filtra a los activos). Segunda barrera además de la RLS.
revoke insert, update, delete, truncate, references, trigger on public.banners from anon;

drop policy if exists "banners_public_read" on public.banners;
create policy "banners_public_read" on public.banners
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "banners_admin_read" on public.banners;
create policy "banners_admin_read" on public.banners
  for select to authenticated
  using (public.is_admin());

drop policy if exists "banners_admin_insert" on public.banners;
create policy "banners_admin_insert" on public.banners
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "banners_admin_update" on public.banners;
create policy "banners_admin_update" on public.banners
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "banners_admin_delete" on public.banners;
create policy "banners_admin_delete" on public.banners
  for delete to authenticated
  using (public.is_admin());

-- ─────────────────────────── store_settings ───────────────────────────
-- Configuración de la tienda en una sola fila (id = 1): tipo de cambio fijo PEN → USD (/admin/configuracion).
-- Ver supabase/migrations/20261128150000_store_settings_i18n.sql
create table if not exists public.store_settings (
  id int primary key default 1 check (id = 1),
  usd_exchange_rate numeric(10,4) not null default 3.75 check (usd_exchange_rate > 0),
  updated_at timestamptz default now()
);

insert into public.store_settings (id, usd_exchange_rate)
values (1, 3.75)
on conflict (id) do nothing;

drop trigger if exists store_settings_set_updated_at on public.store_settings;
create trigger store_settings_set_updated_at
  before update on public.store_settings
  for each row execute function public.set_updated_at();

alter table public.store_settings enable row level security;

-- Nadie crea ni borra la fila desde el cliente; anon solo lee. Segunda barrera además de la RLS.
revoke insert, delete, truncate on public.store_settings from anon, authenticated;
revoke update, references, trigger on public.store_settings from anon;
grant select on public.store_settings to anon, authenticated;

drop policy if exists "store_settings_public_read" on public.store_settings;
create policy "store_settings_public_read" on public.store_settings
  for select to anon, authenticated
  using (true);

drop policy if exists "store_settings_admin_update" on public.store_settings;
create policy "store_settings_admin_update" on public.store_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ─────────────────────────── Storage ───────────────────────────
insert into storage.buckets (id, name, public)
values ('catalog', 'catalog', true)
on conflict (id) do nothing;

drop policy if exists "catalog_admin_insert" on storage.objects;
create policy "catalog_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'catalog' and public.is_admin());

drop policy if exists "catalog_admin_update" on storage.objects;
create policy "catalog_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'catalog' and public.is_admin())
  with check (bucket_id = 'catalog' and public.is_admin());

drop policy if exists "catalog_admin_delete" on storage.objects;
create policy "catalog_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'catalog' and public.is_admin());

-- ─────────────────────────── Pasos manuales (una sola vez) ───────────────────────────
-- 1. Authentication → Providers → Email: desactivar "Allow new users to sign up".
-- 2. Authentication → Users → "Add user": crear el usuario del dueño (email + contraseña).
-- 3. Copiar su UUID y ejecutar:
--      insert into public.admin_users (user_id, email) values ('<uuid-del-usuario>', '<correo>');
-- 4. Verificar: node scripts/verify-rls.mjs  → debe imprimir "RLS OK".
