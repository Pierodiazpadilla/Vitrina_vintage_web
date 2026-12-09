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
