-- Banners: modo "Llenar el marco" y texto superpuesto opcional.
--   edge_style = 'cover' → la imagen llena todo el marco y se recortan los bordes que sobren (1920×1080, zona segura 1180×830)
--   show_text = false    → no se ven título, subtítulo ni sombra; el título guardado sigue como texto alternativo
-- Aditiva: los banners existentes quedan igual (su mismo relleno y con texto). La RLS de la tabla no cambia.
-- Aplicar ANTES de publicar la web que la usa. Reversión: supabase/rollbacks/20261230180000_banner_cover_show_text.sql
-- Idempotente.
alter table public.banners
  add column if not exists show_text boolean not null default true;

alter table public.banners drop constraint if exists banners_edge_style_check;
alter table public.banners
  add constraint banners_edge_style_check check (edge_style in ('blur', 'solid', 'cover'));
