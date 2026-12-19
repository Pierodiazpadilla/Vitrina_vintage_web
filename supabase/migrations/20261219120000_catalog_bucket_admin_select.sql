-- Security Advisor: public_bucket_allows_listing.
-- El bucket `catalog` es público: las fotos se sirven por /storage/v1/object/public/… sin pasar por la RLS.
-- La política SELECT abierta solo servía para que cualquiera listara todos los archivos (fotos de borradores incluidas).
-- El SELECT queda para admins: Storage lo necesita al reemplazar (upsert) y borrar fotos desde /admin.
-- Idempotente.
drop policy if exists "catalog_public_select" on storage.objects;
drop policy if exists "catalog_admin_select" on storage.objects;
create policy "catalog_admin_select"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'catalog' and public.is_admin());
