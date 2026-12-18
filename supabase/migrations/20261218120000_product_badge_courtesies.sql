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
