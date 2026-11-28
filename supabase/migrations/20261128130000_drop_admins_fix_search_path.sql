-- Limpieza: `public.admins` fue reemplazada por `public.admin_users` (ver 20261128120000_admin_users.sql).
drop table if exists public.admins;

-- Advisor 0011: search_path fijo en la función del trigger.
alter function public.set_updated_at() set search_path = public;
