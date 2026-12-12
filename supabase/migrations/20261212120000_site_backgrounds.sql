-- Fondos globales administrables: lista de imágenes (dos predeterminadas en public/images/ y las que se suban a
-- catalog/backgrounds/). Como mucho uno activo a la vez; ninguno activo = fondo base de la tienda.
-- Reemplaza a store_settings.background_image_url (la columna queda, sin uso, por compatibilidad).
create table if not exists public.site_backgrounds (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  image_url text not null unique check (image_url ~ '^(https://|/)'),
  is_active boolean not null default false,
  is_preset boolean not null default false,
  created_at timestamptz not null default now()
);

-- Solo un fondo activo a la vez.
create unique index if not exists site_backgrounds_one_active_idx on public.site_backgrounds (is_active) where is_active;

-- Predeterminados (nombres exactos de los archivos en public/images/).
insert into public.site_backgrounds (label, image_url, is_preset)
values
  ('Fondo Navidad', '/images/FONDO%20NAVIDAD.webp', true),
  ('Fondo Nieve', '/images/FONDO%20NIEVE.webp', true)
on conflict (image_url) do nothing;

alter table public.site_backgrounds enable row level security;

revoke all on public.site_backgrounds from anon, authenticated;
grant select on public.site_backgrounds to anon, authenticated;
grant insert, update, delete on public.site_backgrounds to authenticated;

-- La tienda solo necesita el activo; el panel ve todos.
drop policy if exists "site_backgrounds_public_read" on public.site_backgrounds;
create policy "site_backgrounds_public_read" on public.site_backgrounds
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "site_backgrounds_admin_read" on public.site_backgrounds;
create policy "site_backgrounds_admin_read" on public.site_backgrounds
  for select to authenticated
  using (public.is_admin());

drop policy if exists "site_backgrounds_admin_insert" on public.site_backgrounds;
create policy "site_backgrounds_admin_insert" on public.site_backgrounds
  for insert to authenticated
  with check (public.is_admin() and is_preset = false);

drop policy if exists "site_backgrounds_admin_update" on public.site_backgrounds;
create policy "site_backgrounds_admin_update" on public.site_backgrounds
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Los predeterminados no se borran (solo se desactivan).
drop policy if exists "site_backgrounds_admin_delete" on public.site_backgrounds;
create policy "site_backgrounds_admin_delete" on public.site_backgrounds
  for delete to authenticated
  using (public.is_admin() and is_preset = false);

-- Activar uno (o ninguno, con null) en una sola transacción: apaga el anterior y enciende el elegido.
-- security invoker: la RLS de arriba sigue mandando; el chequeo explícito da un error claro.
create or replace function public.set_active_site_background(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador puede cambiar el fondo.' using errcode = '42501';
  end if;
  update public.site_backgrounds set is_active = false where is_active and id is distinct from p_id;
  if p_id is not null then
    update public.site_backgrounds set is_active = true where id = p_id;
    if not found then
      raise exception 'Ese fondo ya no existe.' using errcode = 'P0002';
    end if;
  end if;
end;
$$;

revoke execute on function public.set_active_site_background(uuid) from public, anon;
grant execute on function public.set_active_site_background(uuid) to authenticated;
