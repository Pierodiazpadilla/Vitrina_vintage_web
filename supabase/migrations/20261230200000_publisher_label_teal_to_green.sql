-- Formulario de producto: "Editorial" o "Marca", y etiquetas turquesa → verde.
--   publisher_label = cómo se llama en la ficha el dato de products.editorial ('editorial' por defecto, o 'marca')
--   turquesa (teal_solid) → verde (mint_green) en custom_badges y auto_badge_variant; el texto, el orden y los demás
--   colores no se tocan. Antes se guarda cómo estaba cada producto en vv_backup.badge_teal (fuera de la API) para poder volver.
-- No cambia RLS ni permisos de products. Aplicar ANTES de publicar la web que pide publisher_label.
-- Reversión: supabase/rollbacks/20261230200000_publisher_label_teal_to_green.sql
-- Idempotente.
alter table public.products add column if not exists publisher_label text not null default 'editorial';
alter table public.products drop constraint if exists products_publisher_label_check;
alter table public.products add constraint products_publisher_label_check check (publisher_label in ('editorial', 'marca'));

create schema if not exists vv_backup;
revoke all on schema vv_backup from public, anon, authenticated;
create table if not exists vv_backup.badge_teal (
  product_id uuid primary key references public.products (id) on delete cascade,
  custom_badges jsonb not null,
  auto_badge_variant text,
  saved_at timestamptz not null default now()
);
alter table vv_backup.badge_teal enable row level security;
revoke all on vv_backup.badge_teal from public, anon, authenticated;

insert into vv_backup.badge_teal (product_id, custom_badges, auto_badge_variant)
select id, custom_badges, auto_badge_variant
from public.products
where auto_badge_variant = 'teal_solid' or custom_badges @> '[{"variant": "teal_solid"}]'::jsonb
on conflict (product_id) do nothing;

update public.products
set auto_badge_variant = 'mint_green'
where auto_badge_variant = 'teal_solid';

update public.products p
set custom_badges = (
  select jsonb_agg(case when b ->> 'variant' = 'teal_solid' then b || '{"variant": "mint_green"}'::jsonb else b end order by n)
  from jsonb_array_elements(p.custom_badges) with ordinality as t (b, n)
)
where p.custom_badges @> '[{"variant": "teal_solid"}]'::jsonb;
