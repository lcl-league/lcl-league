-- LCL Match Portal (part 10): net-issue claims (+60 seconds), 2nd / final call alerts, matches live now,
-- and umpire picks for the WhatsApp fixture post. Admins only while testing. Safe to run again.

-- ───────── whose turn is it (the team that must act now) ─────────
create or replace function public.mp_turn_team(m bigint) returns text language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs;
begin
  select * into x from public.mp_matches where id = m;
  if x.status <> 'live' then return null; end if;
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  return case when o.status in ('name_bowler', 'bowl') then r.bowl_team when o.status in ('name_batter', 'bat') then r.bat_team end;
end $$;
revoke all on function public.mp_turn_team(bigint) from public, anon, authenticated;

-- ───────── net issue: the captain of the team whose turn it is gets 60 more seconds, once per turn ─────────
alter table public.mp_overs add column if not exists net_for timestamptz;
create table if not exists public.mp_net_log (id bigint generated always as identity primary key, match_id bigint not null references public.mp_matches(id) on delete cascade,
  inns int, over_no int, team text, who text, by_uid uuid, at timestamptz not null default now());
alter table public.mp_net_log enable row level security;

create or replace function public.mp_net(m bigint) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; t text; who text;
begin
  if not public.mp_open() or auth.uid() is null then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status <> 'live' then raise exception 'A net issue can only be claimed during play.'; end if;
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no for update;
  t := public.mp_turn_team(m);
  if t is null or not coalesce(public.mp_can_cap(m, t), false) then raise exception 'Only the captain of the team whose turn it is can claim a net issue.'; end if;
  if o.net_for is not null and o.net_for = o.called_at then raise exception 'A net issue was already claimed for this turn.'; end if;
  who := case o.status when 'bowl' then coalesce(public.mp_pname(m, o.bowler), 'the bowler') when 'bat' then coalesce(public.mp_pname(m, r.batter), 'the batter') else 'the captain' end;
  update public.mp_overs set called_at = called_at + interval '60 seconds', net_for = called_at + interval '60 seconds' where match_id = m and inns = x.inns and over_no = r.over_no;
  insert into public.mp_net_log (match_id, inns, over_no, team, who, by_uid) values (m, x.inns, r.over_no, t, who, auth.uid());
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, r.over_no, 0, 'note',
    '📶 Net issue claimed by the ' || initcap(t) || ' captain — 60 more seconds for ' || who);
end $$;
revoke all on function public.mp_net(bigint) from public, anon; grant execute on function public.mp_net(bigint) to authenticated;

create or replace function public.mp_net_state(m bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; t text;
begin
  select * into x from public.mp_matches where id = m;
  t := public.mp_turn_team(m);
  if t is not null then select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no; end if;
  return jsonb_build_object('team', t, 'can', t is not null and coalesce(public.mp_can_cap(m, t), false),
    'used', o.net_for is not null and o.net_for = o.called_at,
    'count', coalesce((select jsonb_object_agg(team, n) from (select team, count(*) n from public.mp_net_log where match_id = m group by team) z), '{}'::jsonb));
end $$;
revoke all on function public.mp_net_state(bigint) from public, anon, authenticated;

-- the match extras now also carry the net-issue state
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
    'potm', public.mp_potm_state(m),
    'net', public.mp_net_state(m)) end $$;
revoke all on function public.mp_extra(bigint) from public, anon; grant execute on function public.mp_extra(bigint) to authenticated;

-- ───────── 2nd call and final call: a phone alert to whoever must act ─────────
create or replace function public.mp_call_tick() returns text language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; c int[]; el numeric; st text; u uuid; t text; n int := 0;
begin
  for x in select * from public.mp_matches where status = 'live' loop
    select * into r from public.mp_innings where match_id = x.id and inns = x.inns; select * into o from public.mp_overs where match_id = x.id and inns = x.inns and over_no = r.over_no;
    continue when o.called_at is null;
    c := (public.mp_fmt(x.id)).call_mins; el := extract(epoch from now() - o.called_at);
    st := case when el >= 60 * (c[1] + c[2]) then 'Final call' when el >= 60 * c[1] then '2nd call' end;
    continue when st is null or o.status not in ('bowl', 'bat');      -- (captains have 45 seconds: no extra calls)
    -- the bowler (until he has typed) and the batter (until he has typed) — both on the same clock
    for u, t in select z.u, z.t from (values (case when o.status = 'bowl' then public.mp_uid(x.id, o.bowler) end, 'bowl now'),
                                             (case when o.bat_pending is null then public.mp_uid(x.id, r.batter) end, 'bat now')) z(u, t) where z.u is not null loop
      if public.lcl_notify(u, 'website', '⏰ ' || st || ': ' || t, initcap(x.team_a) || ' v ' || initcap(x.team_b) || ' — tap to open the match room.', '#/match-room/' || x.id,
          'mpcall:' || x.id || ':' || extract(epoch from o.called_at)::bigint || ':' || st || ':' || t, 'high', true, 'match') is not null then n := n + 1; end if;
    end loop;
  end loop;
  if n > 0 then perform public.mp_push_now(); end if;
  return n || ' call alert(s)';
end $$;
revoke all on function public.mp_call_tick() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from cron.job where jobname = 'lcl-match-calls') then perform cron.unschedule('lcl-match-calls'); end if;
  perform cron.schedule('lcl-match-calls', '* * * * *', 'select public.mp_call_tick()');
end $$;

-- ───────── matches live now (one strip, each match in its own room) ─────────
create or replace function public.mp_live_now() returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.mp_open() then null else coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'test', x.test, 'team_a', x.team_a, 'team_b', x.team_b, 'status', x.status,
    'start_at', x.start_at, 'score', public.mp_score_line(x.id)) order by x.start_at), '[]') end
  from public.mp_matches x where x.status in ('toss', 'xi', 'live', 'break', 'hold') $$;
revoke all on function public.mp_live_now() from public, anon; grant execute on function public.mp_live_now() to authenticated;

-- the umpire dashboard also counts net-issue claims
create or replace function public.mp_umpire_board() returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then null else coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'test', x.test, 'mode', x.mode, 'status', x.status,
    'team_a', x.team_a, 'team_b', x.team_b, 'start_at', x.start_at, 'score', public.mp_score_line(x.id), 'hold', x.hold,
    'reports', (select count(*) from public.mp_reports r where r.match_id = x.id and r.status = 'open'),
    'timeouts', (select count(*) from public.mp_balls b where b.match_id = x.id and (b.kind in ('penalty', 'hitwicket') or (b.kind = 'dot' and b.bat_d is null))),
    'noballs', (select count(*) from public.mp_balls b where b.match_id = x.id and b.kind = 'nbextra'),
    'nets', (select count(*) from public.mp_net_log n where n.match_id = x.id),
    'ready', (select count(*) from public.mp_ready r where r.match_id = x.id), 'people', (select count(*) from public.mp_people(x.id)),
    'to_stats', x.to_stats) order by (x.status = 'hold') desc, (select count(*) from public.mp_reports r where r.match_id = x.id and r.status = 'open') desc, x.start_at), '[]') end
  from (select * from public.mp_matches y where (y.status in ('toss', 'xi', 'live', 'hold', 'break') or (y.status = 'scheduled' and y.start_at < now() + interval '1 day')
     or (y.status = 'done' and y.done_at > now() - interval '1 day') or exists (select 1 from public.mp_reports r where r.match_id = y.id and r.status = 'open'))
     order by (y.status = 'hold') desc, y.start_at desc limit 40) x $$;
revoke all on function public.mp_umpire_board() from public, anon; grant execute on function public.mp_umpire_board() to authenticated;

-- ───────── umpires for each S09 fixture (for the WhatsApp fixture post) ─────────
create table if not exists public.lcl_fixture_umps (fixture_id text primary key, team text, umps jsonb not null default '[]'::jsonb, by_uid uuid, at timestamptz not null default now());
alter table public.lcl_fixture_umps enable row level security;
create or replace function public.admin_fixture_umps(p_ids text[]) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return coalesce((select jsonb_object_agg(fixture_id, jsonb_build_object('team', team, 'umps', umps)) from public.lcl_fixture_umps where fixture_id = any (p_ids)), '{}'::jsonb);
end $$;
create or replace function public.admin_fixture_umps_set(p_fixture text, p_team text, p_umps jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if jsonb_typeof(coalesce(p_umps, '[]')) <> 'array' or jsonb_array_length(coalesce(p_umps, '[]')) > 3 then raise exception 'Pick up to 3 umpires.'; end if;
  insert into public.lcl_fixture_umps (fixture_id, team, umps, by_uid, at) values (p_fixture, nullif(p_team, ''), coalesce(p_umps, '[]'), auth.uid(), now())
  on conflict (fixture_id) do update set team = excluded.team, umps = excluded.umps, by_uid = excluded.by_uid, at = now();
end $$;
revoke all on function public.admin_fixture_umps(text[]) from public, anon; grant execute on function public.admin_fixture_umps(text[]) to authenticated;
revoke all on function public.admin_fixture_umps_set(text, text, jsonb) from public, anon; grant execute on function public.admin_fixture_umps_set(text, text, jsonb) to authenticated;
