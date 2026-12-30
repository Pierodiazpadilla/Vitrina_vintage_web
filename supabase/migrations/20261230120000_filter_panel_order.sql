-- Panel "Filtros": OCASIÓN, Precio y Categorías pasan arriba, con sus nombres nuevos. Solo cambia nombres y orden:
-- slugs, opciones, visibilidad y productos quedan igual (los enlaces antiguos siguen valiendo).
--   * El resto de grupos (también los creados en /admin) conserva su orden relativo debajo; Época sigue oculta.
--   * "OFERTAS" se ve mientras la campaña se llame como al inicio (Ofertas / Deals); con un nombre propio se ve ese
--     (store_settings.promo_section_title_*, que aquí no se toca).
-- Idempotente: solo actúa mientras "compra" conserve su nombre inicial, para no pisar lo que se elija después en /admin.
-- Reversión: supabase/rollbacks/20261230120000_filter_panel_order.sql
do $$
begin
  if not exists (select 1 from public.filter_groups where slug = 'compra' and name_es = 'Compra') then
    return;
  end if;

  update public.filter_groups g set sort_order = o.pos * 10
  from (
    select slug, row_number() over (
      order by case slug when 'compra' then 1 when 'precio' then 2 when 'categoria' then 3 else 4 end, sort_order, slug
    ) as pos
    from public.filter_groups
  ) o
  where g.slug = o.slug;

  update public.filter_groups set name_es = 'OCASIÓN', name_en = 'OCCASION' where slug = 'compra';
  update public.filter_groups set name_es = 'Categorías', name_en = 'Categories' where slug = 'categoria' and name_es = 'Categoría';
  update public.catalog_filters set name_es = 'PREVENTAS', name_en = 'PREORDERS'
  where filter_group = 'compra' and slug = 'preventas' and name_es = 'Solo preventas';
  update public.catalog_filters set name_es = 'OFERTAS', name_en = 'DEALS'
  where filter_group = 'compra' and slug = 'ofertas' and name_es = 'Ofertas';
end;
$$;
