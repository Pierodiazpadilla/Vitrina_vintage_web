-- Alias / apodo opcional del cliente: se muestra solo a él, en el botón de cuenta del header, en lugar de su primer
-- nombre. No es único. Misma regla que cleanAlias en src/shared/customers.js (máximo 24). Idempotente.
alter table public.customer_profiles add column if not exists alias text;

alter table public.customer_profiles drop constraint if exists customer_profiles_alias_check;
alter table public.customer_profiles add constraint customer_profiles_alias_check
  check (alias is null or char_length(btrim(alias)) between 1 and 24);

-- Las políticas RLS no cambian (cada cliente, solo su fila). Los permisos de escritura van columna por columna;
-- anon sigue sin ninguno.
grant update (alias) on public.customer_profiles to authenticated;
