-- LCL: tell every admin (notification + pop-up) when the #1 batter, bowler or all-rounder changes in any ranking table
-- (each international format and each domestic league), so they can update the posters.
-- Rankings are published every Tuesday 10 PM India time, for matches up to the Saturday before.
-- Every 10 minutes Supabase reads data/rankings_top.json from the website (written when scorecards are imported).
-- The first run only remembers the current #1s, so nobody gets old alerts. Safe to run again.
create extension if not exists pg_net with schema extensions;
create table if not exists public.lcl_rank_top (
  id text primary key, player_key text not null, name text, rating int, as_of date, changed_at timestamptz not null default now());
alter table public.lcl_rank_top enable row level security;
create table if not exists public.lcl_rank_state (id int primary key default 1 check (id = 1), req bigint, primed boolean not null default false, last_run timestamptz, last_note text);
alter table public.lcl_rank_state enable row level security;
insert into public.lcl_rank_state (id) values (1) on conflict do nothing;

-- the Saturday that the currently published table goes up to (same rule as the website)
create or replace function public.lcl_rank_asof() returns date
language plpgsql stable as $$
declare loc timestamp := now() at time zone 'Asia/Kolkata'; back int;
begin
  back := (extract(dow from loc)::int - 2 + 7) % 7;
  if back = 0 and loc::time < time '22:00' then back := 7; end if;
  return loc::date - back - 3;
end $$;

create or replace function public.lcl_rankings_check() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare s public.lcl_rank_state; st int; body text; tops jsonb; a date := public.lcl_rank_asof(); r record; old public.lcl_rank_top;
  lines text[] := '{}'; heads text[] := '{}'; n int := 0; ttl text; msg text; note text := 'waiting for the file';
begin
  select * into s from public.lcl_rank_state where id = 1;
  if s.req is not null then
    select status_code, content into st, body from net._http_response where id = s.req;
    if st = 200 then
      tops := (body::jsonb) -> 'weeks' -> a::text;
      if tops is null then note := 'table for ' || a || ' not in the file yet';
      else
        for r in select key as id, value as v from jsonb_each(tops) order by key loop
          select * into old from public.lcl_rank_top where id = r.id;
          if old.id is null then
            insert into public.lcl_rank_top (id, player_key, name, rating, as_of) values (r.id, r.v ->> 'k', r.v ->> 'n', (r.v ->> 'rating')::int, a);
          elsif old.player_key <> r.v ->> 'k' then
            n := n + 1;
            heads := heads || ((r.v ->> 'n') || ' — ' || (r.v ->> 'table') || ' ' || (r.v ->> 'kind'));
            lines := lines || ('#1 ' || (r.v ->> 'table') || ' ' || (r.v ->> 'kind') || ': ' || (r.v ->> 'n') || ' (' || (r.v ->> 'rating') || ') takes over from ' || coalesce(old.name, 'someone else'));
            update public.lcl_rank_top set player_key = r.v ->> 'k', name = r.v ->> 'n', rating = (r.v ->> 'rating')::int, as_of = a, changed_at = now() where id = r.id;
          else
            update public.lcl_rank_top set rating = (r.v ->> 'rating')::int, as_of = a where id = r.id;
          end if;
        end loop;
        if n > 0 and s.primed then
          ttl := case when n = 1 then '🏆 New #1: ' || heads[1] else '🏆 ' || n || ' new #1s in the rankings' end;
          msg := array_to_string(lines[1:6], '. ') || case when n > 6 then '. And ' || (n - 6) || ' more' else '' end || '. Time to update the posters!';
          perform public.lcl_notify(p.id, 'website', left(ttl, 120), left(msg, 600), '#/rankings', 'ranktop:' || p.id || ':' || a || ':' || md5(array_to_string(lines, '|')), 'high', true, 'auto')
            from public.profiles p where p.role::text = 'admin' and not coalesce(p.blocked, false);
          note := n || ' new #1(s) for ' || a || ', admins told';
        else
          note := case when s.primed then 'no change (' || a || ')' else 'first run: remembered the #1s for ' || a end;
        end if;
        update public.lcl_rank_state set primed = true where id = 1;
      end if;
    elsif st is not null then note := 'file not found (' || st || ')';
    end if;
  end if;
  update public.lcl_rank_state set req = net.http_get('https://lcl-league.github.io/lcl-league/data/rankings_top.json?t=' || extract(epoch from now())::bigint),
    last_run = now(), last_note = note where id = 1;
  return note;
end $$;
revoke all on function public.lcl_rankings_check() from public, anon, authenticated;

select cron.unschedule('lcl-rank-top') where exists (select 1 from cron.job where jobname = 'lcl-rank-top');
select cron.schedule('lcl-rank-top', '6-59/10 * * * *', 'select public.lcl_rankings_check()');
select public.lcl_rankings_check();
select 'Ranking #1 alerts for admins installed ✓ (first check in a few minutes)' as result;
