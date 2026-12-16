-- Pagos en línea con Izipay (API REST V4). Pedidos, reserva temporal de stock y confirmación idempotente.
-- Las inserciones y confirmaciones las hacen SOLO las Edge Functions (izipay-create-payment, izipay-webhook)
-- con la service role key. El dueño ve los pedidos en /admin/pedidos (RLS: is_admin()).

create sequence if not exists public.orders_code_seq;

-- VV-<año en Lima>-0001, VV-2026-0002…
create or replace function public.next_order_code()
returns text
language sql
volatile
set search_path = public
as $$
  select 'VV-' || to_char(now() at time zone 'America/Lima', 'YYYY') || '-'
    || lpad(nextval('public.orders_code_seq')::text, 4, '0');
$$;

revoke execute on function public.next_order_code() from public, anon, authenticated;
grant execute on function public.next_order_code() to service_role;
revoke all on sequence public.orders_code_seq from public, anon, authenticated;
grant usage, select on sequence public.orders_code_seq to service_role;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null default public.next_order_code(),
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'paid', 'failed', 'cancelled', 'expired')),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 60),
  customer_email text not null check (char_length(customer_email) between 3 and 254),
  customer_phone text not null check (char_length(customer_phone) between 6 and 20),
  delivery_method text not null,
  delivery_details jsonb not null default '{}'::jsonb,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  currency text not null check (currency in ('PEN', 'USD')),
  exchange_rate numeric(10,4) not null check (exchange_rate > 0),
  subtotal_pen numeric(10,2) not null check (subtotal_pen >= 0),
  shipping_pen numeric(10,2) not null check (shipping_pen >= 0),
  discount_pen numeric(10,2) not null check (discount_pen >= 0),
  total_pen numeric(10,2) not null check (total_pen >= 0),
  total_charged numeric(10,2) not null check (total_charged > 0),
  coupon_code text,
  izipay_transaction_id text,
  izipay_uuid text,
  izipay_raw_status text,
  stock_reserved_until timestamptz,
  paid_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_pending_idx on public.orders (stock_reserved_until) where status = 'pending_payment';

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.orders enable row level security;

-- Segunda barrera además de la RLS: anon no toca la tabla; el admin solo lee y cambia el estado.
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant update (status) on public.orders to authenticated;

drop policy if exists "orders_admin_read" on public.orders;
create policy "orders_admin_read" on public.orders
  for select to authenticated
  using (public.is_admin());

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update" on public.orders
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ───────────── reserve_order_stock: separa los álbumes mientras el cliente paga ─────────────
-- Bloquea las filas de products en orden fijo (sin deadlocks) y descuenta del stock las reservas vigentes
-- de otros pedidos. Sin stock suficiente el pedido queda 'cancelled' y se devuelve qué faltó.
-- Las preventas no tienen tope de stock.
create or replace function public.reserve_order_stock(p_order_id uuid, p_minutes int default 15)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  o public.orders%rowtype;
  r record;
  v_reserved int;
  v_found int := 0;
  v_wanted int;
  v_short jsonb := '[]'::jsonb;
  v_until timestamptz;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status <> 'pending_payment' then
    raise exception 'order_not_pending' using errcode = 'P0001';
  end if;

  select count(distinct (e->>'product_id')) into v_wanted from jsonb_array_elements(o.items) e;

  for r in
    select p.id, p.code, p.stock, p.status, p.is_preorder, req.qty
    from (
      select (e->>'product_id')::uuid as product_id, sum((e->>'qty')::int) as qty
      from jsonb_array_elements(o.items) e
      group by 1
    ) req
    join public.products p on p.id = req.product_id
    order by p.id
    for update of p
  loop
    v_found := v_found + 1;
    if r.status <> 'published' then
      v_short := v_short || jsonb_build_object('code', r.code, 'available', 0);
      continue;
    end if;
    if r.is_preorder then
      continue;
    end if;
    select coalesce(sum((e->>'qty')::int), 0) into v_reserved
    from public.orders o2, jsonb_array_elements(o2.items) e
    where o2.status = 'pending_payment'
      and o2.stock_reserved_until > now()
      and o2.id <> o.id
      and (e->>'product_id')::uuid = r.id;
    if r.stock - v_reserved < r.qty then
      v_short := v_short || jsonb_build_object('code', r.code, 'available', greatest(r.stock - v_reserved, 0));
    end if;
  end loop;

  if v_found < v_wanted then
    v_short := v_short || jsonb_build_object('code', null, 'available', 0);
  end if;

  if jsonb_array_length(v_short) > 0 then
    update public.orders set status = 'cancelled', stock_reserved_until = null where id = o.id;
    return jsonb_build_object('ok', false, 'reason', 'insufficient_stock', 'items', v_short);
  end if;

  v_until := now() + make_interval(mins => greatest(1, least(coalesce(p_minutes, 15), 60)));
  update public.orders set stock_reserved_until = v_until where id = o.id;
  return jsonb_build_object('ok', true, 'reserved_until', v_until);
end;
$$;

-- ───────────── confirm_izipay_order_paid: pago confirmado (idempotente) ─────────────
-- Solo con la firma de Izipay ya verificada (izipay-webhook). Comprueba monto y moneda, descuenta el stock
-- real (status = 'sold' al llegar a 0) y suma un uso al cupón. Si el pedido ya estaba pagado no hace nada.
-- Un pago que llega con la reserva vencida se acepta igual (el dinero ya se cobró) y se avisa en 'oversold'.
create or replace function public.confirm_izipay_order_paid(
  p_order_code text,
  p_amount_cents bigint,
  p_currency text,
  p_transaction_id text,
  p_uuid text,
  p_raw_status text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  o public.orders%rowtype;
  r record;
  v_oversold jsonb := '[]'::jsonb;
begin
  select * into o from public.orders where order_code = p_order_code for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status = 'paid' then
    return jsonb_build_object('ok', true, 'status', 'paid', 'already_paid', true, 'order_code', o.order_code);
  end if;
  if round(o.total_charged * 100)::bigint <> p_amount_cents or o.currency <> upper(coalesce(p_currency, '')) then
    raise exception 'amount_mismatch' using errcode = 'P0001';
  end if;

  for r in
    select p.id, p.code, p.stock, p.status, p.is_preorder, req.qty
    from (
      select (e->>'product_id')::uuid as product_id, sum((e->>'qty')::int) as qty
      from jsonb_array_elements(o.items) e
      group by 1
    ) req
    join public.products p on p.id = req.product_id
    order by p.id
    for update of p
  loop
    if r.is_preorder then
      continue;
    end if;
    if r.stock < r.qty then
      v_oversold := v_oversold || jsonb_build_object('code', r.code, 'stock', r.stock, 'qty', r.qty);
    end if;
    update public.products
    set stock = greatest(r.stock - r.qty, 0),
        status = case when r.stock - r.qty <= 0 and status = 'published' then 'sold' else status end
    where id = r.id;
  end loop;

  if o.coupon_code is not null then
    update public.coupons set used_count = used_count + 1 where code = o.coupon_code;
  end if;

  update public.orders
  set status = 'paid',
      paid_at = now(),
      stock_reserved_until = null,
      izipay_transaction_id = p_transaction_id,
      izipay_uuid = p_uuid,
      izipay_raw_status = p_raw_status
  where id = o.id;

  return jsonb_build_object('ok', true, 'status', 'paid', 'already_paid', false, 'order_code', o.order_code,
    'oversold', v_oversold);
end;
$$;

-- ───────────── release_order_reservation: pago rechazado o abandonado ─────────────
-- Un pedido pendiente pasa a 'failed' / 'cancelled' y deja de reservar stock. Nunca toca un pedido pagado.
create or replace function public.release_order_reservation(p_order_code text, p_status text, p_raw_status text)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  o public.orders%rowtype;
begin
  if p_status not in ('failed', 'cancelled') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into o from public.orders where order_code = p_order_code for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status = 'pending_payment' then
    update public.orders
    set status = p_status, stock_reserved_until = null, izipay_raw_status = p_raw_status
    where id = o.id;
    return jsonb_build_object('ok', true, 'status', p_status, 'order_code', o.order_code);
  end if;
  if o.status <> 'paid' then
    update public.orders set izipay_raw_status = p_raw_status where id = o.id;
  end if;
  return jsonb_build_object('ok', true, 'status', o.status, 'order_code', o.order_code);
end;
$$;

-- ───────────── release_expired_reservations: limpieza ─────────────
-- Pedidos pendientes con la reserva vencida (o que nunca llegaron a reservar) pasan a 'expired'.
create or replace function public.release_expired_reservations()
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_count int;
begin
  update public.orders
  set status = 'expired', stock_reserved_until = null
  where status = 'pending_payment'
    and (
      (stock_reserved_until is not null and stock_reserved_until <= now())
      or (stock_reserved_until is null and created_at < now() - interval '15 minutes')
    );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.reserve_order_stock(uuid, int) from public, anon, authenticated;
revoke execute on function public.confirm_izipay_order_paid(text, bigint, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.release_order_reservation(text, text, text) from public, anon, authenticated;
revoke execute on function public.release_expired_reservations() from public, anon, authenticated;
grant execute on function public.reserve_order_stock(uuid, int) to service_role;
grant execute on function public.confirm_izipay_order_paid(text, bigint, text, text, text, text) to service_role;
grant execute on function public.release_order_reservation(text, text, text) to service_role;
grant execute on function public.release_expired_reservations() to service_role;
