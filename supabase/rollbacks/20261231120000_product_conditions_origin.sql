-- Reversión de 20261231120000_product_conditions_origin.sql
-- Publicar ANTES la web anterior: la nueva pide origin_country y sin la columna no cargaría el catálogo.
-- El estado elegido en cada producto vuelve a ser texto ("nuevo" → "Nuevo"); los textos anteriores no se tocan.
-- Se pierde la procedencia de cada producto. Para conservarla, exportar antes:
--   select code, origin_country from public.products where origin_country is not null;
begin;
update public.products p
set condition = c.name_es, condition_en = coalesce(c.name_en, p.condition_en)
from public.product_conditions c
where p.condition = c.slug;

drop table if exists public.product_conditions;
drop function if exists public.product_conditions_guard();
drop function if exists public.condition_slug(text);

alter table public.products drop constraint if exists products_origin_country_check;
alter table public.products drop column if exists origin_country;
commit;
