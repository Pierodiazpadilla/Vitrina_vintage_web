-- Reversión de 20261231180000_site_popups.sql
-- La web nueva sigue funcionando sin la tabla (no muestra ningún anuncio), pero su pestaña del panel daría error.
-- Se pierden los anuncios guardados. Las imágenes quedan en Storage (catalog/popups/): borrarlas a mano si no se usan.
begin;
drop table if exists public.site_popups;
drop function if exists public.site_popups_single_active();
commit;
