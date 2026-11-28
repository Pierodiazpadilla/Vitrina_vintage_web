-- Fase 3: tipo de cambio fijo PEN → USD (store_settings) y traducciones opcionales al inglés de products.

-- ─────────────── store_settings (fila única) ───────────────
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

-- Segunda barrera además de la RLS: nadie crea ni borra la fila desde el cliente; anon solo lee.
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

-- ─────────────── products: traducciones al inglés (opcionales) ───────────────
-- Equivalentes de los textos públicos: title (nombre), extras ("Incluye") y condition (estado).
-- Vacías = la tienda muestra el texto en español.
alter table public.products add column if not exists title_en text;
alter table public.products add column if not exists extras_en text;
alter table public.products add column if not exists condition_en text;
