-- 1) Licencia dinámica: products.license_type es el slug de un filtro del grupo "licencia" de catalog_filters.
--    * Una clave foránea reemplaza al CHECK fijo: una licencia creada en /admin sirve al instante, y no se puede borrar
--      ni cambiar de slug una que tenga productos. El nombre visible se cambia libremente (no toca products).
--    * license_group es constante: solo existe para que la clave apunte al grupo correcto.
--    * 'replica' pasa a 'remasterizado' (el gestor ya lo renombró). is_original (legado) sigue en false para ambos.
-- 2) Código editable: 3 a 32 mayúsculas, números y guiones. Sin código, se generan 8 dígitos como siempre.
--    * Reemplaza el bloqueo products_lock_code. UNIQUE (code) sigue activo. Los códigos antiguos con otro formato
--      ("COD. PK1500") se conservan mientras no se editen.
-- Idempotente.

update public.catalog_filters set slug = 'remasterizado', name_es = 'Remasterizado', name_en = 'Remastered'
where filter_group = 'licencia' and slug = 'replica'
  and not exists (select 1 from public.catalog_filters where filter_group = 'licencia' and slug = 'remasterizado');
insert into public.catalog_filters (filter_group, slug, name_es, name_en, sort_order)
values ('licencia', 'remasterizado', 'Remasterizado', 'Remastered', 20)
on conflict (filter_group, slug) do nothing;

create or replace function public.products_sync_license()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (tg_op = 'INSERT' and new.license_type is null)
     or (tg_op = 'UPDATE'
         and new.license_type is not distinct from old.license_type
         and new.is_original is distinct from old.is_original) then
    new.license_type := case new.is_original when true then 'original' when false then 'remasterizado' end;
  end if;
  -- Una pestaña del panel abierta con la versión anterior todavía manda 'replica'
  if new.license_type = 'replica' and not exists (
    select 1 from public.catalog_filters where filter_group = 'licencia' and slug = 'replica'
  ) then
    new.license_type := 'remasterizado';
  end if;
  new.is_original := case when new.license_type = 'original' then true
                          when new.license_type in ('remasterizado', 'replica') then false end;
  return new;
end;
$$;

alter table public.products drop constraint if exists products_license_type_check;

-- Solo cambia 'replica'; si cualquier otro conteo variara, se deshace todo.
do $$
declare
  v_before jsonb;
  v_after jsonb;
begin
  select coalesce(jsonb_object_agg(k, n), '{}') into v_before from (
    select case license_type when 'replica' then 'remasterizado' else coalesce(license_type, '(null)') end as k, count(*) as n
    from public.products group by 1) s;
  update public.products set license_type = 'remasterizado' where license_type = 'replica';
  select coalesce(jsonb_object_agg(k, n), '{}') into v_after from (
    select coalesce(license_type, '(null)') as k, count(*) as n from public.products group by 1) s;
  if v_before <> v_after then
    raise exception 'La migración de licencias cambió productos que no debía: % → %', v_before, v_after;
  end if;
end;
$$;

-- Bases nuevas: la semilla de schema.sql todavía crea el filtro 'replica'
delete from public.catalog_filters where filter_group = 'licencia' and slug = 'replica';

alter table public.products
  add column if not exists license_group text generated always as ('licencia') stored;
alter table public.products drop constraint if exists products_license_type_fkey;
alter table public.products add constraint products_license_type_fkey
  foreign key (license_group, license_type) references public.catalog_filters (filter_group, slug);
create index if not exists products_license_type_idx on public.products (license_type);

create or replace function public.products_assign_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.code := upper(btrim(coalesce(new.code, '')));
  if tg_op = 'INSERT' and new.code = '' then
    new.code := public.next_product_code();
  elsif new.code !~ '^[A-Z0-9]+(-[A-Z0-9]+)*$' or char_length(new.code) not between 3 and 32 then
    raise exception 'El código «%» no es válido: usa de 3 a 32 letras, números o guiones, sin espacios.', new.code
      using errcode = '23514';
  end if;
  new.code_is_temp := false;
  return new;
end;
$$;
revoke execute on function public.products_assign_code() from public, anon, authenticated;

drop trigger if exists products_lock_code on public.products;
drop function if exists public.products_lock_code();
drop trigger if exists products_change_code on public.products;
create trigger products_change_code
  before update on public.products
  for each row when (new.code is distinct from old.code)
  execute function public.products_assign_code();
