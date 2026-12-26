-- LCL Match Portal (part 2): match flow, timeouts, hold and admin controls.

create or replace function public.mp_fmt(m bigint) returns public.mp_formats language sql stable security definer set search_path = public as $$
  select f.* from public.mp_formats f join public.mp_matches x on x.format = f.code where x.id = m $$;
create or replace function public.mp_limit(m bigint) returns interval language sql stable security definer set search_path = public as $$
  select make_interval(mins => (select sum(x) from unnest((public.mp_fmt(m)).call_mins) x)::int) $$;
revoke all on function public.mp_fmt(bigint) from public, anon, authenticated; revoke all on function public.mp_limit(bigint) from public, anon, authenticated;
-- time for one step: captains get 45 seconds to name a bowler / batter; bowler and batter share the 1 + 1 + 1 minute clock
create or replace function public.mp_stage_lim(m bigint, st text) returns interval language sql stable security definer set search_path = public as $$
  select case when st in ('name_bowler', 'name_batter') then interval '45 seconds' else public.mp_limit(m) end $$;
revoke all on function public.mp_stage_lim(bigint, text) from public, anon, authenticated;
-- before the final call (bowler/batter changes are allowed until then)
create or replace function public.mp_before_final(m bigint, o public.mp_overs) returns boolean language sql stable security definer set search_path = public as $$
  select o.status not in ('bowl', 'bat') or now() < o.called_at + make_interval(mins => ((public.mp_fmt(m)).call_mins[1] + (public.mp_fmt(m)).call_mins[2])) $$;
revoke all on function public.mp_before_final(bigint, public.mp_overs) from public, anon, authenticated;
-- can this player bowl this over? (overs left, and at most 5 different bowlers in an innings)
create or replace function public.mp_can_bowl(m bigint, i int, ov int, k text) returns text language sql stable security definer set search_path = public as $$
  select case when (select count(*) from public.mp_overs where match_id = m and inns = i and bowler = k and not penalty and over_no <> ov) >= (public.mp_fmt(m)).max_overs_bowler
      then 'That bowler has bowled his ' || (public.mp_fmt(m)).max_overs_bowler || ' overs.'
    when not exists (select 1 from public.mp_overs where match_id = m and inns = i and bowler = k and not penalty and over_no <> ov)
      and (select count(distinct bowler) from public.mp_overs where match_id = m and inns = i and not penalty and over_no <> ov and bowler is not null) >= (public.mp_fmt(m)).max_bowlers
      then 'Only ' || (public.mp_fmt(m)).max_bowlers || ' bowlers can bowl in an innings — pick one who has bowled already.' end $$;
revoke all on function public.mp_can_bowl(bigint, int, int, text) from public, anon, authenticated;
-- the captain didn't name a bowler in time: the next player in the line-up after the last over's bowler who may bowl (wrapping to the top)
create or replace function public.mp_next_bowler(m bigint, i int, ov int) returns text language plpgsql stable security definer set search_path = public as $$
declare r public.mp_innings; prev text; ps int; k text;
begin
  select * into r from public.mp_innings where match_id = m and inns = i;
  select bowler into prev from public.mp_overs where match_id = m and inns = i and over_no = ov - 1;
  select slot into ps from public.mp_xi where match_id = m and team = upper(r.bowl_team) and player_key = prev and active;
  select p.player_key into k from public.mp_xi p where p.match_id = m and p.team = upper(r.bowl_team) and p.active and p.player_key is distinct from prev
    and public.mp_can_bowl(m, i, ov, p.player_key) is null
    order by (p.slot <= coalesce(ps, 0)), p.slot limit 1;
  return k;
end $$;
revoke all on function public.mp_next_bowler(bigint, int, int) from public, anon, authenticated;
-- the captain didn't name a batter in time: the next player in the line-up after the batter who was just out (wrapping to the top)
create or replace function public.mp_next_batter(m bigint, i int) returns text language plpgsql stable security definer set search_path = public as $$
declare r public.mp_innings; last_out text; ps int; k text;
begin
  select * into r from public.mp_innings where match_id = m and inns = i;
  select batter into last_out from public.mp_balls where match_id = m and inns = i and wicket order by id desc limit 1;
  select slot into ps from public.mp_xi where match_id = m and team = upper(r.bat_team) and player_key = last_out;
  select p.player_key into k from public.mp_xi p where p.match_id = m and p.team = upper(r.bat_team) and p.active and p.player_key <> all (r.bat_blocked)
    and not exists (select 1 from public.mp_balls b where b.match_id = m and b.inns = i and b.batter = p.player_key and b.wicket)
    order by (p.slot <= coalesce(ps, 0)), p.slot limit 1;
  return k;
end $$;
revoke all on function public.mp_next_batter(bigint, int) from public, anon, authenticated;
-- both named: the bowler and the batter type at the same time, on one clock
create or replace function public.mp_go(m bigint, why text default null) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs;
begin
  select * into x from public.mp_matches where id = m; select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  update public.mp_overs set status = 'bowl', called_at = now() where match_id = m and inns = x.inns and over_no = r.over_no;
  perform public.mp_ping(m, o.bowler, coalesce(why, case when o.fh_extra then 'bowl the Free Hit ball' when o.rebowl then 'bowl the last ' || (7 - o.ball_next) || ' ball(s)' else 'bowl over ' || r.over_no end));
  if o.bat_pending is null then perform public.mp_ping(m, r.batter, case when o.fh_extra then 'bat the Free Hit ball' else 'bat' end); end if;
end $$;
revoke all on function public.mp_go(bigint, text) from public, anon, authenticated;

-- tell a player it's his turn (push), once per stage
create or replace function public.mp_ping(m bigint, k text, what text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := public.mp_uid(m, k); x public.mp_matches;
  -- (a test match only ever alerts the admin playing that player)
begin
  if u is null then return; end if; select * into x from public.mp_matches where id = m;
  perform public.lcl_notify(u, 'website', '🏏 Your turn: ' || what, initcap(x.team_a) || ' v ' || initcap(x.team_b) || ' — enter it within ' || extract(epoch from public.mp_limit(m))::int / 60 || ' minutes.',
    '#/match-room/' || m, 'mp:' || m || ':' || what || ':' || extract(epoch from now())::bigint / 30, 'high', true, 'match');
end $$;
revoke all on function public.mp_ping(bigint, text, text) from public, anon, authenticated;

-- start an innings / an over
create or replace function public.mp_new_over(m bigint, i int, ov int) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.mp_overs (match_id, inns, over_no, status, called_at) values (m, i, ov, 'name_bowler', now()) on conflict do nothing;
  update public.mp_innings set over_no = ov where match_id = m and inns = i;
end $$;
-- innings 3 and on are Super Overs: 1 over, 2 wickets, one bowler, Powerplay bowling rule (over 1 is a Powerplay over)
create or replace function public.mp_ov(m bigint, i int) returns int language sql stable security definer set search_path = public as $$ select case when i > 2 then 1 else (public.mp_fmt(m)).overs end $$;
create or replace function public.mp_wk(m bigint, i int) returns int language sql stable security definer set search_path = public as $$ select case when i > 2 then 2 else (public.mp_fmt(m)).wickets end $$;
revoke all on function public.mp_ov(bigint, int) from public, anon, authenticated; revoke all on function public.mp_wk(bigint, int) from public, anon, authenticated;

create or replace function public.mp_start_inns(m bigint, i int) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; bat text; prev text;
begin
  select * into x from public.mp_matches where id = m;
  select bat_team into prev from public.mp_innings where match_id = m and inns = i - 1;
  -- innings 1: the toss decides; a Super Over is opened by the team that batted second (in the match / the last Super Over)
  bat := case when i = 1 then x.bat_first when i % 2 = 1 then prev else case when prev = x.team_a then x.team_b else x.team_a end end;
  insert into public.mp_innings (match_id, inns, bat_team, bowl_team) values (m, i, bat, case when bat = x.team_a then x.team_b else x.team_a end) on conflict do nothing;
  update public.mp_matches set status = 'live', inns = i, updated_at = now() where id = m;
  perform public.mp_new_over(m, i, 1);
end $$;
revoke all on function public.mp_new_over(bigint, int, int) from public, anon, authenticated; revoke all on function public.mp_start_inns(bigint, int) from public, anon, authenticated;

-- end of an innings or the match
create or replace function public.mp_check_end(m bigint) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; f public.mp_formats := public.mp_fmt(m); r public.mp_innings; a public.mp_innings; res jsonb;
begin
  select * into x from public.mp_matches where id = m; select * into r from public.mp_innings where match_id = m and inns = x.inns;
  if not (r.wkts >= public.mp_wk(m, x.inns) or r.over_no > public.mp_ov(m, x.inns) or (x.inns % 2 = 0 and r.runs >= x.target)) then return; end if;
  update public.mp_innings set done = true where match_id = m and inns = x.inns;
  if x.inns % 2 = 1 then
    update public.mp_matches set status = 'break', target = r.runs + 1, updated_at = now() where id = m;
    return;
  end if;
  select * into a from public.mp_innings where match_id = m and inns = x.inns - 1;
  if r.runs = a.runs and r.runs < x.target and x.inns < 12 then    -- a tie: Super Over (and again, until there is a winner — up to 5 Super Overs)
    update public.mp_matches set status = 'break', target = null, updated_at = now() where id = m;
    insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, coalesce(r.over_no, 1), 0, 'note',
      case when x.inns = 2 then '🤝 TIED! ' else '🤝 The Super Over is tied too! ' end || 'SUPER OVER next: 1 over, 2 wickets, one bowler, Powerplay bowling rule. ' || initcap(r.bat_team) || ' bat first.');
    return;
  end if;
  res := case when r.runs >= x.target then jsonb_build_object('winner', r.bat_team, 'text', r.bat_team || case when x.inns > 2 then ' won the Super Over' else ' won by ' || (public.mp_wk(m, x.inns) - r.wkts) || ' wicket' || case when public.mp_wk(m, x.inns) - r.wkts = 1 then '' else 's' end end, 'type', case when x.inns > 2 then 'superover' else 'wickets' end)
              when r.runs = a.runs then jsonb_build_object('winner', null, 'text', 'Match tied (after ' || ((x.inns - 2) / 2) || ' Super Overs)', 'type', 'tie')
              else jsonb_build_object('winner', a.bat_team, 'text', a.bat_team || case when x.inns > 2 then ' won the Super Over' else ' won by ' || (a.runs - r.runs) || ' run' || case when a.runs - r.runs = 1 then '' else 's' end end, 'type', case when x.inns > 2 then 'superover' else 'runs' end) end;
  update public.mp_matches set status = 'done', result = res, done_at = now(), updated_at = now() where id = m;
end $$;
revoke all on function public.mp_check_end(bigint) from public, anon, authenticated;

-- one ball goes on the board
drop function if exists public.mp_ball(bigint, int, int, int, text, text, int, int, int, int, boolean, text, boolean);
create or replace function public.mp_ball(m bigint, i int, ov int, b int, p_batter text, p_bowler text, bw int, bt int, p_runs int, p_extras int, wkt boolean, p_kind text, fh boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.mp_balls (match_id, inns, over_no, ball, batter, bowler, bowl_d, bat_d, runs, extras, wicket, kind, free_hit, comm)
  values (m, i, ov, b, p_batter, p_bowler, bw, bt, p_runs, p_extras, wkt, p_kind, fh,
    case p_kind when 'penalty' then 'Over ' || ov || ': ' || public.mp_pname(m, p_bowler) || '''s side missed the bowling time — ' || p_extras || ' runs awarded + Free Hit (rule 6.1)'
              when 'freehit' then case when b > 6 then '🟢 FREE HIT ball — ' || public.mp_pname(m, p_batter) || ' and ' || public.mp_pname(m, p_bowler) || ' both went ' || bt || ': not out, no run'
                                  else public.mp_comm(public.mp_pname(m, p_bowler), public.mp_pname(m, p_batter), bw, bt, p_runs, wkt, fh, ov, b) end
              when 'nbextra' then '🚫 NO BALL over: +1 extra run to ' || initcap((select bat_team from public.mp_innings where match_id = m and inns = i))
              when 'fhrun' then '🟢 FREE HIT ball — ' || public.mp_pname(m, p_batter) || ' scores ' || p_runs || ' (' || public.mp_pname(m, p_batter) || ' ' || bt || ', ' || public.mp_pname(m, p_bowler) || ' ' || bw || ')'
              when 'noball' then (ov - 1) || '.' || b || ' NO BALL over 🚫 — ' || public.mp_pname(m, p_bowler) || case when public.mp_consec(m, i, ov) then ' bowled two overs in a row. ' else ' broke the over rule. ' end || public.mp_pname(m, p_batter) || ' scores ' || p_runs || ' safely (' || public.mp_pname(m, p_bowler) || ' had ' || bw || ')'
              when 'hitwicket' then (ov - 1) || '.' || b || ' HIT WICKET — ' || public.mp_pname(m, p_batter) || ' did not bat in time'
              else public.mp_comm(public.mp_pname(m, p_bowler), public.mp_pname(m, p_batter), bw, bt, p_runs, wkt, fh, ov, b) end);
  update public.mp_innings n set runs = n.runs + p_runs + p_extras, extras = n.extras + p_extras, wkts = n.wkts + case when wkt then 1 else 0 end,
    balls = n.balls + case when p_kind = 'penalty' or b > 6 or b < 1 then 0 else 1 end, batter = case when wkt then null else n.batter end,
    bat_changes = case when wkt then 0 else n.bat_changes end, bat_blocked = case when wkt then '{}' else n.bat_blocked end where n.match_id = m and n.inns = i;
  update public.mp_overs v set runs = v.runs + p_runs + p_extras, wkts = v.wkts + case when wkt then 1 else 0 end where v.match_id = m and v.inns = i and v.over_no = ov;
end $$;
revoke all on function public.mp_ball(bigint, int, int, int, text, text, int, int, int, int, boolean, text, boolean) from public, anon, authenticated;

-- after a ball or an over: move the match on
create or replace function public.mp_advance(m bigint) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; f public.mp_formats := public.mp_fmt(m);
begin
  select * into x from public.mp_matches where id = m; select * into r from public.mp_innings where match_id = m and inns = x.inns;
  select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  if r.wkts >= public.mp_wk(m, x.inns) or (x.inns % 2 = 0 and r.runs >= x.target) then
    update public.mp_overs set status = 'done' where match_id = m and inns = x.inns and over_no = r.over_no;
    perform public.mp_check_end(m); return;
  end if;
  if o.ball_next > 6 and o.noball and not o.fh_extra then
    update public.mp_overs set fh_extra = true, bowl_digits = null, bat_pending = null where match_id = m and inns = x.inns and over_no = r.over_no;
    perform public.mp_go(m); return;
  end if;
  if o.ball_next > 6 then
    update public.mp_overs set status = 'done' where match_id = m and inns = x.inns and over_no = r.over_no;
    if r.over_no + 1 > public.mp_ov(m, x.inns) then update public.mp_innings set over_no = r.over_no + 1 where match_id = m and inns = x.inns; perform public.mp_check_end(m);
    else perform public.mp_new_over(m, x.inns, r.over_no + 1); end if;
    return;
  end if;
  -- balls left in this over: the batter's turn (or name a new batter after a wicket)
  update public.mp_overs set status = case when r.batter is null then 'name_batter' else 'bat' end, rebowl = r.batter is null, bat_pending = null, called_at = now() where match_id = m and inns = x.inns and over_no = r.over_no;
  if r.batter is not null then perform public.mp_ping(m, r.batter, 'bat ' || (7 - o.ball_next) || ' ball' || case when o.ball_next = 6 then '' else 's' end); end if;
end $$;
revoke all on function public.mp_advance(bigint) from public, anon, authenticated;

-- ───────── what members can do ─────────
create or replace function public.mp_role(m bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches;
begin
  select * into x from public.mp_matches where id = m;
  return jsonb_build_object('admin', public.is_admin(), 'captain_of', case when public.mp_capuid(m, x.team_a) = auth.uid() then x.team_a when public.mp_capuid(m, x.team_b) = auth.uid() then x.team_b end,
    'controls', coalesce((select jsonb_agg(player_key) from public.mp_xi where match_id = m and user_id = auth.uid() and active), '[]'),
    'test_team', (select k from jsonb_each(x.test_ctl) e(k, v) where (v ->> 'uid')::uuid = auth.uid() limit 1),
    'team', (select upper(team) from public.lcl_player_links where user_id = auth.uid() and status = 'approved'),
    'player', (select player_key from public.mp_xi where match_id = m and user_id = auth.uid() and active limit 1));
end $$;
revoke all on function public.mp_role(bigint) from public, anon, authenticated;

-- toss winner's captain chooses
create or replace function public.mp_toss_choose(m bigint, p_choice text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches;
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status <> 'toss' or x.toss_winner is null then raise exception 'The toss is not waiting for a choice.'; end if;
  if not public.mp_can_cap(m, x.toss_winner) then raise exception 'Only the toss winner''s captain chooses.'; end if;
  if p_choice not in ('bat', 'bowl') then raise exception 'Choose bat or bowl.'; end if;
  update public.mp_matches set toss_choice = p_choice, bat_first = case when p_choice = 'bat' then toss_winner else case when toss_winner = team_a then team_b else team_a end end,
    status = 'xi', updated_at = now() where id = m;
end $$;
grant execute on function public.mp_toss_choose(bigint, text) to authenticated;

-- captain's Playing 7 (in batting order)
create or replace function public.mp_set_xi(m bigint, p_team text, p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; f public.mp_formats := public.mp_fmt(m); e jsonb; n int := 0;
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status not in ('xi', 'toss', 'scheduled') then raise exception 'The Playing XI is locked.'; end if;
  if upper(p_team) not in (upper(x.team_a), upper(x.team_b)) then raise exception 'Not a team in this match.'; end if;
  if not public.mp_can_cap(m, p_team) then raise exception 'Only the captain submits the Playing XI.'; end if;
  if jsonb_array_length(p) <> f.players then raise exception 'Pick exactly % players (Playing VI).', f.players; end if;
  if exists (select 1 from public.mp_balls where match_id = m and ball > 0) then raise exception 'The match has started — use a Substitute or the Impact Player instead.'; end if;
  if (select count(distinct lower(v ->> 'key')) from jsonb_array_elements(p) v) <> f.players then raise exception 'A player is listed twice.'; end if;
  delete from public.mp_xi where match_id = m and upper(team) = upper(p_team);
  for e in select * from jsonb_array_elements(p) loop
    n := n + 1;
    insert into public.mp_xi (match_id, team, slot, player_key, player_name, user_id) values (m, upper(p_team), n, lower(e ->> 'key'), e ->> 'name',
      (select user_id from public.lcl_player_links where player_key = lower(e ->> 'key') and status = 'approved' limit 1));
  end loop;
  if x.status = 'xi' and (select count(distinct team) from public.mp_xi where match_id = m) = 2 then perform public.mp_start_inns(m, 1); end if;
end $$;
grant execute on function public.mp_set_xi(bigint, text, jsonb) to authenticated;

-- captain names the bowler for the over / the batter
create or replace function public.mp_name(m bigint, p_role text, p_key text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; f public.mp_formats := public.mp_fmt(m); k text := lower(p_key);
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status <> 'live' then raise exception 'The match is not in play.'; end if;
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  if p_role = 'bowler' then
    if not public.mp_can_cap(m, r.bowl_team) then raise exception 'Only the bowling captain names the bowler.'; end if;
    if o.status <> 'name_bowler' then raise exception 'Not the time to name a bowler.'; end if;
    if not exists (select 1 from public.mp_xi where match_id = m and team = upper(r.bowl_team) and player_key = k and active) then raise exception 'Pick a bowler from your Playing VI.'; end if;
    if public.mp_can_bowl(m, x.inns, r.over_no, k) is not null then raise exception '%', public.mp_can_bowl(m, x.inns, r.over_no, k); end if;
    update public.mp_overs set bowler = k where match_id = m and inns = x.inns and over_no = r.over_no;
    if r.batter is null then update public.mp_overs set status = 'name_batter', called_at = now() where match_id = m and inns = x.inns and over_no = r.over_no;
    else perform public.mp_go(m); end if;
  elsif p_role = 'batter' then
    if not public.mp_can_cap(m, r.bat_team) then raise exception 'Only the batting captain names the batter.'; end if;
    if r.batter is not null then raise exception 'There is already a batter in.'; end if;
    if not exists (select 1 from public.mp_xi where match_id = m and team = upper(r.bat_team) and player_key = k and active) then raise exception 'Pick a batter from your Playing VI.'; end if;
    if k = any (r.bat_blocked) then raise exception 'That batter was changed for this wicket — he can bat again after the next wicket.'; end if;
    if exists (select 1 from public.mp_balls where match_id = m and inns = x.inns and batter = k and wicket) then raise exception 'That batter is already out.'; end if;
    update public.mp_innings set batter = k, batter_from = (select count(*) from public.mp_balls b where b.match_id = m and b.inns = x.inns and b.kind <> 'note' and b.ball > 0) where match_id = m and inns = x.inns;
    if o.status = 'name_batter' then perform public.mp_go(m); end if;
  else raise exception 'Name a batter or a bowler.'; end if;
end $$;
grant execute on function public.mp_name(bigint, text, text) to authenticated;

-- the bowler enters his over (only he can, from his own account); stays secret
create or replace function public.mp_bowl(m bigint, p_digits text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; e text; d text := regexp_replace(coalesce(p_digits, ''), '\s', '', 'g');
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status <> 'live' then raise exception 'The match is not in play.'; end if;
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  if not public.mp_uid_ok(m, o.bowler) then raise exception 'Only % can bowl this over.', public.mp_pname(m, o.bowler); end if;
  if o.fh_extra then
    if d !~ '^[0-9]$' or d::int <> all ((public.mp_fmt(m)).bowl_digits) then raise exception 'Bowl one digit: %.', array_to_string((public.mp_fmt(m)).bowl_digits, ', '); end if;
    if o.status = 'bat' and o.ball_next = 7 and o.bowl_digits is not null then update public.mp_overs set bowl_digits = d where match_id = m and inns = x.inns and over_no = r.over_no; return; end if;
    if o.status <> 'bowl' then raise exception 'It is not time to bowl.'; end if;
    update public.mp_overs set bowl_digits = d, status = 'bat' where match_id = m and inns = x.inns and over_no = r.over_no;
    if o.bat_pending is not null then perform public.mp_bat_run(m, o.bat_pending); end if; return;
  end if;
  if d !~ '^[0-9]{1,6}$' or exists (select 1 from regexp_split_to_table(d, '') z where z::int <> all ((public.mp_fmt(m)).bowl_digits)) then
    raise exception 'Use only the digits %.', array_to_string((public.mp_fmt(m)).bowl_digits, ', '); end if;
  if o.bowl_digits is not null and o.status in ('bowl', 'name_batter', 'bat') then
    -- typing again (after a wicket / a batter change) or changing the balls not played yet; played balls stay as they were
    if length(d) <> 7 - o.ball_next then raise exception 'Enter % digit(s) for the balls left.', 7 - o.ball_next; end if;
    e := public.mp_check_bowl(public.mp_fmt(m), d, r.over_no);          -- the new balls are checked on their own (Ball 5 / 4 / 3 rule)
    d := left(o.bowl_digits, o.ball_next - 1) || d;
    update public.mp_overs set bowl_digits = d, noball = e is not null or public.mp_consec(m, x.inns, r.over_no), rebowl = false,
      status = case when o.status = 'bowl' then 'bat' else o.status end where match_id = m and inns = x.inns and over_no = r.over_no;
    if o.status = 'bowl' and o.bat_pending is not null then perform public.mp_bat_run(m, o.bat_pending); end if;
    return;
  end if;
  if length(d) <> 6 then raise exception 'Enter 6 digits for your over.'; end if;
  e := public.mp_check_bowl(public.mp_fmt(m), d, r.over_no);      -- breaking the over's rule is allowed, but it is a no-ball over
  if o.status <> 'bowl' then raise exception 'It is not time to bowl (or the first ball of your over has been played).'; end if;
  update public.mp_overs set bowl_digits = d, noball = e is not null or public.mp_consec(m, x.inns, r.over_no), status = 'bat' where match_id = m and inns = x.inns and over_no = r.over_no;
  if o.bat_pending is not null then perform public.mp_bat_run(m, o.bat_pending); end if;
end $$;
grant execute on function public.mp_bowl(bigint, text) to authenticated;

-- the batter enters his digits for the balls left in the over (only he can)
-- (the bowler and the batter type at the same time: the batter's digits wait, secret, until the bowler's are in)
create or replace function public.mp_bat(m bigint, p_digits text) returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; e text; d text := regexp_replace(coalesce(p_digits, ''), '\s', '', 'g'); n int;
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status <> 'live' then raise exception 'The match is not in play.'; end if;
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  if r.batter is null or o.status not in ('bowl', 'bat') then raise exception 'It is not time to bat.'; end if;
  if not public.mp_uid_ok(m, r.batter) then raise exception 'Only % can bat now.', public.mp_pname(m, r.batter); end if;
  n := case when o.fh_extra then 1 else 7 - o.ball_next end;
  e := public.mp_check_bat(public.mp_fmt(m), d, n); if e is not null then raise exception '%', e; end if;
  if o.status = 'bowl' then            -- the bowler is still typing: keep the digits (they can be changed until then)
    update public.mp_overs set bat_pending = d where match_id = m and inns = x.inns and over_no = r.over_no;
    return jsonb_build_object('waiting', true);
  end if;
  return public.mp_bat_run(m, d);
end $$;
grant execute on function public.mp_bat(bigint, text) to authenticated;

-- play the balls (both sets of digits are in)
create or replace function public.mp_bat_run(m bigint, d text) returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; n int; i int; bw int; bt int; fh boolean; out boolean := false; got int := 0;
begin
  select * into x from public.mp_matches where id = m for update;
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  if o.status <> 'bat' then raise exception 'It is not time to bat.'; end if;
  update public.mp_overs set bat_pending = null where match_id = m and inns = x.inns and over_no = r.over_no;
  n := case when o.fh_extra then 1 else 7 - o.ball_next end;
  if length(d) <> n then return jsonb_build_object('runs', 0, 'out', false); end if;
  if o.fh_extra then                       -- the extra Free Hit ball: can't be out
    bw := o.bowl_digits::int; bt := d::int;
    update public.mp_overs set ball_next = 8 where match_id = m and inns = x.inns and over_no = r.over_no;
    update public.mp_innings set free_hit = false where match_id = m and inns = x.inns;
    if bw = bt then perform public.mp_ball(m, x.inns, r.over_no, 7, r.batter, o.bowler, bw, bt, 0, 0, false, 'freehit', true);
    else perform public.mp_ball(m, x.inns, r.over_no, 7, r.batter, o.bowler, bw, bt, bt, 0, false, 'fhrun', true); got := bt; end if;
    perform public.mp_advance(m);
    return jsonb_build_object('runs', got, 'out', false);
  end if;
  if o.noball and not exists (select 1 from public.mp_balls where match_id = m and inns = x.inns and over_no = r.over_no and kind = 'nbextra') then
    perform public.mp_ball(m, x.inns, r.over_no, 0, r.batter, o.bowler, null, null, 0, 1, false, 'nbextra', false);   -- rule 4.4: No Ball + 1 run
    if x.inns % 2 = 0 and (select runs from public.mp_innings where match_id = m and inns = x.inns) >= x.target then perform public.mp_advance(m); return jsonb_build_object('runs', 0, 'out', false); end if;
  end if;
  for i in 0 .. n - 1 loop
    bw := substr(o.bowl_digits, o.ball_next + i, 1)::int; bt := substr(d, i + 1, 1)::int;
    select free_hit into fh from public.mp_innings where match_id = m and inns = x.inns;
    update public.mp_innings set free_hit = false where match_id = m and inns = x.inns;
    update public.mp_overs set ball_next = ball_next + 1 where match_id = m and inns = x.inns and over_no = r.over_no;
    if o.noball then
      perform public.mp_ball(m, x.inns, r.over_no, o.ball_next + i, r.batter, o.bowler, bw, bt, bt, 0, false, 'noball', fh); got := got + bt;
    elsif bw = bt and not fh then
      perform public.mp_ball(m, x.inns, r.over_no, o.ball_next + i, r.batter, o.bowler, bw, bt, 0, 0, true, 'wicket', false); out := true; exit;
    elsif bw = bt then perform public.mp_ball(m, x.inns, r.over_no, o.ball_next + i, r.batter, o.bowler, bw, bt, 0, 0, false, 'freehit', true);
    else perform public.mp_ball(m, x.inns, r.over_no, o.ball_next + i, r.batter, o.bowler, bw, bt, bt, 0, false, 'run', fh); got := got + bt; end if;
    if x.inns % 2 = 0 and (select runs from public.mp_innings where match_id = m and inns = x.inns) >= x.target then exit; end if;
  end loop;
  perform public.mp_advance(m);
  return jsonb_build_object('runs', got, 'out', out);
end $$;
revoke all on function public.mp_bat_run(bigint, text) from public, anon, authenticated;

-- ───────── mention change (rule 2.13 / 3.6 / 3.7): the named player isn't online — captain names another, before the final call ─────────
create or replace function public.mp_rename(m bigint, p_role text, p_key text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; f public.mp_formats := public.mp_fmt(m); k text := lower(p_key); faced int;
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status <> 'live' then raise exception 'The match is not in play.'; end if;
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  if p_role = 'bowler' then
    if not public.mp_can_cap(m, r.bowl_team) then raise exception 'Only the bowling captain can change the bowler.'; end if;
    if o.status not in ('bowl', 'name_batter', 'bat') or o.ball_next > 1 or o.fh_extra then raise exception 'The bowler can only be changed before the first ball of the over.'; end if;
    if not public.mp_before_final(m, o) then raise exception 'Changes are only allowed before the final call.'; end if;
    if o.changes >= f.mention_changes then raise exception 'Only % bowler changes are allowed in one over.', f.mention_changes; end if;
    if k = o.bowler or k = any (o.blocked) then raise exception 'Pick a different bowler.'; end if;
    if not exists (select 1 from public.mp_xi where match_id = m and team = upper(r.bowl_team) and player_key = k and active) then raise exception 'Pick a bowler from your Playing VI.'; end if;
    if public.mp_can_bowl(m, x.inns, r.over_no, k) is not null then raise exception '%', public.mp_can_bowl(m, x.inns, r.over_no, k); end if;
    update public.mp_overs set blocked = blocked || o.bowler, bowler = k, changes = changes + 1, bowl_digits = null, noball = false, rebowl = false where match_id = m and inns = x.inns and over_no = r.over_no;
    if o.status = 'name_batter' then null; else perform public.mp_go(m, 'bowl over ' || r.over_no || ' (bowler change)'); end if;
  elsif p_role = 'batter' then
    if not public.mp_can_cap(m, r.bat_team) then raise exception 'Only the batting captain can change the batter.'; end if;
    if r.batter is null then raise exception 'Name a batter first.'; end if;
    faced := (select count(*) from public.mp_balls b where b.match_id = m and b.inns = x.inns and b.ball > 0 and b.kind <> 'note') - r.batter_from;
    if faced > 0 then raise exception 'The batter has already faced a ball — he can''t be changed now.'; end if;
    if not public.mp_before_final(m, o) then raise exception 'Changes are only allowed before the final call.'; end if;
    if r.bat_changes >= f.mention_changes then raise exception 'Only % batter changes are allowed between wickets.', f.mention_changes; end if;
    if k = r.batter or k = any (r.bat_blocked) then raise exception 'Pick a different batter.'; end if;
    if not exists (select 1 from public.mp_xi where match_id = m and team = upper(r.bat_team) and player_key = k and active) then raise exception 'Pick a batter from your Playing VI.'; end if;
    if exists (select 1 from public.mp_balls where match_id = m and inns = x.inns and batter = k and wicket) then raise exception 'That batter is already out.'; end if;
    update public.mp_innings set bat_blocked = bat_blocked || r.batter, batter = k, bat_changes = bat_changes + 1 where match_id = m and inns = x.inns;
    update public.mp_overs set bat_pending = null, rebowl = rebowl or o.status = 'bat' where match_id = m and inns = x.inns and over_no = r.over_no;
    if o.status in ('bowl', 'bat') then        -- a fresh clock for both (the bowler can keep or change his digits for the new batter)
      perform public.mp_go(m, case when o.status = 'bat' then 'new batter — keep or change your digits' end); end if;
  else raise exception 'Change a batter or a bowler.'; end if;
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, r.over_no, 0, 'note', '🔁 ' || initcap(p_role) || ' change: ' || public.mp_pname(m, k) || ' comes in');
end $$;
grant execute on function public.mp_rename(bigint, text, text) to authenticated;

-- ───────── Substitute (2) and Impact Player (1) ─────────
-- Substitute: a Playing VI player who has not batted or bowled is replaced by a bench player.
-- Impact Player: any Playing VI player (even one who has played) is replaced by a bench player.
-- They count only once the first ball is bowled; a player who goes out can't come back.
create or replace function public.mp_change(m bigint, p_team text, p_kind text, p_out text, p_in text, p_in_name text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; f public.mp_formats := public.mp_fmt(m); r public.mp_innings; o public.mp_overs; tm text := upper(p_team); ko text := lower(p_out); ki text := lower(p_in);
  started boolean; used int; sl int;
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status not in ('xi', 'live', 'break', 'hold') then raise exception 'Changes are not possible now.'; end if;
  if not public.mp_can_cap(m, tm) then raise exception 'Only the captain can make a change.'; end if;
  if p_kind not in ('sub', 'impact') then raise exception 'Choose Substitute or Impact Player.'; end if;
  select slot into sl from public.mp_xi where match_id = m and team = tm and player_key = ko and active;
  if sl is null then raise exception 'The player going out must be in the Playing VI.'; end if;
  if exists (select 1 from public.mp_xi where match_id = m and team = tm and player_key = ki) then raise exception 'That player is already in (or was already taken out) — he can''t come in.'; end if;
  started := exists (select 1 from public.mp_balls where match_id = m and ball > 0);
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
  if started then
    select count(*) into used from public.mp_changes where match_id = m and team = tm and kind = p_kind and counted;
    if used >= (case when p_kind = 'sub' then f.subs else f.impacts end) then raise exception 'No % left for %.', case when p_kind = 'sub' then 'substitutes' else 'Impact Player' end, initcap(tm); end if;
    if p_kind = 'sub' and exists (select 1 from public.mp_balls where match_id = m and ball > 0 and (batter = ko or bowler = ko)) then raise exception 'A substitute only replaces a player who has not batted or bowled — use the Impact Player.'; end if;
  end if;
  -- replacing the batter at the crease or this over's bowler: only before he has played a ball, and before the final call — the new man takes his place
  if x.status = 'live' and ko = r.batter then
    if (select count(*) from public.mp_balls b where b.match_id = m and b.inns = x.inns and b.ball > 0 and b.kind <> 'note') - r.batter_from > 0 then raise exception 'The batter has already faced a ball — he can''t be replaced now.'; end if;
    if not public.mp_before_final(m, o) then raise exception 'Changes are only allowed before the final call.'; end if;
  end if;
  if x.status = 'live' and ko = o.bowler and o.status in ('bowl', 'bat', 'name_batter') then
    if o.ball_next > 1 or o.fh_extra then raise exception 'The bowler can only be replaced before the first ball of his over.'; end if;
    if not public.mp_before_final(m, o) then raise exception 'Changes are only allowed before the final call.'; end if;
    if (select count(distinct bowler) from public.mp_overs where match_id = m and inns = x.inns and not penalty and over_no <> r.over_no and bowler is not null) >= f.max_bowlers then
      raise exception 'Only % bowlers can bowl in an innings — the new player can''t bowl this over.', f.max_bowlers; end if;
  end if;
  update public.mp_xi set active = false where match_id = m and team = tm and player_key = ko;
  insert into public.mp_xi (match_id, team, slot, player_key, player_name, user_id, came_by) values (m, tm, sl, ki, coalesce(p_in_name, initcap(ki)),
    (select user_id from public.lcl_player_links where player_key = ki and status = 'approved' limit 1), p_kind);
  insert into public.mp_changes (match_id, team, kind, out_key, in_key, counted) values (m, tm, p_kind, ko, ki, started);
  if x.status = 'live' and ko = r.batter then
    update public.mp_innings set batter = ki where match_id = m and inns = x.inns;
    update public.mp_overs set bat_pending = null, rebowl = rebowl or o.status = 'bat' where match_id = m and inns = x.inns and over_no = r.over_no;
    if o.status in ('bowl', 'bat') then perform public.mp_go(m, case when o.status = 'bat' then 'new batter — keep or change your digits' end); end if;
  elsif x.status = 'live' and ko = o.bowler and o.status in ('bowl', 'bat', 'name_batter') then
    update public.mp_overs set bowler = ki, bowl_digits = null, noball = false, rebowl = false where match_id = m and inns = x.inns and over_no = r.over_no;
    if o.status <> 'name_batter' then perform public.mp_go(m, 'bowl over ' || r.over_no || ' (came in as ' || case when p_kind = 'sub' then 'substitute' else 'Impact Player' end || ')'); end if;
  end if;
  if started then
    insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, coalesce(r.over_no, 1), 0, 'note',
      case when p_kind = 'sub' then '🔄 Substitute' else '⚡ Impact Player' end || ' for ' || initcap(tm) || ': ' || coalesce(p_in_name, initcap(ki)) || ' in, ' || public.mp_pname(m, ko) || ' out');
  end if;
end $$;
grant execute on function public.mp_change(bigint, text, text, text, text, text) to authenticated;
