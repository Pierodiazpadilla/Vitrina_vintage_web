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

-- Banners: modo "Llenar el marco" y texto superpuesto opcional.
--   edge_style = 'cover' → la imagen llena todo el marco y se recortan los bordes que sobren (1920×1080, zona segura 1180×830)
--   show_text = false    → no se ven título, subtítulo ni sombra; el título guardado sigue como texto alternativo
-- Aditiva: los banners existentes quedan igual (su mismo relleno y con texto). La RLS de la tabla no cambia.
-- Aplicar ANTES de publicar la web que la usa. Reversión: supabase/rollbacks/20261230180000_banner_cover_show_text.sql
-- Idempotente.
alter table public.banners
  add column if not exists show_text boolean not null default true;

alter table public.banners drop constraint if exists banners_edge_style_check;
alter table public.banners
  add constraint banners_edge_style_check check (edge_style in ('blur', 'solid', 'cover'));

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

-- La precarga de destinos (con su zona DHL 1–4) vive en la migración del tarifario DHL Emprende, más abajo:
-- supabase/migrations/20261216130000_dhl_emprende_zones.sql (la antigua tenía precios planos y zonas en texto).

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

-- Sin SELECT público: las fotos se ven por su URL pública (no pasa por la RLS) y nadie más que el admin lista el bucket.
-- El admin sí lo necesita: Storage exige SELECT para reemplazar (upsert) y borrar.
drop policy if exists "catalog_public_select" on storage.objects;
drop policy if exists "catalog_admin_select" on storage.objects;
create policy "catalog_admin_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'catalog' and public.is_admin());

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

-- ─────────────────────────── DHL Emprende: tarifas por peso y zona ───────────────────────────
-- Ver supabase/migrations/20261216130000_dhl_emprende_zones.sql
-- Tarifario oficial DHL Express Perú — DHL Emprende (diciembre 2026).
-- El envío ya no es un precio plano por país: depende del PESO total del paquete (tramos de 0.5 kg hasta 25 kg)
-- y de la ZONA del destino (1 Américas y Caribe, 2 Europa e Israel, 3 Asia Pacífico, 4 Resto del mundo).
-- Total = tarifa base USD × (1 + Fuel %) × (1 + IGV %), convertido a soles con store_settings.usd_exchange_rate.
-- Fórmula en src/shared/orderTotals.js (calculateDhlShipping): la usan el carrito, WhatsApp e izipay-create-payment.

-- ───────────── dhl_zone_rates: 50 tramos de peso × 4 zonas (USD) ─────────────
create table if not exists public.dhl_zone_rates (
  weight_kg numeric(4,1) primary key check (weight_kg >= 0.5 and weight_kg <= 25.0),
  zone_1_usd numeric(10,2) not null check (zone_1_usd >= 0),
  zone_2_usd numeric(10,2) not null check (zone_2_usd >= 0),
  zone_3_usd numeric(10,2) not null check (zone_3_usd >= 0),
  zone_4_usd numeric(10,2) not null check (zone_4_usd >= 0),
  updated_at timestamptz default now(),
  constraint dhl_zone_rates_half_kg check (weight_kg * 2 = trunc(weight_kg * 2))
);

drop trigger if exists dhl_zone_rates_set_updated_at on public.dhl_zone_rates;
create trigger dhl_zone_rates_set_updated_at
  before update on public.dhl_zone_rates
  for each row execute function public.set_updated_at();

alter table public.dhl_zone_rates enable row level security;

revoke all on public.dhl_zone_rates from anon, authenticated;
grant select on public.dhl_zone_rates to anon, authenticated;
grant insert, update, delete on public.dhl_zone_rates to authenticated;

drop policy if exists "dhl_zone_rates_public_read" on public.dhl_zone_rates;
create policy "dhl_zone_rates_public_read" on public.dhl_zone_rates
  for select to anon, authenticated
  using (true);

drop policy if exists "dhl_zone_rates_admin_insert" on public.dhl_zone_rates;
create policy "dhl_zone_rates_admin_insert" on public.dhl_zone_rates
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "dhl_zone_rates_admin_update" on public.dhl_zone_rates;
create policy "dhl_zone_rates_admin_update" on public.dhl_zone_rates
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "dhl_zone_rates_admin_delete" on public.dhl_zone_rates;
create policy "dhl_zone_rates_admin_delete" on public.dhl_zone_rates
  for delete to authenticated
  using (public.is_admin());

insert into public.dhl_zone_rates (weight_kg, zone_1_usd, zone_2_usd, zone_3_usd, zone_4_usd) values
  (0.5, 49.63, 58.20, 67.01, 76.60),
  (1.0, 49.88, 58.20, 67.01, 77.37),
  (1.5, 50.14, 58.20, 67.01, 78.13),
  (2.0, 50.39, 58.20, 67.01, 78.91),
  (2.5, 54.16, 61.73, 70.53, 83.20),
  (3.0, 54.42, 61.73, 70.53, 83.97),
  (3.5, 54.67, 61.73, 70.53, 84.73),
  (4.0, 58.46, 65.25, 74.06, 89.03),
  (4.5, 58.71, 65.25, 74.06, 89.79),
  (5.0, 58.95, 65.25, 74.06, 90.57),
  (5.5, 64.51, 70.53, 79.36, 96.61),
  (6.0, 70.06, 75.82, 84.65, 102.66),
  (6.5, 75.61, 81.10, 89.95, 108.71),
  (7.0, 81.16, 86.38, 95.25, 114.76),
  (7.5, 86.72, 91.66, 100.55, 120.81),
  (8.0, 92.26, 96.94, 105.85, 126.86),
  (8.5, 97.82, 102.22, 111.14, 132.91),
  (9.0, 103.37, 107.51, 116.44, 138.96),
  (9.5, 108.93, 112.78, 121.74, 145.00),
  (10.0, 114.47, 118.07, 127.04, 151.05),
  (10.5, 120.03, 123.35, 132.34, 157.11),
  (11.0, 125.58, 128.63, 137.65, 163.16),
  (11.5, 131.13, 133.91, 142.95, 169.21),
  (12.0, 136.68, 139.19, 148.24, 175.25),
  (12.5, 142.23, 144.48, 153.54, 181.30),
  (13.0, 147.78, 149.75, 158.84, 187.35),
  (13.5, 153.33, 155.04, 164.14, 193.40),
  (14.0, 158.89, 160.31, 169.44, 199.46),
  (14.5, 164.43, 165.60, 174.73, 205.50),
  (15.0, 169.99, 170.89, 180.03, 211.55),
  (15.5, 175.54, 176.16, 185.33, 217.60),
  (16.0, 181.09, 181.45, 190.63, 223.65),
  (16.5, 186.64, 186.72, 195.93, 229.69),
  (17.0, 192.20, 192.01, 201.23, 235.75),
  (17.5, 197.74, 197.30, 206.52, 241.80),
  (18.0, 203.30, 202.57, 211.82, 247.85),
  (18.5, 208.85, 207.86, 217.12, 253.89),
  (19.0, 214.41, 213.13, 222.42, 259.94),
  (19.5, 219.95, 218.42, 227.72, 265.99),
  (20.0, 225.51, 223.70, 233.01, 272.04),
  (20.5, 231.06, 228.98, 238.31, 278.10),
  (21.0, 236.60, 234.27, 243.61, 284.14),
  (21.5, 242.16, 239.54, 248.91, 290.19),
  (22.0, 247.71, 244.83, 254.21, 296.24),
  (22.5, 253.26, 250.10, 259.51, 302.29),
  (23.0, 258.81, 255.39, 264.80, 308.33),
  (23.5, 264.37, 260.67, 270.10, 314.39),
  (24.0, 269.91, 265.95, 275.40, 320.44),
  (24.5, 275.47, 271.23, 280.70, 326.49),
  (25.0, 281.02, 276.51, 286.00, 332.54)
on conflict (weight_kg) do update set
  zone_1_usd = excluded.zone_1_usd,
  zone_2_usd = excluded.zone_2_usd,
  zone_3_usd = excluded.zone_3_usd,
  zone_4_usd = excluded.zone_4_usd;

-- ───────────── dhl_shipping_rates: países con su zona DHL (1–4) ─────────────
-- La zona pasa de texto libre ("Sudamérica") a la zona oficial; price_pen (precio plano anterior) queda
-- opcional por compatibilidad y ya no se usa para cobrar.
do $$
begin
  if (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'dhl_shipping_rates' and column_name = 'zone') <> 'integer' then
    alter table public.dhl_shipping_rates drop constraint if exists dhl_shipping_rates_zone_check;
    alter table public.dhl_shipping_rates alter column zone type integer using null;
  end if;
end $$;

alter table public.dhl_shipping_rates drop constraint if exists dhl_shipping_rates_zone_check;
alter table public.dhl_shipping_rates add constraint dhl_shipping_rates_zone_check check (zone in (1, 2, 3, 4));
alter table public.dhl_shipping_rates alter column price_pen drop not null;
alter table public.dhl_shipping_rates alter column price_pen set default 0;

insert into public.dhl_shipping_rates (country_code, country_name_es, country_name_en, zone, is_active) values
  ('AI', 'Anguila', 'Anguilla', 1, true),
  ('AG', 'Antigua', 'Antigua', 1, true),
  ('AR', 'Argentina', 'Argentina', 1, true),
  ('AW', 'Aruba', 'Aruba', 1, true),
  ('BS', 'Bahamas', 'Bahamas', 1, true),
  ('BB', 'Barbados', 'Barbados', 1, true),
  ('BZ', 'Belice', 'Belize', 1, true),
  ('BM', 'Bermuda', 'Bermuda', 1, true),
  ('BO', 'Bolivia', 'Bolivia', 1, true),
  ('XB', 'Bonaire', 'Bonaire', 1, true),
  ('BR', 'Brasil', 'Brazil', 1, true),
  ('CA', 'Canadá', 'Canada', 1, true),
  ('CL', 'Chile', 'Chile', 1, true),
  ('CO', 'Colombia', 'Colombia', 1, true),
  ('CR', 'Costa Rica', 'Costa Rica', 1, true),
  ('CU', 'Cuba', 'Cuba', 1, true),
  ('XC', 'Curazao', 'Curaçao', 1, true),
  ('DM', 'Dominica', 'Dominica', 1, true),
  ('EC', 'Ecuador', 'Ecuador', 1, true),
  ('SV', 'El Salvador', 'El Salvador', 1, true),
  ('US', 'Estados Unidos', 'United States', 1, true),
  ('GD', 'Granada', 'Grenada', 1, true),
  ('GP', 'Guadalupe', 'Guadeloupe', 1, true),
  ('GT', 'Guatemala', 'Guatemala', 1, true),
  ('GF', 'Guayana Francesa', 'French Guiana', 1, true),
  ('GY', 'Guyana', 'Guyana', 1, true),
  ('HT', 'Haití', 'Haiti', 1, true),
  ('HN', 'Honduras', 'Honduras', 1, true),
  ('FK', 'Islas Malvinas', 'Falkland Islands', 1, true),
  ('KY', 'Islas Caimán', 'Cayman Islands', 1, true),
  ('TC', 'Islas Turcas y Caicos', 'Turks and Caicos Islands', 1, true),
  ('VI', 'Islas Vírgenes (EE. UU.)', 'U.S. Virgin Islands', 1, true),
  ('VG', 'Islas Vírgenes Británicas', 'British Virgin Islands', 1, true),
  ('JM', 'Jamaica', 'Jamaica', 1, true),
  ('MQ', 'Martinica', 'Martinique', 1, true),
  ('MX', 'México', 'Mexico', 1, true),
  ('MS', 'Montserrat', 'Montserrat', 1, true),
  ('XN', 'Nevis', 'Nevis', 1, true),
  ('NI', 'Nicaragua', 'Nicaragua', 1, true),
  ('PA', 'Panamá', 'Panama', 1, true),
  ('PY', 'Paraguay', 'Paraguay', 1, true),
  ('PR', 'Puerto Rico', 'Puerto Rico', 1, true),
  ('DO', 'República Dominicana', 'Dominican Republic', 1, true),
  ('XY', 'San Bartolomé', 'Saint Barthélemy', 1, true),
  ('XE', 'San Eustaquio', 'Sint Eustatius', 1, true),
  ('VC', 'San Vicente', 'Saint Vincent', 1, true),
  ('LC', 'Santa Lucía', 'Saint Lucia', 1, true),
  ('KN', 'San Cristóbal (St. Kitts)', 'Saint Kitts', 1, true),
  ('XM', 'St. Maarten', 'Sint Maarten', 1, true),
  ('SR', 'Surinam', 'Suriname', 1, true),
  ('TT', 'Trinidad y Tobago', 'Trinidad and Tobago', 1, true),
  ('UY', 'Uruguay', 'Uruguay', 1, true),
  ('VE', 'Venezuela', 'Venezuela', 1, true),
  ('AL', 'Albania', 'Albania', 2, true),
  ('DE', 'Alemania', 'Germany', 2, true),
  ('AD', 'Andorra', 'Andorra', 2, true),
  ('AM', 'Armenia', 'Armenia', 2, true),
  ('AT', 'Austria', 'Austria', 2, true),
  ('BY', 'Bielorrusia', 'Belarus', 2, true),
  ('BA', 'Bosnia y Herzegovina', 'Bosnia and Herzegovina', 2, true),
  ('BG', 'Bulgaria', 'Bulgaria', 2, true),
  ('BE', 'Bélgica', 'Belgium', 2, true),
  ('CY', 'Chipre', 'Cyprus', 2, true),
  ('VA', 'Ciudad del Vaticano', 'Vatican City', 2, true),
  ('HR', 'Croacia', 'Croatia', 2, true),
  ('DK', 'Dinamarca', 'Denmark', 2, true),
  ('SK', 'Eslovaquia', 'Slovakia', 2, true),
  ('SI', 'Eslovenia', 'Slovenia', 2, true),
  ('ES', 'España', 'Spain', 2, true),
  ('EE', 'Estonia', 'Estonia', 2, true),
  ('FI', 'Finlandia', 'Finland', 2, true),
  ('FR', 'Francia', 'France', 2, true),
  ('GE', 'Georgia', 'Georgia', 2, true),
  ('GR', 'Grecia', 'Greece', 2, true),
  ('GL', 'Groenlandia', 'Greenland', 2, true),
  ('HU', 'Hungría', 'Hungary', 2, true),
  ('IE', 'Irlanda', 'Ireland', 2, true),
  ('IS', 'Islandia', 'Iceland', 2, true),
  ('IL', 'Israel', 'Israel', 2, true),
  ('IT', 'Italia', 'Italy', 2, true),
  ('KV', 'Kosovo', 'Kosovo', 2, true),
  ('LV', 'Letonia', 'Latvia', 2, true),
  ('LI', 'Liechtenstein', 'Liechtenstein', 2, true),
  ('LT', 'Lituania', 'Lithuania', 2, true),
  ('LU', 'Luxemburgo', 'Luxembourg', 2, true),
  ('MK', 'Macedonia del Norte', 'North Macedonia', 2, true),
  ('MT', 'Malta', 'Malta', 2, true),
  ('MD', 'Moldavia', 'Moldova', 2, true),
  ('ME', 'Montenegro', 'Montenegro', 2, true),
  ('MC', 'Mónaco', 'Monaco', 2, true),
  ('NO', 'Noruega', 'Norway', 2, true),
  ('NL', 'Países Bajos', 'Netherlands', 2, true),
  ('PL', 'Polonia', 'Poland', 2, true),
  ('PT', 'Portugal', 'Portugal', 2, true),
  ('GB', 'Reino Unido', 'United Kingdom', 2, true),
  ('CZ', 'República Checa', 'Czech Republic', 2, true),
  ('RO', 'Rumania', 'Romania', 2, true),
  ('RU', 'Rusia', 'Russia', 2, true),
  ('SM', 'San Marino', 'San Marino', 2, true),
  ('RS', 'Serbia', 'Serbia', 2, true),
  ('SE', 'Suecia', 'Sweden', 2, true),
  ('CH', 'Suiza', 'Switzerland', 2, true),
  ('TR', 'Turquía', 'Turkey', 2, true),
  ('UA', 'Ucrania', 'Ukraine', 2, true),
  ('BD', 'Bangladesh', 'Bangladesh', 3, true),
  ('KH', 'Camboya', 'Cambodia', 3, true),
  ('CN', 'China', 'China', 3, true),
  ('KP', 'Corea del Norte', 'North Korea', 3, true),
  ('KR', 'Corea del Sur', 'South Korea', 3, true),
  ('PH', 'Filipinas', 'Philippines', 3, true),
  ('HK', 'Hong Kong', 'Hong Kong', 3, true),
  ('IN', 'India', 'India', 3, true),
  ('ID', 'Indonesia', 'Indonesia', 3, true),
  ('JP', 'Japón', 'Japan', 3, true),
  ('LA', 'Laos', 'Laos', 3, true),
  ('SG', 'Singapur', 'Singapore', 3, true),
  ('LK', 'Sri Lanka', 'Sri Lanka', 3, true),
  ('TH', 'Tailandia', 'Thailand', 3, true),
  ('TW', 'Taiwán', 'Taiwan', 3, true),
  ('VN', 'Vietnam', 'Vietnam', 3, true),
  ('AF', 'Afganistán', 'Afghanistan', 4, true),
  ('AO', 'Angola', 'Angola', 4, true),
  ('SA', 'Arabia Saudita', 'Saudi Arabia', 4, true),
  ('DZ', 'Argelia', 'Algeria', 4, true),
  ('AU', 'Australia', 'Australia', 4, true),
  ('AZ', 'Azerbaiyán', 'Azerbaijan', 4, true),
  ('BH', 'Baréin', 'Bahrain', 4, true),
  ('BJ', 'Benín', 'Benin', 4, true),
  ('BW', 'Botsuana', 'Botswana', 4, true),
  ('BN', 'Brunéi', 'Brunei', 4, true),
  ('BF', 'Burkina Faso', 'Burkina Faso', 4, true),
  ('BI', 'Burundi', 'Burundi', 4, true),
  ('BT', 'Bután', 'Bhutan', 4, true),
  ('CV', 'Cabo Verde', 'Cape Verde', 4, true),
  ('CM', 'Camerún', 'Cameroon', 4, true),
  ('TD', 'Chad', 'Chad', 4, true),
  ('KM', 'Comoras', 'Comoros', 4, true),
  ('CD', 'Congo (Rep. Dem.)', 'Congo (Dem. Rep.)', 4, true),
  ('CG', 'Congo', 'Congo', 4, true),
  ('CI', 'Costa de Marfil', 'Ivory Coast', 4, true),
  ('EG', 'Egipto', 'Egypt', 4, true),
  ('AE', 'Emiratos Árabes Unidos', 'United Arab Emirates', 4, true),
  ('ER', 'Eritrea', 'Eritrea', 4, true),
  ('ET', 'Etiopía', 'Ethiopia', 4, true),
  ('FJ', 'Fiyi', 'Fiji', 4, true),
  ('GA', 'Gabón', 'Gabon', 4, true),
  ('GM', 'Gambia', 'Gambia', 4, true),
  ('GH', 'Ghana', 'Ghana', 4, true),
  ('GI', 'Gibraltar', 'Gibraltar', 4, true),
  ('GU', 'Guam', 'Guam', 4, true),
  ('GG', 'Guernsey', 'Guernsey', 4, true),
  ('GQ', 'Guinea Ecuatorial', 'Equatorial Guinea', 4, true),
  ('GW', 'Guinea-Bisáu', 'Guinea-Bissau', 4, true),
  ('IR', 'Irán', 'Iran', 4, true),
  ('IQ', 'Irak', 'Iraq', 4, true),
  ('RE', 'Isla de Reunión', 'Réunion', 4, true),
  ('IC', 'Islas Canarias', 'Canary Islands', 4, true),
  ('CK', 'Islas Cook', 'Cook Islands', 4, true),
  ('FO', 'Islas Feroe', 'Faroe Islands', 4, true),
  ('MH', 'Islas Marshall', 'Marshall Islands', 4, true),
  ('SB', 'Islas Salomón', 'Solomon Islands', 4, true),
  ('JE', 'Jersey', 'Jersey', 4, true),
  ('JO', 'Jordania', 'Jordan', 4, true),
  ('KZ', 'Kazajistán', 'Kazakhstan', 4, true),
  ('KE', 'Kenia', 'Kenya', 4, true),
  ('KG', 'Kirguistán', 'Kyrgyzstan', 4, true),
  ('KI', 'Kiribati', 'Kiribati', 4, true),
  ('KW', 'Kuwait', 'Kuwait', 4, true),
  ('LS', 'Lesoto', 'Lesotho', 4, true),
  ('LR', 'Liberia', 'Liberia', 4, true),
  ('LY', 'Libia', 'Libya', 4, true),
  ('LB', 'Líbano', 'Lebanon', 4, true),
  ('MO', 'Macao', 'Macau', 4, true),
  ('MG', 'Madagascar', 'Madagascar', 4, true),
  ('MY', 'Malasia', 'Malaysia', 4, true),
  ('MW', 'Malaui', 'Malawi', 4, true),
  ('MV', 'Maldivas', 'Maldives', 4, true),
  ('ML', 'Malí', 'Mali', 4, true),
  ('MA', 'Marruecos', 'Morocco', 4, true),
  ('MU', 'Mauricio', 'Mauritius', 4, true),
  ('MR', 'Mauritania', 'Mauritania', 4, true),
  ('YT', 'Mayotte', 'Mayotte', 4, true),
  ('FM', 'Micronesia', 'Micronesia', 4, true),
  ('MN', 'Mongolia', 'Mongolia', 4, true),
  ('MZ', 'Mozambique', 'Mozambique', 4, true),
  ('MM', 'Myanmar', 'Myanmar', 4, true),
  ('NA', 'Namibia', 'Namibia', 4, true),
  ('NP', 'Nepal', 'Nepal', 4, true),
  ('NE', 'Níger', 'Niger', 4, true),
  ('NG', 'Nigeria', 'Nigeria', 4, true),
  ('NU', 'Niue', 'Niue', 4, true),
  ('NC', 'Nueva Caledonia', 'New Caledonia', 4, true),
  ('NZ', 'Nueva Zelanda', 'New Zealand', 4, true),
  ('OM', 'Omán', 'Oman', 4, true),
  ('PK', 'Pakistán', 'Pakistan', 4, true),
  ('PW', 'Palaos', 'Palau', 4, true),
  ('PG', 'Papúa Nueva Guinea', 'Papua New Guinea', 4, true),
  ('QA', 'Catar', 'Qatar', 4, true),
  ('GN', 'Guinea', 'Guinea', 4, true),
  ('NR', 'Nauru', 'Nauru', 4, true),
  ('CF', 'República Centroafricana', 'Central African Republic', 4, true),
  ('RW', 'Ruanda', 'Rwanda', 4, true),
  ('MP', 'Saipán', 'Saipan', 4, true),
  ('WS', 'Samoa', 'Samoa', 4, true),
  ('AS', 'Samoa Americana', 'American Samoa', 4, true),
  ('SH', 'Santa Helena', 'Saint Helena', 4, true),
  ('ST', 'Santo Tomé y Príncipe', 'São Tomé and Príncipe', 4, true),
  ('SN', 'Senegal', 'Senegal', 4, true),
  ('SC', 'Seychelles', 'Seychelles', 4, true),
  ('SL', 'Sierra Leona', 'Sierra Leone', 4, true),
  ('SY', 'Siria', 'Syria', 4, true),
  ('SO', 'Somalia', 'Somalia', 4, true),
  ('XS', 'Somalilandia', 'Somaliland', 4, true),
  ('SZ', 'Suazilandia', 'Eswatini', 4, true),
  ('ZA', 'Sudáfrica', 'South Africa', 4, true),
  ('SD', 'Sudán', 'Sudan', 4, true),
  ('SS', 'Sudán del Sur', 'South Sudan', 4, true),
  ('PF', 'Tahití', 'Tahiti', 4, true),
  ('TZ', 'Tanzania', 'Tanzania', 4, true),
  ('TJ', 'Tayikistán', 'Tajikistan', 4, true),
  ('TL', 'Timor Oriental', 'East Timor', 4, true),
  ('TG', 'Togo', 'Togo', 4, true),
  ('TO', 'Tonga', 'Tonga', 4, true),
  ('TM', 'Turkmenistán', 'Turkmenistan', 4, true),
  ('TV', 'Tuvalu', 'Tuvalu', 4, true),
  ('TN', 'Túnez', 'Tunisia', 4, true),
  ('UG', 'Uganda', 'Uganda', 4, true),
  ('UZ', 'Uzbekistán', 'Uzbekistan', 4, true),
  ('VU', 'Vanuatu', 'Vanuatu', 4, true),
  ('YE', 'Yemen', 'Yemen', 4, true),
  ('DJ', 'Yibuti', 'Djibouti', 4, true),
  ('ZM', 'Zambia', 'Zambia', 4, true),
  ('ZW', 'Zimbabue', 'Zimbabwe', 4, true)
on conflict (country_code) do update set
  country_name_es = excluded.country_name_es,
  country_name_en = excluded.country_name_en,
  zone = excluded.zone,
  is_active = true;

-- ───────────── store_settings: parámetros editables del tarifario ─────────────
alter table public.store_settings add column if not exists dhl_fuel_surcharge_pct numeric(6,2) not null default 43.00;
alter table public.store_settings add column if not exists dhl_igv_pct numeric(6,2) not null default 18.00;
alter table public.store_settings add column if not exists dhl_default_item_weight_kg numeric(6,3) not null default 0.35;
alter table public.store_settings drop constraint if exists store_settings_dhl_params_check;
alter table public.store_settings add constraint store_settings_dhl_params_check check (
  dhl_fuel_surcharge_pct between 0 and 300
  and dhl_igv_pct between 0 and 100
  and dhl_default_item_weight_kg > 0 and dhl_default_item_weight_kg <= 25
);

-- Fase 3: etiqueta bajo el precio (elegible por producto) y cortesías administrables.

-- ─────────────────────────── products: etiqueta bajo el precio ───────────────────────────
-- auto: preventa o stock ("Quedan X" / "Últimas unidades"); preorder: PREVENTA y fecha de llegada;
-- custom: texto propio (badge_label / badge_label_en); none: sin etiqueta. Solo presentación: no cambia stock ni compra.
alter table public.products add column if not exists badge_mode text not null default 'auto';
alter table public.products add column if not exists badge_label text;
alter table public.products add column if not exists badge_label_en text;
alter table public.products drop constraint if exists products_badge_check;
alter table public.products add constraint products_badge_check check (
  badge_mode in ('auto', 'preorder', 'custom', 'none')
  and char_length(coalesce(badge_label, '')) <= 40
  and char_length(coalesce(badge_label_en, '')) <= 40
);

-- ─────────────────────────── courtesies ───────────────────────────
-- Regalos de la tienda: independientes (product_id null) o ligados a un producto (como mucho una por producto).
create table if not exists public.courtesies (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products (id) on delete set null,
  title_es text not null check (char_length(btrim(title_es)) between 1 and 200),
  title_en text,
  conditions_es text not null default '',
  conditions_en text,
  image_url text check (image_url ~ '^(https://|/)'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists courtesies_product_id_key on public.courtesies (product_id) where product_id is not null;

drop trigger if exists courtesies_set_updated_at on public.courtesies;
create trigger courtesies_set_updated_at
  before update on public.courtesies
  for each row execute function public.set_updated_at();

alter table public.courtesies enable row level security;

revoke all on public.courtesies from anon, authenticated;
grant select on public.courtesies to anon, authenticated;
grant insert, update, delete on public.courtesies to authenticated;

drop policy if exists "courtesies_public_read" on public.courtesies;
create policy "courtesies_public_read" on public.courtesies
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "courtesies_admin_read" on public.courtesies;
create policy "courtesies_admin_read" on public.courtesies
  for select to authenticated
  using (public.is_admin());

drop policy if exists "courtesies_admin_insert" on public.courtesies;
create policy "courtesies_admin_insert" on public.courtesies
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "courtesies_admin_update" on public.courtesies;
create policy "courtesies_admin_update" on public.courtesies
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "courtesies_admin_delete" on public.courtesies;
create policy "courtesies_admin_delete" on public.courtesies
  for delete to authenticated
  using (public.is_admin());

-- Ver supabase/migrations/20261219130000_product_custom_badges.sql
-- Varias etiquetas bajo el precio, con colores de una paleta fija (src/shared/priceBadge.js).
-- custom_badges: [{ "text_es": "...", "text_en": "...", "variant": "..." }], en el orden en que se muestran.
-- show_auto_badge: si además sale la automática (Quedan X / Últimas unidades / PREVENTA · Llega …).
-- auto_badge_variant: color de la automática; null = el de siempre según el aviso.
-- badge_mode / badge_label / badge_label_en (Fase 3) se conservan por compatibilidad. Idempotente.
alter table public.products add column if not exists custom_badges jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists show_auto_badge boolean not null default true;
alter table public.products add column if not exists auto_badge_variant text;
alter table public.products drop constraint if exists products_custom_badges_check;
alter table public.products add constraint products_custom_badges_check check (
  jsonb_typeof(custom_badges) = 'array'
  and (auto_badge_variant is null or auto_badge_variant in
    ('white_teal', 'amber_red', 'teal_solid', 'navy_solid', 'coral_red', 'mint_green', 'amber_soft'))
);

-- La etiqueta única de antes pasa a ser la primera de la lista; "Ninguno" pasa a "sin automática".
update public.products
  set custom_badges = jsonb_build_array(jsonb_build_object(
        'text_es', btrim(badge_label), 'text_en', coalesce(btrim(badge_label_en), ''), 'variant', 'teal_solid')),
      show_auto_badge = false, badge_mode = 'auto', badge_label = null, badge_label_en = null
  where badge_mode = 'custom' and btrim(coalesce(badge_label, '')) <> '' and custom_badges = '[]'::jsonb;
update public.products set show_auto_badge = false, badge_mode = 'auto' where badge_mode = 'none';

-- Ver supabase/migrations/20261219140000_customer_account.sql
-- Cuenta de cliente completa: pedidos propios, libreta de direcciones y etiqueta ámbar sin franja. Idempotente.

-- ───────────── Etiquetas: ámbar sólido sin franja roja ("Últimas unidades") ─────────────
alter table public.products drop constraint if exists products_custom_badges_check;
alter table public.products add constraint products_custom_badges_check check (
  jsonb_typeof(custom_badges) = 'array'
  and (auto_badge_variant is null or auto_badge_variant in
    ('white_teal', 'amber_red', 'amber_solid', 'teal_solid', 'navy_solid', 'coral_red', 'mint_green', 'amber_soft'))
);

-- ───────────── orders.user_id: pedidos hechos con sesión iniciada ─────────────
-- Lo escribe SOLO la Edge Function izipay-create-payment tras verificar el JWT. Invitado = null.
alter table public.orders add column if not exists user_id uuid references auth.users (id) on delete set null;
create index if not exists orders_user_id_idx on public.orders (user_id);

-- El cliente lee sus pedidos y nada más: sin políticas de INSERT, UPDATE ni DELETE para él.
drop policy if exists "orders_own_read" on public.orders;
create policy "orders_own_read" on public.orders
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- ───────────── customer_addresses: libreta de envío ─────────────
create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 60),
  destination text not null check (destination in ('lima', 'provincia', 'extranjero')),
  courier text,
  delivery_mode text check (delivery_mode in ('agencia', 'domicilio')),
  meeting_point text check (char_length(meeting_point) <= 120),
  department text check (char_length(department) <= 80),
  province text check (char_length(province) <= 80),
  district text check (char_length(district) <= 80),
  agency text check (char_length(agency) <= 120),
  address text check (char_length(address) <= 160),
  reference text check (char_length(reference) <= 120),
  postal_code text check (char_length(postal_code) <= 10),
  country_code text check (country_code ~ '^([A-Z]{2}|OTRO)$'),
  city text check (char_length(city) <= 80),
  dni text check (char_length(dni) <= 12),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Mismas combinaciones que src/shared/checkoutRules.js
  constraint customer_addresses_courier_check check (
    courier is null
    or (destination = 'lima' and courier in ('punto-lima', 'motorizado-indrive', 'motorizado-propio', 'olva', 'shalom'))
    or (destination = 'provincia' and courier in ('olva', 'shalom'))
    or (destination = 'extranjero' and courier = 'dhl')
  ),
  -- Shalom solo entrega en agencia
  constraint customer_addresses_shalom_check check (courier is distinct from 'shalom' or delivery_mode is distinct from 'domicilio')
);

create index if not exists customer_addresses_user_idx on public.customer_addresses (user_id, created_at desc);
-- Una sola predeterminada por cuenta
create unique index if not exists customer_addresses_one_default_idx on public.customer_addresses (user_id) where is_default;

drop trigger if exists customer_addresses_set_updated_at on public.customer_addresses;
create trigger customer_addresses_set_updated_at
  before update on public.customer_addresses
  for each row execute function public.set_updated_at();

-- Al marcar una como predeterminada se desmarca la anterior (con los permisos y la RLS de quien guarda).
create or replace function public.customer_addresses_single_default()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.is_default then
    update public.customer_addresses
      set is_default = false
      where user_id = new.user_id and id <> new.id and is_default;
  end if;
  return new;
end;
$$;

revoke execute on function public.customer_addresses_single_default() from public, anon, authenticated;

drop trigger if exists customer_addresses_single_default on public.customer_addresses;
create trigger customer_addresses_single_default
  before insert or update of is_default on public.customer_addresses
  for each row execute function public.customer_addresses_single_default();

alter table public.customer_addresses enable row level security;

revoke all on public.customer_addresses from anon, authenticated;
grant select, insert, update, delete on public.customer_addresses to authenticated;

drop policy if exists "customer_addresses_own_select" on public.customer_addresses;
create policy "customer_addresses_own_select" on public.customer_addresses
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "customer_addresses_own_insert" on public.customer_addresses;
create policy "customer_addresses_own_insert" on public.customer_addresses
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "customer_addresses_own_update" on public.customer_addresses;
create policy "customer_addresses_own_update" on public.customer_addresses
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "customer_addresses_own_delete" on public.customer_addresses;
create policy "customer_addresses_own_delete" on public.customer_addresses
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Documento del comprador (opcional, se autocompleta en envíos al extranjero) y dirección desglosada en la libreta
-- ("Lima y Callao": provincia y distrito ya tenían columna; address guarda la calle). Idempotente.
-- Mismas reglas que src/shared/document.js y src/shared/checkoutRules.js.

-- ───────────── customer_profiles: tipo y número de documento ─────────────
alter table public.customer_profiles
  add column if not exists document_type text,
  add column if not exists document_type_other text,
  add column if not exists document_number text;

-- Completo o nada; el nombre del documento solo va con 'other'.
alter table public.customer_profiles drop constraint if exists customer_profiles_document_check;
alter table public.customer_profiles add constraint customer_profiles_document_check check (
  (document_type is null and document_type_other is null and document_number is null)
  or (
    document_type is not null
    and document_type in ('identity', 'passport', 'foreigner_card', 'other')
    and document_number is not null
    and document_number ~ '^[A-Z0-9]{4,20}$'
    and (document_type = 'other') = (document_type_other is not null)
    and (document_type_other is null or char_length(btrim(document_type_other)) between 1 and 60)
  )
);

-- La RLS ya limita cada cliente a su fila; anon sigue sin permisos.
grant update (document_type, document_type_other, document_number) on public.customer_profiles to authenticated;

-- ───────────── customer_addresses: número e interior aparte de la calle ─────────────
alter table public.customer_addresses
  add column if not exists address_number text check (char_length(address_number) <= 40),
  add column if not exists address_unit text check (char_length(address_unit) <= 60);

-- ───────────── Campaña / Ofertas (supabase/migrations/20261220130000_promo_section.sql) ─────────────
-- Sección de campaña ("Ofertas") renombrable y ocultable desde /admin/promos/ofertas.
-- store_settings: si se muestra, su nombre en cada idioma y si suma sola los productos con descuento.
-- products.is_in_promo: producto agregado a mano a la campaña (no toca su precio ni su descuento).
-- Mismas reglas que src/shared/promo.js. La RLS no cambia: store_settings (lectura pública, escritura admin) y
-- products (el público solo ve published/sold) ya cubren las columnas nuevas. Idempotente.
alter table public.store_settings
  add column if not exists promo_section_enabled boolean not null default true,
  add column if not exists promo_section_title_es text not null default 'Ofertas',
  add column if not exists promo_section_title_en text not null default 'Deals',
  add column if not exists promo_include_discounted boolean not null default true;

alter table public.store_settings drop constraint if exists store_settings_promo_titles_check;
alter table public.store_settings add constraint store_settings_promo_titles_check check (
  char_length(btrim(promo_section_title_es)) between 1 and 40
  and char_length(btrim(promo_section_title_en)) between 1 and 40
);

alter table public.products add column if not exists is_in_promo boolean not null default false;

-- ───────────── Alias del cliente (supabase/migrations/20261220140000_profile_alias.sql) ─────────────
-- Alias / apodo opcional del cliente: se muestra solo a él, en el botón de cuenta del header, en lugar de su primer
-- nombre. No es único. Misma regla que cleanAlias en src/shared/customers.js (máximo 24). Idempotente.
alter table public.customer_profiles add column if not exists alias text;

alter table public.customer_profiles drop constraint if exists customer_profiles_alias_check;
alter table public.customer_profiles add constraint customer_profiles_alias_check
  check (alias is null or char_length(btrim(alias)) between 1 and 24);

-- Las políticas RLS no cambian (cada cliente, solo su fila). Los permisos de escritura van columna por columna;
-- anon sigue sin ninguno.
grant update (alias) on public.customer_profiles to authenticated;

-- ───────────── Regla de Cortesías (supabase/migrations/20261222120000_courtesy_rule_40.sql) ─────────────
-- store_settings.courtesy_min_purchase_pen: umbral en soles (S/ 40.00 por defecto), editable en /admin → Cortesías.
-- courtesies.extra_price_pen: precio de cada unidad adicional (null = "Adicional por confirmar": no se venden extra).
-- courtesies.max_free_qty: unidades del modelo que cubre la única cortesía gratis del pedido (póster 1, armables A4 4).
-- Mismas reglas que src/shared/courtesies.js (courtesyQuote), que también usa izipay-create-payment.
-- La RLS no cambia: store_settings (lectura pública, escritura admin) y courtesies (el público solo ve las activas;
-- escritura exclusiva de public.is_admin()) ya cubren las columnas nuevas. Idempotente.
alter table public.store_settings
  add column if not exists courtesy_min_purchase_pen numeric(10,2) not null default 40;
alter table public.store_settings drop constraint if exists store_settings_courtesy_min_check;
alter table public.store_settings add constraint store_settings_courtesy_min_check check (courtesy_min_purchase_pen >= 0);

alter table public.courtesies
  add column if not exists extra_price_pen numeric(10,2),
  add column if not exists max_free_qty integer not null default 1;
alter table public.courtesies drop constraint if exists courtesies_extra_price_check;
alter table public.courtesies add constraint courtesies_extra_price_check check (extra_price_pen is null or extra_price_pen >= 0);
alter table public.courtesies drop constraint if exists courtesies_max_free_qty_check;
alter table public.courtesies add constraint courtesies_max_free_qty_check check (max_free_qty >= 1);

-- ───────────── Código de cortesía (supabase/migrations/20261230190000_courtesy_code.sql) ─────────────
-- Cortesías: código corto y único por ítem (CT0001, CT0002…) para su enlace directo /politicas?cortesia=ct0001#cortesias
--   code_no = correlativo que asigna la base (también a las filas que ya existen) y que nadie puede editar ni repetir
--   code    = 'CT' + correlativo con 4 cifras o más; no depende del título: renombrar una cortesía no rompe su enlace
-- Aditiva: no cambia ningún dato existente ni la RLS. Sin permisos nuevos: la identidad no pide acceso a su secuencia.
-- Idempotente.
alter table public.courtesies
  add column if not exists code_no integer generated always as identity;

alter table public.courtesies
  add column if not exists code text
  generated always as ('CT' || lpad(code_no::text, greatest(4, length(code_no::text)), '0')) stored;

create unique index if not exists courtesies_code_key on public.courtesies (code);

-- ───────────── Código automático y video (supabase/migrations/20261223120000_product_code_video.sql) ─────────────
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

-- Récords de la consola arcade: mejor marca por cliente y juego, Top 5 y puesto propio.
--    * Los 12 juegos son los de src/features/arcade/records.js. En mines (segundos) y memory (movimientos) gana el
--      número MENOR; en los demás, el mayor. Esa regla vive solo en arcade_rank_key(): la usan el índice, el récord y
--      el ranking. Si algún día cambia, hay que recrear el índice arcade_scores_ranking_idx.
--    * El cliente no escribe la tabla: solo submit_arcade_score(). Cada uno lee lo suyo y el administrador, todo.
--    * El ranking público da primer nombre y puntaje; nunca correo, apellidos, alias ni user_id.
--    * El puntaje lo informa el navegador: los topes frenan números absurdos, no a quien sepa falsificar uno creíble.
-- Idempotente.

-- Interna: clave de orden. Siempre gana la MENOR.
create or replace function public.arcade_rank_key(p_game_id text, p_score integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when p_game_id in ('mines', 'memory') then p_score else -p_score end;
$$;
revoke execute on function public.arcade_rank_key(text, integer) from public, anon, authenticated;

create table if not exists public.arcade_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  game_id text not null constraint arcade_scores_game_id_check check (game_id in (
    'snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill'
  )),
  best_score integer not null constraint arcade_scores_best_score_check check (best_score > 0),
  achieved_at timestamptz not null default now(), -- cambia solo al superar el récord: desempata a favor del primero
  created_at timestamptz not null default now(),
  primary key (user_id, game_id)
);
create index if not exists arcade_scores_ranking_idx
  on public.arcade_scores (game_id, public.arcade_rank_key(game_id, best_score), achieved_at, user_id);

alter table public.arcade_scores enable row level security;
revoke all on public.arcade_scores from public, anon, authenticated;
grant select, delete on public.arcade_scores to authenticated;

drop policy if exists "arcade_scores_read" on public.arcade_scores;
create policy "arcade_scores_read" on public.arcade_scores
  for select to authenticated using ((select auth.uid()) = user_id or (select public.is_admin()));
drop policy if exists "arcade_scores_admin_delete" on public.arcade_scores;
create policy "arcade_scores_admin_delete" on public.arcade_scores
  for delete to authenticated using ((select public.is_admin()));

-- Interna: tope creíble por juego (null = juego desconocido). Holgados: más vale no rechazar una partida real.
create or replace function public.arcade_score_limit(p_game_id text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_game_id
    when 'snake' then 5000      -- tablero lleno: 4420
    when 'mines' then 999       -- el reloj del juego se detiene en 999 s
    when 'memory' then 999
    when 'duel' then 200        -- niveles
    when 'jump' then 100000     -- unos 20 por segundo como máximo
    when 'road' then 500000
    when 'bricks' then 500000
    when 'defense' then 500000
    when 'tanks' then 500000
    when 'cross' then 500000
    when 'blocks' then 1000000
    when 'fill' then 1000000
  end;
$$;
revoke execute on function public.arcade_score_limit(text) from public, anon, authenticated;

-- Interna: nombre para el ranking. Primera palabra (solo letras) del primer dato que la tenga; un texto con @ se
-- ignora entero, para que un correo escrito como nombre no asome ni a medias.
create or replace function public.arcade_display_name(p_full_name text, p_meta jsonb)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce((
    select rtrim(left(initcap(w.word), 18), '-''’')
    from unnest(array[p_full_name, p_meta ->> 'full_name', p_meta ->> 'name']) with ordinality as s (raw, n)
    cross join lateral (
      select substring(normalize(s.raw) from '[[:alpha:]]+(?:[''’-][[:alpha:]]+)*') as word
    ) as w
    where s.raw not like '%@%' and w.word is not null
    order by s.n
    limit 1
  ), 'Coleccionista');
$$;
revoke execute on function public.arcade_display_name(text, jsonb) from public, anon, authenticated;

-- Interna: ranking completo de un juego (trae user_id: jamás se expone al cliente).
create or replace function public.arcade_ranking(p_game_id text)
returns table (user_id uuid, score integer, rank bigint)
language sql
stable
set search_path = ''
as $$
  select s.user_id, s.best_score,
    row_number() over (order by public.arcade_rank_key(s.game_id, s.best_score), s.achieved_at, s.user_id)
  from public.arcade_scores s
  where s.game_id = p_game_id;
$$;
revoke execute on function public.arcade_ranking(text) from public, anon, authenticated;

create or replace function public.submit_arcade_score(p_game_id text, p_score integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := public.arcade_score_limit(p_game_id);
  v_new boolean;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión para guardar tu récord.' using errcode = '42501';
  end if;
  if v_limit is null then
    raise exception 'Juego desconocido.' using errcode = '22023';
  end if;
  if p_score is null or p_score <= 0 or p_score > v_limit then
    raise exception 'Puntaje fuera de rango.' using errcode = '22023';
  end if;

  -- una sola sentencia: dos partidas a la vez no pueden pisar la mejor
  insert into public.arcade_scores as s (user_id, game_id, best_score)
  values (v_uid, p_game_id, p_score)
  on conflict (user_id, game_id) do update
    set best_score = excluded.best_score, achieved_at = now()
    where public.arcade_rank_key(s.game_id, excluded.best_score) < public.arcade_rank_key(s.game_id, s.best_score);
  v_new := found;

  select jsonb_build_object(
    'best_score', r.score, 'is_new_record', v_new, 'rank', r.rank,
    'total_players', (select count(*) from public.arcade_scores a where a.game_id = p_game_id)
  ) into v_result
  from public.arcade_ranking(p_game_id) r
  where r.user_id = v_uid;
  return v_result;
end;
$$;
revoke execute on function public.submit_arcade_score(text, integer) from public, anon;
grant execute on function public.submit_arcade_score(text, integer) to authenticated;

create or replace function public.get_arcade_leaderboard(p_game_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_result jsonb;
begin
  if public.arcade_score_limit(p_game_id) is null then
    raise exception 'Juego desconocido.' using errcode = '22023';
  end if;

  with ranked as materialized (
    select * from public.arcade_ranking(p_game_id)
  ), shown as (
    select r.rank, r.score, coalesce(r.user_id = v_uid, false) as is_me,
      public.arcade_display_name(p.full_name, u.raw_user_meta_data) as display_name
    from ranked r
    join auth.users u on u.id = r.user_id
    left join public.customer_profiles p on p.user_id = r.user_id
    where r.rank <= 5 or r.user_id = v_uid
  )
  select jsonb_build_object(
    'top', coalesce((
      select jsonb_agg(jsonb_build_object('rank', s.rank, 'display_name', s.display_name, 'score', s.score, 'is_me', s.is_me) order by s.rank)
      from shown s where s.rank <= 5
    ), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', s.rank, 'display_name', s.display_name, 'score', s.score) from shown s where s.is_me),
    'total_players', (select count(*) from ranked)
  ) into v_result;
  return v_result;
end;
$$;
revoke execute on function public.get_arcade_leaderboard(text) from public;
grant execute on function public.get_arcade_leaderboard(text) to anon, authenticated;

create or replace function public.get_my_arcade_scores()
returns table (game_id text, best_score integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para ver tus récords.' using errcode = '42501';
  end if;
  return query
    select s.game_id, s.best_score from public.arcade_scores s where s.user_id = auth.uid() order by s.game_id;
end;
$$;
revoke execute on function public.get_my_arcade_scores() from public, anon;
grant execute on function public.get_my_arcade_scores() to authenticated;

-- ─────────────────────────── policy_images ───────────────────────────
-- Láminas de /politicas administrables (/admin/diseno/politicas): las 6 de public/images/politicas/ y las que se
-- suban a catalog/politicas/. section_key = pestaña de la guía (lima, preventas, legal…); null = arriba de todas.
create table if not exists public.policy_images (
  id uuid primary key default gen_random_uuid(),
  section_key text check (section_key ~ '^[a-z0-9-]{1,40}$'),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  alt_text text check (char_length(alt_text) <= 500),
  image_url text not null check (image_url ~ '^(https://|/)'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  is_preset boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists policy_images_order_idx on public.policy_images (sort_order);

drop trigger if exists policy_images_set_updated_at on public.policy_images;
create trigger policy_images_set_updated_at
  before update on public.policy_images
  for each row execute function public.set_updated_at();

-- Precarga (nombres exactos de los archivos; "Politicas de preventa .webp" lleva un espacio antes del punto).
-- Solo con la tabla vacía: repetir este archivo no revive una lámina que el dueño reemplazó o eliminó.
insert into public.policy_images (section_key, label, alt_text, image_url, sort_order, is_preset)
select * from (values
  ('lima', 'Envíos locales', 'Lámina de envíos locales: puntos de entrega presencial en Lima, motorizado gestionado por la tienda o por ti, y pagos en Perú.', '/images/politicas/Envios%20Locales.webp', 0, true),
  ('envios-peru', 'Envíos nacionales', 'Lámina de envíos nacionales: Olva Courier y Shalom, tiempos de entrega y qué hacer ante un incidente de transporte.', '/images/politicas/Envios%20Nacionales.webp', 1, true),
  ('internacional', 'Envíos internacionales', 'Lámina de envíos internacionales por DHL: tarifa referencial, métodos de pago y destinos con envíos comprobados.', '/images/politicas/Envios%20internacionales.webp', 2, true),
  ('preventas', 'Políticas de preventa', 'Lámina de políticas de preventa: separación con pago total, pagos en partes, cierre, cancelaciones y reembolsos.', '/images/politicas/Politicas%20de%20preventa%20.webp', 3, true),
  ('garantia', 'Garantía y reclamos', 'Lámina de garantía y reclamos: plazo de 5 días, originales y remasterizados, sobres sellados, cambios y cancelaciones.', '/images/politicas/Garantia%20y%20reclamos.webp', 4, true),
  ('legal', 'Términos: antes de comprar', 'Lámina de términos: artículos vintage, disponibilidad y precios, privacidad y cookies, propiedad intelectual y reclamos.', '/images/politicas/Terminos.webp', 5, true)
) as preset (section_key, label, alt_text, image_url, sort_order, is_preset)
where not exists (select 1 from public.policy_images);

alter table public.policy_images enable row level security;

revoke all on public.policy_images from anon, authenticated;
grant select on public.policy_images to anon, authenticated;
grant insert, update, delete on public.policy_images to authenticated;

-- La tienda solo ve las activas; el panel ve todas.
drop policy if exists "policy_images_public_read" on public.policy_images;
create policy "policy_images_public_read" on public.policy_images
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "policy_images_admin_read" on public.policy_images;
create policy "policy_images_admin_read" on public.policy_images
  for select to authenticated
  using (public.is_admin());

drop policy if exists "policy_images_admin_insert" on public.policy_images;
create policy "policy_images_admin_insert" on public.policy_images
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "policy_images_admin_update" on public.policy_images;
create policy "policy_images_admin_update" on public.policy_images
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "policy_images_admin_delete" on public.policy_images;
create policy "policy_images_admin_delete" on public.policy_images
  for delete to authenticated
  using (public.is_admin());

-- Consola arcade: suma Come-Fichas (maze) y Muro Boom (boom) a los récords en la cuenta y al ranking.
-- No toca los récords existentes. Los topes son los mismos de src/features/arcade/records.js.
-- Idempotente.
alter table public.arcade_scores drop constraint if exists arcade_scores_game_id_check;
alter table public.arcade_scores add constraint arcade_scores_game_id_check check (game_id in (
  'snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill',
  'maze', 'boom'
));

create or replace function public.arcade_score_limit(p_game_id text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_game_id
    when 'snake' then 5000      -- tablero lleno: 4420
    when 'mines' then 999       -- el reloj del juego se detiene en 999 s
    when 'memory' then 999
    when 'duel' then 200        -- niveles
    when 'jump' then 100000     -- unos 20 por segundo como máximo
    when 'road' then 500000
    when 'bricks' then 500000
    when 'defense' then 500000
    when 'tanks' then 500000
    when 'cross' then 500000
    when 'blocks' then 1000000
    when 'fill' then 1000000
    when 'maze' then 1000000
    when 'boom' then 1000000
  end;
$$;
revoke execute on function public.arcade_score_limit(text) from public, anon, authenticated;

-- ───────────── Licencia dinámica y código editable (supabase/migrations/20261228120000_license_fk_editable_code.sql) ─────────────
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

-- ───────────── DHL: margen y tarifas privadas (supabase/migrations/20261228150000_dhl_settings_margin.sql) ─────────────
-- Margen de envío DHL, paso 1 de 2 (solo agrega: la web publicada sigue igual).
--    * public.dhl_settings (fila única): fuel_pct, igv_pct y margin_pct. La lee y edita solo is_admin(); la Edge
--      Function izipay-create-payment la lee con service_role.
--    * Si DHL cambia el combustible o el IGV, se editan aquí, porque /admin ya no los muestra:
--        update public.dhl_settings set fuel_pct = 43, igv_pct = 18 where id = 1;
--    * get_dhl_zone_rates(): lo único que recibe la tienda, las tarifas finales en USD por tramo y zona. Misma fórmula
--      que src/shared/dhlMargin.js. Va redondeada a céntimos (es el único redondeo): con todos los decimales, el
--      margen se podría despejar factorizando el número.
-- Idempotente.
create table if not exists public.dhl_settings (
  id smallint primary key default 1 check (id = 1),
  fuel_pct numeric(6,2) not null default 43 check (fuel_pct >= 0 and fuel_pct <= 300),
  igv_pct numeric(6,2) not null default 18 check (igv_pct >= 0 and igv_pct <= 100),
  margin_pct numeric(6,2) not null default 0 check (margin_pct >= 0 and margin_pct <= 200),
  updated_at timestamptz not null default now()
);
insert into public.dhl_settings (id, fuel_pct, igv_pct)
select 1, dhl_fuel_surcharge_pct, dhl_igv_pct from public.store_settings where id = 1
on conflict (id) do nothing;

drop trigger if exists dhl_settings_set_updated_at on public.dhl_settings;
create trigger dhl_settings_set_updated_at
  before update on public.dhl_settings
  for each row execute function public.set_updated_at();

alter table public.dhl_settings enable row level security;
revoke all on public.dhl_settings from anon, authenticated;
grant select, update on public.dhl_settings to authenticated;

drop policy if exists "dhl_settings_admin_read" on public.dhl_settings;
create policy "dhl_settings_admin_read" on public.dhl_settings
  for select to authenticated
  using (public.is_admin());

drop policy if exists "dhl_settings_admin_update" on public.dhl_settings;
create policy "dhl_settings_admin_update" on public.dhl_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "dhl_zone_rates_admin_read" on public.dhl_zone_rates;
create policy "dhl_zone_rates_admin_read" on public.dhl_zone_rates
  for select to authenticated
  using (public.is_admin());

create or replace function public.get_dhl_zone_rates()
returns table (weight_kg numeric, zone_1_usd numeric, zone_2_usd numeric, zone_3_usd numeric, zone_4_usd numeric)
language sql
stable
security definer
set search_path = public
as $$
  select r.weight_kg, round(r.zone_1_usd * f.k, 2), round(r.zone_2_usd * f.k, 2), round(r.zone_3_usd * f.k, 2), round(r.zone_4_usd * f.k, 2)
  from public.dhl_zone_rates r
  cross join (
    select (1 + s.fuel_pct / 100) * (1 + s.igv_pct / 100) * (1 + s.margin_pct / 100) as k
    from public.dhl_settings s where s.id = 1
  ) f
  order by r.weight_kg;
$$;
revoke execute on function public.get_dhl_zone_rates() from public;
grant execute on function public.get_dhl_zone_rates() to anon, authenticated, service_role;

-- ───────────── DHL: margen y tarifas privadas (supabase/migrations/20261228160000_dhl_private_rates.sql) ─────────────
-- Margen de envío DHL, paso 2 de 2: cierra la lectura pública de las tarifas base y de los recargos.
-- Aplicar SOLO con la web y la Edge Function izipay-create-payment nuevas ya publicadas (las anteriores leen esto), y
-- ANTES de poner un margen mayor que 0: con la tarifa base a la vista, el comprador podría despejarlo.
-- Los recargos quedan en public.dhl_settings (paso 1). Idempotente.
drop policy if exists "dhl_zone_rates_public_read" on public.dhl_zone_rates;
revoke select on public.dhl_zone_rates from anon;

alter table public.store_settings drop constraint if exists store_settings_dhl_params_check;
alter table public.store_settings drop column if exists dhl_fuel_surcharge_pct;
alter table public.store_settings drop column if exists dhl_igv_pct;
alter table public.store_settings add constraint store_settings_dhl_params_check check (
  dhl_default_item_weight_kg > 0 and dhl_default_item_weight_kg <= 25
);

-- ───────────── Panel de filtros, paso 1 (supabase/migrations/20261228170000_filter_panel.sql) ─────────────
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

-- ───────────── Editoriales de "Licenciado", paso 2 (supabase/migrations/20261228180000_license_editorials.sql) ─────────────
-- Panel "Filtros" administrable, paso 2 de 2 (solo datos): editoriales dentro de "Licenciado" y orden de "Edición".
-- Aplicar SOLO con la web nueva ya publicada: la anterior mostraría las editoriales como licencias principales.
-- Asigna la editorial a 10 de los 11 licenciados según products.editorial (10000039 no la tiene y queda sin asignar).
-- products.license_type no cambia. Reversión: supabase/rollbacks/20261228180000_license_editorials.sql. Idempotente.

insert into public.catalog_filters (filter_group, parent_id, slug, name_es, name_en, sort_order)
select 'licencia', p.id, v.slug, v.name_es, v.name_en, v.sort_order
from public.catalog_filters p
cross join (values
  ('licenciado-navarrete', 'Navarrete', 'Navarrete', 10),
  ('licenciado-panini', 'Panini', 'Panini', 20),
  ('licenciado-bigbang', 'Bigbang', 'Bigbang', 30),
  ('licenciado-berlin', 'Berlín', 'Berlín', 40),
  ('licenciado-dkv', 'DKV', 'DKV', 50),
  ('licenciado-otros', 'Otros', 'Others', 60)
) as v (slug, name_es, name_en, sort_order)
where p.filter_group = 'licencia' and p.slug = 'licenciado'
on conflict (filter_group, slug) do nothing;

update public.catalog_filters f set sort_order = v.sort_order
from (values ('original', 10), ('licenciado', 20), ('remasterizado', 30), ('sin-licencia', 40)) as v (slug, sort_order)
where f.filter_group = 'licencia' and f.parent_id is null and f.slug = v.slug;

do $$
declare
  v_before bigint := (select count(*) from public.products where license_type = 'licenciado');
  v_found bigint;
begin
  create temporary table vv_editorials (code text primary key, slug text not null);
  insert into vv_editorials values
    ('DB1083', 'licenciado-navarrete'),    -- DRAGON BALL 1 paquetón
    ('DB1084', 'licenciado-navarrete'),    -- DRAGON BALL GT paquetón
    ('10000120', 'licenciado-navarrete'),  -- CARDS DRAGON BALL Z paquetón
    ('10000124', 'licenciado-navarrete'),  -- CARDS DRAGON BALL Z 2
    ('10000131', 'licenciado-navarrete'),  -- ÁLBUM DRAGON BALL 1 paqueton
    ('10000137', 'licenciado-navarrete'),  -- ÁLBUM DRAGON BALL 2 paqueton
    ('VR1704', 'licenciado-navarrete'),    -- Álbum JUJUTSU KAISEN
    ('DB1085', 'licenciado-panini'),       -- DRAGON BALL STACKS
    ('10000130', 'licenciado-otros'),      -- Miniaturas DIGIMON COCA COLA SERIE 1 (Coca Cola)
    ('10000135', 'licenciado-otros');      -- Miniaturas DIGIMON COCA COLA SERIE 2 (Coca Cola)

  -- Una base sin catálogo (nueva) no tiene nada que asignar; en la real deben estar los 10
  select count(*) into v_found from public.products p join vv_editorials e on e.code = p.code where p.license_type = 'licenciado';
  if v_found not in (0, 10) then
    raise exception 'Se esperaban 10 productos licenciados y hay %: revisa los códigos antes de asignar editoriales.', v_found;
  end if;

  -- Quien ya tenga una editorial elegida en /admin la conserva
  update public.products p set filter_ids = array_append(p.filter_ids, f.id)
  from vv_editorials e join public.catalog_filters f on f.filter_group = 'licencia' and f.slug = e.slug
  where p.code = e.code and p.license_type = 'licenciado'
    and not exists (
      select 1 from public.catalog_filters s join public.catalog_filters parent on parent.id = s.parent_id
      where parent.slug = 'licenciado' and parent.filter_group = 'licencia' and s.id = any (p.filter_ids)
    );

  if (select count(*) from public.products where license_type = 'licenciado') <> v_before then
    raise exception 'La asignación de editoriales cambió la licencia de algún producto: se deshace todo.';
  end if;
  drop table vv_editorials;
end;
$$;

-- Consola arcade: suma Eco de Luz (echo) a los récords en la cuenta y al ranking.
-- No toca los récords existentes. Los topes son los mismos de src/features/arcade/records.js.
-- Idempotente.
alter table public.arcade_scores drop constraint if exists arcade_scores_game_id_check;
alter table public.arcade_scores add constraint arcade_scores_game_id_check check (game_id in (
  'snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill',
  'maze', 'boom', 'echo'
));

create or replace function public.arcade_score_limit(p_game_id text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_game_id
    when 'snake' then 5000      -- tablero lleno: 4420
    when 'mines' then 999       -- el reloj del juego se detiene en 999 s
    when 'memory' then 999
    when 'duel' then 200        -- niveles
    when 'jump' then 100000     -- unos 20 por segundo como máximo
    when 'road' then 500000
    when 'bricks' then 500000
    when 'defense' then 500000
    when 'tanks' then 500000
    when 'cross' then 500000
    when 'blocks' then 1000000
    when 'fill' then 1000000
    when 'maze' then 1000000
    when 'boom' then 1000000
    when 'echo' then 100000     -- 140 niveles seguidos: unos 98 000
  end;
$$;
revoke execute on function public.arcade_score_limit(text) from public, anon, authenticated;

-- ───────────── Orden y nombres del panel de filtros (supabase/migrations/20261230120000_filter_panel_order.sql) ─────────────
-- Panel "Filtros": OCASIÓN, Precio y Categorías pasan arriba, con sus nombres nuevos. Solo cambia nombres y orden:
-- slugs, opciones, visibilidad y productos quedan igual (los enlaces antiguos siguen valiendo).
--   * El resto de grupos (también los creados en /admin) conserva su orden relativo debajo; Época sigue oculta.
--   * "OFERTAS" se ve mientras la campaña se llame como al inicio (Ofertas / Deals); con un nombre propio se ve ese
--     (store_settings.promo_section_title_*, que aquí no se toca).
-- Idempotente: solo actúa mientras "compra" conserve su nombre inicial, para no pisar lo que se elija después en /admin.
-- Reversión: supabase/rollbacks/20261230120000_filter_panel_order.sql
do $$
begin
  if not exists (select 1 from public.filter_groups where slug = 'compra' and name_es = 'Compra') then
    return;
  end if;

  update public.filter_groups g set sort_order = o.pos * 10
  from (
    select slug, row_number() over (
      order by case slug when 'compra' then 1 when 'precio' then 2 when 'categoria' then 3 else 4 end, sort_order, slug
    ) as pos
    from public.filter_groups
  ) o
  where g.slug = o.slug;

  update public.filter_groups set name_es = 'OCASIÓN', name_en = 'OCCASION' where slug = 'compra';
  update public.filter_groups set name_es = 'Categorías', name_en = 'Categories' where slug = 'categoria' and name_es = 'Categoría';
  update public.catalog_filters set name_es = 'PREVENTAS', name_en = 'PREORDERS'
  where filter_group = 'compra' and slug = 'preventas' and name_es = 'Solo preventas';
  update public.catalog_filters set name_es = 'OFERTAS', name_en = 'DEALS'
  where filter_group = 'compra' and slug = 'ofertas' and name_es = 'Ofertas';
end;
$$;

-- Ver supabase/migrations/20261230200000_publisher_label_teal_to_green.sql
-- Formulario de producto: "Editorial" o "Marca", y etiquetas turquesa → verde.
--   publisher_label = cómo se llama en la ficha el dato de products.editorial ('editorial' por defecto, o 'marca')
--   turquesa (teal_solid) → verde (mint_green) en custom_badges y auto_badge_variant; el texto, el orden y los demás
--   colores no se tocan. Antes se guarda cómo estaba cada producto en vv_backup.badge_teal (fuera de la API) para poder volver.
-- No cambia RLS ni permisos de products. Aplicar ANTES de publicar la web que pide publisher_label.
-- Reversión: supabase/rollbacks/20261230200000_publisher_label_teal_to_green.sql
-- Idempotente.
alter table public.products add column if not exists publisher_label text not null default 'editorial';
alter table public.products drop constraint if exists products_publisher_label_check;
alter table public.products add constraint products_publisher_label_check check (publisher_label in ('editorial', 'marca'));

create schema if not exists vv_backup;
revoke all on schema vv_backup from public, anon, authenticated;
create table if not exists vv_backup.badge_teal (
  product_id uuid primary key references public.products (id) on delete cascade,
  custom_badges jsonb not null,
  auto_badge_variant text,
  saved_at timestamptz not null default now()
);
alter table vv_backup.badge_teal enable row level security;
revoke all on vv_backup.badge_teal from public, anon, authenticated;

insert into vv_backup.badge_teal (product_id, custom_badges, auto_badge_variant)
select id, custom_badges, auto_badge_variant
from public.products
where auto_badge_variant = 'teal_solid' or custom_badges @> '[{"variant": "teal_solid"}]'::jsonb
on conflict (product_id) do nothing;

update public.products
set auto_badge_variant = 'mint_green'
where auto_badge_variant = 'teal_solid';

update public.products p
set custom_badges = (
  select jsonb_agg(case when b ->> 'variant' = 'teal_solid' then b || '{"variant": "mint_green"}'::jsonb else b end order by n)
  from jsonb_array_elements(p.custom_badges) with ordinality as t (b, n)
)
where p.custom_badges @> '[{"variant": "teal_solid"}]'::jsonb;

-- ───────────── Consola arcade: Gol Retro (supabase/migrations/20261230210000_arcade_soccer.sql) ─────────────
-- Consola arcade: suma Gol Retro (soccer) a los récords en la cuenta y al ranking.
-- No toca los récords existentes. Los topes son los mismos de src/features/arcade/records.js.
-- Aplicar ANTES de publicar la web con el juego: sin esto, su ranking respondería con error.
-- Reversión: supabase/rollbacks/20261230210000_arcade_soccer.sql
-- Idempotente.
alter table public.arcade_scores drop constraint if exists arcade_scores_game_id_check;
alter table public.arcade_scores add constraint arcade_scores_game_id_check check (game_id in (
  'snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill',
  'maze', 'boom', 'echo', 'soccer'
));

create or replace function public.arcade_score_limit(p_game_id text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_game_id
    when 'snake' then 5000      -- tablero lleno: 4420
    when 'mines' then 999       -- el reloj del juego se detiene en 999 s
    when 'memory' then 999
    when 'duel' then 200        -- niveles
    when 'jump' then 100000     -- unos 20 por segundo como máximo
    when 'road' then 500000
    when 'bricks' then 500000
    when 'defense' then 500000
    when 'tanks' then 500000
    when 'cross' then 500000
    when 'blocks' then 1000000
    when 'fill' then 1000000
    when 'maze' then 1000000
    when 'boom' then 1000000
    when 'echo' then 100000     -- 140 niveles seguidos: unos 98 000
    when 'soccer' then 500000   -- máximo 150 por turno más 50 cada 5: más de 3000 turnos seguidos
  end;
$$;
revoke execute on function public.arcade_score_limit(text) from public, anon, authenticated;

-- ───────────── Estado administrable y Procedencia (supabase/migrations/20261231120000_product_conditions_origin.sql) ─────────────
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

-- ───────────── Anuncio emergente (supabase/migrations/20261231180000_site_popups.sql) ─────────────
-- Anuncio emergente de la portada (/admin → Diseño → Anuncio emergente). Imágenes en el bucket `catalog` bajo `popups/`
-- (las políticas de Storage existentes ya exigen public.is_admin() para escribir).
--   frequency = cada cuánto lo ve un mismo visitante: 'session' (una vez por pestaña), 'daily' (una vez al día), 'always'.
--   starts_at / ends_at = vigencia opcional; vacías, sin límite. El público solo lee el activo que está vigente.
--   Como mucho uno activo: al activar uno, el trigger apaga el anterior en la misma operación.
-- Aditiva: solo crea objetos nuevos. Reversión: supabase/rollbacks/20261231180000_site_popups.sql
-- Idempotente.
create table if not exists public.site_popups (
  id uuid primary key default gen_random_uuid(),
  image_url text not null check (image_url ~ '^(https://|/[^/])'),
  alt_text text check (alt_text is null or char_length(alt_text) <= 200),
  link_url text check (link_url is null or link_url ~ '^(/[^/]|/$|https?://)'),
  frequency text not null default 'session' check (frequency in ('session', 'daily', 'always')),
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_popups_dates_check check (starts_at is null or ends_at is null or ends_at > starts_at)
);

create unique index if not exists site_popups_one_active_idx on public.site_popups (is_active) where is_active;

drop trigger if exists site_popups_set_updated_at on public.site_popups;
create trigger site_popups_set_updated_at
  before update on public.site_popups
  for each row execute function public.set_updated_at();

-- security invoker: apagar el anterior también pasa por la RLS de quien activa
create or replace function public.site_popups_single_active()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.site_popups set is_active = false where is_active and id <> new.id;
  return new;
end;
$$;
revoke execute on function public.site_popups_single_active() from public, anon, authenticated;

drop trigger if exists site_popups_single_active on public.site_popups;
create trigger site_popups_single_active
  before insert or update on public.site_popups
  for each row when (new.is_active)
  execute function public.site_popups_single_active();

alter table public.site_popups enable row level security;
revoke all on public.site_popups from anon, authenticated;
grant select on public.site_popups to anon, authenticated;
grant insert, update, delete on public.site_popups to authenticated;

drop policy if exists "site_popups_public_read" on public.site_popups;
create policy "site_popups_public_read" on public.site_popups
  for select to anon, authenticated
  using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
drop policy if exists "site_popups_admin_read" on public.site_popups;
create policy "site_popups_admin_read" on public.site_popups
  for select to authenticated using (public.is_admin());
drop policy if exists "site_popups_admin_insert" on public.site_popups;
create policy "site_popups_admin_insert" on public.site_popups
  for insert to authenticated with check (public.is_admin());
drop policy if exists "site_popups_admin_update" on public.site_popups;
create policy "site_popups_admin_update" on public.site_popups
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "site_popups_admin_delete" on public.site_popups;
create policy "site_popups_admin_delete" on public.site_popups
  for delete to authenticated using (public.is_admin());
