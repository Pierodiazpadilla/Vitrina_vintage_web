-- Deshace supabase/migrations/20261230120000_filter_panel_order.sql: nombres y orden anteriores del panel "Filtros".
-- Los grupos creados en /admin quedan debajo de los del sistema, en su orden. No toca slugs, opciones ni productos.
-- Solo actúa mientras "compra" se llame OCASIÓN; un nombre cambiado después en /admin se conserva.
do $$
begin
  if not exists (select 1 from public.filter_groups where slug = 'compra' and name_es = 'OCASIÓN') then
    return;
  end if;

  update public.filter_groups g set sort_order = o.pos * 10
  from (
    select slug, row_number() over (
      order by coalesce(array_position(array['categoria', 'licencia', 'epoca', 'anio', 'estado', 'compra', 'precio'], slug), 100), sort_order, slug
    ) as pos
    from public.filter_groups
  ) o
  where g.slug = o.slug;

  update public.filter_groups set name_es = 'Compra', name_en = 'Purchase' where slug = 'compra';
  update public.filter_groups set name_es = 'Categoría', name_en = 'Category' where slug = 'categoria' and name_es = 'Categorías';
  update public.catalog_filters set name_es = 'Solo preventas', name_en = 'Pre-orders only'
  where filter_group = 'compra' and slug = 'preventas' and name_es = 'PREVENTAS';
  update public.catalog_filters set name_es = 'Ofertas', name_en = 'Deals'
  where filter_group = 'compra' and slug = 'ofertas' and name_es = 'OFERTAS';
end;
$$;
