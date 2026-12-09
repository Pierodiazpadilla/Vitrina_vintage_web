-- Fase 1: taxonomía administrable (categorías, subcategorías, filtros), metadatos de producto y apariencia global.
-- Idempotente. products.category sigue siendo el slug de texto, ahora con FK a categories.slug
-- (on update cascade: renombrar un slug arrastra a sus productos; borrar una categoría con productos se rechaza).

-- ─────────────────────────── categories ───────────────────────────
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name_es text not null check (char_length(btrim(name_es)) between 1 and 80),
  name_en text check (name_en is null or char_length(name_en) <= 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists categories_active_order_idx on public.categories (is_active, sort_order);

drop trigger if exists categories_set_updated_at on public.categories;
create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- Categorías actuales: sin "Anime"; "Mundiales y Fútbol" pasa a "Fútbol" (mismo slug: sus productos se conservan).
insert into public.categories (slug, name_es, name_en, sort_order) values
  ('dragon-ball', 'Dragon Ball', 'Dragon Ball', 10),
  ('pokemon', 'Pokémon', 'Pokémon', 20),
  ('caballeros-del-zodiaco', 'Caballeros del Zodiaco', 'Saint Seiya', 30),
  ('digimon', 'Digimon', 'Digimon', 40),
  ('futbol', 'Fútbol', 'Football', 50),
  ('variado', 'Variados', 'Assorted', 60)
on conflict (slug) do nothing;

update public.categories set name_es = 'Fútbol', name_en = 'Football'
where slug = 'futbol' and name_es = 'Mundiales y Fútbol';

-- Productos de "Anime" (o de cualquier slug que ya no exista) pasan a Variados antes de crear la FK.
update public.products set category = 'variado'
where category not in (select slug from public.categories);
delete from public.categories where slug = 'anime';

alter table public.products drop constraint if exists products_category_fkey;
alter table public.products
  add constraint products_category_fkey foreign key (category)
  references public.categories (slug) on update cascade on delete restrict;

-- ─────────────────────────── subcategories ───────────────────────────
create table if not exists public.subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  name_es text not null check (char_length(btrim(name_es)) between 1 and 80),
  name_en text check (name_en is null or char_length(name_en) <= 80),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subcategories_category_slug_key unique (category_id, slug)
);

create index if not exists subcategories_category_order_idx on public.subcategories (category_id, sort_order);

drop trigger if exists subcategories_set_updated_at on public.subcategories;
create trigger subcategories_set_updated_at
  before update on public.subcategories
  for each row execute function public.set_updated_at();

insert into public.subcategories (category_id, slug, name_es, name_en, sort_order)
select c.id, v.slug, v.name_es, v.name_en, v.sort_order
from public.categories c
cross join (values ('para-ella', 'Para ella', 'For her', 10), ('musical', 'Musical', 'Music', 20)) as v (slug, name_es, name_en, sort_order)
where c.slug = 'variado'
on conflict (category_id, slug) do nothing;

-- ─────────────────────────── catalog_filters ───────────────────────────
-- filter_group agrupa los filtros en la tienda (estado, licencia, época, tipo…). Texto libre en minúsculas.
create table if not exists public.catalog_filters (
  id uuid primary key default gen_random_uuid(),
  name_es text not null check (char_length(btrim(name_es)) between 1 and 80),
  name_en text check (name_en is null or char_length(name_en) <= 80),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  filter_group text not null default 'general' check (filter_group ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint catalog_filters_group_slug_key unique (filter_group, slug)
);

create index if not exists catalog_filters_group_order_idx on public.catalog_filters (filter_group, sort_order);

drop trigger if exists catalog_filters_set_updated_at on public.catalog_filters;
create trigger catalog_filters_set_updated_at
  before update on public.catalog_filters
  for each row execute function public.set_updated_at();

-- Los filtros que ya usa la tienda (etiquetas de estado, licencia y época), ahora editables.
insert into public.catalog_filters (filter_group, slug, name_es, name_en, sort_order) values
  ('estado', 'sellado', 'Sellado', 'Sealed', 10),
  ('estado', 'completo', 'Completo', 'Complete', 20),
  ('estado', 'set-a-pegar', 'Set a pegar', 'Sticker set to paste', 30),
  ('estado', 'incompleto', 'Incompleto', 'Incomplete', 40),
  ('estado', 'tapa-dura', 'Tapa dura', 'Hardcover', 50),
  ('estado', 'tapa-blanda', 'Tapa blanda', 'Softcover', 60),
  ('estado', 'vacio', 'Álbum vacío', 'Empty album', 70),
  ('estado', 'combo', 'Combo', 'Bundle', 80),
  ('estado', 'sobres', 'Sobres', 'Packs', 90),
  ('licencia', 'original', 'Original', 'Original', 10),
  ('licencia', 'replica', 'Réplica', 'Replica', 20),
  ('licencia', 'licenciado', 'Licenciado', 'Licensed', 30),
  ('epoca', 'retro', 'Retro', 'Retro', 10),
  ('epoca', 'moderna', 'Moderna', 'Modern', 20)
on conflict (filter_group, slug) do nothing;

-- ─────────────────────────── products: nuevas columnas ───────────────────────────
alter table public.products
  add column if not exists subcategory_id uuid references public.subcategories (id) on delete set null;
alter table public.products add column if not exists filter_ids uuid[] not null default '{}';
alter table public.products
  add column if not exists product_type text not null default 'album'
    check (product_type in ('album', 'tazo', 'carta', 'otro'));
alter table public.products add column if not exists is_most_requested boolean not null default false;

create index if not exists products_subcategory_idx on public.products (subcategory_id);
create index if not exists products_filter_ids_idx on public.products using gin (filter_ids);
create index if not exists products_most_requested_idx on public.products (is_most_requested) where is_most_requested;

-- Los productos existentes reciben los filtros equivalentes a sus etiquetas, licencia y época (solo si aún no tienen).
update public.products p
set filter_ids = coalesce((
  select array_agg(f.id order by f.filter_group, f.sort_order)
  from public.catalog_filters f
  where (f.filter_group = 'estado' and f.slug = any (p.tags))
     or (f.filter_group = 'licencia' and f.slug = p.license_type)
     or (f.filter_group = 'epoca' and f.slug = p.era)
), '{}')
where p.filter_ids = '{}';

-- La subcategoría debe pertenecer a la categoría del producto.
create or replace function public.products_check_subcategory()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.subcategory_id is not null and not exists (
    select 1 from public.subcategories s join public.categories c on c.id = s.category_id
    where s.id = new.subcategory_id and c.slug = new.category
  ) then
    raise exception 'La subcategoría no pertenece a la categoría %', new.category using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists products_check_subcategory on public.products;
create trigger products_check_subcategory
  before insert or update of category, subcategory_id on public.products
  for each row execute function public.products_check_subcategory();

-- Al borrar un filtro se quita de los productos que lo tenían (filter_ids no admite FK).
create or replace function public.catalog_filters_cleanup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.products set filter_ids = array_remove(filter_ids, old.id) where old.id = any (filter_ids);
  return old;
end;
$$;

revoke execute on function public.catalog_filters_cleanup() from public, anon, authenticated;

drop trigger if exists catalog_filters_cleanup on public.catalog_filters;
create trigger catalog_filters_cleanup
  after delete on public.catalog_filters
  for each row execute function public.catalog_filters_cleanup();

-- ─────────────────────────── store_settings: apariencia ───────────────────────────
alter table public.store_settings
  add column if not exists mascot_variant text not null default 'christmas'
    check (mascot_variant in ('christmas', 'normal'));
alter table public.store_settings add column if not exists background_image_url text;

-- ─────────────────────────── RLS de la taxonomía ───────────────────────────
alter table public.categories enable row level security;
alter table public.subcategories enable row level security;
alter table public.catalog_filters enable row level security;

-- Segunda barrera además de la RLS: anon solo lee.
revoke all on public.categories, public.subcategories, public.catalog_filters from anon, authenticated;
grant select on public.categories, public.subcategories, public.catalog_filters to anon, authenticated;
grant insert, update, delete on public.categories, public.subcategories, public.catalog_filters to authenticated;

drop policy if exists "categories_public_read" on public.categories;
create policy "categories_public_read" on public.categories
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "categories_admin_read" on public.categories;
create policy "categories_admin_read" on public.categories
  for select to authenticated
  using (public.is_admin());

drop policy if exists "categories_admin_insert" on public.categories;
create policy "categories_admin_insert" on public.categories
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "categories_admin_update" on public.categories;
create policy "categories_admin_update" on public.categories
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "categories_admin_delete" on public.categories;
create policy "categories_admin_delete" on public.categories
  for delete to authenticated
  using (public.is_admin());

drop policy if exists "subcategories_public_read" on public.subcategories;
create policy "subcategories_public_read" on public.subcategories
  for select to anon, authenticated
  using (is_active = true and exists (select 1 from public.categories c where c.id = category_id and c.is_active = true));

drop policy if exists "subcategories_admin_read" on public.subcategories;
create policy "subcategories_admin_read" on public.subcategories
  for select to authenticated
  using (public.is_admin());

drop policy if exists "subcategories_admin_insert" on public.subcategories;
create policy "subcategories_admin_insert" on public.subcategories
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "subcategories_admin_update" on public.subcategories;
create policy "subcategories_admin_update" on public.subcategories
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "subcategories_admin_delete" on public.subcategories;
create policy "subcategories_admin_delete" on public.subcategories
  for delete to authenticated
  using (public.is_admin());

drop policy if exists "catalog_filters_public_read" on public.catalog_filters;
create policy "catalog_filters_public_read" on public.catalog_filters
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "catalog_filters_admin_read" on public.catalog_filters;
create policy "catalog_filters_admin_read" on public.catalog_filters
  for select to authenticated
  using (public.is_admin());

drop policy if exists "catalog_filters_admin_insert" on public.catalog_filters;
create policy "catalog_filters_admin_insert" on public.catalog_filters
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "catalog_filters_admin_update" on public.catalog_filters;
create policy "catalog_filters_admin_update" on public.catalog_filters
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "catalog_filters_admin_delete" on public.catalog_filters;
create policy "catalog_filters_admin_delete" on public.catalog_filters
  for delete to authenticated
  using (public.is_admin());
