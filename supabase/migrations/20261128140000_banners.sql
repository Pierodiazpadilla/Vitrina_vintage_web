-- Banners promocionales editables desde /admin. Imágenes en el bucket `catalog` bajo `banners/`
-- (las políticas de Storage existentes ya exigen public.is_admin() para escribir).
-- Idempotente.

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
