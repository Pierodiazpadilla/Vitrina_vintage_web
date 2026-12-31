-- Estado administrable (Nuevo, Usado…) y Procedencia del producto.
--   product_conditions = opciones del selector "Estado". products.condition guarda su slug, que nunca cambia: renombrar
--     una opción llega a todos los productos sin tocar ninguno. No es el grupo "estado" de catalog_filters: ese guarda
--     las Etiquetas (Sellado, Completo…).
--   Los textos anteriores de products.condition no se modifican. "NUEVO" cuenta como la opción "nuevo" porque se compara
--     sin mayúsculas, tildes ni espacios (condition_slug, igual que slugify en src/shared/taxonomy.js).
--   products.origin_country = país de procedencia (ISO 3166-1 alfa-2, "PE") o null. No tiene que ver con Edición (?orig=).
-- Aditiva: no cambia ningún producto. Aplicar ANTES de publicar la web que pide origin_country.
-- Reversión: supabase/rollbacks/20261231120000_product_conditions_origin.sql
-- Idempotente.
alter table public.products add column if not exists origin_country text;
alter table public.products drop constraint if exists products_origin_country_check;
alter table public.products add constraint products_origin_country_check
  check (origin_country is null or origin_country ~ '^[A-Z]{2}$');

create table if not exists public.product_conditions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_es text not null check (char_length(btrim(name_es)) between 1 and 80),
  name_en text check (name_en is null or char_length(name_en) <= 80),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists product_conditions_name_key on public.product_conditions (lower(btrim(name_es)));

drop trigger if exists product_conditions_set_updated_at on public.product_conditions;
create trigger product_conditions_set_updated_at
  before update on public.product_conditions
  for each row execute function public.set_updated_at();

-- Solo con la tabla vacía: volver a ejecutar esto no recupera una opción que se eliminó en /admin
insert into public.product_conditions (slug, name_es, name_en, sort_order)
select v.slug, v.name_es, v.name_en, v.sort_order
from (values ('nuevo', 'Nuevo', 'New', 10), ('usado', 'Usado', 'Used', 20)) as v (slug, name_es, name_en, sort_order)
where not exists (select 1 from public.product_conditions);

-- "Álbum vacío" → "album-vacio"
create or replace function public.condition_slug(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
    regexp_replace(lower(normalize(coalesce(p_value, ''), NFD)), U&'[\0300-\036F]', '', 'g'),
    '[^a-z0-9]+', '-', 'g'), '-');
$$;

-- El slug no cambia y no se elimina una opción en uso, sea cual sea el estado de publicación del producto
create or replace function public.product_conditions_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used bigint;
begin
  if tg_op = 'UPDATE' then
    if new.slug <> old.slug then
      raise exception 'El código de un estado no se puede cambiar: lo usan los productos.' using errcode = '23514';
    end if;
    return new;
  end if;
  select count(*) into v_used from public.products where public.condition_slug(condition) = old.slug;
  if v_used > 0 then
    raise exception '«%» está en uso en % producto(s): elige otro estado en ellos antes de eliminarlo.', old.name_es, v_used using errcode = '23503';
  end if;
  return old;
end;
$$;

drop trigger if exists product_conditions_guard on public.product_conditions;
create trigger product_conditions_guard
  before update or delete on public.product_conditions
  for each row execute function public.product_conditions_guard();

revoke execute on function public.condition_slug(text) from public, anon, authenticated;
revoke execute on function public.product_conditions_guard() from public, anon, authenticated;

alter table public.product_conditions enable row level security;
revoke all on public.product_conditions from anon, authenticated;
grant select on public.product_conditions to anon, authenticated;
grant insert, update, delete on public.product_conditions to authenticated;

drop policy if exists "product_conditions_public_read" on public.product_conditions;
create policy "product_conditions_public_read" on public.product_conditions
  for select to anon, authenticated using (true);
drop policy if exists "product_conditions_admin_insert" on public.product_conditions;
create policy "product_conditions_admin_insert" on public.product_conditions
  for insert to authenticated with check (public.is_admin());
drop policy if exists "product_conditions_admin_update" on public.product_conditions;
create policy "product_conditions_admin_update" on public.product_conditions
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "product_conditions_admin_delete" on public.product_conditions;
create policy "product_conditions_admin_delete" on public.product_conditions
  for delete to authenticated using (public.is_admin());
