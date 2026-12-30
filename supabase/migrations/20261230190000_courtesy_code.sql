-- Cortesías: código corto y único por ítem (CT0001, CT0002…) para su enlace directo /politicas?cortesia=ct0001#cortesias
--   code_no = correlativo que asigna la base (también a las filas que ya existen) y que nadie puede editar ni repetir
--   code    = 'CT' + correlativo con 4 cifras o más; no depende del título: renombrar una cortesía no rompe su enlace
-- Aditiva: no cambia ningún dato existente ni la RLS. Sin permisos nuevos: la identidad no pide acceso a su secuencia.
-- Aplicar ANTES de publicar la web que la usa. Reversión: supabase/rollbacks/20261230190000_courtesy_code.sql
-- Idempotente.
alter table public.courtesies
  add column if not exists code_no integer generated always as identity;

alter table public.courtesies
  add column if not exists code text
  generated always as ('CT' || lpad(code_no::text, greatest(4, length(code_no::text)), '0')) stored;

create unique index if not exists courtesies_code_key on public.courtesies (code);
