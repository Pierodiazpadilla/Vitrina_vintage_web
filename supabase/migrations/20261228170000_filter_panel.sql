-- Panel "Filtros" administrable, paso 1 de 2 (aditivo: la web publicada sigue funcionando igual).
--   * filter_groups: los grupos del panel lateral (nombre, orden, visible). `source` dice de qué campo del producto
--     salen sus opciones; los grupos creados en /admin son 'custom' (products.filter_ids) o rangos ('year', 'price').
--   * catalog_filters: subopciones (parent_id), rangos (range_min / range_max, null = extremo abierto) e in_panel.
--   * Ocultar = in_panel false: sale del panel lateral, pero el nombre se sigue leyendo (fichas y enlaces antiguos).
--   * Niveles: grupo → opción → subopción. Una subopción se asigna con products.filter_ids, nunca como license_type.
--   * Nada en uso se puede borrar, sea cual sea el estado del producto (publicado, borrador, vendido u oculto).
-- products no cambia: si algún conteo variara, se deshace todo. Reversión: supabase/rollbacks/20261228170000_filter_panel.sql
-- Idempotente.

drop table if exists pg_temp.vv_filter_counts;
create temporary table vv_filter_counts as
  select coalesce(license_type, '(null)') as license, coalesce(era, '(null)') as era, status, year, tags, filter_ids, subcategory_id, count(*) as n
  from public.products group by 1, 2, 3, 4, 5, 6, 7;

-- ─────────────────────────── Grupos ───────────────────────────
create table if not exists public.filter_groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_es text not null check (char_length(btrim(name_es)) between 1 and 80),
  name_en text check (name_en is null or char_length(name_en) <= 80),
  source text not null default 'custom'
    check (source in ('category', 'license', 'era', 'year', 'tags', 'purchase', 'price', 'custom')),
  is_system boolean not null default false,
  sort_order integer not null default 0,
  in_panel boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint filter_groups_custom_source_check check (is_system or source in ('custom', 'year', 'price'))
);

drop trigger if exists filter_groups_set_updated_at on public.filter_groups;
create trigger filter_groups_set_updated_at
  before update on public.filter_groups
  for each row execute function public.set_updated_at();

alter table public.catalog_filters
  add column if not exists parent_id uuid references public.catalog_filters (id) on delete cascade,
  add column if not exists range_min integer,
  add column if not exists range_max integer,
  add column if not exists in_panel boolean not null default true;
create index if not exists catalog_filters_parent_idx on public.catalog_filters (parent_id);

alter table public.catalog_filters drop constraint if exists catalog_filters_range_check;
alter table public.catalog_filters add constraint catalog_filters_range_check
  check (range_min is null or range_max is null or range_min <= range_max);

-- El panel público nunca mostró estas dos; solo la primera vez, para no pisar lo que se elija después en /admin
update public.catalog_filters set in_panel = false
where filter_group = 'estado' and slug in ('incompleto', 'vacio')
  and not exists (select 1 from public.filter_groups where slug = 'estado');

insert into public.filter_groups (slug, name_es, name_en, source, is_system, sort_order, in_panel) values
  ('categoria', 'Categoría', 'Category', 'category', true, 10, true),
  ('licencia', 'Edición', 'Edition', 'license', true, 20, true),
  ('epoca', 'Época', 'Era', 'era', true, 30, false),
  ('anio', 'Año', 'Year', 'year', true, 40, true),
  ('estado', 'Estado', 'Condition', 'tags', true, 50, true),
  ('compra', 'Compra', 'Purchase', 'purchase', true, 60, true),
  ('precio', 'Precio', 'Price', 'price', true, 70, true)
on conflict (slug) do nothing;

-- Grupos que ya se hubieran creado a mano en el gestor
insert into public.filter_groups (slug, name_es, sort_order)
select distinct f.filter_group, initcap(replace(f.filter_group, '-', ' ')), 100
from public.catalog_filters f
on conflict (slug) do nothing;

alter table public.catalog_filters drop constraint if exists catalog_filters_group_fkey;
alter table public.catalog_filters add constraint catalog_filters_group_fkey
  foreign key (filter_group) references public.filter_groups (slug) on delete cascade;

insert into public.catalog_filters (filter_group, slug, name_es, name_en, sort_order, range_min, range_max) values
  ('anio', 'antes-de-1990', 'Antes de 1990', 'Before 1990', 10, null, 1989),
  ('anio', '1990-1999', '1990–1999', '1990–1999', 20, 1990, 1999),
  ('anio', '2000-2009', '2000–2009', '2000–2009', 30, 2000, 2009),
  ('anio', '2010-2019', '2010–2019', '2010–2019', 40, 2010, 2019),
  ('anio', '2020-en-adelante', '2020+', '2020+', 50, 2020, null),
  ('compra', 'preventas', 'Solo preventas', 'Pre-orders only', 10, null, null),
  ('compra', 'ofertas', 'Ofertas', 'Deals', 20, null, null)
on conflict (filter_group, slug) do nothing;

-- ─────────────────────────── Reglas ───────────────────────────

-- Jerarquía: grupo → opción → subopción (3 niveles). Con el padre obligado a ser de primer nivel no puede haber ciclos.
create or replace function public.catalog_filters_check_tree()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent public.catalog_filters;
begin
  if tg_op = 'UPDATE' and (new.slug <> old.slug or new.filter_group <> old.filter_group) then
    raise exception 'El slug y el grupo de un filtro no se pueden cambiar: los usan los productos y los enlaces.' using errcode = '23514';
  end if;
  if new.parent_id is null then
    return new;
  end if;
  if new.parent_id = new.id then
    raise exception 'Un filtro no puede estar dentro de sí mismo.' using errcode = '23514';
  end if;
  select * into v_parent from public.catalog_filters where id = new.parent_id;
  if not found or v_parent.filter_group <> new.filter_group then
    raise exception 'El subfiltro debe estar en el mismo grupo que su opción.' using errcode = '23514';
  end if;
  if v_parent.parent_id is not null or exists (select 1 from public.catalog_filters where parent_id = new.id) then
    raise exception 'El panel admite 3 niveles: grupo, opción y subfiltro.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.filter_groups where slug = new.filter_group and source in ('license', 'tags', 'custom')) then
    raise exception 'Este grupo no admite subfiltros.' using errcode = '23514';
  end if;
  if (new.filter_group = 'licencia' and exists (select 1 from public.products where license_type = new.slug))
     or (new.filter_group = 'estado' and exists (select 1 from public.products where new.slug = any (tags))) then
    raise exception 'Hay productos con «%» como opción principal: no puede pasar a ser un subfiltro.', new.name_es using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists catalog_filters_check_tree on public.catalog_filters;
create trigger catalog_filters_check_tree
  before insert or update on public.catalog_filters
  for each row execute function public.catalog_filters_check_tree();

-- license_type es siempre una opción de primer nivel ("Licenciado"), nunca una subopción ("Navarrete")
create or replace function public.products_check_license_level()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1 from public.catalog_filters
    where filter_group = 'licencia' and slug = new.license_type and parent_id is not null
  ) then
    raise exception '«%» es un subfiltro: elige primero su opción principal.', new.license_type using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Después de products_sync_license (orden alfabético: "products_t…"), que puede reescribir license_type
drop trigger if exists products_top_level_license on public.products;
create trigger products_top_level_license
  before insert or update on public.products
  for each row when (new.license_type is not null)
  execute function public.products_check_license_level();

-- Productos (en cualquier estado) que usan un filtro o alguno de sus subfiltros
create or replace function public.catalog_filter_usage(p_filter public.catalog_filters)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(*) from public.products p
  where case
    when exists (select 1 from public.filter_groups g where g.slug = p_filter.filter_group and g.source in ('category', 'year', 'price', 'purchase'))
      then false
    else p.filter_ids && (array(select c.id from public.catalog_filters c where c.parent_id = p_filter.id) || p_filter.id)
      or (p_filter.parent_id is null and (
        (p_filter.filter_group = 'licencia' and p.license_type = p_filter.slug)
        or (p_filter.filter_group = 'epoca' and p.era = p_filter.slug)
        or (p_filter.filter_group = 'estado' and p_filter.slug = any (p.tags))))
  end;
$$;

create or replace function public.catalog_filters_guard_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used bigint := public.catalog_filter_usage(old);
begin
  if v_used > 0 then
    raise exception '«%» está en uso en % producto(s): quítalo de ellos antes de eliminarlo, u ocúltalo.', old.name_es, v_used using errcode = '23503';
  end if;
  return old;
end;
$$;

drop trigger if exists catalog_filters_guard_delete on public.catalog_filters;
create trigger catalog_filters_guard_delete
  before delete on public.catalog_filters
  for each row execute function public.catalog_filters_guard_delete();

create or replace function public.filter_groups_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  if tg_op = 'UPDATE' then
    if new.slug <> old.slug or new.source <> old.source or new.is_system <> old.is_system then
      raise exception 'El slug y el tipo de un grupo no se pueden cambiar.' using errcode = '23514';
    end if;
    return new;
  end if;
  if old.is_system then
    raise exception '«%» es un grupo del sistema: se puede ocultar, pero no eliminar.', old.name_es using errcode = '23503';
  end if;
  -- antes de que ON DELETE CASCADE toque sus opciones
  select f.name_es into v_name from public.catalog_filters f
  where f.filter_group = old.slug and public.catalog_filter_usage(f) > 0
  order by f.sort_order limit 1;
  if found then
    raise exception 'El grupo «%» tiene opciones en uso («%»): quítalas de los productos antes de eliminarlo, u ocúltalo.', old.name_es, v_name using errcode = '23503';
  end if;
  return old;
end;
$$;

drop trigger if exists filter_groups_guard on public.filter_groups;
create trigger filter_groups_guard
  before update or delete on public.filter_groups
  for each row execute function public.filter_groups_guard();

create or replace function public.subcategories_guard_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used bigint;
begin
  select count(*) into v_used from public.products where subcategory_id = old.id;
  if v_used > 0 then
    raise exception '«%» está en uso en % producto(s): quítala de ellos antes de eliminarla, o desactívala.', old.name_es, v_used using errcode = '23503';
  end if;
  return old;
end;
$$;

drop trigger if exists subcategories_guard_delete on public.subcategories;
create trigger subcategories_guard_delete
  before delete on public.subcategories
  for each row execute function public.subcategories_guard_delete();

revoke execute on function public.catalog_filters_check_tree() from public, anon, authenticated;
revoke execute on function public.products_check_license_level() from public, anon, authenticated;
revoke execute on function public.catalog_filter_usage(public.catalog_filters) from public, anon, authenticated;
revoke execute on function public.catalog_filters_guard_delete() from public, anon, authenticated;
revoke execute on function public.filter_groups_guard() from public, anon, authenticated;
revoke execute on function public.subcategories_guard_delete() from public, anon, authenticated;

-- ─────────────────────────── Permisos ───────────────────────────
-- El público lee también los grupos ocultos (solo nombre y orden): la tienda decide qué mostrar con in_panel
alter table public.filter_groups enable row level security;
revoke all on public.filter_groups from anon, authenticated;
grant select on public.filter_groups to anon, authenticated;
grant insert, update, delete on public.filter_groups to authenticated;

drop policy if exists "filter_groups_public_read" on public.filter_groups;
create policy "filter_groups_public_read" on public.filter_groups
  for select to anon, authenticated using (true);
drop policy if exists "filter_groups_admin_insert" on public.filter_groups;
create policy "filter_groups_admin_insert" on public.filter_groups
  for insert to authenticated with check (public.is_admin());
drop policy if exists "filter_groups_admin_update" on public.filter_groups;
create policy "filter_groups_admin_update" on public.filter_groups
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "filter_groups_admin_delete" on public.filter_groups;
create policy "filter_groups_admin_delete" on public.filter_groups
  for delete to authenticated using (public.is_admin());

-- ─────────────────────────── Comprobación ───────────────────────────
do $$
begin
  if exists (
    (select coalesce(license_type, '(null)'), coalesce(era, '(null)'), status, year, tags, filter_ids, subcategory_id, count(*)
     from public.products group by 1, 2, 3, 4, 5, 6, 7
     except select * from vv_filter_counts)
    union all
    (select * from vv_filter_counts
     except select coalesce(license_type, '(null)'), coalesce(era, '(null)'), status, year, tags, filter_ids, subcategory_id, count(*)
     from public.products group by 1, 2, 3, 4, 5, 6, 7)
  ) then
    raise exception 'La migración del panel de filtros cambió productos que no debía: se deshace todo.';
  end if;
end;
$$;
drop table pg_temp.vv_filter_counts;
