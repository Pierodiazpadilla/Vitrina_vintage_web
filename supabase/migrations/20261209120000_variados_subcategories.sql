-- Subcategorías de "Variados": exactamente Musicales, TV y Películas e Infantiles (activas, en ese orden).
-- "Musical" pasa a "Musicales" (misma fila: conserva sus productos) y "Para ella" se desactiva sin borrarse.
-- Idempotente.

update public.subcategories s
set slug = 'musicales', name_es = 'Musicales', name_en = 'Music', sort_order = 10, is_active = true
from public.categories c
where c.id = s.category_id and c.slug = 'variado' and s.slug = 'musical'
  and not exists (
    select 1 from public.subcategories x where x.category_id = c.id and x.slug = 'musicales'
  );

insert into public.subcategories (category_id, slug, name_es, name_en, sort_order)
select c.id, v.slug, v.name_es, v.name_en, v.sort_order
from public.categories c
cross join (values
  ('musicales', 'Musicales', 'Music', 10),
  ('tv-y-peliculas', 'TV y Películas', 'TV & Movies', 20),
  ('infantiles', 'Infantiles', 'Kids', 30)
) as v (slug, name_es, name_en, sort_order)
where c.slug = 'variado'
on conflict (category_id, slug) do update
  set name_es = excluded.name_es, name_en = excluded.name_en, sort_order = excluded.sort_order, is_active = true;

update public.subcategories s
set is_active = false
from public.categories c
where c.id = s.category_id and c.slug = 'variado'
  and s.slug not in ('musicales', 'tv-y-peliculas', 'infantiles');
