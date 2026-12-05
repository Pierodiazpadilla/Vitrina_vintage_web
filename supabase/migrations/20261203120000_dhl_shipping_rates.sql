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
