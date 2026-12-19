-- Cuenta de cliente completa: pedidos propios, libreta de direcciones y etiqueta ámbar sin franja. Idempotente.

-- ───────────── Etiquetas: ámbar sólido sin franja roja ("Últimas unidades") ─────────────
alter table public.products drop constraint if exists products_custom_badges_check;
alter table public.products add constraint products_custom_badges_check check (
  jsonb_typeof(custom_badges) = 'array'
  and (auto_badge_variant is null or auto_badge_variant in
    ('white_teal', 'amber_red', 'amber_solid', 'teal_solid', 'navy_solid', 'coral_red', 'mint_green', 'amber_soft'))
);

-- ───────────── orders.user_id: pedidos hechos con sesión iniciada ─────────────
-- Lo escribe SOLO la Edge Function izipay-create-payment tras verificar el JWT. Invitado = null.
alter table public.orders add column if not exists user_id uuid references auth.users (id) on delete set null;
create index if not exists orders_user_id_idx on public.orders (user_id);

-- El cliente lee sus pedidos y nada más: sin políticas de INSERT, UPDATE ni DELETE para él.
drop policy if exists "orders_own_read" on public.orders;
create policy "orders_own_read" on public.orders
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- ───────────── customer_addresses: libreta de envío ─────────────
create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 60),
  destination text not null check (destination in ('lima', 'provincia', 'extranjero')),
  courier text,
  delivery_mode text check (delivery_mode in ('agencia', 'domicilio')),
  meeting_point text check (char_length(meeting_point) <= 120),
  department text check (char_length(department) <= 80),
  province text check (char_length(province) <= 80),
  district text check (char_length(district) <= 80),
  agency text check (char_length(agency) <= 120),
  address text check (char_length(address) <= 160),
  reference text check (char_length(reference) <= 120),
  postal_code text check (char_length(postal_code) <= 10),
  country_code text check (country_code ~ '^([A-Z]{2}|OTRO)$'),
  city text check (char_length(city) <= 80),
  dni text check (char_length(dni) <= 12),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Mismas combinaciones que src/shared/checkoutRules.js
  constraint customer_addresses_courier_check check (
    courier is null
    or (destination = 'lima' and courier in ('punto-lima', 'motorizado-indrive', 'motorizado-propio', 'olva', 'shalom'))
    or (destination = 'provincia' and courier in ('olva', 'shalom'))
    or (destination = 'extranjero' and courier = 'dhl')
  ),
  -- Shalom solo entrega en agencia
  constraint customer_addresses_shalom_check check (courier is distinct from 'shalom' or delivery_mode is distinct from 'domicilio')
);

create index if not exists customer_addresses_user_idx on public.customer_addresses (user_id, created_at desc);
-- Una sola predeterminada por cuenta
create unique index if not exists customer_addresses_one_default_idx on public.customer_addresses (user_id) where is_default;

drop trigger if exists customer_addresses_set_updated_at on public.customer_addresses;
create trigger customer_addresses_set_updated_at
  before update on public.customer_addresses
  for each row execute function public.set_updated_at();

-- Al marcar una como predeterminada se desmarca la anterior (con los permisos y la RLS de quien guarda).
create or replace function public.customer_addresses_single_default()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.is_default then
    update public.customer_addresses
      set is_default = false
      where user_id = new.user_id and id <> new.id and is_default;
  end if;
  return new;
end;
$$;

revoke execute on function public.customer_addresses_single_default() from public, anon, authenticated;

drop trigger if exists customer_addresses_single_default on public.customer_addresses;
create trigger customer_addresses_single_default
  before insert or update of is_default on public.customer_addresses
  for each row execute function public.customer_addresses_single_default();

alter table public.customer_addresses enable row level security;

revoke all on public.customer_addresses from anon, authenticated;
grant select, insert, update, delete on public.customer_addresses to authenticated;

drop policy if exists "customer_addresses_own_select" on public.customer_addresses;
create policy "customer_addresses_own_select" on public.customer_addresses
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "customer_addresses_own_insert" on public.customer_addresses;
create policy "customer_addresses_own_insert" on public.customer_addresses
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "customer_addresses_own_update" on public.customer_addresses;
create policy "customer_addresses_own_update" on public.customer_addresses
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "customer_addresses_own_delete" on public.customer_addresses;
create policy "customer_addresses_own_delete" on public.customer_addresses
  for delete to authenticated
  using ((select auth.uid()) = user_id);
