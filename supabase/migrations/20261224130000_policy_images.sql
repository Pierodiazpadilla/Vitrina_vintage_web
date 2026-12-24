-- Láminas de /politicas administrables (/admin/diseno/politicas): las 6 de public/images/politicas/ y las que se
-- suban a catalog/politicas/. section_key = pestaña de la guía (lima, preventas, legal…); null = arriba de todas.
create table if not exists public.policy_images (
  id uuid primary key default gen_random_uuid(),
  section_key text check (section_key ~ '^[a-z0-9-]{1,40}$'),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  alt_text text check (char_length(alt_text) <= 500),
  image_url text not null check (image_url ~ '^(https://|/)'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  is_preset boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists policy_images_order_idx on public.policy_images (sort_order);

drop trigger if exists policy_images_set_updated_at on public.policy_images;
create trigger policy_images_set_updated_at
  before update on public.policy_images
  for each row execute function public.set_updated_at();

-- Precarga (nombres exactos de los archivos; "Politicas de preventa .webp" lleva un espacio antes del punto).
-- Solo con la tabla vacía: repetir este archivo no revive una lámina que el dueño reemplazó o eliminó.
insert into public.policy_images (section_key, label, alt_text, image_url, sort_order, is_preset)
select * from (values
  ('lima', 'Envíos locales', 'Lámina de envíos locales: puntos de entrega presencial en Lima, motorizado gestionado por la tienda o por ti, y pagos en Perú.', '/images/politicas/Envios%20Locales.webp', 0, true),
  ('envios-peru', 'Envíos nacionales', 'Lámina de envíos nacionales: Olva Courier y Shalom, tiempos de entrega y qué hacer ante un incidente de transporte.', '/images/politicas/Envios%20Nacionales.webp', 1, true),
  ('internacional', 'Envíos internacionales', 'Lámina de envíos internacionales por DHL: tarifa referencial, métodos de pago y destinos con envíos comprobados.', '/images/politicas/Envios%20internacionales.webp', 2, true),
  ('preventas', 'Políticas de preventa', 'Lámina de políticas de preventa: separación con pago total, pagos en partes, cierre, cancelaciones y reembolsos.', '/images/politicas/Politicas%20de%20preventa%20.webp', 3, true),
  ('garantia', 'Garantía y reclamos', 'Lámina de garantía y reclamos: plazo de 5 días, originales y remasterizados, sobres sellados, cambios y cancelaciones.', '/images/politicas/Garantia%20y%20reclamos.webp', 4, true),
  ('legal', 'Términos: antes de comprar', 'Lámina de términos: artículos vintage, disponibilidad y precios, privacidad y cookies, propiedad intelectual y reclamos.', '/images/politicas/Terminos.webp', 5, true)
) as preset (section_key, label, alt_text, image_url, sort_order, is_preset)
where not exists (select 1 from public.policy_images);

alter table public.policy_images enable row level security;

revoke all on public.policy_images from anon, authenticated;
grant select on public.policy_images to anon, authenticated;
grant insert, update, delete on public.policy_images to authenticated;

-- La tienda solo ve las activas; el panel ve todas.
drop policy if exists "policy_images_public_read" on public.policy_images;
create policy "policy_images_public_read" on public.policy_images
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "policy_images_admin_read" on public.policy_images;
create policy "policy_images_admin_read" on public.policy_images
  for select to authenticated
  using (public.is_admin());

drop policy if exists "policy_images_admin_insert" on public.policy_images;
create policy "policy_images_admin_insert" on public.policy_images
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "policy_images_admin_update" on public.policy_images;
create policy "policy_images_admin_update" on public.policy_images
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "policy_images_admin_delete" on public.policy_images;
create policy "policy_images_admin_delete" on public.policy_images
  for delete to authenticated
  using (public.is_admin());
