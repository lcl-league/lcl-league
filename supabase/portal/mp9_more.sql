-- LCL Match Portal (part 9): "I'm ready" check-in, Player of the Match vote, scorecards into the website stats, umpire dashboard.
alter table public.mp_matches add column if not exists checkin_sent boolean not null default false;
alter table public.mp_matches add column if not exists to_stats boolean not null default false;      -- an admin approved the scorecard for the website stats
alter table public.mp_matches add column if not exists stats_by uuid;
alter table public.mp_matches add column if not exists stats_at timestamptz;

-- ───────── "I'm ready" ─────────
create table if not exists public.mp_ready (match_id bigint not null references public.mp_matches(id) on delete cascade, user_id uuid not null, at timestamptz not null default now(), primary key (match_id, user_id));
alter table public.mp_ready enable row level security;
-- the people who belong to a match (players of both teams; in a test match the admins playing it)
create or replace function public.mp_people(m bigint) returns table (user_id uuid, team text) language sql stable security definer set search_path = public as $$
  select distinct u, t from (
    select l.user_id u, upper(l.team) t from public.mp_matches x join public.lcl_player_links l on l.status = 'approved' and upper(l.team) in (x.team_a, x.team_b) where x.id = m and not x.test
    union all
    select (v ->> 'uid')::uuid, k from public.mp_matches x, jsonb_each(x.test_ctl) e(k, v) where x.id = m and x.test and v ->> 'uid' is not null
    union all
    select mm::uuid, k from public.mp_matches x, jsonb_each(x.test_ctl) e(k, v), jsonb_array_elements_text(coalesce(v -> 'members', '[]')) mm where x.id = m and x.test) z where u is not null $$;
revoke all on function public.mp_people(bigint) from public, anon, authenticated;
create or replace function public.mp_ready_set(m bigint, p_on boolean default true) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  if not exists (select 1 from public.mp_people(m) where user_id = auth.uid()) then raise exception 'Only the players of this match can check in.'; end if;
  if p_on then insert into public.mp_ready (match_id, user_id) values (m, auth.uid()) on conflict do nothing; else delete from public.mp_ready where match_id = m and user_id = auth.uid(); end if;
end $$;
revoke all on function public.mp_ready_set(bigint, boolean) from public, anon; grant execute on function public.mp_ready_set(bigint, boolean) to authenticated;
-- 15 minutes before the toss: ask everyone to check in
create or replace function public.mp_checkin_tick() returns int language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; p record; n int := 0;
begin
  for x in select * from public.mp_matches where status = 'scheduled' and not checkin_sent and now() >= start_at - interval '15 minutes' for update skip locked loop
    update public.mp_matches set checkin_sent = true where id = x.id;
    for p in select * from public.mp_people(x.id) loop
      perform public.lcl_notify(p.user_id, 'website', '✅ Check in for your match', initcap(x.team_a) || ' v ' || initcap(x.team_b) || ' — toss at ' || to_char(x.start_at at time zone 'Asia/Kolkata', 'HH12:MI AM') || ' IST. Tap "I''m ready" so your captain knows.',
        '#/match-room/' || x.id, 'mp-checkin:' || x.id, 'high', true, 'match');
    end loop; n := n + 1;
  end loop;
  if n > 0 then perform public.mp_push_now(); end if;
  return n;
end $$;
revoke all on function public.mp_checkin_tick() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from cron.job where jobname = 'lcl-match-checkin') then perform cron.unschedule('lcl-match-checkin'); end if;
  perform cron.schedule('lcl-match-checkin', '* * * * *', 'select public.mp_checkin_tick()');
end $$;

-- ───────── Player of the Match: vote for 30 minutes after the result; no votes → best performance ─────────
create table if not exists public.mp_potm (match_id bigint not null references public.mp_matches(id) on delete cascade, user_id uuid not null, player_key text not null, at timestamptz not null default now(), primary key (match_id, user_id));
alter table public.mp_potm enable row level security;
create or replace function public.mp_perf(m bigint) returns table (key text, name text, team text, runs int, wkts int, score numeric) language sql stable security definer set search_path = public as $$
  select p.player_key, p.player_name, p.team,
    coalesce((select sum(b.runs) from public.mp_balls b where b.match_id = m and b.batter = p.player_key and b.kind not in ('penalty', 'nbextra', 'note', 'award')), 0)::int,
    coalesce((select count(*) from public.mp_balls b where b.match_id = m and b.bowler = p.player_key and b.wicket and b.kind <> 'hitwicket'), 0)::int,
    coalesce((select sum(b.runs) from public.mp_balls b where b.match_id = m and b.batter = p.player_key and b.kind not in ('penalty', 'nbextra', 'note', 'award')), 0)
      + 20 * coalesce((select count(*) from public.mp_balls b where b.match_id = m and b.bowler = p.player_key and b.wicket and b.kind <> 'hitwicket'), 0)
      + case when p.team = (select result ->> 'winner' from public.mp_matches where id = m) then 5 else 0 end
  from (select distinct on (player_key) * from public.mp_xi where match_id = m order by player_key, active desc) p $$;
revoke all on function public.mp_perf(bigint) from public, anon, authenticated;
create or replace function public.mp_potm_vote(m bigint, p_key text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches;
begin
  if not public.mp_open() or auth.uid() is null then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m;
  if x.status <> 'done' then raise exception 'Voting opens when the match is over.'; end if;
  if now() > x.done_at + interval '30 minutes' then raise exception 'Voting has closed.'; end if;
  if not exists (select 1 from public.mp_xi where match_id = m and player_key = p_key) then raise exception 'Pick a player from this match.'; end if;
  insert into public.mp_potm (match_id, user_id, player_key) values (m, auth.uid(), p_key) on conflict (match_id, user_id) do update set player_key = excluded.player_key, at = now();
end $$;
revoke all on function public.mp_potm_vote(bigint, text) from public, anon; grant execute on function public.mp_potm_vote(bigint, text) to authenticated;
create or replace function public.mp_potm_state(m bigint) returns jsonb language sql stable security definer set search_path = public as $$
  with x as (select * from public.mp_matches where id = m),
  v as (select player_key k, count(*) n from public.mp_potm where match_id = m group by 1),
  p as (select f.*, coalesce(v.n, 0) votes from public.mp_perf(m) f left join v on v.k = f.key)
  select case when (select status from x) <> 'done' then null else jsonb_build_object(
    'open', now() <= (select done_at from x) + interval '30 minutes', 'closes', (select done_at from x) + interval '30 minutes',
    'mine', (select player_key from public.mp_potm where match_id = m and user_id = auth.uid()),
    'total', (select count(*) from public.mp_potm where match_id = m),
    'winner', (select jsonb_build_object('key', key, 'name', name, 'team', team, 'runs', runs, 'wkts', wkts, 'votes', votes, 'by', case when votes > 0 then 'votes' else 'performance' end)
               from p order by votes desc, score desc, runs desc limit 1),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'name', name, 'team', team, 'runs', runs, 'wkts', wkts, 'votes', votes) order by score desc), '[]') from p)) end
  where public.mp_open() $$;
revoke all on function public.mp_potm_state(bigint) from public, anon; grant execute on function public.mp_potm_state(bigint) to authenticated;

-- the Player of the Match (votes first, then performance) — no sign-in needed, for the stats job
create or replace function public.mp_potm_winner(m bigint) returns text language sql stable security definer set search_path = public as $$
  select f.name from public.mp_perf(m) f left join (select player_key k, count(*) n from public.mp_potm where match_id = m group by 1) v on v.k = f.key
  order by coalesce(v.n, 0) desc, f.score desc, f.runs desc limit 1 $$;
revoke all on function public.mp_potm_winner(bigint) from public, anon, authenticated;
-- ───────── my check-in + the ready list (for the captains) ─────────
create or replace function public.mp_extra(m bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.mp_open() then null else jsonb_build_object(
    'can_ready', exists (select 1 from public.mp_people(m) where user_id = auth.uid()),
    'me_ready', exists (select 1 from public.mp_ready where match_id = m and user_id = auth.uid()),
    'ready_keys', coalesce((select jsonb_agg(distinct k) from (
        select l.player_key k from public.mp_ready r join public.lcl_player_links l on l.user_id = r.user_id and l.status = 'approved' where r.match_id = m
        union all select p.player_key from public.mp_ready r join public.mp_xi p on p.match_id = m and p.user_id = r.user_id where r.match_id = m) z), '[]'),
    'ready_count', (select count(*) from public.mp_ready where match_id = m),
    'people_count', (select count(*) from public.mp_people(m)),
    'to_stats', (select to_stats from public.mp_matches where id = m),
    'potm', public.mp_potm_state(m)) end $$;
revoke all on function public.mp_extra(bigint) from public, anon; grant execute on function public.mp_extra(bigint) to authenticated;

-- ───────── scorecards into the website stats ─────────
-- an admin approves a finished real match (never a test match); the website's update job then adds it like a STUMPS scorecard
create or replace function public.mp_to_stats(m bigint, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.test then raise exception 'Test matches never go into the LCL stats.'; end if;
  if x.status <> 'done' then raise exception 'Only a finished match can go into the stats.'; end if;
  update public.mp_matches set to_stats = p_on, stats_by = auth.uid(), stats_at = now() where id = m;
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, 1, 0, 'note',
    case when p_on then '📊 Scorecard approved for the LCL stats by ' || coalesce(public.arena_name(auth.uid()), 'an admin') else '📊 Scorecard taken out of the LCL stats' end);
end $$;
revoke all on function public.mp_to_stats(bigint, boolean) from public, anon; grant execute on function public.mp_to_stats(bigint, boolean) to authenticated;
-- read by the website update job (public scorecards only: approved, finished, real matches; no user ids)
create or replace function public.mp_stats_queue() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'fixture_id', x.fixture_id, 'title', x.title, 'team_a', x.team_a, 'team_b', x.team_b, 'start_at', x.start_at, 'done_at', x.done_at,
    'toss_winner', x.toss_winner, 'toss_choice', x.toss_choice, 'result', x.result, 'stats_at', x.stats_at, 'format', x.format,
    'potm', public.mp_potm_winner(x.id),
    'xi', (select jsonb_agg(jsonb_build_object('team', team, 'slot', slot, 'key', player_key, 'name', player_name, 'active', active, 'came_by', came_by) order by team, slot) from public.mp_xi where match_id = x.id),
    'captains', jsonb_build_object(x.team_a, public.mp_capkey(x.team_a), x.team_b, public.mp_capkey(x.team_b)),
    'innings', (select jsonb_agg(jsonb_build_object('inns', inns, 'bat_team', bat_team, 'bowl_team', bowl_team, 'runs', runs, 'wkts', wkts, 'balls', balls, 'extras', extras) order by inns) from public.mp_innings where match_id = x.id),
    'balls', (select jsonb_agg(jsonb_build_object('i', inns, 'o', over_no, 'b', ball, 'bat', batter, 'bowl', bowler, 'bw', bowl_d, 'bt', bat_d, 'r', runs, 'x', extras, 'w', wicket, 'k', kind, 'fh', free_hit) order by id) from public.mp_balls where match_id = x.id and kind <> 'note')
  ) order by x.id), '[]')
  from public.mp_matches x where x.to_stats and not x.test and x.status = 'done' $$;
grant execute on function public.mp_stats_queue() to anon, authenticated;

-- ───────── umpire dashboard: every match that needs watching ─────────
create or replace function public.mp_umpire_board() returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then null else coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'test', x.test, 'mode', x.mode, 'status', x.status,
    'team_a', x.team_a, 'team_b', x.team_b, 'start_at', x.start_at, 'score', public.mp_score_line(x.id), 'hold', x.hold,
    'reports', (select count(*) from public.mp_reports r where r.match_id = x.id and r.status = 'open'),
    'timeouts', (select count(*) from public.mp_balls b where b.match_id = x.id and (b.kind in ('penalty', 'hitwicket') or (b.kind = 'dot' and b.bat_d is null))),
    'noballs', (select count(*) from public.mp_balls b where b.match_id = x.id and b.kind = 'nbextra'),
    'ready', (select count(*) from public.mp_ready r where r.match_id = x.id), 'people', (select count(*) from public.mp_people(x.id)),
    'to_stats', x.to_stats) order by (x.status = 'hold') desc, (select count(*) from public.mp_reports r where r.match_id = x.id and r.status = 'open') desc, x.start_at), '[]') end
  from (select * from public.mp_matches y where (y.status in ('toss', 'xi', 'live', 'hold', 'break') or (y.status = 'scheduled' and y.start_at < now() + interval '1 day')
     or (y.status = 'done' and y.done_at > now() - interval '1 day') or exists (select 1 from public.mp_reports r where r.match_id = y.id and r.status = 'open'))
     order by (y.status = 'hold') desc, y.start_at desc limit 40) x $$;
revoke all on function public.mp_umpire_board() from public, anon; grant execute on function public.mp_umpire_board() to authenticated;
