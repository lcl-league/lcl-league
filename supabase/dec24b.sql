-- LCL · 24 Dec 2026 (second batch): ranking move alerts, scorecard reminders to captains, playoff picks.
-- Run once in Supabase → SQL editor, after dec24.sql. Safe to run again.

-- ───────── 1. "You moved up" alerts ─────────
-- The website works out the weekly table moves (the rankings are calculated from the scorecards, in the browser).
-- On Tuesday after 10 PM India time the first admin to open the website sends them; each week goes out once.
create table if not exists public.lcl_rank_alert_runs (week text primary key, sent int not null default 0, at timestamptz not null default now());
alter table public.lcl_rank_alert_runs enable row level security;

create or replace function public.rank_alerts_done(p_week text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lcl_rank_alert_runs where week = p_week);
$$;
revoke all on function public.rank_alerts_done(text) from public, anon;
grant execute on function public.rank_alerts_done(text) to authenticated;

-- p_rows: [{ "k": player key, "t": "LCL batting #12 (up 6)\nLCL bowling #30 (down 2)" }]
create or replace function public.rank_alerts_send(p_week text, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare r jsonb; l record; n int := 0;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_week !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Bad week'; end if;
  insert into public.lcl_rank_alert_runs (week) values (p_week) on conflict do nothing;
  if not found then return -1; end if;                     -- this week was already sent
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]')) loop
    for l in select user_id from public.lcl_player_links where status = 'approved' and player_key = r ->> 'k' loop
      if public.lcl_notify(l.user_id, 'leaderboard', '📈 Your rankings this week', left(r ->> 't', 600), '/rankings', 'rank-' || p_week, 'normal', true, 'auto') is not null then n := n + 1; end if;
    end loop;
  end loop;
  update public.lcl_rank_alert_runs set sent = n, at = now() where week = p_week;
  return n;
end $$;
revoke all on function public.rank_alerts_send(text, jsonb) from public, anon;
grant execute on function public.rank_alerts_send(text, jsonb) to authenticated;

-- ───────── 2. Scorecard reminder to the two captains (2 days after the match) ─────────
-- Captains come from the season file (data/s09.json: each team's "captain" player and his ids); a captain gets the
-- reminder when his linked profile is approved. Admins still get their own alert at 5 days.
create or replace function public.lcl_captain_remind(p_done text[], p_feed jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare m record; side text; tm jsonb; keys text[]; l record; n int := 0;
begin
  for m in select * from public.lcl_overdue_scorecards(p_done, 2) loop
    foreach side in array array[m.team_a, m.team_b] loop
      select t into tm from jsonb_array_elements(coalesce(p_feed -> 'teams', '[]')) t where upper(t ->> 'name') = upper(side) limit 1;
      if tm is null then continue; end if;
      keys := array(select jsonb_array_elements_text(coalesce(p -> 'keys', '[]')) || '' from jsonb_array_elements(coalesce(tm -> 'players', '[]')) p
                    where (p ->> 'captain')::boolean is true
                    union select lower(tm ->> 'captain'));
      for l in select user_id from public.lcl_player_links where status = 'approved' and lower(player_key) = any (keys) loop
        if public.lcl_notify(l.user_id, 'match', '📄 Scorecard needed',
             'Captain, please send the STUMPS match report (PDF) for ' || initcap(m.team_a) || ' v ' || initcap(m.team_b) || ' ('
             || to_char(m.starts_at at time zone 'Asia/Kolkata', 'FMDD Mon') || ') to an LCL admin, so the scorecard can go on the website.',
             '/calendar', 'sc-cap-' || m.match_id, 'high', true, 'auto') is not null then n := n + 1; end if;
      end loop;
    end loop;
  end loop;
  return n;
end $$;
revoke all on function public.lcl_captain_remind(text[], jsonb) from public, anon, authenticated;

-- ───────── 3. Playoff picks: choose the two finalists and the champion before the first knockout match ─────────
create table if not exists public.lcl_bracket_picks (
  season text not null, user_id uuid not null references public.profiles(id) on delete cascade,
  fin_a text not null, fin_b text not null, champ text not null, at timestamptz not null default now(),
  score int, paid numeric, primary key (season, user_id));
alter table public.lcl_bracket_picks enable row level security;
create table if not exists public.lcl_bracket_results (season text primary key, fin_a text, fin_b text, champ text, settled_at timestamptz default now());
alter table public.lcl_bracket_results enable row level security;

-- picks close when the first knockout match (Eliminator, Qualifier, Semi Final or Final) starts
create or replace function public.bracket_lock() returns timestamptz
language sql stable security definer set search_path = public as $$
  select min(starts_at) from public.prediction_matches
  where title ~* '(semi|final|eliminator|qualifier)' and starts_at > now() - interval '120 days';
$$;
grant execute on function public.bracket_lock() to authenticated;

create or replace function public.bracket_pick(p_season text, p_a text, p_b text, p_champ text) returns void
language plpgsql security definer set search_path = public as $$
declare lk timestamptz := public.bracket_lock();
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if lk is null then raise exception 'Playoff picks open once the playoff matches are on the fixture list.'; end if;
  if now() >= lk then raise exception 'Playoff picks are closed: the knockouts have started.'; end if;
  if exists (select 1 from public.lcl_bracket_results where season = p_season) then raise exception 'This season is finished.'; end if;
  p_a := upper(trim(p_a)); p_b := upper(trim(p_b)); p_champ := upper(trim(p_champ));
  if p_a = p_b then raise exception 'Pick two different finalists.'; end if;
  if p_champ not in (p_a, p_b) then raise exception 'The champion must be one of your two finalists.'; end if;
  if (select count(*) from public.lcl_season_teams() t where upper(t) in (p_a, p_b)) < 2 then raise exception 'Pick teams from this season.'; end if;
  insert into public.lcl_bracket_picks (season, user_id, fin_a, fin_b, champ, at) values (p_season, auth.uid(), p_a, p_b, p_champ, now())
  on conflict (season, user_id) do update set fin_a = excluded.fin_a, fin_b = excluded.fin_b, champ = excluded.champ, at = now();
end $$;
revoke all on function public.bracket_pick(text, text, text, text) from public, anon;
grant execute on function public.bracket_pick(text, text, text, text) to authenticated;

-- my pick, the fans' totals, the result and (after the lock) everyone's picks
create or replace function public.bracket_state(p_season text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'lock', public.bracket_lock(),
    'mine', (select to_jsonb(b) - 'user_id' from public.lcl_bracket_picks b where season = p_season and user_id = auth.uid()),
    'members', (select count(*) from public.lcl_bracket_picks where season = p_season),
    'champ', coalesce((select jsonb_agg(jsonb_build_object('team', champ, 'n', n) order by n desc) from
                (select champ, count(*) n from public.lcl_bracket_picks where season = p_season group by champ) x), '[]'),
    'fin', coalesce((select jsonb_agg(jsonb_build_object('team', t, 'n', n) order by n desc) from
                (select t, count(*) n from public.lcl_bracket_picks, lateral unnest(array[fin_a, fin_b]) t where season = p_season group by t) y), '[]'),
    'result', (select to_jsonb(r) from public.lcl_bracket_results r where season = p_season),
    'board', case when now() >= coalesce(public.bracket_lock(), 'infinity') then coalesce((select jsonb_agg(jsonb_build_object(
        'name', split_part(coalesce(p.full_name, 'Member'), ' ', 1) || coalesce(' ' || nullif(left(split_part(p.full_name, ' ', 2), 1), ''), ''),
        'me', b.user_id = auth.uid(), 'fin_a', b.fin_a, 'fin_b', b.fin_b, 'champ', b.champ, 'score', b.score, 'paid', b.paid)
        order by b.score desc nulls last, b.at) from public.lcl_bracket_picks b join public.profiles p on p.id = b.user_id where b.season = p_season), '[]') end);
$$;
revoke all on function public.bracket_state(text) from public, anon;
grant execute on function public.bracket_state(text) to authenticated;

-- pay out once the Final has a result: 10 Gold for each correct finalist, 25 Gold for the champion
create or replace function public.lcl_bracket_settle(p_season text, p_a text, p_b text, p_champ text) returns int
language plpgsql security definer set search_path = public as $$
declare b record; s int; g numeric; n int := 0;
begin
  insert into public.lcl_bracket_results (season, fin_a, fin_b, champ) values (p_season, upper(p_a), upper(p_b), upper(p_champ)) on conflict do nothing;
  if not found then return 0; end if;
  for b in select * from public.lcl_bracket_picks where season = p_season and paid is null loop
    s := (case when b.fin_a in (upper(p_a), upper(p_b)) then 1 else 0 end) + (case when b.fin_b in (upper(p_a), upper(p_b)) then 1 else 0 end);
    g := s * 10 + case when b.champ = upper(p_champ) then 25 else 0 end;
    update public.lcl_bracket_picks set score = s + case when b.champ = upper(p_champ) then 2 else 0 end, paid = g where season = b.season and user_id = b.user_id;
    if g > 0 then
      perform public.coin_move(b.user_id, g, 'bracket', null);
      perform public.lcl_notify(b.user_id, 'gold', '🏆 Playoff picks: +' || g || ' Gold',
        'You picked ' || s || ' of 2 finalists' || case when b.champ = upper(p_champ) then ' and the champion' else '' end || '. Well done!', '/playoff-picks', 'bracket-' || p_season, 'normal', true, 'auto');
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.lcl_bracket_settle(text, text, text, text) from public, anon, authenticated;

-- from the season file: settle when the Final's result is in
create or replace function public.lcl_bracket_auto(p_feed jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare f jsonb; r jsonb; s text := coalesce(p_feed ->> 'season', 'S09');
begin
  select x into f from jsonb_array_elements(coalesce(p_feed -> 'fixtures', '[]')) x where x ->> 'title' ~* '^\s*final\s*$' limit 1;
  if f is null then return 'no final'; end if;
  select y into r from jsonb_array_elements(coalesce(p_feed -> 'results', '[]')) y where (y -> 'ids') ? (f ->> 'id') limit 1;
  if r is null or coalesce(r ->> 'winner', '') = '' then return 'final not played'; end if;
  return 'settled ' || public.lcl_bracket_settle(s, r ->> 'a', r ->> 'b', r ->> 'winner');
end $$;
revoke all on function public.lcl_bracket_auto(jsonb) from public, anon, authenticated;

-- admin: settle by hand (if the Final's scorecard is late)
create or replace function public.admin_bracket_settle(p_season text, p_a text, p_b text, p_champ text) returns int
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if upper(p_champ) not in (upper(p_a), upper(p_b)) then raise exception 'The champion must be one of the finalists.'; end if;
  return public.lcl_bracket_settle(p_season, p_a, p_b, p_champ);
end $$;
revoke all on function public.admin_bracket_settle(text, text, text, text) from public, anon;
grant execute on function public.admin_bracket_settle(text, text, text, text) to authenticated;

-- ───────── 4. Daily admin watch: now also reminds captains and settles playoff picks ─────────
create or replace function public.lcl_admin_watch_tick() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare w public.lcl_admin_watch; ist timestamp := now() at time zone 'Asia/Kolkata'; d date := (now() at time zone 'Asia/Kolkata')::date;
  st int; body text; done text[]; note text := 'waiting'; k int; feed jsonb;
begin
  select * into w from public.lcl_admin_watch where id = 1;
  if extract(hour from ist) < 9 then return 'before 9 AM'; end if;
  if w.asked_on is distinct from d then
    update public.lcl_admin_watch set req = net.http_get('https://lcl-league.github.io/lcl-league/data/s09.json?t=' || extract(epoch from now())::bigint),
      asked_on = d, last_run = now(), last_note = 'asked for the results file' where id = 1;
    return 'asked';
  end if;
  if w.checked_on is not distinct from d then return 'done today'; end if;
  select status_code, content into st, body from net._http_response where id = w.req;
  if st is null then
    if now() - w.last_run > interval '2 hours' then update public.lcl_admin_watch set asked_on = null where id = 1; end if;
    return 'no answer yet';
  end if;
  if st <> 200 then update public.lcl_admin_watch set asked_on = null, last_note = 'website answered ' || st, last_run = now() where id = 1; return 'website answered ' || st; end if;
  feed := body::jsonb;
  done := array(select jsonb_array_elements_text(r -> 'ids') from jsonb_array_elements(coalesce(feed -> 'results', '[]')) r);
  k := public.lcl_admin_overdue_send(done);
  note := k || ' overdue';
  begin note := note || ' · ' || public.lcl_captain_remind(done, feed) || ' captain reminders'; exception when others then note := note || ' · captain reminders failed: ' || sqlerrm; end;
  begin note := note || ' · picks: ' || public.lcl_bracket_auto(feed); exception when others then note := note || ' · picks failed: ' || sqlerrm; end;
  if extract(isodow from ist) = 1 and w.weekly_on is distinct from d then
    perform public.lcl_admin_summary_send(done);
    update public.lcl_admin_watch set weekly_on = d where id = 1;
    note := note || ' · weekly summary sent';
  end if;
  update public.lcl_admin_watch set checked_on = d, last_note = note, last_run = now() where id = 1;
  return note;
end $$;
revoke all on function public.lcl_admin_watch_tick() from public, anon, authenticated;

select 'LCL 24 Dec (2) installed ✓' as result;
