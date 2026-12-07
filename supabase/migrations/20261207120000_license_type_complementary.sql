-- Licencia de 3 opciones y productos complementarios.
--
-- license_type es la fuente de verdad ('original' | 'replica' | 'licenciado'). is_original queda como
-- columna legada sincronizada por trigger: el importador (scripts/lib/upsertPlan.mjs) aún la escribe.
--   original → true · replica → false · licenciado → null (el booleano no lo puede expresar)
-- Si una escritura cambia solo is_original, el trigger deriva license_type de él.

alter table public.products
  add column if not exists license_type text
    check (license_type in ('original', 'replica', 'licenciado'));

alter table public.products
  add column if not exists complementary_product_ids uuid[] not null default '{}';

alter table public.products drop constraint if exists products_complementary_not_self;
alter table public.products
  add constraint products_complementary_not_self check (not (id = any (complementary_product_ids)));

-- Registros existentes
update public.products
set license_type = case is_original when true then 'original' when false then 'replica' end
where license_type is null and is_original is not null;

create or replace function public.products_sync_license()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.license_type is not distinct from old.license_type
     and new.is_original is distinct from old.is_original then
    new.license_type := case new.is_original when true then 'original' when false then 'replica' end;
  elsif tg_op = 'INSERT' and new.license_type is null then
    new.license_type := case new.is_original when true then 'original' when false then 'replica' end;
  end if;
  new.is_original := case new.license_type when 'original' then true when 'replica' then false end;
  return new;
end;
$$;

drop trigger if exists products_sync_license on public.products;
create trigger products_sync_license
  before insert or update on public.products
  for each row execute function public.products_sync_license();
