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
