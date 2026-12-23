-- LCL: (1) campaigns can run for N days per member, counted from that member's first visit (Nazriya: 7 days);
--      (2) playoff matches get their real teams in predictions/fantasy automatically (no admin visit needed). Safe to run again.
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------- 1. days per member
alter table public.lcl_campaigns add column if not exists show_days int check (show_days is null or show_days between 1 and 365);

drop function if exists public.active_campaigns();
create function public.active_campaigns() returns table (id bigint, title text, body text, lang text, theme text, icon text,
  button_text text, url text, share_text text, later_text text, fab_label text, popup boolean, daily boolean, sort int, updated_at timestamptz, show_days int)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, c.body, c.lang, c.theme, c.icon, c.button_text, c.url, c.share_text, c.later_text, c.fab_label, c.popup, c.daily, c.sort, c.updated_at, c.show_days
  from public.lcl_campaigns c where c.active and c.starts_at <= now() and (c.ends_at is null or c.ends_at > now())
  order by c.sort, c.id $$;
grant execute on function public.active_campaigns() to anon, authenticated;

-- saving keeps show_days (empty = no limit)
create or replace function public.admin_campaign_days(p_id bigint, p_days int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.lcl_campaigns set show_days = p_days, updated_at = updated_at where id = p_id;
end $$;
revoke all on function public.admin_campaign_days(bigint, int) from public, anon;
grant execute on function public.admin_campaign_days(bigint, int) to authenticated;

-- Nazriya's campaign: 7 days for each member, from their first visit
update public.lcl_campaigns set show_days = 7 where url = 'https://youtube.com/@noufinesriscreationzz7206' and show_days is null;

-- ---------------------------------------------------------------- 2. playoff teams into prediction/fantasy matches
create table if not exists public.lcl_fixture_sync (id int primary key default 1 check (id = 1), req bigint, last_run timestamptz, last_note text);
alter table public.lcl_fixture_sync enable row level security;
insert into public.lcl_fixture_sync (id) values (1) on conflict do nothing;

create or replace function public.lcl_sync_fixtures() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare s public.lcl_fixture_sync; st int; body text; f jsonb; n int := 0; note text := 'waiting for the file';
begin
  select * into s from public.lcl_fixture_sync where id = 1;
  if s.req is not null then
    select status_code, content into st, body from net._http_response where id = s.req;
    if st = 200 then
      for f in select * from jsonb_array_elements(coalesce(body::jsonb -> 'fixtures', '[]'::jsonb)) loop
        continue when not coalesce((f ->> 'teams_known')::boolean, false) or (f ->> 'start')::timestamptz < now();
        -- same match id all the way through: only the team names change when the playoff teams are known
        update public.prediction_matches set team_a = f ->> 'a', team_b = f ->> 'b', starts_at = (f ->> 'start')::timestamptz
          where match_id = f ->> 'id' and (team_a is distinct from f ->> 'a' or team_b is distinct from f ->> 'b' or starts_at is distinct from (f ->> 'start')::timestamptz);
        if found then n := n + 1; end if;
        if not exists (select 1 from public.prediction_matches where match_id = f ->> 'id') then
          insert into public.prediction_matches (match_id, title, team_a, team_b, starts_at, open)
          values (f ->> 'id', 'LCL S09 · ' || (f ->> 'title'), f ->> 'a', f ->> 'b', (f ->> 'start')::timestamptz, true);
          n := n + 1;
        end if;
      end loop;
      note := n || ' match(es) updated';
    elsif st is not null then note := 'file not found (' || st || ')';
    end if;
  end if;
  update public.lcl_fixture_sync set req = net.http_get('https://lcl-league.github.io/lcl-league/data/s09.json?t=' || extract(epoch from now())::bigint),
    last_run = now(), last_note = note where id = 1;
  return note;
end $$;
revoke all on function public.lcl_sync_fixtures() from public, anon, authenticated;
select cron.unschedule('lcl-sync-fixtures') where exists (select 1 from cron.job where jobname = 'lcl-sync-fixtures');
select cron.schedule('lcl-sync-fixtures', '6-59/10 * * * *', 'select public.lcl_sync_fixtures()');
select public.lcl_sync_fixtures();

select 'Campaign days + playoff sync installed ✓' as result;
