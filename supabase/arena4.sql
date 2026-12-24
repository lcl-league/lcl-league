-- Challenge Arena 4: daily pick (agree / disagree), "called it!" lines in the match chat, head-to-head record,
-- a limit of 5 challenges per member per match, and the website-is-back alert at 11:00 AM IST on 25 Dec.
-- Run after arena3.sql. Changes no cricket data. Safe to run again.

-- ───────── system lines in chat (no member behind them) ─────────
alter table public.arena_messages alter column user_id drop not null;
alter table public.arena_messages add column if not exists sys boolean not null default false;

-- ───────── 5 challenges per member per match ─────────
create or replace function public.arena_limit_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.arena_challenges where creator = new.creator and match_id = new.match_id and status not in ('cancelled', 'rejected', 'expired')) >= 5 then
    raise exception 'You already have 5 challenges on this match. Cancel one to make another.'; end if;
  return new;
end $$;
drop trigger if exists arena_limit on public.arena_challenges;
create trigger arena_limit before insert on public.arena_challenges for each row execute function public.arena_limit_trg();

-- ───────── "called it!" — a line in the match chat when a challenge is decided ─────────
create or replace function public.arena_calledit_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text; right_n int;
begin
  if new.status <> 'completed' or old.status = 'completed' then return new; end if;
  if new.kind = 'team' then
    select count(*) into right_n from public.arena_supports where challenge_id = new.id and side = case when new.outcome then 'a' else 'b' end;
    t := '🏆 "' || new.statement || '" — ' || case when new.outcome then 'it came true' else 'it didn''t happen' end || '. ' || right_n || ' member' || case when right_n = 1 then '' else 's' end || ' called it right!';
  elsif new.winner is not null then
    t := '🏆 ' || public.arena_name(new.winner) || case when new.winner = new.creator then ' called it! "' else ' was right to doubt it! "' end || new.statement || '"'
      || coalesce(' — ' || (new.actual ->> 'text'), '') || case when coalesce(new.stake, 1) > 1 then ' (double points 🎲)' else '' end;
  else return new; end if;
  insert into public.arena_messages (room, user_id, body, sys) values ('match:' || new.match_id, null, t, true);
  return new;
end $$;
drop trigger if exists arena_calledit on public.arena_challenges;
create trigger arena_calledit after update of status on public.arena_challenges for each row execute function public.arena_calledit_trg();

-- the message list now says which lines are system lines
create or replace function public.arena_sysflag(p jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x || jsonb_build_object('sys', coalesce((select m.sys from public.arena_messages m where m.id = (x ->> 'id')::bigint), false)) order by o), '[]')
  from jsonb_array_elements(p) with ordinality t(x, o) $$;
revoke all on function public.arena_sysflag(jsonb) from public, anon, authenticated;
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'arena_messages_get_base') then
    alter function public.arena_messages_get(text, bigint, int) rename to arena_messages_get_base;
  end if;
end $$;
create or replace function public.arena_messages_get(p_room text, p_before bigint default null, p_limit int default 40) returns jsonb
language sql security definer set search_path = public as $$ select public.arena_sysflag(public.arena_messages_get_base(p_room, p_before, p_limit)) $$;
grant execute on function public.arena_messages_get(text, bigint, int) to authenticated;
revoke all on function public.arena_messages_get_base(text, bigint, int) from public, anon;
grant execute on function public.arena_messages_get_base(text, bigint, int) to authenticated;

-- ───────── head-to-head: me against another member ─────────
create or replace function public.arena_h2h(p_other uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if not public.arena_can() then raise exception 'Not available.'; end if;
  return (select jsonb_build_object('name', public.arena_name(p_other),
      'me', count(*) filter (where status = 'completed' and winner = u), 'them', count(*) filter (where status = 'completed' and winner = p_other),
      'active', count(*) filter (where status in ('pending', 'active', 'awaiting')), 'total', count(*) filter (where status = 'completed'),
      'last', (select jsonb_build_object('id', c2.id, 'statement', c2.statement, 'winner', public.arena_name(c2.winner)) from public.arena_challenges c2
               where c2.status = 'completed' and ((c2.creator = u and c2.opponent = p_other) or (c2.creator = p_other and c2.opponent = u)) order by c2.settled_at desc limit 1))
    from public.arena_challenges where (creator = u and opponent = p_other) or (creator = p_other and opponent = u));
end $$;
grant execute on function public.arena_h2h(uuid) to authenticated;

-- ───────── daily pick: one ready-made call per match, everyone agrees or disagrees ─────────
create table if not exists public.arena_daily (
  id bigint generated always as identity primary key, match_id text not null unique, team_a text, team_b text,
  player text not null, player_name text not null, team text, val int not null, statement text not null,
  closes_at timestamptz not null, status text not null default 'open' check (status in ('open', 'done', 'void')),
  outcome boolean, actual int, created_at timestamptz not null default now(), settled_at timestamptz);
create table if not exists public.arena_daily_votes (
  daily_id bigint not null references public.arena_daily (id) on delete cascade, user_id uuid not null references auth.users (id) on delete cascade,
  agree boolean not null, at timestamptz not null default now(), primary key (daily_id, user_id));
create table if not exists public.arena_daily_auto (id int primary key default 1 check (id = 1), req bigint, last_run timestamptz, last_note text);
insert into public.arena_daily_auto (id) values (1) on conflict do nothing;
alter table public.arena_daily enable row level security;
alter table public.arena_daily_votes enable row level security;
alter table public.arena_daily_auto enable row level security;

create or replace function public.arena_daily_card(d public.arena_daily, u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(d) - 'settled_at' || jsonb_build_object(
    'agree', (select count(*) from public.arena_daily_votes v where v.daily_id = d.id and v.agree),
    'disagree', (select count(*) from public.arena_daily_votes v where v.daily_id = d.id and not v.agree),
    'mine', (select v.agree from public.arena_daily_votes v where v.daily_id = d.id and v.user_id = u)) $$;
revoke all on function public.arena_daily_card(public.arena_daily, uuid) from public, anon, authenticated;

-- open picks + the last few decided ones, and my record
create or replace function public.arena_daily_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if not public.arena_can() then raise exception 'Not available.'; end if;
  return jsonb_build_object(
    'open', coalesce((select jsonb_agg(public.arena_daily_card(d, u) order by d.closes_at) from public.arena_daily d where d.status = 'open' and d.closes_at > now()), '[]'),
    'recent', coalesce((select jsonb_agg(public.arena_daily_card(d, u) order by d.closes_at desc) from (select * from public.arena_daily where status = 'done' or (status = 'open' and closes_at <= now()) order by closes_at desc limit 6) d), '[]'),
    'me', (select jsonb_build_object('right', count(*) filter (where v.agree = d.outcome), 'played', count(*)) from public.arena_daily_votes v join public.arena_daily d on d.id = v.daily_id where v.user_id = u and d.status = 'done'),
    'top', coalesce((select jsonb_agg(x order by (x ->> 'right')::int desc) from (select jsonb_build_object('name', public.arena_name(v.user_id), 'right', count(*) filter (where v.agree = d.outcome), 'played', count(*)) x
        from public.arena_daily_votes v join public.arena_daily d on d.id = v.daily_id where d.status = 'done' group by v.user_id order by count(*) filter (where v.agree = d.outcome) desc limit 5) z), '[]'));
end $$;
grant execute on function public.arena_daily_get() to authenticated;

create or replace function public.arena_daily_vote(p_id bigint, p_agree boolean) returns void
language plpgsql security definer set search_path = public as $$
declare d public.arena_daily;
begin
  if not public.arena_can() then raise exception 'Not available.'; end if;
  select * into d from public.arena_daily where id = p_id;
  if d.id is null then raise exception 'Not found.'; end if;
  if d.status <> 'open' or d.closes_at <= now() then raise exception 'This pick has closed — the match has started.'; end if;
  insert into public.arena_daily_votes (daily_id, user_id, agree) values (p_id, auth.uid(), p_agree)
  on conflict (daily_id, user_id) do update set agree = excluded.agree, at = now();
end $$;
grant execute on function public.arena_daily_vote(bigint, boolean) to authenticated;

-- every 15 minutes: make picks for matches in the next 30 hours (the in-form batter of the two teams, from this
-- season's scorecards) and decide closed ones from the official scorecard file
create or replace function public.arena_daily_tick() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare a public.arena_daily_auto; st int; body text; feed jsonb; pm record; best record; d public.arena_daily; r jsonb; ln jsonb; made int := 0; decided int := 0; note text := 'no file';
  norm text;
begin
  select * into a from public.arena_daily_auto where id = 1;
  if a.req is not null then
    select status_code, content into st, body from net._http_response where id = a.req;
    if st = 200 then feed := body::jsonb; note := 'ok'; elsif st is not null then note := 'website answered ' || st; end if;
  end if;
  if feed is not null then
    -- 1. new picks
    for pm in select * from public.prediction_matches m where m.starts_at between now() + interval '1 hour' and now() + interval '30 hours'
               and not exists (select 1 from public.arena_daily x where x.match_id = m.match_id) loop
      select p ->> 'id' pid, p ->> 'name' pname, t ->> 'name' tname, avg((l -> 'r')::text::numeric) av, count(*) n into best
      from jsonb_array_elements(feed -> 'teams') t, jsonb_array_elements(t -> 'players') p, jsonb_array_elements(feed -> 'results') res,
           lateral (select res -> 'lines' -> k l from jsonb_array_elements_text(coalesce(p -> 'keys', '[]') || to_jsonb(p ->> 'id')) k where res -> 'lines' ? k limit 1) z
      where replace(upper(t ->> 'name'), 'GIANTS', 'GAINTS') in (replace(upper(pm.team_a), 'GIANTS', 'GAINTS'), replace(upper(pm.team_b), 'GIANTS', 'GAINTS'))
        and z.l is not null and (coalesce((z.l ->> 'b')::int, 0) > 0 or coalesce((z.l ->> 'out')::boolean, false))
      group by 1, 2, 3 having count(*) >= 2 order by avg((l -> 'r')::text::numeric) desc limit 1;
      if best.pid is null then continue; end if;
      insert into public.arena_daily (match_id, team_a, team_b, player, player_name, team, val, statement, closes_at)
      values (pm.match_id, pm.team_a, pm.team_b, best.pid, best.pname, best.tname, greatest(10, (floor(best.av / 5) * 5)::int),
        initcap(best.pname) || ' will score at least ' || greatest(10, (floor(best.av / 5) * 5)::int) || ' runs', pm.starts_at)
      on conflict (match_id) do nothing;
      made := made + 1;
    end loop;
    -- 2. decide closed picks
    for d in select * from public.arena_daily where status = 'open' and closes_at <= now() loop
      select x into r from jsonb_array_elements(coalesce(feed -> 'results', '[]')) x where x -> 'ids' ? d.match_id limit 1;
      if r is null then
        if d.closes_at < now() - interval '7 days' then update public.arena_daily set status = 'void', settled_at = now() where id = d.id; end if;
        continue;
      end if;
      ln := r -> 'lines' -> d.player;
      if ln is null or not (coalesce((ln ->> 'b')::int, 0) > 0 or coalesce((ln ->> 'out')::boolean, false)) then
        update public.arena_daily set status = 'void', settled_at = now() where id = d.id;
        insert into public.arena_messages (room, user_id, body, sys) values ('match:' || d.match_id, null, '🎯 Daily pick "' || d.statement || '" — no result: ' || initcap(d.player_name) || ' did not bat.', true);
      else
        update public.arena_daily set status = 'done', actual = (ln ->> 'r')::int, outcome = (ln ->> 'r')::int >= d.val, settled_at = now() where id = d.id returning * into d;
        insert into public.arena_messages (room, user_id, body, sys) values ('match:' || d.match_id, null,
          '🎯 Daily pick: ' || initcap(d.player_name) || ' scored ' || d.actual || ' — "' || d.statement || '" ' || case when d.outcome then 'came true' else 'didn''t happen' end || '. '
          || (select count(*) from public.arena_daily_votes v where v.daily_id = d.id and v.agree = d.outcome) || ' of ' || (select count(*) from public.arena_daily_votes v where v.daily_id = d.id) || ' called it right!', true);
      end if;
      decided := decided + 1;
    end loop;
  end if;
  update public.arena_daily_auto set req = net.http_get('https://lcl-league.github.io/lcl-league/data/s09.json?t=' || extract(epoch from now())::bigint),
    last_run = now(), last_note = note || ' · ' || made || ' made · ' || decided || ' decided' where id = 1;
  return note || ' · ' || made || ' made · ' || decided || ' decided';
end $$;
revoke all on function public.arena_daily_tick() from public, anon, authenticated;
select cron.unschedule('lcl-arena-daily') where exists (select 1 from cron.job where jobname = 'lcl-arena-daily');
select cron.schedule('lcl-arena-daily', '3-59/15 * * * *', 'select public.arena_daily_tick()');

-- ───────── one alert to everyone when maintenance ends: 25 Dec 2026, 11:00 AM IST ─────────
create table if not exists public.lcl_once (name text primary key, at timestamptz default now());
alter table public.lcl_once enable row level security;
create or replace function public.lcl_launch_tick() returns text
language plpgsql security definer set search_path = public as $$
declare u uuid; n int := 0;
begin
  if now() < '2026-12-25 11:00+05:30' then return 'waiting'; end if;
  if exists (select 1 from public.lcl_once where name = 'launch-2026-12-25') then
    perform cron.unschedule('lcl-launch'); return 'sent';
  end if;
  insert into public.lcl_once (name) values ('launch-2026-12-25');
  for u in select id from public.profiles loop
    perform public.lcl_notify(u, 'website', '🎄 The LCL website is back — Merry Christmas!',
      'Thanks for waiting. New: 🔥 Challenge Arena — chat with LCL members, challenge each other on real S09 matches, back your side and climb the table. Just for fun, no money.',
      '#/arena', 'launch-2026-12-25', 'high', true, 'launch');
    n := n + 1;
  end loop;
  perform cron.unschedule('lcl-launch');
  return 'sent to ' || n;
end $$;
revoke all on function public.lcl_launch_tick() from public, anon, authenticated;
select cron.unschedule('lcl-launch') where exists (select 1 from cron.job where jobname = 'lcl-launch');
select cron.schedule('lcl-launch', '*/5 * * * *', 'select public.lcl_launch_tick()');

select 'Challenge Arena 4 ready ✓ — launch alert at 11:00 AM IST' as status;
