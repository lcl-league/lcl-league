-- LCL (24 Dec 2026). ONE file, safe to run again. Run AFTER dec23_extras.sql and dec23_more.sql.
--  1. Quiet hours and a daily limit for phone alerts (each fan chooses; alerts still arrive in the 🔔)
--  2. Nightly summary: one phone alert with all of tonight's quick results (11:30 PM India time)
--  3. Fans' Player of the Match vote
--  4. Automatic jobs health (admins)
--  5. Backup download (head admin) and a Monday reminder
--  6. Private mini-leagues for predictions and fantasy
create extension if not exists pg_cron;

-- ───────────────────────── 1. quiet hours + daily limit ─────────────────────────
create table if not exists public.lcl_notify_quiet (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  quiet boolean not null default false, q_from time not null default '23:00', q_to time not null default '07:00',
  tz text not null default 'Asia/Kolkata', cap int check (cap is null or cap between 1 and 50));
alter table public.lcl_notify_quiet enable row level security;

create or replace function public.my_quiet() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select to_jsonb(q) - 'user_id' from public.lcl_notify_quiet q where user_id = auth.uid()),
                  jsonb_build_object('quiet', false, 'q_from', '23:00', 'q_to', '07:00', 'tz', 'Asia/Kolkata', 'cap', null));
$$;
revoke all on function public.my_quiet() from public, anon;
grant execute on function public.my_quiet() to authenticated;

create or replace function public.set_quiet(p_quiet boolean, p_from time, p_to time, p_tz text, p_cap int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_tz is null or not exists (select 1 from pg_timezone_names where name = p_tz) then p_tz := 'Asia/Kolkata'; end if;
  insert into public.lcl_notify_quiet (user_id, quiet, q_from, q_to, tz, cap) values (auth.uid(), coalesce(p_quiet, false), coalesce(p_from, '23:00'), coalesce(p_to, '07:00'), p_tz, p_cap)
  on conflict (user_id) do update set quiet = excluded.quiet, q_from = excluded.q_from, q_to = excluded.q_to, tz = excluded.tz, cap = excluded.cap;
end $$;

-- true when this fan's phone should stay silent now (quiet hours, or today's limit reached)
create or replace function public.lcl_hush(u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select
      (q.quiet and case when q.q_from <= q.q_to then (now() at time zone q.tz)::time >= q.q_from and (now() at time zone q.tz)::time < q.q_to
                        else (now() at time zone q.tz)::time >= q.q_from or (now() at time zone q.tz)::time < q.q_to end)
      or (q.cap is not null and (select count(*) from public.notifications n where n.user_id = u and n.push_state in ('pending', 'sending', 'sent')
                                   and n.created_at >= ((now() at time zone q.tz)::date)::timestamp at time zone q.tz) >= q.cap)
    from public.lcl_notify_quiet q where q.user_id = u), false);
$$;

-- same as before, plus quiet hours / limit: the alert is kept in the 🔔 but not pushed to the phone
create or replace function public.lcl_notify(u uuid, cat text, t text, b text, link text default null, key text default null,
  prio text default 'normal', push boolean default true, src text default 'auto') returns bigint
language plpgsql security definer set search_path = public as $$
declare k bigint;
begin
  if u is null or not exists (select 1 from public.profiles where id = u and not coalesce(blocked, false)) then return null; end if;
  if not public.lcl_pref_ok(u, cat) then return null; end if;
  if push and public.lcl_hush(u) then push := false; end if;
  insert into public.notifications (user_id, category, title, body, url, dedupe, priority, push_state, source)
  values (u, cat, left(t, 120), left(b, 600), link, key, coalesce(prio, 'normal'), case when push then 'pending' else 'skipped' end, coalesce(src, 'auto'))
  on conflict (user_id, dedupe) do nothing returning id into k;
  return k;
end $$;

-- ───────────────────────── 2. nightly summary ─────────────────────────
create table if not exists public.lcl_nightly (day date primary key, sent_at timestamptz not null default now(), n int);
alter table public.lcl_nightly enable row level security;

-- quick results: before tonight's summary, the alert waits in the 🔔 (no phone alert); after it, it is pushed
create or replace function public.admin_quick_result(p_match text, p_winner text, p_text text, p_potm text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.prediction_matches; first boolean; d date;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into m from public.prediction_matches where match_id = p_match;
  if m.match_id is null then raise exception 'Match not found.'; end if;
  if now() < m.starts_at then raise exception 'This match has not started yet.'; end if;
  if p_winner is not null and upper(p_winner) not in (upper(m.team_a), upper(m.team_b)) then raise exception 'The winner must be one of the two teams.'; end if;
  first := not exists (select 1 from public.lcl_quick_results where match_id = p_match);
  insert into public.lcl_quick_results (match_id, winner, text, potm, set_by) values (p_match, p_winner, trim(p_text), nullif(trim(coalesce(p_potm, '')), ''), auth.uid())
  on conflict (match_id) do update set winner = excluded.winner, text = excluded.text, potm = excluded.potm, set_by = excluded.set_by, set_at = now();
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'quick_result', jsonb_build_object('match', p_match, 'text', p_text, 'potm', p_potm));
  d := (m.starts_at at time zone 'Asia/Kolkata')::date;
  if first then
    perform public.lcl_notify_many(array(select public.lcl_fans()), 'match', '🏁 Result: ' || initcap(m.team_a) || ' vs ' || initcap(m.team_b),
      trim(p_text) || case when nullif(trim(coalesce(p_potm, '')), '') is not null then ' · Player of the Match: ' || trim(p_potm) else '' end || '. Full scorecard and points within a week.',
      'index.html', 'qres:' || p_match, 'normal', exists (select 1 from public.lcl_nightly where day = d) or d < public.lcl_ist());
  end if;
end $$;

create or replace function public.lcl_nightly_tick() returns text
language plpgsql security definer set search_path = public as $$
declare d date := public.lcl_ist(); ist timestamp := now() at time zone 'Asia/Kolkata'; lst text; k int;
begin
  if ist::time < '23:30' or exists (select 1 from public.lcl_nightly where day = d) then return 'not now'; end if;
  select count(*), string_agg('• ' || q.text || coalesce(' (POTM ' || q.potm || ')', ''), E'\n' order by m.starts_at) into k, lst
    from public.lcl_quick_results q join public.prediction_matches m using (match_id) where (m.starts_at at time zone 'Asia/Kolkata')::date = d;
  insert into public.lcl_nightly (day, n) values (d, k);
  if k = 0 then return 'no results tonight'; end if;
  perform public.lcl_notify_many(array(select public.lcl_fans()), 'match', '🌙 Tonight in LCL', lst || E'\n' || 'Scorecards and points within a week.', 'index.html', 'night:' || d, 'normal', true);
  return k || ' results sent';
end $$;
revoke all on function public.lcl_nightly_tick() from public, anon, authenticated;

-- ───────────────────────── 3. fans' Player of the Match ─────────────────────────
create table if not exists public.lcl_fan_potm (
  match_id text not null, user_id uuid not null references public.profiles(id) on delete cascade,
  player text not null check (length(player) between 2 and 60), at timestamptz not null default now(), primary key (match_id, user_id));
alter table public.lcl_fan_potm enable row level security;

create or replace function public.fan_potm_vote(p_match text, p_player text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.prediction_matches;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select * into m from public.prediction_matches where match_id = p_match;
  if m.match_id is null then raise exception 'Match not found.'; end if;
  if now() < m.starts_at then raise exception 'Voting opens when the match starts.'; end if;
  if now() > m.starts_at + interval '3 days' then raise exception 'Voting for this match has closed.'; end if;
  insert into public.lcl_fan_potm (match_id, user_id, player) values (p_match, auth.uid(), trim(p_player))
  on conflict (match_id, user_id) do update set player = excluded.player, at = now();
end $$;

-- votes for several matches: counts per player and my vote
create or replace function public.fan_potm(p_ids text[]) returns table (match_id text, player text, votes int, mine boolean)
language sql stable security definer set search_path = public as $$
  select v.match_id, v.player, count(*)::int, bool_or(v.user_id = auth.uid()) from public.lcl_fan_potm v
  where auth.uid() is not null and v.match_id = any (p_ids[1:100]) group by v.match_id, v.player;
$$;
revoke all on function public.fan_potm(text[]) from public, anon;
grant execute on function public.fan_potm(text[]) to authenticated;

-- ───────────────────────── 4. automatic jobs health ─────────────────────────
create or replace function public.admin_jobs() returns jsonb
language plpgsql stable security definer set search_path = public, cron as $$
declare out jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', j.jobname, 'schedule', j.schedule, 'active', j.active,
      'last', (select jsonb_build_object('start', d.start_time, 'end', d.end_time, 'status', d.status, 'msg', left(d.return_message, 140))
               from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1),
      'failed24', (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.status = 'failed' and d.start_time > now() - interval '24 hours')) order by j.jobname), '[]')
    into out from cron.job j;
  return jsonb_build_object('jobs', out,
    'settle', (select jsonb_build_object('at', last_run, 'note', last_note) from public.lcl_auto where id = 1),
    'watch', (select jsonb_build_object('at', last_run, 'note', last_note) from public.lcl_admin_watch where id = 1),
    'pending_push', (select count(*) from public.notifications where push_state = 'pending'));
exception when undefined_table then
  return jsonb_build_object('jobs', '[]'::jsonb, 'error', 'Job history is not available');
end $$;

-- ───────────────────────── 5. backup ─────────────────────────
-- one file with the website's own data (accounts' names and roles, Gold, games, quiz, auctions, settings).
-- Match history is already kept in the website's files. Mobile numbers and emails are left out.
create or replace function public.admin_backup() returns jsonb
language plpgsql security definer set search_path = public as $$
declare t text; out jsonb := jsonb_build_object('made_at', now(), 'by', auth.uid()); v jsonb;
  tables text[] := array['lcl_wallets', 'lcl_coin_log', 'predictions', 'prediction_matches', 'fantasy_match_teams', 'fantasy_contests', 'fantasy_contest_entries',
    'lcl_player_links', 'team_players', 'lcl_quick_results', 'lcl_quiz_events', 'lcl_quiz_players', 'lcl_auctions', 'lcl_auction_teams', 'lcl_auction_lots', 'lcl_auction_bids',
    'lcl_pools', 'lcl_pool_claims', 'lcl_referrals', 'lcl_feedback', 'lcl_team_support', 'lcl_looks_owned', 'lcl_looks_worn', 'lcl_availability', 'lcl_fan_potm',
    'lcl_sponsors', 'lcl_match_photos', 'lcl_season_locks', 'lcl_site_info', 'lcl_leagues', 'lcl_league_members', 'scheduled_notifications', 'admin_log'];
begin
  if not public.is_head_admin() then raise exception 'Only the head admin can download a backup.'; end if;
  out := out || jsonb_build_object('profiles', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'full_name', full_name, 'role', role, 'team', team, 'head_admin', head_admin, 'blocked', blocked, 'created_at', created_at)), '[]') from public.profiles));
  foreach t in array tables loop
    if to_regclass('public.' || t) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into v;
      out := out || jsonb_build_object(t, v);
    end if;
  end loop;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'backup_download', '{}'::jsonb);
  return out;
end $$;

-- ───────────────────────── 6. mini-leagues ─────────────────────────
create table if not exists public.lcl_leagues (
  id bigint generated always as identity primary key, code text not null unique, name text not null check (length(name) between 2 and 40),
  owner uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now());
create table if not exists public.lcl_league_members (league_id bigint not null references public.lcl_leagues(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, joined_at timestamptz not null default now(), primary key (league_id, user_id));
alter table public.lcl_leagues enable row level security;
alter table public.lcl_league_members enable row level security;

create or replace function public.league_create(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare c text; k bigint;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if (select count(*) from public.lcl_leagues where owner = auth.uid()) >= 5 then raise exception 'You can create up to 5 mini-leagues.'; end if;
  loop c := upper(substr(md5(random()::text), 1, 6)); exit when not exists (select 1 from public.lcl_leagues where code = c); end loop;
  insert into public.lcl_leagues (code, name, owner) values (c, trim(p_name), auth.uid()) returning id into k;
  insert into public.lcl_league_members (league_id, user_id) values (k, auth.uid());
  return c;
end $$;

create or replace function public.league_join(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare l public.lcl_leagues;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select * into l from public.lcl_leagues where code = upper(trim(p_code));
  if l.id is null then raise exception 'No mini-league has that code.'; end if;
  if (select count(*) from public.lcl_league_members where league_id = l.id) >= 100 then raise exception 'This mini-league is full (100 members).'; end if;
  insert into public.lcl_league_members (league_id, user_id) values (l.id, auth.uid()) on conflict do nothing;
  return l.name;
end $$;

create or replace function public.league_leave(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.lcl_league_members where league_id = p_id and user_id = auth.uid();
  delete from public.lcl_leagues l where l.id = p_id and not exists (select 1 from public.lcl_league_members m where m.league_id = l.id);
end $$;

-- my mini-leagues with their members (as the same anonymous ids the leaderboards use)
create or replace function public.my_leagues() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'code', l.code, 'name', l.name, 'mine', l.owner = auth.uid(),
    'members', (select jsonb_agg(jsonb_build_object('who', md5(m.user_id::text), 'name', p.full_name)) from public.lcl_league_members m join public.profiles p on p.id = m.user_id where m.league_id = l.id))
    order by l.created_at), '[]')
  from public.lcl_leagues l where exists (select 1 from public.lcl_league_members m where m.league_id = l.id and m.user_id = auth.uid());
$$;
revoke all on function public.my_leagues() from public, anon;
grant execute on function public.my_leagues() to authenticated;

-- ───────────────────────── timed jobs ─────────────────────────
create or replace function public.lcl_dec24_tick() returns text
language plpgsql security definer set search_path = public as $$
declare ist timestamp := now() at time zone 'Asia/Kolkata'; d date := public.lcl_ist(); a record; r text;
begin
  r := public.lcl_nightly_tick();
  -- Monday 10 AM: remind the head admin to download the weekly backup
  if extract(isodow from ist) = 1 and ist::time >= '10:00' then
    for a in select id from public.profiles where role::text = 'admin' and head_admin and not coalesce(blocked, false) loop
      perform public.lcl_notify(a.id, 'website', '💾 Weekly backup', 'Download this week''s backup from the admin page and keep it somewhere safe.', '/admin', 'backup-' || d, 'low', true, 'auto');
    end loop;
  end if;
  return r;
end $$;
revoke all on function public.lcl_dec24_tick() from public, anon, authenticated;
select cron.schedule('lcl-dec24', '8-59/10 * * * *', 'select public.lcl_dec24_tick()');

select 'LCL 24 Dec update installed ✓' as result;
