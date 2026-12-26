-- LCL Match Portal (part 8): instant phone alerts, live-score alerts for followers, admin teams (2 v 2, 3 v 3) and reports to the umpire.

-- ───────── send waiting phone alerts now (the general queue only runs every 5 minutes) ─────────
create table if not exists public.mp_push_clock (id int primary key default 1, at timestamptz);
insert into public.mp_push_clock (id) values (1) on conflict do nothing;
alter table public.mp_push_clock enable row level security;
create or replace function public.mp_push_now() returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.mp_push_clock set at = now() where id = 1 and (at is null or at < now() - interval '3 seconds');
  if not found then return; end if;
  perform net.http_post(url := 'https://irowyqudtcthbgjciguy.supabase.co/functions/v1/lcl-push', body := '{}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 60000);
exception when others then null;            -- never let an alert problem stop the match
end $$;
revoke all on function public.mp_push_now() from public, anon, authenticated;

create or replace function public.mp_ping(m bigint, k text, what text) returns void language plpgsql security definer set search_path = public as $$
declare u uuid := public.mp_uid(m, k); x public.mp_matches;
begin
  if u is null then return; end if; select * into x from public.mp_matches where id = m;
  perform public.lcl_notify(u, 'website', '🏏 Your turn: ' || what, initcap(x.team_a) || ' v ' || initcap(x.team_b) || ' — tap to open the match room (' || extract(epoch from public.mp_limit(m))::int / 60 || ' min).',
    '#/match-room/' || m, 'mp:' || m || ':' || what || ':' || extract(epoch from now())::bigint / 30, 'high', true, 'match');
  perform public.mp_push_now();
end $$;
revoke all on function public.mp_ping(bigint, text, text) from public, anon, authenticated;

-- ───────── follow a match: live score on the phone, one alert that updates itself ─────────
create table if not exists public.mp_follow (match_id bigint not null references public.mp_matches(id) on delete cascade, user_id uuid not null, at timestamptz not null default now(), primary key (match_id, user_id));
alter table public.mp_follow enable row level security;
create or replace function public.mp_follow_set(m bigint, p_on boolean) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.mp_open() or auth.uid() is null then raise exception 'Not available.'; end if;
  if p_on then insert into public.mp_follow (match_id, user_id) values (m, auth.uid()) on conflict do nothing;
  else delete from public.mp_follow where match_id = m and user_id = auth.uid(); end if;
  return p_on;
end $$;
revoke all on function public.mp_follow_set(bigint, boolean) from public, anon; grant execute on function public.mp_follow_set(bigint, boolean) to authenticated;

create or replace function public.mp_score_line(m bigint) returns text language sql stable security definer set search_path = public as $$
  select string_agg(initcap(i.bat_team) || ' ' || i.runs || '/' || i.wkts || ' (' || (i.balls / 6) || '.' || (i.balls % 6) || ')', '  ·  ' order by i.inns)
  from public.mp_innings i where i.match_id = m $$;
create or replace function public.mp_live_push(m bigint, ev text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; u uuid; k bigint; link text := '#/match-room/' || m; sc text;
begin
  select * into x from public.mp_matches where id = m;
  sc := coalesce(public.mp_score_line(m), initcap(x.team_a) || ' v ' || initcap(x.team_b));
  for u in select user_id from public.mp_follow where match_id = m loop
    k := public.lcl_notify(u, 'mplive', '🔴 LIVE · ' || initcap(x.team_a) || ' v ' || initcap(x.team_b), sc || E'\n' || ev, link,
      'mplive:' || m || ':' || (select count(*) from public.mp_balls where match_id = m) || ':' || md5(ev), 'normal', true, 'match');
    if k is not null then delete from public.notifications where user_id = u and category = 'mplive' and url = link and id <> k; end if;   -- one live alert per match
  end loop;
  perform public.mp_push_now();
end $$;
revoke all on function public.mp_live_push(bigint, text) from public, anon, authenticated;
-- when to update it: a wicket, the end of an over, the innings break and the result
create or replace function public.mp_live_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare ev text;
begin
  if tg_table_name = 'mp_innings' then
    if new.wkts > old.wkts then ev := '☝️ WICKET! ' || new.wkts || ' down';
    elsif new.balls <> old.balls and new.balls % 6 = 0 then ev := 'End of over ' || new.balls / 6 || ' — ' || new.runs || '/' || new.wkts; end if;
    if ev is not null then perform public.mp_live_push(new.match_id, ev); end if;
  elsif new.status is distinct from old.status and new.status in ('live', 'break', 'done', 'abandoned') then
    perform public.mp_live_push(new.id, case new.status when 'live' then '▶️ Play has started' when 'break' then case when new.target is null then '🤝 TIED — Super Over next!' else '☕ Innings break — target ' || new.target end
      when 'done' then '🏆 ' || coalesce(new.result ->> 'text', 'Match over') else 'Match abandoned' end);
  end if;
  return null;
end $$;
revoke all on function public.mp_live_trg() from public, anon, authenticated;
drop trigger if exists mp_live_inns on public.mp_innings;
create trigger mp_live_inns after update on public.mp_innings for each row execute function public.mp_live_trg();
drop trigger if exists mp_live_match on public.mp_matches;
create trigger mp_live_match after update of status on public.mp_matches for each row execute function public.mp_live_trg();

-- ───────── report a problem to the umpire (the admins decide) ─────────
create table if not exists public.mp_reports (id bigint generated always as identity primary key, match_id bigint not null references public.mp_matches(id) on delete cascade,
  user_id uuid not null, body text not null, at timestamptz not null default now(), status text not null default 'open' check (status in ('open', 'decided')),
  decision text, decided_by uuid, decided_at timestamptz);
alter table public.mp_reports enable row level security;
create or replace function public.mp_report(m bigint, p_body text) returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; x public.mp_matches; a uuid; who text := coalesce(public.arena_name(auth.uid()), 'A player');
begin
  if not public.mp_open() or auth.uid() is null then raise exception 'Not available.'; end if;
  if length(trim(coalesce(p_body, ''))) < 3 then raise exception 'Write what happened.'; end if;
  if (select count(*) from public.mp_reports where match_id = m and user_id = auth.uid() and at > now() - interval '10 minutes') >= 5 then raise exception 'Please wait — the umpire is looking at your reports.'; end if;
  select * into x from public.mp_matches where id = m;
  insert into public.mp_reports (match_id, user_id, body) values (m, auth.uid(), left(trim(p_body), 500)) returning id into v;
  for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false)
      and (not x.test or id in (select (v2 ->> 'uid')::uuid from jsonb_each(x.test_ctl) e(k2, v2) where v2 ->> 'uid' is not null) or id = x.created_by) loop
    perform public.lcl_notify(a, 'admin', '🧑‍⚖️ Umpire needed: ' || initcap(x.team_a) || ' v ' || initcap(x.team_b), who || ': ' || left(trim(p_body), 200), '#/match-room/' || m, 'mprep:' || v, 'high', true, 'admin');
  end loop;
  perform public.mp_push_now();
  return v;
end $$;
revoke all on function public.mp_report(bigint, text) from public, anon; grant execute on function public.mp_report(bigint, text) to authenticated;
create or replace function public.mp_reports_get(m bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', coalesce(public.arena_name(r.user_id), 'A player'), 'mine', r.user_id = auth.uid(), 'body', r.body, 'at', r.at,
    'status', r.status, 'decision', r.decision, 'decided_at', r.decided_at) order by r.id desc), '[]')
  from public.mp_reports r where r.match_id = m and (public.is_admin() or r.user_id = auth.uid()) $$;
revoke all on function public.mp_reports_get(bigint) from public, anon; grant execute on function public.mp_reports_get(bigint) to authenticated;
create or replace function public.mp_decide(p_id bigint, p_decision text) returns void language plpgsql security definer set search_path = public as $$
declare r public.mp_reports; x public.mp_matches;
begin
  if not public.is_admin() then raise exception 'Only an admin umpire can decide.'; end if;
  if length(trim(coalesce(p_decision, ''))) < 3 then raise exception 'Write the decision.'; end if;
  update public.mp_reports set status = 'decided', decision = left(trim(p_decision), 500), decided_by = auth.uid(), decided_at = now() where id = p_id returning * into r;
  if r.id is null then raise exception 'Report not found.'; end if;
  select * into x from public.mp_matches where id = r.match_id;
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (r.match_id, x.inns, 1, 0, 'note', '🧑‍⚖️ Umpire decision: ' || left(trim(p_decision), 300));
  perform public.lcl_notify(r.user_id, 'website', '🧑‍⚖️ The umpire decided', left(trim(p_decision), 300), '#/match-room/' || r.match_id, 'mpdec:' || r.id, 'high', true, 'match');
  perform public.mp_push_now();
end $$;
revoke all on function public.mp_decide(bigint, text) from public, anon; grant execute on function public.mp_decide(bigint, text) to authenticated;

-- ───────── admin teams: 2 v 2 or 3 v 3 admins, each admin plays some players, the first admin of a side is its captain ─────────
create or replace function public.mp_join_side(m bigint, p_team text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; t text := upper(p_team); c jsonb; mem jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if not x.test or x.mode <> 'squad' then raise exception 'This is not an admin-teams match.'; end if;
  if t not in (x.team_a, x.team_b) then raise exception 'Pick one of the two teams.'; end if;
  if exists (select 1 from jsonb_each(x.test_ctl) e(k, v) where v -> 'members' ? auth.uid()::text) then raise exception 'You are already in this match.'; end if;
  if x.status not in ('scheduled', 'toss', 'xi') then raise exception 'The match has started — teams are closed.'; end if;
  c := x.test_ctl -> t; mem := coalesce(c -> 'members', '[]');
  if jsonb_array_length(mem) >= coalesce((c ->> 'size')::int, 2) then raise exception '% is full.', initcap(t); end if;
  mem := mem || to_jsonb(auth.uid()::text);
  c := jsonb_build_object('uid', coalesce(c ->> 'uid', auth.uid()::text), 'who', 'all', 'members', mem, 'size', coalesce((c ->> 'size')::int, 2));
  update public.mp_matches set test_ctl = jsonb_set(test_ctl, array[t], c), updated_at = case when status = 'scheduled' then updated_at else now() end where id = m;
  update public.mp_xi set player_key = player_key where match_id = m and team = t;        -- re-share the players among the side's admins
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, 1, 0, 'note', '🤝 ' || coalesce(public.arena_name(auth.uid()), 'An admin') || ' joined ' || initcap(t)
    || case when c ->> 'uid' = auth.uid()::text then ' as captain' else '' end || '.');
end $$;
revoke all on function public.mp_join_side(bigint, text) from public, anon; grant execute on function public.mp_join_side(bigint, text) to authenticated;
-- names of the admins on each side (for the page)
create or replace function public.mp_sides(m bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_object('size', coalesce((v ->> 'size')::int, 1), 'people',
    (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(public.arena_name(u::uuid), 'Admin'), 'captain', u = v ->> 'uid', 'me', u = auth.uid()::text,
       'players', (select coalesce(jsonb_agg(p.player_name order by p.slot), '[]') from public.mp_xi p where p.match_id = m and p.team = k and p.active and p.user_id = u::uuid))), '[]')
     from jsonb_array_elements_text(coalesce(v -> 'members', case when v ->> 'uid' is not null then jsonb_build_array(v ->> 'uid') else '[]' end)) u))), '{}')
  from public.mp_matches x, jsonb_each(x.test_ctl) e(k, v) where x.id = m and public.is_admin() $$;
revoke all on function public.mp_sides(bigint) from public, anon; grant execute on function public.mp_sides(bigint) to authenticated;

create or replace function public.mp_chat_team(m bigint) returns text language sql stable security definer set search_path = public as $$
  select case when x.test then (select k from jsonb_each(x.test_ctl) e(k, v) where v ->> 'uid' = auth.uid()::text or coalesce(v -> 'members', '[]') ? auth.uid()::text limit 1)
              else (select upper(l.team) from public.lcl_player_links l where l.user_id = auth.uid() and l.status = 'approved' and upper(l.team) in (x.team_a, x.team_b) limit 1) end
  from public.mp_matches x where x.id = m $$;
revoke all on function public.mp_chat_team(bigint) from public, anon, authenticated;
