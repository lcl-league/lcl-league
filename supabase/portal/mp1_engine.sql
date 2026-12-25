-- LCL Match Portal (part 1): the match engine for LCL 8 overs. A match runs entirely on the server:
-- coin toss, Playing 7, captains name the batter and bowler, the bowler enters his over secretly, the batter
-- enters his digits, and the server scores it ball by ball. Same digit in the same place = OUT.
-- Formats are rows in mp_formats so more leagues can be added later without changing the engine.

create table if not exists public.mp_formats (
  code text primary key, name text not null, overs int not null, wickets int not null, players int not null,
  max_overs_bowler int not null, pp_overs int[] not null default '{1,2}',          -- batting powerplay overs
  bat_digits int[] not null default '{1,2,3,4,6}', bowl_digits int[] not null default '{1,2,3,4,6}',
  normal_max_repeat int not null default 2, call_mins int[] not null default '{2,1,1}', free_hit boolean not null default true);
insert into public.mp_formats (code, name, overs, wickets, players, max_overs_bowler) values ('lcl8', 'LCL 8 Overs', 8, 6, 7, 2)
on conflict (code) do nothing;

create table if not exists public.mp_matches (
  id bigint generated always as identity primary key, fixture_id text, title text not null, format text not null references public.mp_formats (code),
  team_a text not null, team_b text not null, start_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'toss', 'xi', 'live', 'hold', 'break', 'done', 'abandoned')),
  toss_winner text, toss_choice text, bat_first text, inns int not null default 1, target int,
  hold jsonb, result jsonb, done_at timestamptz, created_by uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.mp_xi (
  match_id bigint not null references public.mp_matches (id) on delete cascade, team text not null, slot int not null,
  player_key text not null, player_name text not null, user_id uuid, primary key (match_id, team, player_key));
create table if not exists public.mp_innings (
  match_id bigint not null references public.mp_matches (id) on delete cascade, inns int not null, bat_team text not null, bowl_team text not null,
  runs int not null default 0, wkts int not null default 0, balls int not null default 0, extras int not null default 0,
  batter text, free_hit boolean not null default false, over_no int not null default 1, done boolean not null default false,
  primary key (match_id, inns));
create table if not exists public.mp_overs (
  match_id bigint not null references public.mp_matches (id) on delete cascade, inns int not null, over_no int not null,
  bowler text, bowl_digits text,                      -- secret until each ball is played
  status text not null default 'name_bowler' check (status in ('name_bowler', 'bowl', 'name_batter', 'bat', 'done')),
  called_at timestamptz, ball_next int not null default 1, runs int not null default 0, wkts int not null default 0, penalty boolean not null default false,
  primary key (match_id, inns, over_no));
create table if not exists public.mp_balls (
  id bigint generated always as identity primary key, match_id bigint not null references public.mp_matches (id) on delete cascade,
  inns int not null, over_no int not null, ball int not null, batter text, bowler text, bowl_d int, bat_d int,
  runs int not null default 0, extras int not null default 0, wicket boolean not null default false,
  kind text not null default 'run', free_hit boolean not null default false, comm text, at timestamptz not null default now());
create index if not exists mp_balls_match on public.mp_balls (match_id, id);
alter table public.mp_formats enable row level security; alter table public.mp_matches enable row level security; alter table public.mp_xi enable row level security;
alter table public.mp_innings enable row level security; alter table public.mp_overs enable row level security; alter table public.mp_balls enable row level security;

-- ───────── helpers ─────────
create or replace function public.mp_cap(p_team text) returns uuid language sql stable security definer set search_path = public as $$ select public.lcl_team_captain(p_team) $$;
create or replace function public.mp_capkey(p_team text) returns text language sql stable security definer set search_path = public as $$
  select captain_key from public.lcl_teams where upper(name) = upper(p_team) limit 1 $$;
create or replace function public.mp_pname(m bigint, k text) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select player_name from public.mp_xi where match_id = m and player_key = k limit 1), initcap(k)) $$;
create or replace function public.mp_uid(m bigint, k text) returns uuid language sql stable security definer set search_path = public as $$
  select coalesce((select user_id from public.mp_xi where match_id = m and player_key = k limit 1),
                  (select user_id from public.lcl_player_links where player_key = k and status = 'approved' limit 1)) $$;
revoke all on function public.mp_cap(text) from public, anon, authenticated; revoke all on function public.mp_capkey(text) from public, anon, authenticated;
revoke all on function public.mp_pname(bigint, text) from public, anon, authenticated; revoke all on function public.mp_uid(bigint, text) from public, anon, authenticated;

-- digit rules: batter digits allowed; bowler pattern by over (powerplay: one digit twice, the rest once; otherwise any digit at most twice)
create or replace function public.mp_check_bat(f public.mp_formats, d text, n int) returns text language plpgsql immutable as $$
begin
  if d !~ '^[0-9]+$' then return 'Use digits only.'; end if;
  if length(d) <> n then return 'Enter exactly ' || n || ' digit' || case when n = 1 then '' else 's' end || '.'; end if;
  if exists (select 1 from regexp_split_to_table(d, '') x where x::int <> all (f.bat_digits)) then return 'Allowed digits: ' || array_to_string(f.bat_digits, ', ') || '.'; end if;
  return null;
end $$;
create or replace function public.mp_check_bowl(f public.mp_formats, d text, over_no int) returns text language plpgsql immutable as $$
declare cnt int[];
begin
  if d !~ '^[0-9]{6}$' then return 'Enter exactly 6 digits.'; end if;
  if exists (select 1 from regexp_split_to_table(d, '') x where x::int <> all (f.bowl_digits)) then return 'Allowed digits: ' || array_to_string(f.bowl_digits, ', ') || '.'; end if;
  select array_agg(c order by c desc) into cnt from (select count(*) c from regexp_split_to_table(d, '') x group by x) z;
  if over_no = any (f.pp_overs) then
    if cnt <> '{2,1,1,1,1}'::int[] then return 'Powerplay over: use one digit twice and every other digit once (e.g. 662341).'; end if;
  elsif cnt[1] > f.normal_max_repeat then return 'No digit more than ' || f.normal_max_repeat || ' times in an over.'; end if;
  return null;
end $$;

-- line of commentary for one ball
create or replace function public.mp_comm(bowler text, batter text, bw int, bt int, runs int, wkt boolean, fh boolean, ov int, b int) returns text language sql immutable as $$
  select (ov - 1) || '.' || b || ' ' || bowler || ' to ' || batter || ': ' ||
    case when wkt then 'OUT! ' || batter || ' picks ' || bt || ' and ' || bowler || ' read it — ' || bw || '! 🎯'
         when fh and bw = bt then 'FREE HIT saves ' || batter || '! Both went ' || bt || ' — not out, no run.'
         when runs = 6 then 'SIX! 💥 ' || batter || ' goes big (' || bowler || ' had ' || bw || ')'
         when runs = 4 then 'FOUR! 🏏 (' || bowler || ' had ' || bw || ')'
         else runs || ' run' || case when runs = 1 then '' else 's' end || ' (' || batter || ' ' || bt || ', ' || bowler || ' ' || bw || ')' end
    || case when fh and not (bw = bt) then ' · free hit' else '' end $$;
