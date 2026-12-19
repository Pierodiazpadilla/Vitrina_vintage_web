-- Varias etiquetas bajo el precio, con colores de una paleta fija (src/shared/priceBadge.js).
-- custom_badges: [{ "text_es": "...", "text_en": "...", "variant": "..." }], en el orden en que se muestran.
-- show_auto_badge: si además sale la automática (Quedan X / Últimas unidades / PREVENTA · Llega …).
-- auto_badge_variant: color de la automática; null = el de siempre según el aviso.
-- badge_mode / badge_label / badge_label_en (Fase 3) se conservan por compatibilidad. Idempotente.
alter table public.products add column if not exists custom_badges jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists show_auto_badge boolean not null default true;
alter table public.products add column if not exists auto_badge_variant text;
alter table public.products drop constraint if exists products_custom_badges_check;
alter table public.products add constraint products_custom_badges_check check (
  jsonb_typeof(custom_badges) = 'array'
  and (auto_badge_variant is null or auto_badge_variant in
    ('white_teal', 'amber_red', 'teal_solid', 'navy_solid', 'coral_red', 'mint_green', 'amber_soft'))
);

-- La etiqueta única de antes pasa a ser la primera de la lista; "Ninguno" pasa a "sin automática".
update public.products
  set custom_badges = jsonb_build_array(jsonb_build_object(
        'text_es', btrim(badge_label), 'text_en', coalesce(btrim(badge_label_en), ''), 'variant', 'teal_solid')),
      show_auto_badge = false, badge_mode = 'auto', badge_label = null, badge_label_en = null
  where badge_mode = 'custom' and btrim(coalesce(badge_label, '')) <> '' and custom_badges = '[]'::jsonb;
update public.products set show_auto_badge = false, badge_mode = 'auto' where badge_mode = 'none';
