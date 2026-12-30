-- Deshace supabase/migrations/20261230180000_banner_cover_show_text.sql.
-- Los banners en "Llenar el marco" vuelven a desenfoque y se PIERDE qué banners ocultaban su texto (volverá a verse).
-- Publicar antes la versión anterior de la web: /admin/banners ya no podría guardar show_text.
begin;
update public.banners set edge_style = 'blur' where edge_style = 'cover';
alter table public.banners drop constraint if exists banners_edge_style_check;
alter table public.banners
  add constraint banners_edge_style_check check (edge_style in ('blur', 'solid'));
alter table public.banners drop column if exists show_text;
commit;
