-- Banners: estilo de los bordes laterales cuando el flyer no cubre todo el ancho (la imagen nunca se recorta).
--   blur  → la misma imagen difuminada detrás (por defecto)
--   solid → marco liso azul marino de la marca
alter table public.banners
  add column if not exists edge_style text not null default 'blur';

alter table public.banners drop constraint if exists banners_edge_style_check;
alter table public.banners
  add constraint banners_edge_style_check check (edge_style in ('blur', 'solid'));
