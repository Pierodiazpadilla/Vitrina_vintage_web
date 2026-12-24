-- 1) Código de producto automático: 8 dígitos (10000000–99999999), único e inmutable.
--    * products_code_seq da el número; next_product_code() salta los que ya existan. Un número entregado y no usado
--      (formulario abandonado) se pierde a propósito: así nunca se repite.
--    * generate_product_code(): RPC solo para is_admin(); /admin lo usa para mostrar el código antes de guardar.
--    * BEFORE INSERT: sin código → lo asigna; con código → debe tener 8 dígitos (que sea único lo asegura
--      products_code_key, la restricción UNIQUE que la tabla tiene desde el inicio).
--    * BEFORE UPDATE: el código no cambia nunca, tampoco el de los productos antiguos (VR1704, PK1505, TMP-…), que
--      conservan el suyo para no romper /p/:code.
-- 2) video_url: enlace opcional ("Ver video" en la ficha). Misma regla que src/shared/video.js.
-- La RLS de products no cambia. Idempotente.
create sequence if not exists public.products_code_seq
  as bigint start with 10000000 minvalue 10000000 maxvalue 99999999 no cycle;
revoke all on sequence public.products_code_seq from public, anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.products'::regclass and contype = 'u' and pg_get_constraintdef(oid) = 'UNIQUE (code)'
  ) then
    alter table public.products add constraint products_code_key unique (code);
  end if;
end;
$$;

-- Interna: siguiente código libre. Sin permisos para el cliente.
create or replace function public.next_product_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  loop
    v_code := nextval('public.products_code_seq')::text;
    exit when not exists (select 1 from public.products where code = v_code);
  end loop;
  return v_code;
end;
$$;
revoke execute on function public.next_product_code() from public, anon, authenticated;

create or replace function public.generate_product_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador puede generar códigos de producto.' using errcode = '42501';
  end if;
  return public.next_product_code();
end;
$$;
revoke execute on function public.generate_product_code() from public, anon;
grant execute on function public.generate_product_code() to authenticated;

create or replace function public.products_assign_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.code := btrim(coalesce(new.code, ''));
  if new.code = '' then
    new.code := public.next_product_code();
  elsif new.code !~ '^[1-9][0-9]{7}$' then
    raise exception 'El código de un producto nuevo se genera solo y tiene 8 dígitos (llegó «%»).', new.code
      using errcode = '23514', hint = 'Recarga la página del panel o deja el código vacío.';
  end if;
  new.code_is_temp := false;
  return new;
end;
$$;
revoke execute on function public.products_assign_code() from public, anon, authenticated;

create or replace function public.products_lock_code()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'El código del producto (%) no se puede cambiar.', old.code using errcode = '23514';
end;
$$;
revoke execute on function public.products_lock_code() from public, anon, authenticated;

drop trigger if exists products_assign_code on public.products;
create trigger products_assign_code
  before insert on public.products
  for each row execute function public.products_assign_code();

drop trigger if exists products_lock_code on public.products;
create trigger products_lock_code
  before update on public.products
  for each row when (new.code is distinct from old.code)
  execute function public.products_lock_code();

alter table public.products add column if not exists video_url text;
alter table public.products drop constraint if exists products_video_url_check;
alter table public.products add constraint products_video_url_check
  check (video_url is null or video_url ~* '^https?://[^[:space:]]+$');
