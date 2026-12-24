-- Cambio de datos de UNA SOLA VEZ: los borradores con código temporal (TMP-…) pasan a un código de 8 dígitos.
--    * Los publicados con TMP-… conservan el suyo: su enlace /p/:code ya es público.
--    * Solo se apaga products_lock_code, y se reactiva en la misma transacción; UNIQUE (code) sigue activo.
--    * nextval directo: aquí no hay sesión de administrador para generate_product_code().
--    * Todo va en un único bloque: si algo falla, no cambia ningún código y el bloqueo queda como estaba.
-- No va en schema.sql: en una base nueva no hay códigos TMP-… (products_assign_code no los deja entrar).
do $$
declare
  r record;
  v_code text;
  v_total bigint;
  v_kept text;
begin
  perform set_config('lock_timeout', '10s', true);
  alter table public.products disable trigger products_lock_code;

  select count(*), string_agg(id || ':' || code, ',' order by id) filter (where status <> 'draft' or code not like 'TMP-%')
    into v_total, v_kept from public.products;

  for r in
    select id from public.products
    where status = 'draft' and code like 'TMP-%'
    order by created_at, id
  loop
    loop
      v_code := nextval('public.products_code_seq')::text;
      exit when not exists (select 1 from public.products where code = v_code);
    end loop;
    update public.products set code = v_code, code_is_temp = false where id = r.id;
  end loop;

  alter table public.products enable trigger products_lock_code;

  if exists (select 1 from public.products where status = 'draft' and code like 'TMP-%') then
    raise exception 'Quedaron borradores con código TMP-…';
  end if;
  if (select count(*) from public.products) <> v_total
    or v_kept is distinct from (
      select string_agg(id || ':' || code, ',' order by id) from public.products
      where not (status = 'draft' and code ~ '^[1-9][0-9]{7}$' and position(id || ':' || code in coalesce(v_kept, '')) = 0)
    ) then
    raise exception 'Cambió un producto que no debía cambiar.';
  end if;
end;
$$;
