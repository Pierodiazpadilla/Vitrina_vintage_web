-- /admin/pedidos: el dueño puede borrar SOLO pedidos cerrados sin cobro (rechazados, cancelados o vencidos).
-- Los pagados y los pendientes (que aún separan stock o pueden recibir la IPN) nunca se borran.
grant delete on public.orders to authenticated;

drop policy if exists "orders_admin_delete_closed" on public.orders;
create policy "orders_admin_delete_closed" on public.orders
  for delete to authenticated
  using (public.is_admin() and status in ('cancelled', 'failed', 'expired'));
