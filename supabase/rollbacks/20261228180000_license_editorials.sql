-- Deshace supabase/migrations/20261228180000_license_editorials.sql: quita las editoriales de "Licenciado" (y las que se
-- hayan creado después en el panel) y repone el orden anterior de "Edición".
-- PIERDE las editoriales asignadas en /admin. Antes, guardar el resultado de esta consulta:
--   select p.code, p.title, f.slug from public.products p join public.catalog_filters f on f.id = any (p.filter_ids)
--   where f.filter_group = 'licencia' and f.parent_id is not null order by f.slug, p.code;
update public.products p set filter_ids = array(
  select i.id from unnest(p.filter_ids) with ordinality as i (id, pos)
  where not exists (select 1 from public.catalog_filters f where f.id = i.id and f.filter_group = 'licencia' and f.parent_id is not null)
  order by i.pos)
where exists (select 1 from public.catalog_filters f where f.id = any (p.filter_ids) and f.filter_group = 'licencia' and f.parent_id is not null);

delete from public.catalog_filters where filter_group = 'licencia' and parent_id is not null;

update public.catalog_filters f set sort_order = v.sort_order
from (values ('sin-licencia', 1), ('original', 10), ('remasterizado', 20), ('licenciado', 30)) as v (slug, sort_order)
where f.filter_group = 'licencia' and f.slug = v.slug;
