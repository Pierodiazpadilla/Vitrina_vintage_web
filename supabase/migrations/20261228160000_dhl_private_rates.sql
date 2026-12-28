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
