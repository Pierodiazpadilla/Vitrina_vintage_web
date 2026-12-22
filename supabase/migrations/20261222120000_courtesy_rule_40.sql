-- Regla oficial de Cortesías: GRATIS por compra mínima (monto de productos, sin envío ni comisión de tarjeta).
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
