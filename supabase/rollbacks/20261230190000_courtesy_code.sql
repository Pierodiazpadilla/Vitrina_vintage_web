-- Reversión de 20261230190000_courtesy_code.sql
-- Los enlaces /politicas?cortesia=ct… ya compartidos dejarían de abrir su cortesía (abren la pestaña con un aviso),
-- y si luego se vuelve a aplicar la migración los códigos pueden repartirse en otro orden.
begin;
drop index if exists public.courtesies_code_key;
alter table public.courtesies drop column if exists code;
alter table public.courtesies drop column if exists code_no;
commit;
