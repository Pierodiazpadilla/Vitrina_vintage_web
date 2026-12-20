-- Sección de campaña ("Ofertas") renombrable y ocultable desde /admin/promos/ofertas.
-- store_settings: si se muestra, su nombre en cada idioma y si suma sola los productos con descuento.
-- products.is_in_promo: producto agregado a mano a la campaña (no toca su precio ni su descuento).
-- Mismas reglas que src/shared/promo.js. La RLS no cambia: store_settings (lectura pública, escritura admin) y
-- products (el público solo ve published/sold) ya cubren las columnas nuevas. Idempotente.
alter table public.store_settings
  add column if not exists promo_section_enabled boolean not null default true,
  add column if not exists promo_section_title_es text not null default 'Ofertas',
  add column if not exists promo_section_title_en text not null default 'Deals',
  add column if not exists promo_include_discounted boolean not null default true;

alter table public.store_settings drop constraint if exists store_settings_promo_titles_check;
alter table public.store_settings add constraint store_settings_promo_titles_check check (
  char_length(btrim(promo_section_title_es)) between 1 and 40
  and char_length(btrim(promo_section_title_en)) between 1 and 40
);

alter table public.products add column if not exists is_in_promo boolean not null default false;
