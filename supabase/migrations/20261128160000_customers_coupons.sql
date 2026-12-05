-- Fase 4: perfiles de clientes registrados (lista de correos) y cupones de descuento.

-- ─────────────── customer_profiles ───────────────
-- Una fila por cliente registrado (auth.users). Cada cliente ve y edita solo la suya; is_admin() lee todas.
-- Nadie borra perfiles desde el cliente (se borran en cascada al borrar el usuario de Auth).
create table if not exists public.customer_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null check (char_length(email) <= 254),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  phone text check (phone is null or char_length(phone) <= 30),
  accepts_marketing boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customer_profiles_created_idx on public.customer_profiles (created_at desc);

drop trigger if exists customer_profiles_set_updated_at on public.customer_profiles;
create trigger customer_profiles_set_updated_at
  before update on public.customer_profiles
  for each row execute function public.set_updated_at();

alter table public.customer_profiles enable row level security;

-- Segunda barrera además de la RLS: anon no toca la tabla; authenticated no borra y solo edita sus datos de contacto.
revoke all on public.customer_profiles from anon, authenticated;
grant select on public.customer_profiles to authenticated;
grant insert (user_id, email, full_name, phone, accepts_marketing) on public.customer_profiles to authenticated;
grant update (full_name, phone, accepts_marketing) on public.customer_profiles to authenticated;

drop policy if exists "customer_profiles_self_read" on public.customer_profiles;
create policy "customer_profiles_self_read" on public.customer_profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "customer_profiles_admin_read" on public.customer_profiles;
create policy "customer_profiles_admin_read" on public.customer_profiles
  for select to authenticated
  using (public.is_admin());

drop policy if exists "customer_profiles_self_insert" on public.customer_profiles;
create policy "customer_profiles_self_insert" on public.customer_profiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id and lower(email) = lower((select auth.jwt()) ->> 'email'));

drop policy if exists "customer_profiles_self_update" on public.customer_profiles;
create policy "customer_profiles_self_update" on public.customer_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Al registrarse desde la tienda (signUp con full_name en los metadatos) se crea el perfil en el servidor:
-- funciona aunque el correo aún no esté confirmado (sin sesión). Las cuentas creadas a mano (admin) no traen full_name.
create or replace function public.handle_new_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  name text := left(btrim(coalesce(meta ->> 'full_name', '')), 120);
  tel text := nullif(left(btrim(coalesce(meta ->> 'phone', '')), 30), '');
begin
  if name = '' or new.email is null then
    return new;
  end if;
  insert into public.customer_profiles (user_id, email, full_name, phone, accepts_marketing)
  values (
    new.id,
    lower(new.email),
    name,
    tel,
    case when meta ->> 'accepts_marketing' = 'false' then false else true end
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_customer() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_customer on auth.users;
create trigger on_auth_user_created_customer
  after insert on auth.users
  for each row execute function public.handle_new_customer();

-- ─────────────── coupons ───────────────
-- Códigos siempre en MAYÚSCULAS y sin espacios (trigger + check). CRUD exclusivo de is_admin();
-- authenticated solo ve los cupones activos, vigentes y visibles para miembros. anon no lee la tabla.
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (code ~ '^[A-Z0-9_-]{3,32}$'),
  description_es text not null check (char_length(btrim(description_es)) between 1 and 200),
  description_en text check (description_en is null or char_length(description_en) <= 200),
  discount_type text not null check (discount_type in ('percentage', 'fixed_pen')),
  discount_value numeric(10,2) not null check (discount_value > 0),
  min_purchase_pen numeric(10,2) not null default 0 check (min_purchase_pen >= 0),
  max_uses int check (max_uses is null or max_uses > 0),
  used_count int not null default 0 check (used_count >= 0),
  requires_login boolean not null default true,
  show_to_members boolean not null default true,
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  constraint coupons_percentage_max check (discount_type <> 'percentage' or discount_value <= 100)
);

create or replace function public.normalize_coupon_code()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.code = upper(regexp_replace(coalesce(new.code, ''), '\s', '', 'g'));
  return new;
end;
$$;

drop trigger if exists coupons_normalize_code on public.coupons;
create trigger coupons_normalize_code
  before insert or update of code on public.coupons
  for each row execute function public.normalize_coupon_code();

alter table public.coupons enable row level security;

revoke all on public.coupons from anon;
revoke truncate, references, trigger on public.coupons from authenticated;
grant select, insert, update, delete on public.coupons to authenticated;

drop policy if exists "coupons_member_read" on public.coupons;
create policy "coupons_member_read" on public.coupons
  for select to authenticated
  using (
    is_active = true
    and show_to_members = true
    and (expires_at is null or expires_at > now())
    and (max_uses is null or used_count < max_uses)
  );

drop policy if exists "coupons_admin_read" on public.coupons;
create policy "coupons_admin_read" on public.coupons
  for select to authenticated
  using (public.is_admin());

drop policy if exists "coupons_admin_insert" on public.coupons;
create policy "coupons_admin_insert" on public.coupons
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "coupons_admin_update" on public.coupons;
create policy "coupons_admin_update" on public.coupons
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "coupons_admin_delete" on public.coupons;
create policy "coupons_admin_delete" on public.coupons
  for delete to authenticated
  using (public.is_admin());

-- ─────────────── validate_coupon (RPC) ───────────────
-- Valida un código contra el subtotal en soles sin exponer la tabla. Respuesta:
--   { valid: true, code, discount_type, discount_value, discount_pen, min_purchase_pen, description_es, description_en }
--   { valid: false, reason: 'not_found'|'expired'|'exhausted'|'login_required'|'min_purchase', message, ... }
create or replace function public.validate_coupon(p_code text, p_subtotal_pen numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.coupons%rowtype;
  v_code text := upper(regexp_replace(btrim(coalesce(p_code, '')), '\s', '', 'g'));
  v_sub numeric := round(greatest(coalesce(p_subtotal_pen, 0), 0), 2);
  v_discount numeric;
begin
  if v_code = '' then
    return jsonb_build_object('valid', false, 'reason', 'not_found', 'message', 'El cupón no existe o ya no está activo.');
  end if;

  select * into c from public.coupons where code = v_code;

  if not found or c.is_active is not true then
    return jsonb_build_object('valid', false, 'reason', 'not_found', 'message', 'El cupón no existe o ya no está activo.');
  end if;
  if c.expires_at is not null and c.expires_at <= now() then
    return jsonb_build_object('valid', false, 'reason', 'expired', 'message', 'El cupón ya venció.');
  end if;
  if c.max_uses is not null and c.used_count >= c.max_uses then
    return jsonb_build_object('valid', false, 'reason', 'exhausted', 'message', 'El cupón ya alcanzó su límite de usos.');
  end if;
  if c.requires_login and auth.uid() is null then
    return jsonb_build_object('valid', false, 'reason', 'login_required',
      'message', 'Inicia sesión o crea tu cuenta para usar este cupón.');
  end if;
  if v_sub < c.min_purchase_pen then
    return jsonb_build_object('valid', false, 'reason', 'min_purchase', 'min_purchase_pen', c.min_purchase_pen,
      'message', format('Este cupón requiere una compra mínima de S/ %s.', to_char(c.min_purchase_pen, 'FM999999990.00')));
  end if;

  if c.discount_type = 'percentage' then
    v_discount := round(v_sub * c.discount_value / 100, 2);
  else
    v_discount := c.discount_value;
  end if;
  v_discount := least(v_discount, v_sub);

  return jsonb_build_object(
    'valid', true,
    'code', c.code,
    'discount_type', c.discount_type,
    'discount_value', c.discount_value,
    'discount_pen', v_discount,
    'min_purchase_pen', c.min_purchase_pen,
    'description_es', c.description_es,
    'description_en', c.description_en
  );
end;
$$;

revoke execute on function public.validate_coupon(text, numeric) from public;
grant execute on function public.validate_coupon(text, numeric) to anon, authenticated;
