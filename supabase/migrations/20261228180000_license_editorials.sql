-- Panel "Filtros" administrable, paso 2 de 2 (solo datos): editoriales dentro de "Licenciado" y orden de "Edición".
-- Aplicar SOLO con la web nueva ya publicada: la anterior mostraría las editoriales como licencias principales.
-- Asigna la editorial a 10 de los 11 licenciados según products.editorial (10000039 no la tiene y queda sin asignar).
-- products.license_type no cambia. Reversión: supabase/rollbacks/20261228180000_license_editorials.sql. Idempotente.

insert into public.catalog_filters (filter_group, parent_id, slug, name_es, name_en, sort_order)
select 'licencia', p.id, v.slug, v.name_es, v.name_en, v.sort_order
from public.catalog_filters p
cross join (values
  ('licenciado-navarrete', 'Navarrete', 'Navarrete', 10),
  ('licenciado-panini', 'Panini', 'Panini', 20),
  ('licenciado-bigbang', 'Bigbang', 'Bigbang', 30),
  ('licenciado-berlin', 'Berlín', 'Berlín', 40),
  ('licenciado-dkv', 'DKV', 'DKV', 50),
  ('licenciado-otros', 'Otros', 'Others', 60)
) as v (slug, name_es, name_en, sort_order)
where p.filter_group = 'licencia' and p.slug = 'licenciado'
on conflict (filter_group, slug) do nothing;

update public.catalog_filters f set sort_order = v.sort_order
from (values ('original', 10), ('licenciado', 20), ('remasterizado', 30), ('sin-licencia', 40)) as v (slug, sort_order)
where f.filter_group = 'licencia' and f.parent_id is null and f.slug = v.slug;

do $$
declare
  v_before bigint := (select count(*) from public.products where license_type = 'licenciado');
  v_found bigint;
begin
  create temporary table vv_editorials (code text primary key, slug text not null);
  insert into vv_editorials values
    ('DB1083', 'licenciado-navarrete'),    -- DRAGON BALL 1 paquetón
    ('DB1084', 'licenciado-navarrete'),    -- DRAGON BALL GT paquetón
    ('10000120', 'licenciado-navarrete'),  -- CARDS DRAGON BALL Z paquetón
    ('10000124', 'licenciado-navarrete'),  -- CARDS DRAGON BALL Z 2
    ('10000131', 'licenciado-navarrete'),  -- ÁLBUM DRAGON BALL 1 paqueton
    ('10000137', 'licenciado-navarrete'),  -- ÁLBUM DRAGON BALL 2 paqueton
    ('VR1704', 'licenciado-navarrete'),    -- Álbum JUJUTSU KAISEN
    ('DB1085', 'licenciado-panini'),       -- DRAGON BALL STACKS
    ('10000130', 'licenciado-otros'),      -- Miniaturas DIGIMON COCA COLA SERIE 1 (Coca Cola)
    ('10000135', 'licenciado-otros');      -- Miniaturas DIGIMON COCA COLA SERIE 2 (Coca Cola)

  -- Una base sin catálogo (nueva) no tiene nada que asignar; en la real deben estar los 10
  select count(*) into v_found from public.products p join vv_editorials e on e.code = p.code where p.license_type = 'licenciado';
  if v_found not in (0, 10) then
    raise exception 'Se esperaban 10 productos licenciados y hay %: revisa los códigos antes de asignar editoriales.', v_found;
  end if;

  -- Quien ya tenga una editorial elegida en /admin la conserva
  update public.products p set filter_ids = array_append(p.filter_ids, f.id)
  from vv_editorials e join public.catalog_filters f on f.filter_group = 'licencia' and f.slug = e.slug
  where p.code = e.code and p.license_type = 'licenciado'
    and not exists (
      select 1 from public.catalog_filters s join public.catalog_filters parent on parent.id = s.parent_id
      where parent.slug = 'licenciado' and parent.filter_group = 'licencia' and s.id = any (p.filter_ids)
    );

  if (select count(*) from public.products where license_type = 'licenciado') <> v_before then
    raise exception 'La asignación de editoriales cambió la licencia de algún producto: se deshace todo.';
  end if;
  drop table vv_editorials;
end;
$$;
