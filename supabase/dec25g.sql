-- 25 Dec (g): captains' team announcements, umpire-duty reminders, a morning missing-scorecard reminder to admins,
-- and a monthly admin summary. Changes no cricket data. Safe to run again.

-- S09 teams, codes and captains (update when a captain changes: admins can edit this table in Supabase)
create table if not exists public.lcl_teams (code text primary key, name text not null, captain_key text, captain_name text);
alter table public.lcl_teams enable row level security;
insert into public.lcl_teams (code, name, captain_key, captain_name) values
 ('CSK','CHENNAI SUPER KINGS','vipin','Vipin'), ('DC','DELHI CAPITALS','vishnu leo','Vishnu Leo'), ('GT','GUJARAT TITANS','mohammed jaseel','Mohammed Jaseel'),
 ('KKR','KOLKATA KNIGHT RIDERS','john','John'), ('LSG','LUCKNOW SUPER GAINTS','shoukath ali lcl','Shoukath Ali Lcl'), ('MI','MUMBAI INDIANS','gowrinadh','Gowrinadh'),
 ('PBKS','PUNJAB KINGS','fasal','Fasal'), ('PK','PUNJAB KINGS','fasal','Fasal'), ('RR','RAJASTHAN ROYALS','sreerag lcl','Sreerag Lcl'),
 ('RCB','ROYAL CHALLENGERS BANGALORE','aji p jose','Aji P Jose'), ('SRH','SUNRISERS HYDERABAD','sree raj lcl','Sree Raj Lcl'), ('SH','SUNRISERS HYDERABAD','sree raj lcl','Sree Raj Lcl')
on conflict (code) do update set name = excluded.name, captain_key = excluded.captain_key, captain_name = excluded.captain_name;

-- members linked to a team's players, and its captain's account
create or replace function public.lcl_team_members(p_team text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select user_id from public.lcl_player_links where status = 'approved'
    and (upper(team) = upper(p_team) or upper(team) in (select code from public.lcl_teams where upper(name) = upper(p_team))) $$;
create or replace function public.lcl_team_captain(p_team text) returns uuid
language sql stable security definer set search_path = public as $$
  select l.user_id from public.lcl_player_links l join public.lcl_teams t on upper(t.name) = upper(p_team) and l.player_key = t.captain_key
  where l.status = 'approved' limit 1 $$;
revoke all on function public.lcl_team_members(text) from public, anon, authenticated;
revoke all on function public.lcl_team_captain(text) from public, anon, authenticated;

-- ───────── 1. captain's announcement: pinned in the team room, alert to the team ─────────
create table if not exists public.arena_team_notes (team text primary key, body text not null, by uuid, at timestamptz not null default now());
alter table public.arena_team_notes enable row level security;
create or replace function public.team_note_get(p_team text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('note', (select jsonb_build_object('body', body, 'at', at, 'by', public.arena_name(by)) from public.arena_team_notes where team = upper(p_team)),
    'can', public.is_admin() or public.lcl_team_captain(p_team) = auth.uid(),
    'captain', (select initcap(captain_name) from public.lcl_teams where upper(name) = upper(p_team) limit 1)) $$;
grant execute on function public.team_note_get(text) to authenticated;
create or replace function public.team_note_set(p_team text, p_body text, p_alert boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare b text := public.arena_clean(p_body); u uuid; me text := public.arena_name(auth.uid()); n int := 0;
begin
  if not (public.is_admin() or public.lcl_team_captain(p_team) = auth.uid()) then raise exception 'Only the team captain or an admin can post the team announcement.'; end if;
  if b is null or length(b) = 0 then delete from public.arena_team_notes where team = upper(p_team); return; end if;
  if length(b) > 500 then raise exception 'Keep it under 500 characters.'; end if;
  insert into public.arena_team_notes (team, body, by) values (upper(p_team), b, auth.uid())
  on conflict (team) do update set body = excluded.body, by = excluded.by, at = now();
  insert into public.arena_messages (room, user_id, body) values ('team:' || upper(p_team), auth.uid(), '📢 ' || b);
  if p_alert then
    for u in select x from public.lcl_team_members(p_team) x where x <> auth.uid() loop
      perform public.lcl_notify(u, 'website', '📢 ' || initcap(p_team) || ' — captain''s message', me || ': ' || left(b, 180), '#/arena?tab=chat&room=team:' || upper(p_team),
        'team-note:' || upper(p_team) || ':' || extract(epoch from now())::bigint, 'high', true, 'team');
      n := n + 1;
    end loop;
  end if;
end $$;
grant execute on function public.team_note_set(text, text, boolean) to authenticated;

-- ───────── 2. umpire duty: 3 hours before, to the umpiring team's linked players and captain ─────────
create table if not exists public.lcl_ump_auto (id int primary key default 1 check (id = 1), req bigint, last_run timestamptz, last_note text);
insert into public.lcl_ump_auto (id) values (1) on conflict do nothing;
create table if not exists public.lcl_ump_log (match_id text primary key, at timestamptz default now());
alter table public.lcl_ump_auto enable row level security; alter table public.lcl_ump_log enable row level security;
create or replace function public.lcl_umpire_tick() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare a public.lcl_ump_auto; st int; body text; f jsonb; ts timestamptz; tm text; u uuid; n int := 0; note text := 'no file';
begin
  select * into a from public.lcl_ump_auto where id = 1;
  if a.req is not null then
    select status_code, content into st, body from net._http_response where id = a.req;
    if st = 200 then note := 'ok';
      for f in select x from jsonb_array_elements(body::jsonb) x where coalesce(x ->> 'umpire', '') <> '' and x ->> 'tournament' ilike '%season 9%' loop
        begin ts := ((f ->> 'date') || ' ' || (f ->> 'time'))::timestamp at time zone 'Asia/Kolkata'; exception when others then continue; end;
        continue when ts not between now() + interval '165 minutes' and now() + interval '195 minutes';
        continue when exists (select 1 from public.lcl_ump_log where match_id = f ->> 'id');
        insert into public.lcl_ump_log (match_id) values (f ->> 'id');
        select name into tm from public.lcl_teams where code = upper(f ->> 'umpire');
        continue when tm is null;
        for u in select distinct x from (select public.lcl_team_members(tm) x union select public.lcl_team_captain(tm)) z where x is not null loop
          perform public.lcl_notify(u, 'website', '🧑‍⚖️ Umpire duty today: ' || initcap(tm),
            'Your team umpires ' || initcap(f ->> 'a') || ' v ' || initcap(f ->> 'b') || ' at ' || (f ->> 'time') || ' India time. Please be ready a few minutes early.',
            '#/umpires', 'ump:' || (f ->> 'id'), 'high', true, 'team');
          n := n + 1;
        end loop;
      end loop;
      note := note || ' · ' || n || ' sent';
    elsif st is not null then note := 'website answered ' || st; end if;
  end if;
  update public.lcl_ump_auto set req = net.http_get('https://lcl-league.github.io/lcl-league/data/fixtures.json?t=' || extract(epoch from now())::bigint), last_run = now(), last_note = note where id = 1;
  return note;
end $$;
revoke all on function public.lcl_umpire_tick() from public, anon, authenticated;
select cron.unschedule('lcl-umpire') where exists (select 1 from cron.job where jobname = 'lcl-umpire');
select cron.schedule('lcl-umpire', '4-59/10 * * * *', 'select public.lcl_umpire_tick()');

-- ───────── 3. scorecard chase: next morning 10 AM IST, one reminder to the admins (not the captains) ─────────
create table if not exists public.lcl_chase_auto (id int primary key default 1 check (id = 1), req bigint, asked_on date, sent_on date, last_note text);
insert into public.lcl_chase_auto (id) values (1) on conflict do nothing;
alter table public.lcl_chase_auto enable row level security;
create or replace function public.lcl_chase_tick() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare a public.lcl_chase_auto; ist timestamp := now() at time zone 'Asia/Kolkata'; d date := (now() at time zone 'Asia/Kolkata')::date;
  st int; body text; done text[]; k int; lst text; u uuid;
begin
  select * into a from public.lcl_chase_auto where id = 1;
  if extract(hour from ist) < 10 then return 'before 10 AM'; end if;
  if a.sent_on = d then return 'sent today'; end if;
  if a.asked_on is distinct from d then
    update public.lcl_chase_auto set req = net.http_get('https://lcl-league.github.io/lcl-league/data/s09.json?t=' || extract(epoch from now())::bigint), asked_on = d where id = 1;
    return 'asked';
  end if;
  select status_code, content into st, body from net._http_response where id = a.req;
  if st is null then return 'waiting'; end if;
  if st <> 200 then update public.lcl_chase_auto set asked_on = null, last_note = 'website answered ' || st where id = 1; return 'retry'; end if;
  done := array(select jsonb_array_elements_text(r -> 'ids') from jsonb_array_elements(coalesce(body::jsonb -> 'results', '[]')) r);
  select count(*), string_agg(initcap(o.team_a) || ' v ' || initcap(o.team_b) || ' (' || to_char(o.starts_at at time zone 'Asia/Kolkata', 'DD Mon') || ')', ', ' order by o.starts_at)
    into k, lst from public.lcl_overdue_scorecards(done, 0) o where o.starts_at < now() - interval '12 hours' and o.starts_at > now() - interval '6 days';
  if k > 0 then
    for u in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
      perform public.lcl_notify(u, 'website', '📄 ' || k || ' scorecard' || case when k = 1 then '' else 's' end || ' still missing',
        'Not on the website yet: ' || lst || '. Ask the scorer for the STUMPS Match Report PDF and upload it on the admin page.',
        '/admin', 'chase:' || d, 'normal', true, 'admin');
    end loop;
  end if;
  update public.lcl_chase_auto set sent_on = d, last_note = k || ' missing' where id = 1;
  return k || ' missing';
end $$;
revoke all on function public.lcl_chase_tick() from public, anon, authenticated;
select cron.unschedule('lcl-chase') where exists (select 1 from cron.job where jobname = 'lcl-chase');
select cron.schedule('lcl-chase', '12-59/15 * * * *', 'select public.lcl_chase_tick()');

-- ───────── 4. monthly admin summary on the 1st (11 AM IST) ─────────
create table if not exists public.lcl_month_admin_log (month text primary key, at timestamptz default now());
alter table public.lcl_month_admin_log enable row level security;
create or replace function public.lcl_month_admin_tick() returns text
language plpgsql security definer set search_path = public as $$
declare ist timestamp := now() at time zone 'Asia/Kolkata'; m0 timestamptz; m1 timestamptz; mo text; t text; a uuid; top text;
begin
  if extract(day from ist) <> 1 or extract(hour from ist) < 11 then return 'not yet'; end if;
  mo := to_char(ist - interval '1 month', 'YYYY-MM');
  if exists (select 1 from public.lcl_month_admin_log where month = mo) then return 'sent'; end if;
  insert into public.lcl_month_admin_log (month) values (mo);
  m1 := date_trunc('month', ist) at time zone 'Asia/Kolkata'; m0 := (date_trunc('month', ist) - interval '1 month') at time zone 'Asia/Kolkata';
  select string_agg(path || ' ' || v, ', ') into top from (select path, sum(views) v from public.lcl_page_views where day >= (m0 at time zone 'Asia/Kolkata')::date and day < (m1 at time zone 'Asia/Kolkata')::date group by 1 order by 2 desc limit 3) z;
  t := (select count(*) from auth.users where created_at >= m0 and created_at < m1) || ' new members · '
    || (select count(*) from public.lcl_player_links where status = 'approved' and decided_at >= m0 and decided_at < m1) || ' players linked · '
    || (select count(*) from public.arena_challenges where created_at >= m0 and created_at < m1) || ' Arena challenges · '
    || (select count(distinct p.user_id) from public.lcl_quiz_players p join public.lcl_quiz_events e on e.id = p.event_id where e.starts_at >= m0 and e.starts_at < m1) || ' quiz players · '
    || coalesce(to_char((select sum(delta) from public.lcl_coin_log where delta > 0 and created_at >= m0 and created_at < m1), 'FM999990.00'), '0') || ' Gold given'
    || coalesce(' · top pages: ' || top, '');
  for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
    perform public.lcl_notify(a, 'website', '📈 LCL in ' || to_char(m0 at time zone 'Asia/Kolkata', 'FMMonth YYYY'), t, '/admin', 'month-admin-' || mo, 'normal', false, 'admin');
  end loop;
  return t;
end $$;
revoke all on function public.lcl_month_admin_tick() from public, anon, authenticated;
select cron.unschedule('lcl-month-admin') where exists (select 1 from cron.job where jobname = 'lcl-month-admin');
select cron.schedule('lcl-month-admin', '25 * 1 * *', 'select public.lcl_month_admin_tick()');

select 'Captain announcements · umpire reminders · scorecard chase · monthly admin summary ✓' as status;
