-- LCL Match Portal (part 3): the clock (toss, calls, timeouts), hold & admin tools, reading a match, chat.

-- every minute: toss at the start time, and the 1 + 1 + 1 minute calls
create or replace function public.mp_tick() returns text language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; f public.mp_formats; lim interval; pen int; cap text; nb text; n int := 0; b int;
begin
  for x in select * from public.mp_matches where status in ('scheduled', 'toss', 'xi', 'live', 'break') or (test and status = 'hold') for update skip locked loop
    f := public.mp_fmt(x.id); lim := public.mp_limit(x.id);
    if x.test then                                                   -- test match: computer + automatic umpire first
      perform public.mp_auto_run(x.id); select * into x from public.mp_matches where id = x.id;
      continue when x.status not in ('toss', 'xi', 'live', 'break');
    end if;
    if x.status = 'scheduled' and now() >= x.start_at then          -- coin toss by the website
      perform public.mp_toss_start(x.id); n := n + 1; continue;
    end if;
    if x.status = 'toss' and x.toss_winner is null then             -- caller silent for a minute: the website calls for them
      if now() > x.updated_at + interval '1 minute' then perform public.mp_toss_do(x.id, case when random() < 0.5 then 'heads' else 'tails' end); n := n + 1; end if;
      continue;
    end if;
    if x.status = 'toss' and now() > x.updated_at + lim then perform public.mp_toss_default(x.id); n := n + 1; continue; end if;
    if x.status = 'xi' and now() > x.start_at + interval '14 minutes' + lim then          -- rule 2.2.2: Playing XI within 14 minutes of the toss
      update public.mp_matches set status = 'hold', hold = jsonb_build_object('by', null, 'reason', 'Playing XI not submitted in time', 'at', now(), 'prev', 'xi') where id = x.id;
      n := n + 1; continue;
    end if;
    if x.status = 'break' and now() > x.updated_at + (case when x.inns >= 2 then interval '2 minutes' else interval '5 minutes' end) then perform public.mp_start_inns(x.id, x.inns + 1); n := n + 1; continue; end if;   -- (2 minutes before a Super Over)
    if x.status <> 'live' then continue; end if;
    select * into r from public.mp_innings where match_id = x.id and inns = x.inns; select * into o from public.mp_overs where match_id = x.id and inns = x.inns and over_no = r.over_no;
    continue when o.called_at is null or now() < o.called_at + public.mp_stage_lim(x.id, o.status);
    -- the time is up for this step
    if o.fh_extra and o.status in ('bowl', 'bat') then       -- the Free Hit ball: bowler missing → 6 runs; batter missing → dot ball (can't be out)
      update public.mp_overs set ball_next = 8 where match_id = x.id and inns = x.inns and over_no = r.over_no;
      if o.status = 'bowl' then perform public.mp_ball(x.id, x.inns, r.over_no, 7, r.batter, o.bowler, null, null, 6, 0, false, 'fhrun', true);
        update public.mp_balls set comm = '🟢 FREE HIT ball — ' || public.mp_pname(x.id, o.bowler) || ' missed the bowling time: 6 runs to ' || coalesce(public.mp_pname(x.id, r.batter), 'the batter') where id = (select max(id) from public.mp_balls where match_id = x.id);
      else perform public.mp_ball(x.id, x.inns, r.over_no, 7, r.batter, o.bowler, o.bowl_digits::int, null, 0, 0, true, 'hitwicket', true);
        update public.mp_balls set comm = '🟢 FREE HIT ball — HIT WICKET: ' || public.mp_pname(x.id, r.batter) || ' did not bat in time' where id = (select max(id) from public.mp_balls where match_id = x.id); end if;
      perform public.mp_advance(x.id);
    elsif o.status = 'bowl' and o.bowl_digits is not null then       -- asked to type again but silent: his earlier digits stay
      update public.mp_overs set rebowl = false, status = 'bat' where match_id = x.id and inns = x.inns and over_no = r.over_no;
      insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (x.id, x.inns, r.over_no, 0, 'note', '⏱ ' || public.mp_pname(x.id, o.bowler) || ' kept his digits for the rest of the over');
      if o.bat_pending is not null then perform public.mp_bat_run(x.id, o.bat_pending); end if;     -- (no digits from the batter either: his time is up next minute)
    elsif o.status = 'name_bowler' and public.mp_next_bowler(x.id, x.inns, r.over_no) is not null then   -- captain silent for 45 s: next bowler in the line-up
      nb := public.mp_next_bowler(x.id, x.inns, r.over_no);
      update public.mp_overs set bowler = nb where match_id = x.id and inns = x.inns and over_no = r.over_no;
      insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (x.id, x.inns, r.over_no, 0, 'note', '⏱ No bowler named in 45 seconds — ' || public.mp_pname(x.id, nb) || ' bowls (next in the line-up)');
      if r.batter is null then update public.mp_overs set status = 'name_batter', called_at = now() where match_id = x.id and inns = x.inns and over_no = r.over_no;
      else perform public.mp_go(x.id); end if;
    elsif o.status in ('name_bowler', 'bowl') then           -- rule 6.1: bowler missing → runs awarded under the captain's name, then a Free Hit
      cap := coalesce(public.mp_capkey(r.bowl_team), o.bowler, 'captain');
      pen := case when r.over_no = 1 or r.over_no = f.overs then 6 * 6
                  else coalesce((select max(runs) from public.mp_overs where match_id = x.id and status = 'done' and not penalty), 6 * 6) end;
      update public.mp_overs set bowler = cap, penalty = true, ball_next = 7 where match_id = x.id and inns = x.inns and over_no = r.over_no;
      perform public.mp_ball(x.id, x.inns, r.over_no, 6, r.batter, cap, null, null, 0, pen, false, 'penalty', false);
      update public.mp_innings set free_hit = f.free_hit, balls = balls + 6 where match_id = x.id and inns = x.inns;
      perform public.mp_advance(x.id);
    elsif o.status = 'name_batter' then                   -- rule 3.1: captain silent → next name in the batting line-up
      nb := public.mp_next_batter(x.id, x.inns);          -- captain silent for 45 s: the next player after the batter who was out
      update public.mp_innings set batter = nb, batter_from = (select count(*) from public.mp_balls b where b.match_id = x.id and b.inns = x.inns and b.kind <> 'note' and b.ball > 0) where match_id = x.id and inns = x.inns;
      insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (x.id, x.inns, r.over_no, 0, 'note', '⏱ No batter named in 45 seconds — ' || coalesce(public.mp_pname(x.id, nb), '?') || ' bats (next in the line-up)');
      perform public.mp_go(x.id);
    elsif o.status = 'bat' then                           -- rule 3.2: batter missing → the balls left are dots and he is out (Hit Wicket) on the last ball
      for b in o.ball_next .. 5 loop
        perform public.mp_ball(x.id, x.inns, r.over_no, b, r.batter, o.bowler, substr(o.bowl_digits, b, 1)::int, null, 0, 0, false, 'dot', false);
        update public.mp_balls set comm = (r.over_no - 1) || '.' || b || ' dot ball — ' || public.mp_pname(x.id, r.batter) || ' did not bat in time' where id = (select max(id) from public.mp_balls where match_id = x.id);
      end loop;
      update public.mp_overs set ball_next = 7 where match_id = x.id and inns = x.inns and over_no = r.over_no;
      update public.mp_innings set free_hit = false where match_id = x.id and inns = x.inns;
      perform public.mp_ball(x.id, x.inns, r.over_no, 6, r.batter, o.bowler, substr(o.bowl_digits, 6, 1)::int, null, 0, 0, true, 'hitwicket', false);
      perform public.mp_advance(x.id);
    end if;
    n := n + 1;
  end loop;
  return n || ' step(s)';
end $$;
revoke all on function public.mp_tick() from public, anon, authenticated;

create or replace function public.mp_toss_default(m bigint) returns void language plpgsql security definer set search_path = public as $$
begin  -- toss winner silent: they bat first
  update public.mp_matches set toss_choice = 'bat', bat_first = toss_winner, status = 'xi', updated_at = now() where id = m and status = 'toss';
end $$;
revoke all on function public.mp_toss_default(bigint) from public, anon, authenticated;
select cron.unschedule('lcl-match-portal') where exists (select 1 from cron.job where jobname = 'lcl-match-portal');
select cron.schedule('lcl-match-portal', '* * * * *', 'select public.mp_tick()');

-- ───────── Hold: either captain (or an admin) stops the clock; an admin sorts it out ─────────
create or replace function public.mp_hold(m bigint, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; a uuid;
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status not in ('toss', 'xi', 'live', 'break') then raise exception 'This match can''t be put on hold now.'; end if;
  if not (public.is_admin() or public.mp_can_cap(m, x.team_a) or public.mp_can_cap(m, x.team_b)) then raise exception 'Only a captain or an admin can hold the match.'; end if;
  update public.mp_matches set status = 'hold', hold = jsonb_build_object('by', auth.uid(), 'name', public.arena_name(auth.uid()), 'reason', left(coalesce(p_reason, ''), 300), 'at', now(), 'prev', x.status), updated_at = now() where id = m;
  for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false)
      and (not x.test or id in (select (v ->> 'uid')::uuid from jsonb_each(x.test_ctl) e(k, v) where v ->> 'uid' is not null)) loop
    perform public.lcl_notify(a, 'website', '⏸️ Match on hold: ' || initcap(x.team_a) || ' v ' || initcap(x.team_b), coalesce(public.arena_name(auth.uid()), 'A captain') || ': ' || left(coalesce(p_reason, 'no reason given'), 200),
      '#/match-room/' || m, 'mp-hold:' || m || ':' || extract(epoch from now())::bigint, 'high', true, 'admin');
  end loop;
end $$;
grant execute on function public.mp_hold(bigint, text) to authenticated;

-- admin (umpire) tools
create or replace function public.mp_admin(m bigint, p_action text, p jsonb default '{}') returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; gap interval;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into x from public.mp_matches where id = m for update;
  select * into r from public.mp_innings where match_id = m and inns = x.inns;
  if p_action = 'resume' then
    if x.status <> 'hold' then raise exception 'The match is not on hold.'; end if;
    gap := now() - (x.hold ->> 'at')::timestamptz;
    update public.mp_overs set called_at = now() where match_id = m and inns = x.inns and over_no = r.over_no;   -- a fresh full call after a hold
    update public.mp_matches set status = x.hold ->> 'prev', hold = null, updated_at = now() where id = m;
  elsif p_action = 'rebowl' then          -- clear the current over (balls played in it are removed) and call the bowler again
    delete from public.mp_balls where match_id = m and inns = x.inns and over_no = r.over_no;
    update public.mp_innings i set runs = coalesce((select sum(runs + extras) from public.mp_balls b where b.match_id = m and b.inns = x.inns), 0),
      extras = coalesce((select sum(extras) from public.mp_balls b where b.match_id = m and b.inns = x.inns), 0),
      wkts = (select count(*) from public.mp_balls b where b.match_id = m and b.inns = x.inns and wicket),
      balls = (select count(*) from public.mp_balls b where b.match_id = m and b.inns = x.inns and kind <> 'penalty') + 6 * (select count(*) from public.mp_overs v where v.match_id = m and v.inns = x.inns and v.penalty and v.over_no <> r.over_no)
      where match_id = m and inns = x.inns;
    update public.mp_overs set bowler = case when coalesce((p ->> 'keep_bowler')::boolean, true) then bowler end, bowl_digits = null, ball_next = 1, runs = 0, wkts = 0, penalty = false,
      status = case when coalesce((p ->> 'keep_bowler')::boolean, true) and bowler is not null then 'bowl' else 'name_bowler' end, called_at = now() where match_id = m and inns = x.inns and over_no = r.over_no;
  elsif p_action = 'award' then           -- runs to the batting side (or minus, to correct)
    insert into public.mp_balls (match_id, inns, over_no, ball, extras, kind, comm) values (m, x.inns, r.over_no, 0, (p ->> 'runs')::int, 'award', '🧑‍⚖️ Admin: ' || (p ->> 'runs') || ' run(s) — ' || coalesce(p ->> 'note', ''));
    update public.mp_innings set runs = runs + (p ->> 'runs')::int, extras = extras + (p ->> 'runs')::int where match_id = m and inns = x.inns;
  elsif p_action = 'set_batter' then update public.mp_innings set batter = lower(p ->> 'key') where match_id = m and inns = x.inns;
  elsif p_action = 'end_innings' then update public.mp_innings set over_no = (public.mp_fmt(m)).overs + 1 where match_id = m and inns = x.inns; perform public.mp_check_end(m);
  elsif p_action = 'abandon' then update public.mp_matches set status = 'abandoned', result = jsonb_build_object('winner', null, 'text', coalesce(p ->> 'note', 'Match abandoned'), 'type', 'nr'), done_at = now() where id = m;
  elsif p_action = 'result' then update public.mp_matches set status = 'done', result = jsonb_build_object('winner', p ->> 'winner', 'text', p ->> 'text', 'type', coalesce(p ->> 'type', 'admin')), done_at = now() where id = m;
  else raise exception 'Unknown action.'; end if;
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) select m, x.inns, coalesce(r.over_no, 1), 0, 'note', '🧑‍⚖️ Admin: ' || p_action || coalesce(' — ' || nullif(p ->> 'note', ''), '') where p_action <> 'award';
  update public.mp_matches set updated_at = now() where id = m and p_action <> 'resume';
end $$;
grant execute on function public.mp_admin(bigint, text, jsonb) to authenticated;

-- admin creates a portal match (usually from an S09 fixture)
create or replace function public.mp_create(p jsonb) returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if coalesce((p ->> 'test')::boolean, true) then
    if coalesce(p ->> 'mode', '') not in ('solo', 'team', 'split', 'squad') then raise exception 'Pick how you want to test.'; end if;
    if p ->> 'mode' = 'solo' and coalesce(p ->> 'me', '') = '' then raise exception 'Pick the player you will be.'; end if;
  end if;
  insert into public.mp_matches (fixture_id, title, format, team_a, team_b, start_at, created_by, test, mode, test_ctl, squads)
  values (p ->> 'fixture_id', coalesce(p ->> 'title', 'LCL match'), coalesce(p ->> 'format', 'lcl8'), upper(p ->> 'team_a'), upper(p ->> 'team_b'), (p ->> 'start_at')::timestamptz, auth.uid(),
    coalesce((p ->> 'test')::boolean, true), p ->> 'mode',
    case p ->> 'mode' when 'solo' then jsonb_build_object(upper(p ->> 'team_a'), jsonb_build_object('uid', auth.uid(), 'who', lower(p ->> 'me')))
                      when 'team' then jsonb_build_object(upper(p ->> 'team_a'), jsonb_build_object('uid', auth.uid(), 'who', 'all'))
                      when 'split' then jsonb_build_object(upper(p ->> 'team_a'), jsonb_build_object('uid', auth.uid(), 'who', 'all'), upper(p ->> 'team_b'), jsonb_build_object('uid', null, 'who', 'all'))
                      when 'squad' then jsonb_build_object(upper(p ->> 'team_a'), jsonb_build_object('uid', auth.uid(), 'who', 'all', 'members', jsonb_build_array(auth.uid()::text), 'size', least(greatest(coalesce((p ->> 'size')::int, 2), 1), 6)),
                                                           upper(p ->> 'team_b'), jsonb_build_object('uid', null, 'who', 'all', 'members', '[]'::jsonb, 'size', least(greatest(coalesce((p ->> 'size')::int, 2), 1), 6)))
                      else '{}' end,
    coalesce(p -> 'squads', '{}')) returning id into v;
  if p ->> 'mode' in ('split', 'squad') then      -- invite the other admins
    perform public.lcl_notify(a.id, 'website', '🏏 Test match: ' || case when p ->> 'mode' = 'squad' then coalesce(p ->> 'size', '2') || ' v ' || coalesce(p ->> 'size', '2') || ' admins' else 'play ' || initcap(p ->> 'team_b') || '?' end,
      coalesce(public.arena_name(auth.uid()), 'An admin') || ' wants a test match — open it and ' || case when p ->> 'mode' = 'squad' then 'join a team.' else 'tap "Play as ' || initcap(p ->> 'team_b') || '".' end,
      '#/match-room/' || v, 'mp-join:' || v, 'normal', true, 'admin')
    from public.profiles a where a.role::text = 'admin' and a.id <> auth.uid() and not coalesce(a.blocked, false);
  end if;
  return v;
end $$;
grant execute on function public.mp_create(jsonb) to authenticated;

-- ───────── reading a match: never shows a bowler's digits before they are played ─────────
create or replace function public.mp_get(m bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; f public.mp_formats;
begin
  if not public.mp_open() then return null; end if;
  select * into x from public.mp_matches where id = m; if x.id is null then return null; end if;
  f := public.mp_fmt(m);
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  return jsonb_build_object('match', to_jsonb(x) - 'created_by', 'format', to_jsonb(f), 'role', public.mp_role(m),
    'xi', coalesce((select jsonb_agg(jsonb_build_object('team', team, 'slot', slot, 'key', player_key, 'name', player_name, 'linked', user_id is not null, 'active', active, 'came_by', came_by) order by team, slot, active desc) from public.mp_xi where match_id = m), '[]'),
    'changes', coalesce((select jsonb_agg(to_jsonb(c) - 'match_id' order by id) from public.mp_changes c where match_id = m), '[]'),
    'left', jsonb_build_object(x.team_a, jsonb_build_object('sub', f.subs - (select count(*) from public.mp_changes where match_id = m and team = x.team_a and kind = 'sub' and counted), 'impact', f.impacts - (select count(*) from public.mp_changes where match_id = m and team = x.team_a and kind = 'impact' and counted)),
                               x.team_b, jsonb_build_object('sub', f.subs - (select count(*) from public.mp_changes where match_id = m and team = x.team_b and kind = 'sub' and counted), 'impact', f.impacts - (select count(*) from public.mp_changes where match_id = m and team = x.team_b and kind = 'impact' and counted))),
    'innings', coalesce((select jsonb_agg(to_jsonb(i) order by inns) from public.mp_innings i where match_id = m), '[]'),
    'now', case when o.match_id is not null then jsonb_build_object('over', o.over_no, 'status', o.status, 'bowler', o.bowler, 'ball_next', o.ball_next, 'called_at', o.called_at,
       'deadline', o.called_at + public.mp_stage_lim(m, o.status), 'stage_secs', extract(epoch from public.mp_stage_lim(m, o.status))::int, 'bat_in', case when public.mp_chat_team(m) is not null and public.mp_chat_team(m) = r.bowl_team then null else o.bat_pending is not null end,
       'my_bat', case when o.bat_pending is not null and public.mp_uid(m, r.batter) = auth.uid() then o.bat_pending end, 'bowled', case when public.mp_chat_team(m) is not distinct from r.bat_team and r.bat_team is not null and public.mp_chat_team(m) is not null then null else o.bowl_digits is not null end, 'changes', o.changes, 'bat_changes', r.bat_changes, 'bat_blocked', r.bat_blocked, 'powerplay', o.over_no = any (f.pp_overs), 'batter', r.batter, 'free_hit', r.free_hit or o.fh_extra, 'fh_extra', o.fh_extra, 'rebowl', o.status = 'bowl' and o.bowl_digits is not null and not o.fh_extra, 'rebowl_why', case when o.ball_next > 1 then 'wicket' else 'batter' end,
       'last_bowler', (select bowler from public.mp_overs v where v.match_id = m and v.inns = x.inns and v.over_no = o.over_no - 1),
       'my_over', case when o.bowl_digits is not null and public.mp_uid(m, o.bowler) = auth.uid() then o.bowl_digits end) end,
    'bowler_overs', coalesce((select jsonb_object_agg(bowler, n) from (select bowler, count(*) n from public.mp_overs where match_id = m and inns = x.inns and bowler is not null and not penalty and status = 'done' group by bowler) z), '{}'),
    'out', coalesce((select jsonb_agg(distinct batter) from public.mp_balls where match_id = m and inns = x.inns and wicket), '[]'),
    'balls', coalesce((select jsonb_agg(jsonb_build_object('i', inns, 'o', over_no, 'b', ball, 'bat', batter, 'bowl', bowler, 'bw', bowl_d, 'bt', bat_d, 'r', runs, 'x', extras, 'w', wicket, 'k', kind, 'fh', free_hit, 'c', comm, 'at', at) order by id) from public.mp_balls where match_id = m), '[]'),
    'server_time', now());
end $$;
grant execute on function public.mp_get(bigint) to authenticated;
create or replace function public.mp_list() returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.mp_open() then null else (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'team_a', team_a, 'team_b', team_b, 'start_at', start_at,
    'status', status, 'result', result, 'test', test, 'mode', mode) order by start_at desc), '[]') from public.mp_matches where start_at > now() - interval '30 days' or status in ('scheduled', 'toss', 'xi', 'live', 'hold', 'break')) end $$;
revoke all on function public.mp_list() from public, anon;
grant execute on function public.mp_list() to authenticated;

-- ───────── chat: a team room (that team only) and the public match room ─────────
create table if not exists public.mp_chat (
  id bigint generated always as identity primary key, match_id bigint not null references public.mp_matches (id) on delete cascade,
  room text not null, user_id uuid not null references auth.users (id) on delete cascade, body text not null, at timestamptz not null default now());
create index if not exists mp_chat_room on public.mp_chat (match_id, room, id);
alter table public.mp_chat enable row level security;
create or replace function public.mp_chat_state(m bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches; o public.mp_overs; open boolean; why text;
begin
  if not public.mp_open() then return null; end if;
  select * into x from public.mp_matches where id = m;
  select v.* into o from public.mp_overs v join public.mp_innings i on i.match_id = v.match_id and i.inns = v.inns and i.over_no = v.over_no where v.match_id = m and v.inns = x.inns;
  open := now() >= x.start_at - interval '15 minutes' and (x.done_at is null or now() <= x.done_at + interval '15 minutes');
  why := case when now() < x.start_at - interval '15 minutes' then 'Opens 15 minutes before the toss'
              when x.done_at is not null and now() > x.done_at + interval '15 minutes' then 'Closed 15 minutes after the match' end;   -- open during overs too
  return jsonb_build_object('public', why is null and open, 'why', why);
end $$;
grant execute on function public.mp_chat_state(bigint) to authenticated;
create or replace function public.mp_chat_send(m bigint, p_room text, p_body text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; b text := public.arena_clean(p_body); my text := (select upper(team) from public.lcl_player_links where user_id = auth.uid() and status = 'approved'); st jsonb := public.mp_chat_state(m);
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m;
  if length(coalesce(b, '')) = 0 or length(b) > 300 then raise exception 'Write 1 to 300 characters.'; end if;
  if (select count(*) from public.mp_chat where user_id = auth.uid() and at > now() - interval '1 minute') >= 6 then raise exception 'Slow down a little.'; end if;
  if p_room = 'public' then
    if not (st ->> 'public')::boolean then raise exception '%', coalesce(st ->> 'why', 'The match room is closed.'); end if;
  elsif p_room in (upper(x.team_a), upper(x.team_b)) then
    if public.mp_chat_team(m) is distinct from upper(p_room) then raise exception 'This room is only for % players.', initcap(p_room); end if;
  else raise exception 'Unknown room.'; end if;
  insert into public.mp_chat (match_id, room, user_id, body) values (m, p_room, auth.uid(), b);
end $$;
grant execute on function public.mp_chat_send(bigint, text, text) to authenticated;
create or replace function public.mp_chat_get(m bigint, p_room text, p_after bigint default 0) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches; my text := (select upper(team) from public.lcl_player_links where user_id = auth.uid() and status = 'approved');
begin
  if not public.mp_open() then return null; end if;
  select * into x from public.mp_matches where id = m;
  if p_room <> 'public' and public.mp_chat_team(m) is distinct from upper(p_room) then raise exception 'This room is only for % players.', initcap(p_room); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', public.arena_name(user_id), 'mine', user_id = auth.uid(), 'body', body, 'at', at) order by id)
    from (select * from public.mp_chat where match_id = m and room = p_room and id > coalesce(p_after, 0) order by id desc limit 100) z), '[]');
end $$;
grant execute on function public.mp_chat_get(bigint, text, bigint) to authenticated;

select 'LCL Match Portal engine ready ✓' as status;
