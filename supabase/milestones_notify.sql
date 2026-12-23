-- LCL: tell every admin when a player reaches a career milestone (runs, wickets, fours, sixes, matches).
-- Every 10 minutes Supabase reads data/milestones.json from the website (written when scorecards are imported).
-- The first run only remembers the milestones that already exist, so nobody gets old alerts. Safe to run again.
create extension if not exists pg_net with schema extensions;
create table if not exists public.lcl_milestone_seen (id text primary key, seen_at timestamptz not null default now());
alter table public.lcl_milestone_seen enable row level security;
create table if not exists public.lcl_milestone_state (id int primary key default 1 check (id = 1), req bigint, primed boolean not null default false, last_run timestamptz, last_note text);
alter table public.lcl_milestone_state enable row level security;
insert into public.lcl_milestone_state (id) values (1) on conflict do nothing;

create or replace function public.lcl_milestones_check() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare s public.lcl_milestone_state; st int; body text; feed jsonb; fresh jsonb; n int := 0; ttl text; msg text; note text := 'waiting for the file';
begin
  select * into s from public.lcl_milestone_state where id = 1;
  if s.req is not null then
    select status_code, content into st, body from net._http_response where id = s.req;
    if st = 200 then
      feed := body::jsonb;
      select coalesce(jsonb_agg(a order by a->>'d' desc, (a->>'v')::int desc), '[]'::jsonb) into fresh
        from jsonb_array_elements(coalesce(feed->'achieved', '[]'::jsonb)) a
        where not exists (select 1 from public.lcl_milestone_seen x where x.id = a->>'id');
      n := jsonb_array_length(fresh);
      insert into public.lcl_milestone_seen (id) select a->>'id' from jsonb_array_elements(fresh) a on conflict do nothing;
      if n > 0 and s.primed then
        if n = 1 then
          ttl := '🎉 Milestone: ' || (fresh->0->>'n') || ' — ' || (fresh->0->>'v') || ' ' || (fresh->0->>'label');
          msg := (fresh->0->>'n') || ' reached ' || (fresh->0->>'v') || ' career ' || (fresh->0->>'label') || coalesce(' in ' || nullif(fresh->0->>'vs', ''), '') || '. Make a poster or congratulate them!';
        else
          ttl := '🎉 ' || n || ' new player milestones';
          select string_agg((a->>'n') || ' ' || (a->>'v') || ' ' || (a->>'label'), ', ') into msg from (select a from jsonb_array_elements(fresh) a limit 4) z;
          if n > 4 then msg := msg || ' and ' || (n - 4) || ' more'; end if;
        end if;
        perform public.lcl_notify(p.id, 'website', ttl, msg, '#/milestones', 'milestone:' || p.id || ':' || md5(fresh::text), 'normal', true, 'auto')
          from public.profiles p where p.role::text = 'admin' and not coalesce(p.blocked, false);
        note := n || ' new milestone(s), admins told';
      else
        note := case when s.primed then 'nothing new' else 'first run: remembered ' || n || ' existing milestones' end;
      end if;
      update public.lcl_milestone_state set primed = true where id = 1;
    elsif st is not null then note := 'file not found (' || st || ')';
    end if;
  end if;
  update public.lcl_milestone_state set req = net.http_get('https://lcl-league.github.io/lcl-league/data/milestones.json?t=' || extract(epoch from now())::bigint),
    last_run = now(), last_note = note where id = 1;
  return note;
end $$;
revoke all on function public.lcl_milestones_check() from public, anon, authenticated;

select cron.unschedule('lcl-milestones') where exists (select 1 from cron.job where jobname = 'lcl-milestones');
select cron.schedule('lcl-milestones', '4-59/10 * * * *', 'select public.lcl_milestones_check()');
select public.lcl_milestones_check();
select 'Milestone alerts for admins installed ✓' as result;
