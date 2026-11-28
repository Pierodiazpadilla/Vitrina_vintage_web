-- Blindaje admin vs. clientes: `public.admin_users` pasa a ser la única fuente de verdad de quién es admin.
-- Idempotente. Reemplaza a `public.admins` (que queda sin uso por la lógica de permisos).

-- 1. Tabla de administradores
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);

-- 2. Copiar el/los admin(s) actuales (los que ya estaban en `admins`) con su correo
insert into public.admin_users (user_id, email)
select u.id, u.email
from auth.users u
where u.id in (select user_id from public.admins)
on conflict (user_id) do update set email = excluded.email;

-- 3. RLS sin escritura desde el cliente: solo lectura de la propia fila.
--    Altas/bajas de admins se hacen únicamente desde el SQL editor / service_role.
alter table public.admin_users enable row level security;

revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;

drop policy if exists "admin_users_self_read" on public.admin_users;
create policy "admin_users_self_read" on public.admin_users
  for select to authenticated
  using (user_id = (select auth.uid()));

-- La tabla antigua tampoco debe aceptar escrituras desde la API (segunda barrera además de la RLS).
revoke insert, update, delete, truncate, references, trigger on public.admins from anon, authenticated;

-- 4. is_admin() ahora consulta admin_users
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 5. Políticas de escritura: todas exigen public.is_admin()
drop policy if exists "products_admin_read" on public.products;
create policy "products_admin_read" on public.products
  for select to authenticated
  using (public.is_admin());

drop policy if exists "products_admin_insert" on public.products;
create policy "products_admin_insert" on public.products
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "products_admin_update" on public.products;
create policy "products_admin_update" on public.products
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "products_admin_delete" on public.products;
create policy "products_admin_delete" on public.products
  for delete to authenticated
  using (public.is_admin());

drop policy if exists "catalog_admin_insert" on storage.objects;
create policy "catalog_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'catalog' and public.is_admin());

drop policy if exists "catalog_admin_update" on storage.objects;
create policy "catalog_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'catalog' and public.is_admin())
  with check (bucket_id = 'catalog' and public.is_admin());

drop policy if exists "catalog_admin_delete" on storage.objects;
create policy "catalog_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'catalog' and public.is_admin());
