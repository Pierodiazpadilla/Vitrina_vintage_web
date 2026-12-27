-- Consola arcade: suma Come-Fichas (maze) y Muro Boom (boom) a los récords en la cuenta y al ranking.
-- No toca los récords existentes. Los topes son los mismos de src/features/arcade/records.js.
-- Idempotente.
alter table public.arcade_scores drop constraint if exists arcade_scores_game_id_check;
alter table public.arcade_scores add constraint arcade_scores_game_id_check check (game_id in (
  'snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill',
  'maze', 'boom'
));

create or replace function public.arcade_score_limit(p_game_id text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_game_id
    when 'snake' then 5000      -- tablero lleno: 4420
    when 'mines' then 999       -- el reloj del juego se detiene en 999 s
    when 'memory' then 999
    when 'duel' then 200        -- niveles
    when 'jump' then 100000     -- unos 20 por segundo como máximo
    when 'road' then 500000
    when 'bricks' then 500000
    when 'defense' then 500000
    when 'tanks' then 500000
    when 'cross' then 500000
    when 'blocks' then 1000000
    when 'fill' then 1000000
    when 'maze' then 1000000
    when 'boom' then 1000000
  end;
$$;
revoke execute on function public.arcade_score_limit(text) from public, anon, authenticated;
