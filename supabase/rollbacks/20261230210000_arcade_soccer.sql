-- Reversión de 20261230210000_arcade_soccer.sql
-- Publicar ANTES la web anterior (sin Gol Retro). Los récords de los demás juegos no se tocan.
-- Los de Gol Retro no caben en la regla anterior: se guardan en vv_backup.arcade_soccer_scores (fuera de la API).
begin;
create schema if not exists vv_backup;
revoke all on schema vv_backup from public, anon, authenticated;
create table if not exists vv_backup.arcade_soccer_scores (like public.arcade_scores);
alter table vv_backup.arcade_soccer_scores enable row level security;
revoke all on vv_backup.arcade_soccer_scores from public, anon, authenticated;
lock table public.arcade_scores in share row exclusive mode;
insert into vv_backup.arcade_soccer_scores select * from public.arcade_scores where game_id = 'soccer';
delete from public.arcade_scores where game_id = 'soccer';

alter table public.arcade_scores drop constraint if exists arcade_scores_game_id_check;
alter table public.arcade_scores add constraint arcade_scores_game_id_check check (game_id in (
  'snake', 'mines', 'blocks', 'memory', 'bricks', 'road', 'defense', 'duel', 'tanks', 'cross', 'jump', 'fill',
  'maze', 'boom', 'echo'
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
    when 'echo' then 100000     -- 140 niveles seguidos: unos 98 000
  end;
$$;
revoke execute on function public.arcade_score_limit(text) from public, anon, authenticated;
commit;
