-- Upgrades (24 Dec): match-night scorecard reminder for admins, Challenge Arena weekly digest,
-- a pinned welcome note in the arena's General chat, and a "first challenge" badge.
-- Run after arena.sql and arena2.sql. Safe to run again.

-- ───────── 1. match-night reminder: 11 PM India time, matches played today with no scorecard yet ─────────
create table if not exists public.lcl_night_watch (id int primary key default 1 check (id = 1), req bigint, asked_on date, done_on date, last_note text, last_run timestamptz);
insert into public.lcl_night_watch (id) values (1) on conflict do nothing;
alter table public.lcl_night_watch enable row level security;

create or replace function public.lcl_night_tick() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare w public.lcl_night_watch; ist timestamp := now() at time zone 'Asia/Kolkata'; d date := (now() at time zone 'Asia/Kolkata')::date;
  st int; body text; done text[]; lst text; k int; a uuid;
begin
  select * into w from public.lcl_night_watch where id = 1;
  if extract(hour from ist) < 23 then return 'before 11 PM'; end if;
  if w.done_on = d then return 'done today'; end if;
  if w.asked_on is distinct from d then
    update public.lcl_night_watch set req = net.http_get('https://lcl-league.github.io/lcl-league/data/s09.json?t=' || extract(epoch from now())::bigint), asked_on = d, last_run = now(), last_note = 'asked' where id = 1;
    return 'asked';
  end if;
  select status_code, content into st, body from net._http_response where id = w.req;
  if st is null then return 'waiting'; end if;
  if st <> 200 then update public.lcl_night_watch set asked_on = null, last_note = 'website answered ' || st where id = 1; return 'retry'; end if;
  done := array(select jsonb_array_elements_text(r -> 'ids') from jsonb_array_elements(coalesce(body::jsonb -> 'results', '[]')) r);
  select count(*), string_agg('• ' || initcap(team_a) || ' v ' || initcap(team_b), E'\n' order by starts_at) into k, lst
  from (select distinct on (starts_at, least(upper(team_a), upper(team_b))) * from public.prediction_matches m
        where (m.starts_at at time zone 'Asia/Kolkata')::date = d and m.starts_at < now() - interval '90 minutes'
          and not (m.match_id = any (done))
          and not exists (select 1 from public.prediction_matches x where x.match_id = any (done) and x.starts_at = m.starts_at and upper(x.team_a) = upper(m.team_b))
        order by starts_at, least(upper(team_a), upper(team_b))) z;
  if k > 0 then
    for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
      perform public.lcl_notify(a, 'website', '🌙 Tonight''s scorecard' || case when k = 1 then '' else 's' end || ' not uploaded yet',
        'Upload the STUMPS report' || case when k = 1 then '' else 's' end || ' so points, Gold, rankings and challenges are settled:' || E'\n' || lst,
        '#/admin', 'night-sc-' || d, 'high', true, 'auto');
    end loop;
  end if;
  update public.lcl_night_watch set done_on = d, last_run = now(), last_note = k || ' missing' where id = 1;
  return k || ' missing';
end $$;
revoke all on function public.lcl_night_tick() from public, anon, authenticated;
select cron.unschedule('lcl-night-watch') where exists (select 1 from cron.job where jobname = 'lcl-night-watch');
select cron.schedule('lcl-night-watch', '7-59/10 * * * *', 'select public.lcl_night_tick()');

-- ───────── 2. Challenge Arena: pinned welcome note + "first challenge" badge ─────────
alter table public.arena_settings add column if not exists welcome text not null default
  '👋 Welcome to the LCL Challenge Arena! Chat, challenge a member on a real S09 match, back your side and climb the leaderboard. Keep it friendly — results come from the official scorecards. Just for fun, no money.';
create or replace function public.arena_welcome() returns text
language sql stable security definer set search_path = public as $$ select case when public.arena_can() then (select welcome from public.arena_settings where id = 1) end $$;
grant execute on function public.arena_welcome() to authenticated;

create or replace function public.arena_badges(u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select
    (select count(*) from public.arena_challenges c where c.creator = u and c.status not in ('cancelled')) made,
    (select count(*) from public.arena_challenges c where c.status = 'completed' and c.winner = u and c.opponent is not null) won,
    (select count(*) from public.arena_points p where p.user_id = u and p.reason = 'predict') picks,
    public.arena_streak(u, true) best,
    (select count(*) from (select least(creator, opponent) a, greatest(creator, opponent) b,
        count(*) filter (where winner = u) w, count(*) filter (where winner is not null and winner <> u) l
      from public.arena_challenges where status = 'completed' and opponent is not null and u in (creator, opponent) group by 1, 2) r where r.w >= 3 and r.w > r.l) rivals)
  select to_jsonb(array_remove(array[case when made >= 1 then 'starter' end,
    case when won >= 1 then 'first' end, case when won >= 5 then 'five' end, case when won >= 10 then 'ten' end,
    case when picks >= 10 then 'predictor' end, case when rivals >= 1 then 'rival' end, case when best >= 5 then 'unbeaten' end], null)) from s $$;
grant execute on function public.arena_badges(uuid) to authenticated;

-- admins can edit the welcome note (Admin → Challenge Arena)
create or replace function public.arena_admin_welcome(p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.arena_settings set welcome = left(btrim(coalesce(p_text, '')), 400), updated_by = auth.uid(), updated_at = now() where id = 1;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'arena_welcome', jsonb_build_object('text', p_text));
end $$;
grant execute on function public.arena_admin_welcome(text) to authenticated;

-- ───────── 3. Challenge Arena weekly digest (last 7 days) ─────────
create or replace function public.arena_week() returns jsonb
language sql stable security definer set search_path = public as $$
  with done as (select * from public.arena_challenges where status = 'completed' and settled_at > now() - interval '7 days')
  select jsonb_build_object(
    'challenges', (select count(*) from public.arena_challenges where created_at > now() - interval '7 days' and status <> 'cancelled'),
    'decided', (select count(*) from done),
    'messages', (select count(*) from public.arena_messages where created_at > now() - interval '7 days' and deleted_at is null),
    'top', (select jsonb_build_object('name', public.arena_name(user_id), 'key', public.arena_key(user_id), 'points', sum(points))
            from public.arena_points where at > now() - interval '7 days' group by user_id order by sum(points) desc limit 1),
    -- biggest upset: the winning side had the fewest backers
    'upset', (select jsonb_build_object('id', c.id, 'statement', c.statement, 'winner', public.arena_name(c.winner),
                'for', (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = case when c.outcome then 'a' else 'b' end),
                'against', (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = case when c.outcome then 'b' else 'a' end))
              from done c where c.winner is not null
                and (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = case when c.outcome then 'b' else 'a' end)
                  > (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = case when c.outcome then 'a' else 'b' end)
              order by (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = case when c.outcome then 'b' else 'a' end)
                     - (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = case when c.outcome then 'a' else 'b' end) desc limit 1),
    'rivalry', (select jsonb_build_object('a', public.arena_name(a), 'b', public.arena_name(b), 'n', n) from (
                  select least(creator, opponent) a, greatest(creator, opponent) b, count(*) n from public.arena_challenges
                  where opponent is not null and created_at > now() - interval '7 days' and status not in ('cancelled', 'rejected', 'expired') group by 1, 2 order by 3 desc limit 1) r)) $$;
revoke all on function public.arena_week() from public, anon;
create or replace function public.arena_week_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin if not public.arena_can() then raise exception 'Not available.'; end if; return public.arena_week(); end $$;
grant execute on function public.arena_week_get() to authenticated;

create table if not exists public.arena_digest_log (week date primary key, sent_at timestamptz default now(), body text);
alter table public.arena_digest_log enable row level security;
-- Tuesdays after 10:15 PM India time (after the new rankings), once a week, only if something happened
create or replace function public.arena_digest_tick() returns text
language plpgsql security definer set search_path = public as $$
declare ist timestamp := now() at time zone 'Asia/Kolkata'; wk date := (now() at time zone 'Asia/Kolkata')::date; w jsonb; b text; u uuid; n int := 0;
begin
  if extract(isodow from ist) <> 2 or (extract(hour from ist) * 60 + extract(minute from ist)) < 22 * 60 + 15 then return 'not now'; end if;
  if exists (select 1 from public.arena_digest_log where week = wk) then return 'sent'; end if;
  w := public.arena_week();
  if coalesce((w ->> 'challenges')::int, 0) = 0 and coalesce((w ->> 'decided')::int, 0) = 0 then
    insert into public.arena_digest_log (week, body) values (wk, 'quiet week'); return 'quiet week'; end if;
  b := (w ->> 'challenges') || ' challenges, ' || (w ->> 'decided') || ' decided this week.'
    || coalesce(' 🏆 Top: ' || (w -> 'top' ->> 'name') || ' (+' || (w -> 'top' ->> 'points') || ').', '')
    || coalesce(' 😮 Upset: "' || (w -> 'upset' ->> 'statement') || '".', '')
    || coalesce(' ⚔️ Rivalry: ' || (w -> 'rivalry' ->> 'a') || ' v ' || (w -> 'rivalry' ->> 'b') || '.', '');
  for u in select p.id from public.profiles p where public.arena_can(p.id) loop
    perform public.lcl_notify(u, 'website', '🔥 Challenge Arena — this week', b, '#/arena?tab=board', 'arena-week-' || wk, 'normal', false, 'arena'); n := n + 1;
  end loop;
  insert into public.arena_digest_log (week, body) values (wk, b);
  return n || ' sent';
end $$;
revoke all on function public.arena_digest_tick() from public, anon, authenticated;
select cron.unschedule('lcl-arena-digest') where exists (select 1 from cron.job where jobname = 'lcl-arena-digest');
select cron.schedule('lcl-arena-digest', '*/15 * * * *', 'select public.arena_digest_tick()');

select 'Upgrades ready ✓' as status;
