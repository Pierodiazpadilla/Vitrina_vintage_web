-- Vitrina Vintage — esquema de Supabase
-- Idempotente: se puede ejecutar varias veces en el SQL editor.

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
  is_original boolean, -- legado: lo sincroniza el trigger products_sync_license desde license_type
  license_type text check (license_type in ('original', 'replica', 'licenciado')),
  era text check (era in ('retro','moderna')),
  condition text,
  tags text[] not null default '{}',
  editorial text,
  year smallint,
  weight text, -- texto libre: "350 g", "1.2 kg"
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
  condition_en text,
  -- Complementos sugeridos en la ficha (micas, protectores…); solo se muestran los publicados con stock
  complementary_product_ids uuid[] not null default '{}',
  constraint products_complementary_not_self check (not (id = any (complementary_product_ids)))
);

-- Bases creadas antes de la Fase 3 (supabase/migrations/20261128150000_store_settings_i18n.sql)
alter table public.products add column if not exists title_en text;
alter table public.products add column if not exists extras_en text;
alter table public.products add column if not exists condition_en text;

-- Licencia de 3 opciones y complementarios (supabase/migrations/20261207120000_license_type_complementary.sql)
alter table public.products add column if not exists license_type text
  check (license_type in ('original', 'replica', 'licenciado'));
alter table public.products add column if not exists complementary_product_ids uuid[] not null default '{}';
update public.products
set license_type = case is_original when true then 'original' when false then 'replica' end
where license_type is null and is_original is not null;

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

-- license_type manda; is_original (legado) se deriva. Si solo cambia is_original (importador), se deriva license_type.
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

-- Banners: estilo de los bordes laterales cuando el flyer no cubre todo el ancho (la imagen nunca se recorta).
--   blur  → la misma imagen difuminada detrás (por defecto)
--   solid → marco liso azul marino de la marca
alter table public.banners
  add column if not exists edge_style text not null default 'blur';

alter table public.banners drop constraint if exists banners_edge_style_check;
alter table public.banners
  add constraint banners_edge_style_check check (edge_style in ('blur', 'solid'));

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

-- ─────────────────────────── customer_profiles ───────────────────────────
-- Ver supabase/migrations/20261128160000_customers_coupons.sql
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

-- ─────────────────────────── coupons ───────────────────────────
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

-- ─────────────────────────── validate_coupon (RPC) ───────────────────────────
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

-- ─────────────────────────── customer consents (Ley N° 29733) ───────────────────────────
-- Ver supabase/migrations/20261208140000_customer_consents.sql
-- Fase 4: registro de aceptación de Términos / Políticas / Cookies y de la autorización de publicidad
-- (Ley N° 29733). Las fechas SIEMPRE las pone el servidor (now()); el cliente no puede escribir estas columnas
-- (no tienen GRANT de insert/update para authenticated) ni falsificar fechas previas.

-- Versión vigente de los términos (debe coincidir con TERMS_VERSION de src/shared/legal.js).
create or replace function public.current_terms_version()
returns text
language sql
immutable
set search_path = ''
as $$ select '2026-12-v1'::text $$;

grant execute on function public.current_terms_version() to anon, authenticated;

alter table public.customer_profiles
  add column if not exists accepted_terms_at timestamptz,
  add column if not exists terms_version text,
  add column if not exists accepted_cookies_at timestamptz,
  add column if not exists marketing_consent_at timestamptz;

alter table public.customer_profiles drop constraint if exists customer_profiles_terms_version_check;
alter table public.customer_profiles
  add constraint customer_profiles_terms_version_check
  check (terms_version is null or terms_version ~ '^[0-9]{4}-[0-9]{2}-v[0-9]+$');

-- Fecha y versión van juntas (no hay aceptación sin versión ni versión sin fecha).
alter table public.customer_profiles drop constraint if exists customer_profiles_terms_pair_check;
alter table public.customer_profiles
  add constraint customer_profiles_terms_pair_check
  check ((accepted_terms_at is null) = (terms_version is null));

-- Publicidad: consentimiento expreso (opt-in). Una fila nueva sin decisión explícita NO acepta publicidad.
alter table public.customer_profiles alter column accepts_marketing set default false;

-- Perfiles existentes que ya tenían publicidad activa conservan esa decisión con su fecha de registro.
update public.customer_profiles
  set marketing_consent_at = created_at
  where accepts_marketing and marketing_consent_at is null;

-- marketing_consent_at sigue a accepts_marketing: fecha del último "sí" (now()), null si lo retira.
create or replace function public.customer_profiles_sync_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.marketing_consent_at := case when new.accepts_marketing then now() else null end;
  elsif new.accepts_marketing is distinct from old.accepts_marketing then
    new.marketing_consent_at := case when new.accepts_marketing then now() else null end;
  else
    new.marketing_consent_at := old.marketing_consent_at;
  end if;
  return new;
end;
$$;

revoke execute on function public.customer_profiles_sync_consent() from public, anon, authenticated;

drop trigger if exists customer_profiles_sync_consent on public.customer_profiles;
create trigger customer_profiles_sync_consent
  before insert or update on public.customer_profiles
  for each row execute function public.customer_profiles_sync_consent();

-- Registro desde la tienda (correo + contraseña): el formulario exige aceptar los términos y manda
-- accepted_terms = true en los metadatos; la fecha y la versión las fija el servidor.
-- Google OAuth trae full_name pero no accepted_terms ni accepts_marketing: el perfil nace sin aceptación
-- (la web pide el paso de confirmación legal) y sin publicidad.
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
  accepted boolean := coalesce(meta ->> 'accepted_terms', '') = 'true';
begin
  if name = '' or new.email is null then
    return new;
  end if;
  insert into public.customer_profiles (
    user_id, email, full_name, phone, accepts_marketing, accepted_terms_at, accepted_cookies_at, terms_version
  )
  values (
    new.id,
    lower(new.email),
    name,
    tel,
    coalesce(meta ->> 'accepts_marketing', '') = 'true',
    case when accepted then now() end,
    case when accepted then now() end,
    case when accepted then public.current_terms_version() end
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_customer() from public, anon, authenticated;

-- Paso de confirmación legal (primer ingreso con Google, o cuentas sin aceptación registrada).
-- Solo el propio usuario (auth.uid()); fecha y versión del servidor. Si ya aceptó la versión vigente,
-- conserva la fecha original. Si aún no tiene perfil lo crea (nombre obligatorio, correo del JWT).
create or replace function public.accept_customer_terms(
  p_accepts_marketing boolean,
  p_full_name text default null,
  p_phone text default null
)
returns public.customer_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  mail text := lower(nullif(btrim(coalesce((select auth.jwt()) ->> 'email', '')), ''));
  version text := public.current_terms_version();
  name text := left(btrim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g')), 120);
  tel text := nullif(left(btrim(coalesce(p_phone, '')), 30), '');
  result public.customer_profiles;
begin
  if uid is null then
    raise exception 'Debes iniciar sesión' using errcode = '42501';
  end if;

  select * into result from public.customer_profiles where user_id = uid for update;

  if not found then
    if name = '' or mail is null then
      raise exception 'Falta el nombre o el correo' using errcode = '22023';
    end if;
    insert into public.customer_profiles (
      user_id, email, full_name, phone, accepts_marketing, accepted_terms_at, accepted_cookies_at, terms_version
    )
    values (uid, mail, name, tel, coalesce(p_accepts_marketing, false), now(), now(), version)
    returning * into result;
    return result;
  end if;

  update public.customer_profiles
    set accepted_terms_at = case when terms_version is distinct from version then now() else accepted_terms_at end,
        accepted_cookies_at = case when terms_version is distinct from version or accepted_cookies_at is null then now() else accepted_cookies_at end,
        terms_version = version,
        accepts_marketing = coalesce(p_accepts_marketing, accepts_marketing),
        full_name = case when name <> '' then name else full_name end
    where user_id = uid
    returning * into result;
  return result;
end;
$$;

revoke execute on function public.accept_customer_terms(boolean, text, text) from public, anon;
grant execute on function public.accept_customer_terms(boolean, text, text) to authenticated;


-- ─────────────────────────── dhl_shipping_rates ───────────────────────────
-- Ver supabase/migrations/20261203120000_dhl_shipping_rates.sql
-- Tarifario de envíos internacionales DHL (/admin/envios).
-- Precios en soles; la tienda los convierte con store_settings.usd_exchange_rate.
create table if not exists public.dhl_shipping_rates (
  id uuid primary key default gen_random_uuid(),
  country_code text unique not null check (country_code ~ '^[A-Z0-9_-]{2,12}$'),
  country_name_es text not null check (char_length(btrim(country_name_es)) between 1 and 80),
  country_name_en text not null check (char_length(btrim(country_name_en)) between 1 and 80),
  zone text check (zone is null or char_length(zone) <= 60),
  price_pen numeric(10,2) not null check (price_pen >= 0),
  is_active boolean not null default true,
  updated_at timestamptz default now()
);

drop trigger if exists dhl_shipping_rates_set_updated_at on public.dhl_shipping_rates;
create trigger dhl_shipping_rates_set_updated_at
  before update on public.dhl_shipping_rates
  for each row execute function public.set_updated_at();

alter table public.dhl_shipping_rates enable row level security;

-- Segunda barrera además de la RLS: anon solo lee.
revoke all on public.dhl_shipping_rates from anon, authenticated;
grant select on public.dhl_shipping_rates to anon, authenticated;
grant insert, update, delete on public.dhl_shipping_rates to authenticated;

drop policy if exists "dhl_rates_public_read" on public.dhl_shipping_rates;
create policy "dhl_rates_public_read" on public.dhl_shipping_rates
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "dhl_rates_admin_read" on public.dhl_shipping_rates;
create policy "dhl_rates_admin_read" on public.dhl_shipping_rates
  for select to authenticated
  using (public.is_admin());

drop policy if exists "dhl_rates_admin_insert" on public.dhl_shipping_rates;
create policy "dhl_rates_admin_insert" on public.dhl_shipping_rates
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "dhl_rates_admin_update" on public.dhl_shipping_rates;
create policy "dhl_rates_admin_update" on public.dhl_shipping_rates
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "dhl_rates_admin_delete" on public.dhl_shipping_rates;
create policy "dhl_rates_admin_delete" on public.dhl_shipping_rates
  for delete to authenticated
  using (public.is_admin());

-- Precios base por paquete de 3–4 kg (referencia de las políticas: $55–80 USD). Se editan en /admin/envios.
insert into public.dhl_shipping_rates (country_code, country_name_es, country_name_en, zone, price_pen) values
  ('AR', 'Argentina', 'Argentina', 'Sudamérica', 210),
  ('BO', 'Bolivia', 'Bolivia', 'Sudamérica', 210),
  ('BR', 'Brasil', 'Brazil', 'Sudamérica', 210),
  ('CL', 'Chile', 'Chile', 'Sudamérica', 210),
  ('CO', 'Colombia', 'Colombia', 'Sudamérica', 210),
  ('EC', 'Ecuador', 'Ecuador', 'Sudamérica', 210),
  ('PY', 'Paraguay', 'Paraguay', 'Sudamérica', 210),
  ('UY', 'Uruguay', 'Uruguay', 'Sudamérica', 210),
  ('VE', 'Venezuela', 'Venezuela', 'Sudamérica', 210),
  ('CR', 'Costa Rica', 'Costa Rica', 'Centroamérica y Caribe', 230),
  ('SV', 'El Salvador', 'El Salvador', 'Centroamérica y Caribe', 230),
  ('GT', 'Guatemala', 'Guatemala', 'Centroamérica y Caribe', 230),
  ('HN', 'Honduras', 'Honduras', 'Centroamérica y Caribe', 230),
  ('PA', 'Panamá', 'Panama', 'Centroamérica y Caribe', 230),
  ('PR', 'Puerto Rico', 'Puerto Rico', 'Centroamérica y Caribe', 230),
  ('DO', 'República Dominicana', 'Dominican Republic', 'Centroamérica y Caribe', 230),
  ('CA', 'Canadá', 'Canada', 'Norteamérica', 240),
  ('US', 'Estados Unidos', 'United States', 'Norteamérica', 240),
  ('MX', 'México', 'Mexico', 'Norteamérica', 240),
  ('DE', 'Alemania', 'Germany', 'Europa', 280),
  ('ES', 'España', 'Spain', 'Europa', 280),
  ('FR', 'Francia', 'France', 'Europa', 280),
  ('IT', 'Italia', 'Italy', 'Europa', 280),
  ('GB', 'Reino Unido', 'United Kingdom', 'Europa', 280),
  ('JP', 'Japón', 'Japan', 'Asia', 300)
on conflict (country_code) do nothing;

-- Ver supabase/migrations/20261208120000_taxonomy_appearance.sql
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

-- Ver supabase/migrations/20261209120000_variados_subcategories.sql
-- Subcategorías de "Variados": exactamente Musicales, TV y Películas e Infantiles (activas, en ese orden).
-- "Musical" pasa a "Musicales" (misma fila: conserva sus productos) y "Para ella" se desactiva sin borrarse.
-- Idempotente.

update public.subcategories s
set slug = 'musicales', name_es = 'Musicales', name_en = 'Music', sort_order = 10, is_active = true
from public.categories c
where c.id = s.category_id and c.slug = 'variado' and s.slug = 'musical'
  and not exists (
    select 1 from public.subcategories x where x.category_id = c.id and x.slug = 'musicales'
  );

insert into public.subcategories (category_id, slug, name_es, name_en, sort_order)
select c.id, v.slug, v.name_es, v.name_en, v.sort_order
from public.categories c
cross join (values
  ('musicales', 'Musicales', 'Music', 10),
  ('tv-y-peliculas', 'TV y Películas', 'TV & Movies', 20),
  ('infantiles', 'Infantiles', 'Kids', 30)
) as v (slug, name_es, name_en, sort_order)
where c.slug = 'variado'
on conflict (category_id, slug) do update
  set name_es = excluded.name_es, name_en = excluded.name_en, sort_order = excluded.sort_order, is_active = true;

update public.subcategories s
set is_active = false
from public.categories c
where c.id = s.category_id and c.slug = 'variado'
  and s.slug not in ('musicales', 'tv-y-peliculas', 'infantiles');

-- Ver supabase/migrations/20261209130000_wishlist_items.sql
-- Fase 3: lista de deseos / favoritos (⭐) de cada cliente registrado.
-- Cada cuenta ve, agrega y quita solo sus propias filas. Nada las borra al cerrar sesión: solo el propio cliente
-- (al quitar la estrella) o la baja de la cuenta / del producto (on delete cascade).
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint wishlist_items_user_product_key unique (user_id, product_id)
);

create index if not exists wishlist_items_user_created_idx on public.wishlist_items (user_id, created_at desc);
create index if not exists wishlist_items_product_idx on public.wishlist_items (product_id);

alter table public.wishlist_items enable row level security;

-- Sin acceso anónimo y sin UPDATE: una fila solo se crea o se borra.
revoke all on public.wishlist_items from anon, authenticated;
grant select, insert, delete on public.wishlist_items to authenticated;

drop policy if exists "wishlist_items_own_select" on public.wishlist_items;
create policy "wishlist_items_own_select" on public.wishlist_items
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "wishlist_items_own_insert" on public.wishlist_items;
create policy "wishlist_items_own_insert" on public.wishlist_items
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "wishlist_items_own_delete" on public.wishlist_items;
create policy "wishlist_items_own_delete" on public.wishlist_items
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Ver supabase/migrations/20261212120000_site_backgrounds.sql
-- Fondos globales administrables: lista de imágenes (dos predeterminadas en public/images/ y las que se suban a
-- catalog/backgrounds/). Como mucho uno activo a la vez; ninguno activo = fondo base de la tienda.
-- Reemplaza a store_settings.background_image_url (la columna queda, sin uso, por compatibilidad).
create table if not exists public.site_backgrounds (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  image_url text not null unique check (image_url ~ '^(https://|/)'),
  is_active boolean not null default false,
  is_preset boolean not null default false,
  created_at timestamptz not null default now()
);

-- Solo un fondo activo a la vez.
create unique index if not exists site_backgrounds_one_active_idx on public.site_backgrounds (is_active) where is_active;

-- Predeterminados (nombres exactos de los archivos en public/images/).
insert into public.site_backgrounds (label, image_url, is_preset)
values
  ('Fondo Navidad', '/images/FONDO%20NAVIDAD.webp', true),
  ('Fondo Nieve', '/images/FONDO%20NIEVE.webp', true)
on conflict (image_url) do nothing;

alter table public.site_backgrounds enable row level security;

revoke all on public.site_backgrounds from anon, authenticated;
grant select on public.site_backgrounds to anon, authenticated;
grant insert, update, delete on public.site_backgrounds to authenticated;

-- La tienda solo necesita el activo; el panel ve todos.
drop policy if exists "site_backgrounds_public_read" on public.site_backgrounds;
create policy "site_backgrounds_public_read" on public.site_backgrounds
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "site_backgrounds_admin_read" on public.site_backgrounds;
create policy "site_backgrounds_admin_read" on public.site_backgrounds
  for select to authenticated
  using (public.is_admin());

drop policy if exists "site_backgrounds_admin_insert" on public.site_backgrounds;
create policy "site_backgrounds_admin_insert" on public.site_backgrounds
  for insert to authenticated
  with check (public.is_admin() and is_preset = false);

drop policy if exists "site_backgrounds_admin_update" on public.site_backgrounds;
create policy "site_backgrounds_admin_update" on public.site_backgrounds
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Los predeterminados no se borran (solo se desactivan).
drop policy if exists "site_backgrounds_admin_delete" on public.site_backgrounds;
create policy "site_backgrounds_admin_delete" on public.site_backgrounds
  for delete to authenticated
  using (public.is_admin() and is_preset = false);

-- Activar uno (o ninguno, con null) en una sola transacción: apaga el anterior y enciende el elegido.
-- security invoker: la RLS de arriba sigue mandando; el chequeo explícito da un error claro.
create or replace function public.set_active_site_background(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador puede cambiar el fondo.' using errcode = '42501';
  end if;
  update public.site_backgrounds set is_active = false where is_active and id is distinct from p_id;
  if p_id is not null then
    update public.site_backgrounds set is_active = true where id = p_id;
    if not found then
      raise exception 'Ese fondo ya no existe.' using errcode = 'P0002';
    end if;
  end if;
end;
$$;

revoke execute on function public.set_active_site_background(uuid) from public, anon;
grant execute on function public.set_active_site_background(uuid) to authenticated;

-- ─────────────────────────── products: peso ───────────────────────────
-- Ver supabase/migrations/20261213120000_product_weight.sql
alter table public.products add column if not exists weight text;

-- ─────────────────────────── Pasos manuales (una sola vez) ───────────────────────────
-- 1. Authentication → Providers → Email: dejar ACTIVADO "Allow new users to sign up" (registro de clientes, Fase 4).
--    Ser admin no depende del registro: solo las cuentas en public.admin_users entran al panel.
--    Authentication → URL Configuration: agregar el dominio oficial y http://localhost:5173 a "Redirect URLs".
-- 2. Authentication → Users → "Add user": crear el usuario del dueño (email + contraseña).
-- 3. Copiar su UUID y ejecutar:
--      insert into public.admin_users (user_id, email) values ('<uuid-del-usuario>', '<correo>');
-- 4. Verificar: node scripts/verify-rls.mjs  → debe imprimir "RLS OK".

-- ─────────────────────────── orders (pagos Izipay) ───────────────────────────
-- Ver supabase/migrations/20261215120000_izipay_orders.sql
-- Pagos en línea con Izipay (API REST V4). Pedidos, reserva temporal de stock y confirmación idempotente.
-- Las inserciones y confirmaciones las hacen SOLO las Edge Functions (izipay-create-payment, izipay-webhook)
-- con la service role key. El dueño ve los pedidos en /admin/pedidos (RLS: is_admin()).

create sequence if not exists public.orders_code_seq;

-- VV-<año en Lima>-0001, VV-2026-0002…
create or replace function public.next_order_code()
returns text
language sql
volatile
set search_path = public
as $$
  select 'VV-' || to_char(now() at time zone 'America/Lima', 'YYYY') || '-'
    || lpad(nextval('public.orders_code_seq')::text, 4, '0');
$$;

revoke execute on function public.next_order_code() from public, anon, authenticated;
grant execute on function public.next_order_code() to service_role;
revoke all on sequence public.orders_code_seq from public, anon, authenticated;
grant usage, select on sequence public.orders_code_seq to service_role;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null default public.next_order_code(),
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'paid', 'failed', 'cancelled', 'expired')),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 60),
  customer_email text not null check (char_length(customer_email) between 3 and 254),
  customer_phone text not null check (char_length(customer_phone) between 6 and 20),
  delivery_method text not null,
  delivery_details jsonb not null default '{}'::jsonb,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  currency text not null check (currency in ('PEN', 'USD')),
  exchange_rate numeric(10,4) not null check (exchange_rate > 0),
  subtotal_pen numeric(10,2) not null check (subtotal_pen >= 0),
  shipping_pen numeric(10,2) not null check (shipping_pen >= 0),
  discount_pen numeric(10,2) not null check (discount_pen >= 0),
  total_pen numeric(10,2) not null check (total_pen >= 0),
  total_charged numeric(10,2) not null check (total_charged > 0),
  coupon_code text,
  izipay_transaction_id text,
  izipay_uuid text,
  izipay_raw_status text,
  stock_reserved_until timestamptz,
  paid_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_pending_idx on public.orders (stock_reserved_until) where status = 'pending_payment';

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.orders enable row level security;

-- Segunda barrera además de la RLS: anon no toca la tabla; el admin solo lee y cambia el estado.
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant update (status) on public.orders to authenticated;

drop policy if exists "orders_admin_read" on public.orders;
create policy "orders_admin_read" on public.orders
  for select to authenticated
  using (public.is_admin());

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update" on public.orders
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ───────────── reserve_order_stock: separa los álbumes mientras el cliente paga ─────────────
-- Bloquea las filas de products en orden fijo (sin deadlocks) y descuenta del stock las reservas vigentes
-- de otros pedidos. Sin stock suficiente el pedido queda 'cancelled' y se devuelve qué faltó.
-- Las preventas no tienen tope de stock.
create or replace function public.reserve_order_stock(p_order_id uuid, p_minutes int default 15)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  o public.orders%rowtype;
  r record;
  v_reserved int;
  v_found int := 0;
  v_wanted int;
  v_short jsonb := '[]'::jsonb;
  v_until timestamptz;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status <> 'pending_payment' then
    raise exception 'order_not_pending' using errcode = 'P0001';
  end if;

  select count(distinct (e->>'product_id')) into v_wanted from jsonb_array_elements(o.items) e;

  for r in
    select p.id, p.code, p.stock, p.status, p.is_preorder, req.qty
    from (
      select (e->>'product_id')::uuid as product_id, sum((e->>'qty')::int) as qty
      from jsonb_array_elements(o.items) e
      group by 1
    ) req
    join public.products p on p.id = req.product_id
    order by p.id
    for update of p
  loop
    v_found := v_found + 1;
    if r.status <> 'published' then
      v_short := v_short || jsonb_build_object('code', r.code, 'available', 0);
      continue;
    end if;
    if r.is_preorder then
      continue;
    end if;
    select coalesce(sum((e->>'qty')::int), 0) into v_reserved
    from public.orders o2, jsonb_array_elements(o2.items) e
    where o2.status = 'pending_payment'
      and o2.stock_reserved_until > now()
      and o2.id <> o.id
      and (e->>'product_id')::uuid = r.id;
    if r.stock - v_reserved < r.qty then
      v_short := v_short || jsonb_build_object('code', r.code, 'available', greatest(r.stock - v_reserved, 0));
    end if;
  end loop;

  if v_found < v_wanted then
    v_short := v_short || jsonb_build_object('code', null, 'available', 0);
  end if;

  if jsonb_array_length(v_short) > 0 then
    update public.orders set status = 'cancelled', stock_reserved_until = null where id = o.id;
    return jsonb_build_object('ok', false, 'reason', 'insufficient_stock', 'items', v_short);
  end if;

  v_until := now() + make_interval(mins => greatest(1, least(coalesce(p_minutes, 15), 60)));
  update public.orders set stock_reserved_until = v_until where id = o.id;
  return jsonb_build_object('ok', true, 'reserved_until', v_until);
end;
$$;

-- ───────────── confirm_izipay_order_paid: pago confirmado (idempotente) ─────────────
-- Solo con la firma de Izipay ya verificada (izipay-webhook). Comprueba monto y moneda, descuenta el stock
-- real (status = 'sold' al llegar a 0) y suma un uso al cupón. Si el pedido ya estaba pagado no hace nada.
-- Un pago que llega con la reserva vencida se acepta igual (el dinero ya se cobró) y se avisa en 'oversold'.
create or replace function public.confirm_izipay_order_paid(
  p_order_code text,
  p_amount_cents bigint,
  p_currency text,
  p_transaction_id text,
  p_uuid text,
  p_raw_status text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  o public.orders%rowtype;
  r record;
  v_oversold jsonb := '[]'::jsonb;
begin
  select * into o from public.orders where order_code = p_order_code for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status = 'paid' then
    return jsonb_build_object('ok', true, 'status', 'paid', 'already_paid', true, 'order_code', o.order_code);
  end if;
  if round(o.total_charged * 100)::bigint <> p_amount_cents or o.currency <> upper(coalesce(p_currency, '')) then
    raise exception 'amount_mismatch' using errcode = 'P0001';
  end if;

  for r in
    select p.id, p.code, p.stock, p.status, p.is_preorder, req.qty
    from (
      select (e->>'product_id')::uuid as product_id, sum((e->>'qty')::int) as qty
      from jsonb_array_elements(o.items) e
      group by 1
    ) req
    join public.products p on p.id = req.product_id
    order by p.id
    for update of p
  loop
    if r.is_preorder then
      continue;
    end if;
    if r.stock < r.qty then
      v_oversold := v_oversold || jsonb_build_object('code', r.code, 'stock', r.stock, 'qty', r.qty);
    end if;
    update public.products
    set stock = greatest(r.stock - r.qty, 0),
        status = case when r.stock - r.qty <= 0 and status = 'published' then 'sold' else status end
    where id = r.id;
  end loop;

  if o.coupon_code is not null then
    update public.coupons set used_count = used_count + 1 where code = o.coupon_code;
  end if;

  update public.orders
  set status = 'paid',
      paid_at = now(),
      stock_reserved_until = null,
      izipay_transaction_id = p_transaction_id,
      izipay_uuid = p_uuid,
      izipay_raw_status = p_raw_status
  where id = o.id;

  return jsonb_build_object('ok', true, 'status', 'paid', 'already_paid', false, 'order_code', o.order_code,
    'oversold', v_oversold);
end;
$$;

-- ───────────── release_order_reservation: pago rechazado o abandonado ─────────────
-- Un pedido pendiente pasa a 'failed' / 'cancelled' y deja de reservar stock. Nunca toca un pedido pagado.
create or replace function public.release_order_reservation(p_order_code text, p_status text, p_raw_status text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  o public.orders%rowtype;
begin
  if p_status not in ('failed', 'cancelled') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into o from public.orders where order_code = p_order_code for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status = 'pending_payment' then
    update public.orders
    set status = p_status, stock_reserved_until = null, izipay_raw_status = p_raw_status
    where id = o.id;
    return jsonb_build_object('ok', true, 'status', p_status, 'order_code', o.order_code);
  end if;
  if o.status <> 'paid' then
    update public.orders set izipay_raw_status = p_raw_status where id = o.id;
  end if;
  return jsonb_build_object('ok', true, 'status', o.status, 'order_code', o.order_code);
end;
$$;

-- ───────────── release_expired_reservations: limpieza ─────────────
-- Pedidos pendientes con la reserva vencida (o que nunca llegaron a reservar) pasan a 'expired'.
create or replace function public.release_expired_reservations()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_count int;
begin
  update public.orders
  set status = 'expired', stock_reserved_until = null
  where status = 'pending_payment'
    and (
      (stock_reserved_until is not null and stock_reserved_until <= now())
      or (stock_reserved_until is null and created_at < now() - interval '15 minutes')
    );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.reserve_order_stock(uuid, int) from public, anon, authenticated;
revoke execute on function public.confirm_izipay_order_paid(text, bigint, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.release_order_reservation(text, text, text) from public, anon, authenticated;
revoke execute on function public.release_expired_reservations() from public, anon, authenticated;
grant execute on function public.reserve_order_stock(uuid, int) to service_role;
grant execute on function public.confirm_izipay_order_paid(text, bigint, text, text, text, text) to service_role;
grant execute on function public.release_order_reservation(text, text, text) to service_role;
grant execute on function public.release_expired_reservations() to service_role;

-- ─────────────────────────── orders: borrar cerrados ───────────────────────────
-- Ver supabase/migrations/20261216120000_orders_admin_delete.sql
-- /admin/pedidos: el dueño puede borrar SOLO pedidos cerrados sin cobro (rechazados, cancelados o vencidos).
-- Los pagados y los pendientes (que aún separan stock o pueden recibir la IPN) nunca se borran.
grant delete on public.orders to authenticated;

drop policy if exists "orders_admin_delete_closed" on public.orders;
create policy "orders_admin_delete_closed" on public.orders
  for delete to authenticated
  using (public.is_admin() and status in ('cancelled', 'failed', 'expired'));
