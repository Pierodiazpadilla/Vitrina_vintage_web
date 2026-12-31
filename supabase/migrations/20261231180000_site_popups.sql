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
