-- LCL (23 Dec 2026, part 2). ONE file, safe to run again.
--  1. Quick result: admins enter the winner and Player of the Match on match night; fans get one alert
--  2. Team support meter: fans spend Gold to back their team
--  3. Profile looks: frames, titles and name colours bought with Gold (looks only, no game advantage)
--  4. Gold report for admins
--  5. Team availability: linked players say if they can play the next match; their team sees the list
--  6. Fewer alerts per match (one result alert with your prediction points; low-value alerts go to the bell only)

-- ───────────────────────── 1. quick result ─────────────────────────
create table if not exists public.lcl_quick_results (
  match_id text primary key,
  winner text,                       -- team name as in the fixture, or null for a tie / no result
  text text not null check (length(text) between 3 and 160),
  potm text check (potm is null or length(potm) <= 60),
  set_by uuid references public.profiles(id) on delete set null,
  set_at timestamptz not null default now());
alter table public.lcl_quick_results enable row level security;

create or replace function public.quick_results() returns table (match_id text, winner text, text text, potm text, set_at timestamptz)
language sql stable security definer set search_path = public as $$
  select q.match_id, q.winner, q.text, q.potm, q.set_at from public.lcl_quick_results q where auth.uid() is not null and q.set_at > now() - interval '60 days';
$$;
revoke all on function public.quick_results() from public, anon;
grant execute on function public.quick_results() to authenticated;

create or replace function public.admin_quick_result(p_match text, p_winner text, p_text text, p_potm text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.prediction_matches; first boolean;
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
  if first then
    perform public.lcl_notify_many(array(select public.lcl_fans()), 'match', '🏁 Result: ' || initcap(m.team_a) || ' vs ' || initcap(m.team_b),
      trim(p_text) || case when nullif(trim(coalesce(p_potm, '')), '') is not null then ' · Player of the Match: ' || trim(p_potm) else '' end || '. Full scorecard and points within a week.',
      'index.html', 'qres:' || p_match, 'normal', true);
  end if;
end $$;

create or replace function public.admin_quick_result_clear(p_match text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  delete from public.lcl_quick_results where match_id = p_match;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'quick_result_clear', jsonb_build_object('match', p_match));
end $$;

-- ───────────────────────── 2. team support meter ─────────────────────────
create table if not exists public.lcl_team_support (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  team text not null,
  amount numeric(14,4) not null check (amount > 0),
  at timestamptz not null default now());
create index if not exists lcl_team_support_at on public.lcl_team_support (at);
alter table public.lcl_team_support enable row level security;

-- the teams of the current season (from the prediction matches of the last 4 months)
create or replace function public.lcl_season_teams() returns setof text language sql stable security definer set search_path = public as $$
  select distinct upper(t) from public.prediction_matches m, lateral (values (m.team_a), (m.team_b)) v(t)
  where m.starts_at > now() - interval '120 days' and t !~* 'winner|loser|tbd|qualifier|eliminator';
$$;

create or replace function public.support_team(p_team text, p_amount numeric) returns numeric
language plpgsql security definer set search_path = public as $$
declare today numeric; left_ numeric;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 50 or p_amount <> round(p_amount) then raise exception 'Choose 1 to 50 Gold.'; end if;
  if not exists (select 1 from public.lcl_season_teams() t where t = upper(p_team)) then raise exception 'Choose a team from this season.'; end if;
  select coalesce(sum(amount), 0) into today from public.lcl_team_support where user_id = auth.uid() and (at at time zone 'Asia/Kolkata')::date = public.lcl_ist();
  if today + p_amount > 100 then raise exception 'You can give up to 100 Gold a day (% left today).', 100 - today; end if;
  left_ := public.coin_move(auth.uid(), -p_amount, 'support', null);
  insert into public.lcl_team_support (user_id, team, amount) values (auth.uid(), upper(p_team), p_amount);
  return left_;
end $$;

-- the meter: totals per team for the season (last 120 days), top fans per team, and what I gave
create or replace function public.support_board() returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select * from public.lcl_team_support where at > now() - interval '120 days' and auth.uid() is not null),
  t as (select team, sum(amount) total, count(distinct user_id) fans from s group by team),
  u as (select team, user_id, sum(amount) amt, rank() over (partition by team order by sum(amount) desc, min(at)) rk from s group by team, user_id)
  select jsonb_build_object(
    'teams', coalesce((select jsonb_agg(jsonb_build_object('team', t.team, 'total', t.total, 'fans', t.fans,
        'top', (select coalesce(jsonb_agg(jsonb_build_object('id', u.user_id, 'name', p.full_name, 'amt', u.amt) order by u.rk), '[]') from u join public.profiles p on p.id = u.user_id where u.team = t.team and u.rk <= 3))
      order by t.total desc) from t), '[]'),
    'mine', coalesce((select jsonb_object_agg(team, amt) from (select team, sum(amount) amt from s where user_id = auth.uid() group by team) z), '{}'),
    'today', coalesce((select sum(amount) from s where user_id = auth.uid() and (at at time zone 'Asia/Kolkata')::date = public.lcl_ist()), 0));
$$;
revoke all on function public.support_board() from public, anon;
grant execute on function public.support_board() to authenticated;

-- ───────────────────────── 3. profile looks ─────────────────────────
create table if not exists public.lcl_looks_catalog (
  item text primary key, kind text not null check (kind in ('frame', 'title', 'color')), name text not null, price numeric not null check (price > 0), sort int not null default 0);
alter table public.lcl_looks_catalog enable row level security;
insert into public.lcl_looks_catalog (item, kind, name, price, sort) values
 ('frame_gold', 'frame', 'Gold frame', 10, 1), ('frame_fire', 'frame', 'Fire frame', 15, 2), ('frame_ocean', 'frame', 'Ocean frame', 15, 3), ('frame_neon', 'frame', 'Neon frame', 20, 4),
 ('title_superfan', 'title', 'Super Fan', 10, 1), ('title_12th', 'title', '12th Man', 15, 2), ('title_captain', 'title', 'Captain''s Pick', 20, 3), ('title_legend', 'title', 'LCL Legend Fan', 25, 4),
 ('color_gold', 'color', 'Gold name', 8, 1), ('color_sky', 'color', 'Sky name', 8, 2), ('color_pink', 'color', 'Pink name', 8, 3), ('color_green', 'color', 'Green name', 8, 4)
on conflict (item) do update set kind = excluded.kind, name = excluded.name, price = excluded.price, sort = excluded.sort;
create table if not exists public.lcl_looks_owned (user_id uuid not null references public.profiles(id) on delete cascade, item text not null references public.lcl_looks_catalog(item), at timestamptz not null default now(), primary key (user_id, item));
create table if not exists public.lcl_looks_worn (user_id uuid primary key references public.profiles(id) on delete cascade, frame text, title text, color text);
alter table public.lcl_looks_owned enable row level security;
alter table public.lcl_looks_worn enable row level security;

create or replace function public.my_looks() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'catalog', (select jsonb_agg(jsonb_build_object('item', item, 'kind', kind, 'name', name, 'price', price) order by kind, sort) from public.lcl_looks_catalog),
    'owned', coalesce((select jsonb_agg(item) from public.lcl_looks_owned where user_id = auth.uid()), '[]'),
    'worn', (select to_jsonb(w) - 'user_id' from public.lcl_looks_worn w where user_id = auth.uid()))
  where auth.uid() is not null;
$$;
revoke all on function public.my_looks() from public, anon;
grant execute on function public.my_looks() to authenticated;

create or replace function public.looks_buy(p_item text) returns numeric
language plpgsql security definer set search_path = public as $$
declare c public.lcl_looks_catalog; left_ numeric;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select * into c from public.lcl_looks_catalog where item = p_item; if c.item is null then raise exception 'Item not found.'; end if;
  if exists (select 1 from public.lcl_looks_owned where user_id = auth.uid() and item = p_item) then raise exception 'You already have this.'; end if;
  left_ := public.coin_move(auth.uid(), -c.price, 'shop', null);
  insert into public.lcl_looks_owned (user_id, item) values (auth.uid(), p_item);
  insert into public.lcl_looks_worn (user_id) values (auth.uid()) on conflict do nothing;
  execute format('update public.lcl_looks_worn set %I = $1 where user_id = $2', c.kind) using p_item, auth.uid();   -- wear it straight away
  return left_;
end $$;

create or replace function public.looks_wear(p_kind text, p_item text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_kind not in ('frame', 'title', 'color') then raise exception 'Unknown kind.'; end if;
  if p_item is not null and not exists (select 1 from public.lcl_looks_owned o join public.lcl_looks_catalog c using (item) where o.user_id = auth.uid() and o.item = p_item and c.kind = p_kind) then raise exception 'You don''t have this yet.'; end if;
  insert into public.lcl_looks_worn (user_id) values (auth.uid()) on conflict do nothing;
  execute format('update public.lcl_looks_worn set %I = $1 where user_id = $2', p_kind) using p_item, auth.uid();
end $$;

-- what other members wear (shown next to their names)
create or replace function public.looks_of(p_ids uuid[]) returns table (user_id uuid, frame text, title text, color text)
language sql stable security definer set search_path = public as $$
  select w.user_id, w.frame, (select name from public.lcl_looks_catalog where item = w.title), w.color from public.lcl_looks_worn w
  where auth.uid() is not null and w.user_id = any (p_ids[1:200]);
$$;
revoke all on function public.looks_of(uuid[]) from public, anon;
grant execute on function public.looks_of(uuid[]) to authenticated;

-- ───────────────────────── 4. Gold report (admins) ─────────────────────────
create or replace function public.admin_gold_report(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object(
    'days', p_days,
    'circulation', (select coalesce(sum(coins), 0) from public.lcl_wallets),
    'holders', (select count(*) from public.lcl_wallets where coins > 0),
    'by_reason', coalesce((select jsonb_agg(jsonb_build_object('reason', reason, 'in', gin, 'out', gout, 'n', n) order by gin + gout desc) from (
        select reason, coalesce(sum(delta) filter (where delta > 0), 0) gin, coalesce(-sum(delta) filter (where delta < 0), 0) gout, count(*) n
        from public.lcl_coin_log where created_at > now() - make_interval(days => p_days) group by reason) z), '[]'),
    'top', coalesce((select jsonb_agg(jsonb_build_object('name', p.full_name, 'coins', w.coins, 'joined', p.created_at) order by w.coins desc) from (select * from public.lcl_wallets order by coins desc limit 10) w join public.profiles p on p.id = w.user_id), '[]'),
    'inviters', coalesce((select jsonb_agg(jsonb_build_object('name', p.full_name, 'invited', z.n, 'rewarded', z.r) order by z.n desc) from (
        select inviter, count(*) n, count(*) filter (where paid) r from public.lcl_referrals where created_at > now() - make_interval(days => p_days) group by inviter order by count(*) desc limit 10) z join public.profiles p on p.id = z.inviter), '[]'),
    -- accounts that received Gold but never predicted or made a fantasy team: worth a look
    'quiet', coalesce((select jsonb_agg(jsonb_build_object('name', p.full_name, 'coins', w.coins, 'joined', p.created_at) order by p.created_at desc) from (
        select w.* from public.lcl_wallets w join public.profiles p on p.id = w.user_id
        where p.created_at > now() - make_interval(days => p_days) and w.coins > 0
          and not exists (select 1 from public.predictions x where x.user_id = w.user_id)
          and not exists (select 1 from public.fantasy_match_teams t where t.user_id = w.user_id) limit 30) w join public.profiles p on p.id = w.user_id), '[]'));
end $$;

-- ───────────────────────── 5. team availability ─────────────────────────
create table if not exists public.lcl_availability (
  match_id text not null, user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('yes', 'no', 'maybe')), note text check (note is null or length(note) <= 100),
  at timestamptz not null default now(), primary key (match_id, user_id));
alter table public.lcl_availability enable row level security;

-- my team: the team of my approved player link (or my team as a team owner)
create or replace function public.lcl_my_team() returns text language sql stable security definer set search_path = public as $$
  select upper(coalesce((select l.team from public.lcl_player_links l where l.user_id = auth.uid() and l.status = 'approved' and l.team is not null),
                        (select p.team from public.profiles p where p.id = auth.uid() and p.team is not null)));
$$;

-- everything the My Team page needs: team, next matches, the squad and who is available
create or replace function public.team_room(p_team text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tm text := upper(coalesce(p_team, public.lcl_my_team()));
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if tm is null then return jsonb_build_object('team', null); end if;
  if tm is distinct from public.lcl_my_team() and not public.is_admin() then raise exception 'You can only see your own team.'; end if;
  return jsonb_build_object(
    'team', tm,
    'me', (select jsonb_build_object('player', l.player_name, 'key', l.player_key) from public.lcl_player_links l where l.user_id = auth.uid() and l.status = 'approved'),
    'matches', coalesce((select jsonb_agg(jsonb_build_object('id', m.match_id, 'a', m.team_a, 'b', m.team_b, 'start', m.starts_at, 'title', m.title) order by m.starts_at) from (
        select * from public.prediction_matches m where (upper(m.team_a) = tm or upper(m.team_b) = tm) and m.starts_at > now() - interval '3 hours' order by m.starts_at limit 4) m), '[]'),
    'squad', coalesce((select jsonb_agg(jsonb_build_object('name', s.player_name, 'captain', s.is_captain, 'jersey', s.jersey) order by s.is_captain desc, s.player_name) from public.team_players s where upper(s.team) = tm and coalesce(s.status, 'active') <> 'removed'), '[]'),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', l.user_id, 'player', l.player_name, 'key', l.player_key)) from public.lcl_player_links l where l.status = 'approved' and upper(l.team) = tm), '[]'),
    'avail', coalesce((select jsonb_agg(jsonb_build_object('match', a.match_id, 'id', a.user_id, 'status', a.status, 'note', a.note, 'at', a.at)) from public.lcl_availability a
        where a.match_id in (select match_id from public.prediction_matches m where (upper(m.team_a) = tm or upper(m.team_b) = tm) and m.starts_at > now() - interval '3 hours')
          and a.user_id in (select user_id from public.lcl_player_links where status = 'approved' and upper(team) = tm)), '[]'));
end $$;
revoke all on function public.team_room(text) from public, anon;
grant execute on function public.team_room(text) to authenticated;

create or replace function public.set_availability(p_match text, p_status text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.prediction_matches; tm text := public.lcl_my_team();
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if not exists (select 1 from public.lcl_player_links where user_id = auth.uid() and status = 'approved') then raise exception 'Link your player profile first.'; end if;
  select * into m from public.prediction_matches where match_id = p_match;
  if m.match_id is null or tm is null or tm not in (upper(m.team_a), upper(m.team_b)) then raise exception 'This is not your team''s match.'; end if;
  if now() >= m.starts_at then raise exception 'This match has started.'; end if;
  if p_status not in ('yes', 'no', 'maybe') then raise exception 'Choose yes, no or maybe.'; end if;
  insert into public.lcl_availability (match_id, user_id, status, note) values (p_match, auth.uid(), p_status, nullif(left(trim(coalesce(p_note, '')), 100), ''))
  on conflict (match_id, user_id) do update set status = excluded.status, note = excluded.note, at = now();
end $$;

-- ───────────────────────── 6. fewer alerts per match ─────────────────────────
create or replace function public.lcl_notify_tick() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare m record; f record; p record; s record; r jsonb; feed jsonb; mid text; mt text; n int := 0; k int; ist_h int := extract(hour from now() at time zone 'Asia/Kolkata');
  today date := public.lcl_ist(); pool numeric; pl public.lcl_pools; tot numeric; share numeric; v jsonb; pr record; miss text[]; sv_open timestamptz := '2027-01-02 00:00+05:30'; sv_end timestamptz := '2027-01-12 00:00+05:30'; first_run boolean := not exists (select 1 from public.lcl_rank_snap);
begin
  -- today's birthday / anniversary pools
  begin perform public.lcl_cel_pools(); exception when others then null; end;

  -- matches around now
  for m in select pm.*, public.lock_at(pm.match_id) lk, public.lcl_mtitle(pm.match_id) tt from public.prediction_matches pm
           where pm.starts_at between now() - interval '3 hours' and now() + interval '24 hours' loop
    -- predictions open (once, within the day before)
    if coalesce(m.open, true) and now() < m.lk then
      n := n + public.lcl_notify_many(array(select public.lcl_fans()), 'prediction', '🗳️ Predictions open: ' || m.tt,
        'Pick the winner, Player of the Match, top run scorer and top wicket taker before ' || public.lcl_ist_time(m.lk) || '.',
        'account.html?tab=predict', 'popen:' || m.match_id, 'low', false);
    end if;
    -- 15 minutes before the prediction lock: only fans who have not predicted
    if now() >= m.lk - interval '20 minutes' and now() < m.lk then
      n := n + public.lcl_notify_many(array(select u from public.lcl_fans() u where not exists (select 1 from public.predictions x where x.user_id = u and x.match_id = m.match_id)),
        'prediction', '⏰ Prediction closing soon!', m.tt || ' · only ' || greatest(1, ceil(extract(epoch from m.lk - now()) / 60))::int || ' minutes left. Submit your prediction before the deadline.',
        'account.html?tab=predict', 'pclose:' || m.match_id, 'high');
      -- fantasy players: check your team before it locks
      n := n + public.lcl_notify_many(array(select distinct user_id from public.fantasy_match_teams where match_id = m.match_id), 'fantasy',
        '🏏 Your fantasy battle is ready!', m.tt || ' · teams lock at ' || public.lcl_ist_time(m.lk) || '. Check your selected players before the contest locks!',
        'account.html?tab=fantasy', 'fsoon:' || m.match_id);
    end if;
    -- match in 30 minutes (push) and 10 minutes (bell only, avoids double alerts)
    if now() >= m.starts_at - interval '35 minutes' and now() < m.starts_at - interval '20 minutes' then
      n := n + public.lcl_notify_many(array(select public.lcl_fans()), 'match', '🏏 Match starting soon!',
        initcap(m.team_a) || ' vs ' || initcap(m.team_b) || ' begins in 30 minutes (' || public.lcl_ist_time(m.starts_at) || '). Get ready for another exciting battle!',
        'index.html', 'm30:' || m.match_id);
    end if;
    if now() >= m.starts_at - interval '12 minutes' and now() < m.starts_at then
      n := n + public.lcl_notify_many(array(select public.lcl_fans()), 'match', '🏏 10 minutes to go', m.tt || ' starts at ' || public.lcl_ist_time(m.starts_at) || '.',
        'index.html', 'm10:' || m.match_id, 'low', false);
    end if;
    if now() >= m.starts_at and now() < m.starts_at + interval '40 minutes' then
      n := n + public.lcl_notify_many(array(select public.lcl_fans()), 'match', '🟢 Match started', m.tt || ' is under way. Good luck to your teams!',
        'index.html', 'mstart:' || m.match_id, 'low', false);
    end if;
    -- after the lock: predictions visible to everyone, contests locked / adjusted
    if now() >= m.lk and now() < m.lk + interval '3 hours' then
      if exists (select 1 from public.predictions where match_id = m.match_id) then
        n := n + public.lcl_notify_many(array(select public.lcl_fans()), 'prediction', '🔓 Predictions unlocked!',
          'All fan predictions for ' || m.tt || ' are now visible. See who predicted which team and players!', 'account.html?tab=predict', 'punlock:' || m.match_id, 'low', false);
      end if;
      for f in select c.*, (select count(*) from public.fantasy_contest_entries e where e.contest_id = c.id) teams,
                      (select count(distinct e.user_id) from public.fantasy_contest_entries e where e.contest_id = c.id) fans
               from public.fantasy_contests c where c.match_id = m.match_id loop
        if f.fans >= 2 and f.teams < f.size and f.size < 100 then
          n := n + public.lcl_notify_many(array(select distinct user_id from public.fantasy_contest_entries where contest_id = f.id), 'fantasy', '🏆 Contest updated!',
            'Your ' || f.size || '-entry ' || m.tt || ' battle has been adjusted to a ' || f.teams || '-entry battle. The prize pool has been recalculated and your entry remains active.',
            'account.html?tab=fantasy', 'flex:' || f.id);
        elsif f.fans >= 2 then
          n := n + public.lcl_notify_many(array(select distinct user_id from public.fantasy_contest_entries where contest_id = f.id), 'fantasy', '🔒 Contest locked',
            'Your ' || m.tt || ' battle is locked. Points update after the match.', 'account.html?tab=fantasy', 'flock:' || f.id, 'low', false);
        end if;
      end loop;
    end if;
  end loop;

  -- results, prediction points, substitutes and leaderboard from the scorecard file the auto-settle job downloads
  begin
    select content::jsonb into feed from net._http_response where id = (select req from public.lcl_auto where id = 1) and status_code = 200;
  exception when others then feed := null; end;
  if feed is not null then
    for r in select x from jsonb_array_elements(coalesce(feed -> 'results', '[]')) x loop
      select pm.match_id, pm.starts_at into m from public.prediction_matches pm
        where pm.match_id in (select jsonb_array_elements_text(coalesce(r -> 'ids', '[]'))) order by pm.match_id limit 1;
      if m.match_id is null or m.starts_at < now() - interval '3 days' then continue; end if;
      mid := m.match_id; mt := initcap(r ->> 'a') || ' vs ' || initcap(r ->> 'b');
      -- fans who predicted get ONE alert (result + their points, below); everyone else gets the result only (unless the quick result already told them)
      n := n + public.lcl_notify_many(array(select u from public.lcl_fans() u where not exists (select 1 from public.predictions x where x.user_id = u and x.match_id in (select jsonb_array_elements_text(r -> 'ids')))
        and not exists (select 1 from public.notifications q where q.user_id = u and q.dedupe in (select 'qres:' || i from jsonb_array_elements_text(r -> 'ids') i))), 'match', '🏁 Result: ' || mt,
        replace(replace(coalesce(r ->> 'text', 'Match finished'), coalesce(r ->> 'a', '~'), initcap(r ->> 'a')), coalesce(r ->> 'b', '~'), initcap(r ->> 'b')) || '. Points table updated.', 'index.html', 'res:' || coalesce(r ->> 'match', mid), 'normal', not first_run);
      -- each predictor's points
      for pr in select x.user_id, x.pick, coalesce((feed -> 'aliases') ->> x.potm, x.potm) potm, coalesce((feed -> 'aliases') ->> x.top_bat, x.top_bat) top_bat,
                       coalesce((feed -> 'aliases') ->> x.top_bowl, x.top_bowl) top_bowl from public.predictions x
                where x.match_id in (select jsonb_array_elements_text(r -> 'ids')) loop
        k := (case when pr.pick = r ->> 'winner' then coalesce((feed #>> '{rules,predict,winner}')::int, 3) else 0 end)
           + (case when pr.potm = r ->> 'potm' then coalesce((feed #>> '{rules,predict,potm}')::int, 5) else 0 end)
           + (case when coalesce(r -> 'top_bat', '[]') ? coalesce(pr.top_bat, '') then coalesce((feed #>> '{rules,predict,top_bat}')::int, 4) else 0 end)
           + (case when coalesce(r -> 'top_bowl', '[]') ? coalesce(pr.top_bowl, '') then coalesce((feed #>> '{rules,predict,top_bowl}')::int, 4) else 0 end);
        n := n + coalesce((select 1 from (select public.lcl_notify(pr.user_id, 'match', '🏁 ' || mt || ': your result',
          replace(replace(coalesce(r ->> 'text', 'Match finished'), coalesce(r ->> 'a', '~'), initcap(r ->> 'a')), coalesce(r ->> 'b', '~'), initcap(r ->> 'b')) || '. '
          || 'Your prediction: winner ' || case when pr.pick = r ->> 'winner' then '✓' else '✗' end || ' · ' || k || ' point' || case when k = 1 then '' else 's' end || '. Fantasy and battle points are on the website.',
          'account.html?tab=board', 'res:' || coalesce(r ->> 'match', mid), 'normal', not first_run) z) q where z is not null), 0);
      end loop;
      -- team-specific substitutes that came in
      for f in select t.user_id, t.team_no, t.players, t.subs from public.fantasy_match_teams t
               where t.match_id in (select jsonb_array_elements_text(r -> 'ids')) and cardinality(coalesce(t.subs, '{}')) > 0 loop
        miss := array(select x from unnest(f.players) x where not coalesce(r -> 'points', '{}') ? coalesce((feed -> 'aliases') ->> x, x) and not coalesce(r -> 'points', '{}') ? x);
        if cardinality(miss) > 0 then
          perform public.lcl_notify(f.user_id, 'fantasy', '🔄 Fantasy team updated!',
            'A selected player was not in the official Playing XI for ' || mt || '. Your team-specific substitute was activated automatically.',
            'account.html?tab=fantasy', 'sub:' || mid || ':' || coalesce(f.team_no, 1), 'normal', not first_run);
        end if;
      end loop;
    end loop;

    -- leaderboard moves (first run only records positions)
    select coalesce((select amount from public.lcl_pools where kind = 'leaderboard' and enabled order by created_at desc limit 1), 200) into pool;
    if exists (select 1 from public.lcl_rank_snap) then
      for p in select b.*, rs.rank old from public.lcl_pred_board(feed) b left join public.lcl_rank_snap rs on rs.user_id = b.user_id loop
        if p.old is null or p.old = p.rnk then continue; end if;
        share := floor(pool * (p.n - p.rnk + 1) / (p.n * (p.n + 1) / 2.0) * 10000) / 10000;
        perform public.lcl_notify(p.user_id, 'leaderboard',
          case when p.rnk = 1 then '👑 You are No. 1!' when p.rnk <= 10 and p.old > 10 then '🔟 You entered the Top 10!'
               when p.rnk < p.old then '🏆 You moved up!' else '📉 Your rank changed' end,
          'Predictions leaderboard: now #' || p.rnk || ' of ' || p.n || ' (was #' || p.old || ') with ' || regexp_replace(round(p.pts, 1)::text, '\.0$', '') || ' points. '
          || 'Projected season prize: 🪙' || public.lcl_c4(share) || ' (estimate until the final).',
          'account.html?tab=board', 'rank:' || p.rnk || ':' || p.pts, case when p.rnk < p.old then 'normal' else 'low' end, p.rnk < p.old);
      end loop;
    end if;
    insert into public.lcl_rank_snap (user_id, rank, pts) select user_id, rnk, pts from public.lcl_pred_board(feed)
    on conflict (user_id) do update set rank = excluded.rank, pts = excluded.pts, at = now();
  end if;

  -- gold storage full: once per full mine (a claim resets mine_from, so the next full mine alerts again)
  for p in select user_id, mine_from from public.lcl_wallets where mine_from is not null and public.lcl_mined(mine_from) >= 10 loop
    n := n + coalesce((select 1 from (select public.lcl_notify(p.user_id, 'gold', '🪙 Your gold is ready!',
      'Your LCL Gold Mining storage is full. 10.0000 Gold Coins are waiting! Open LCL and claim your reward.',
      'account.html?tab=rewards', 'goldfull:' || extract(epoch from p.mine_from)::bigint, 'normal') z) q where z is not null), 0);
  end loop;

  -- reward pools (8 AM–10 PM IST only)
  if ist_h between 8 and 21 then
    for pl in select * from public.lcl_pools where enabled and kind not in ('template', 'leaderboard') and start_day is not null loop
      -- event begins
      if today between pl.start_day and pl.end_day then
        n := n + public.lcl_notify_many(array(select public.lcl_fans()), case when pl.kind in ('birthday', 'anniversary') then 'birthday' else 'festival' end,
          case when pl.kind = 'birthday' then '🎉 TODAY IS ' || upper(regexp_replace(pl.title, '^🎂\s*', '')) || '!'
               when pl.kind = 'anniversary' then '💍 ' || regexp_replace(pl.title, '^💍\s*', '') || '!'
               when pl.kind = 'christmas' then '🎄 LCL Christmas gift!' when pl.kind = 'newyear' then '🎆 LCL New Year celebration!' else '🎁 ' || pl.title end,
          case when pl.start_day = pl.end_day then 'Let''s celebrate together! A special pool of 🪙' || public.lcl_c4(pl.amount) || ' gold is shared equally by every fan who logs in today. Your share arrives tomorrow.'
               else 'A special reward is waiting! Log in between ' || to_char(pl.start_day, 'FMDD Mon') || ' and ' || to_char(pl.end_day, 'FMDD Mon') || ' to become eligible. 🪙'
                    || public.lcl_c4(pl.amount) || ' gold will be shared among eligible fans from ' || to_char(pl.pay_day, 'FMDD Mon') || '.' end,
          'account.html?tab=rewards', 'pool-open:' || pl.id);
      end if;
      -- last day reminder (multi-day events) for fans not yet eligible
      if pl.end_day > pl.start_day and today = pl.end_day and ist_h >= 12 then
        n := n + public.lcl_notify_many(array(select u from public.lcl_fans() u where not exists (select 1 from public.lcl_logins l where l.user_id = u and l.day between pl.start_day and pl.end_day)),
          'festival', '⏳ Last day to qualify!', pl.title || ': log in today to share 🪙' || public.lcl_c4(pl.amount) || ' gold.', 'account.html?tab=rewards', 'pool-last:' || pl.id, 'high');
      end if;
      -- distribution day: each eligible fan who has not collected yet
      if pl.pay_day is not null and today between pl.pay_day and pl.pay_day + 3 then
        select sum(e.entries) into tot from public.lcl_pool_entries(pl) e;
        for s in select e.user_id, e.entries from public.lcl_pool_entries(pl) e
                 where not exists (select 1 from public.lcl_pool_claims c where c.pool_id = pl.id and c.user_id = e.user_id) loop
          n := n + coalesce((select 1 from (select public.lcl_notify(s.user_id, case when pl.kind in ('birthday', 'anniversary') then 'birthday' else 'festival' end,
            '🎁 Your reward is ready!', pl.title || ' — your share of 🪙' || public.lcl_c4(floor(pl.amount * s.entries / nullif(tot, 0) * 10000) / 10000)
            || ' gold is waiting. Open LCL to collect it.', 'account.html?tab=rewards', 'pool-pay:' || pl.id, 'high') z) q where z is not null), 0);
        end loop;
      end if;
    end loop;
  end if;

  -- website survey (2–11 Jan): opening, middle reminder, final day — never after a fan submits
  if now() >= sv_open and now() < sv_end and ist_h between 10 and 20 then
    n := n + public.lcl_notify_many(array(select u from public.lcl_fans() u where not exists (select 1 from public.lcl_survey sv where sv.user_id = u)), 'website',
      case when today = (sv_end at time zone 'Asia/Kolkata')::date - 1 then '⭐ Last day for the survey!' else '⭐ Your opinion matters!' end,
      'Help us improve Legendary Cricket League: rate the website design, fantasy, predictions, auction, performance and overall experience, and share your suggestions.',
      'account.html?survey=1',
      case when today = (sv_end at time zone 'Asia/Kolkata')::date - 1 then 'sv-last' when today >= (sv_open at time zone 'Asia/Kolkata')::date + 4 then 'sv-rem' else 'sv-open' end);
  end if;

  -- Top 4 picks: closing reminder (6 h) and visible to all after the lock
  select value into v from public.app_settings where key = 'top4';
  if v is not null and (v ->> 'lock_at') is not null then
    if coalesce((v ->> 'open')::boolean, false) and now() >= (v ->> 'lock_at')::timestamptz - interval '6 hours' and now() < (v ->> 'lock_at')::timestamptz then
      n := n + public.lcl_notify_many(array(select u from public.lcl_fans() u where not exists (select 1 from public.top4_picks t where t.user_id = u and t.season = v ->> 'season')),
        'prediction', '⏰ Top 4 picks close soon!', 'Choose your Top 4 teams before ' || public.lcl_ist_time((v ->> 'lock_at')::timestamptz) || '.',
        'account.html?tab=top4', 't4close:' || coalesce(v ->> 'lock_at', ''), 'high');
    end if;
    if now() >= (v ->> 'lock_at')::timestamptz and now() < (v ->> 'lock_at')::timestamptz + interval '1 day' and exists (select 1 from public.top4_picks) then
      n := n + public.lcl_notify_many(array(select public.lcl_fans()), 'prediction', '🔓 Top 4 picks unlocked!',
        'Everyone''s Top 4 picks are now visible.', 'account.html?tab=top4', 't4open:' || coalesce(v ->> 'lock_at', ''));
    end if;
  end if;

  -- admin scheduled notifications that are due
  for s in select * from public.scheduled_notifications where status = 'scheduled' and send_at <= now() order by send_at loop
    k := public.lcl_notify_many(array(select public.lcl_audience(s.audience, s.target_ids)), s.category, s.title, s.body, s.url,
      coalesce(s.source, 'sched') || ':' || s.id, s.priority, true, coalesce(s.source, 'sched') || ':' || s.id);
    if s.popup then insert into public.lcl_notices (kind, title, body, ends_at) values (s.category, s.title, s.body, now() + interval '7 days'); end if;
    update public.scheduled_notifications set status = 'sent', sent_at = now(), recipients = k where id = s.id;
    n := n + k;
  end loop;

  -- deliver anything waiting
  if exists (select 1 from public.notifications where push_state = 'pending') then
    perform net.http_post(url := 'https://irowyqudtcthbgjciguy.supabase.co/functions/v1/lcl-push', body := '{}'::jsonb,
      headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 60000);
  end if;
  return n || ' new notification(s)';
end $$;


select 'LCL part 2 installed ✓' as result;
