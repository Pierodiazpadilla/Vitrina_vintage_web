-- Peso del producto (Fase 3): texto libre para valores como "350 g" o "1.2 kg".
-- Se muestra en la ficha junto al año cuando está definido.

alter table public.products add column if not exists weight text;
