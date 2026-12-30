-- Reversión de 20261230200000_publisher_label_teal_to_green.sql
-- Publicar ANTES la web anterior: la nueva pide publisher_label y sin la columna no cargaría el catálogo.
-- Se pierde qué productos decían "Marca" (el nombre escrito en products.editorial no se toca).
-- El turquesa vuelve solo donde nadie cambió las etiquetas desde la migración: lo editado después se respeta.
begin;
update public.products p
set auto_badge_variant = 'teal_solid'
from vv_backup.badge_teal s
where s.product_id = p.id and s.auto_badge_variant = 'teal_solid' and p.auto_badge_variant = 'mint_green';

update public.products p
set custom_badges = s.custom_badges
from vv_backup.badge_teal s
where s.product_id = p.id
  and s.custom_badges @> '[{"variant": "teal_solid"}]'::jsonb
  and p.custom_badges = (
    select jsonb_agg(case when b ->> 'variant' = 'teal_solid' then b || '{"variant": "mint_green"}'::jsonb else b end order by n)
    from jsonb_array_elements(s.custom_badges) with ordinality as t (b, n)
  );

drop table vv_backup.badge_teal;
drop schema vv_backup;

alter table public.products drop constraint if exists products_publisher_label_check;
alter table public.products drop column if exists publisher_label;
commit;
