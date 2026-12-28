-- Deshace supabase/migrations/20261228170000_filter_panel.sql. Si ya se aplicó el paso 2 (editoriales), primero se
-- ejecuta su reversión: aquí se aborta si algún subfiltro está asignado, para no perder ese dato sin querer.
-- Antes: volver a publicar la web anterior (la nueva lee filter_groups; sin ella usa la estructura de respaldo).
-- Se pierden los nombres, el orden y los grupos propios creados en el panel. products no cambia.
do $$
begin
  if exists (
    select 1 from public.products p join public.catalog_filters f on f.id = any (p.filter_ids)
    where f.parent_id is not null
  ) then
    raise exception 'Hay subfiltros asignados a productos: expórtalos y quítalos antes de revertir.';
  end if;
end;
$$;

drop trigger if exists catalog_filters_check_tree on public.catalog_filters;
drop trigger if exists catalog_filters_guard_delete on public.catalog_filters;
drop trigger if exists subcategories_guard_delete on public.subcategories;
drop trigger if exists products_top_level_license on public.products;

delete from public.catalog_filters where parent_id is not null;
delete from public.catalog_filters where filter_group in ('anio', 'compra', 'precio', 'categoria');

alter table public.catalog_filters drop constraint if exists catalog_filters_group_fkey;
drop table if exists public.filter_groups;
drop function if exists public.filter_groups_guard();
drop function if exists public.catalog_filters_check_tree();
drop function if exists public.catalog_filters_guard_delete();
drop function if exists public.subcategories_guard_delete();
drop function if exists public.products_check_license_level();
drop function if exists public.catalog_filter_usage(public.catalog_filters);

alter table public.catalog_filters drop constraint if exists catalog_filters_range_check;
alter table public.catalog_filters
  drop column if exists parent_id,
  drop column if exists range_min,
  drop column if exists range_max,
  drop column if exists in_panel;
