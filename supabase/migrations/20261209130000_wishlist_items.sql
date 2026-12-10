-- Fase 3: lista de deseos / favoritos (⭐) de cada cliente registrado.
-- Cada cuenta ve, agrega y quita solo sus propias filas. Nada las borra al cerrar sesión: solo el propio cliente
-- (al quitar la estrella) o la baja de la cuenta / del producto (on delete cascade).
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint wishlist_items_user_product_key unique (user_id, product_id)
);

create index if not exists wishlist_items_user_created_idx on public.wishlist_items (user_id, created_at desc);
create index if not exists wishlist_items_product_idx on public.wishlist_items (product_id);

alter table public.wishlist_items enable row level security;

-- Sin acceso anónimo y sin UPDATE: una fila solo se crea o se borra.
revoke all on public.wishlist_items from anon, authenticated;
grant select, insert, delete on public.wishlist_items to authenticated;

drop policy if exists "wishlist_items_own_select" on public.wishlist_items;
create policy "wishlist_items_own_select" on public.wishlist_items
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "wishlist_items_own_insert" on public.wishlist_items;
create policy "wishlist_items_own_insert" on public.wishlist_items
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "wishlist_items_own_delete" on public.wishlist_items;
create policy "wishlist_items_own_delete" on public.wishlist_items
  for delete to authenticated
  using ((select auth.uid()) = user_id);
