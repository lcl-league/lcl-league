-- LCL extras (23 Dec 2026). ONE file, safe to run again.
--  1. Sponsors: logos the admins manage, shown on match posters, the auction TV screen, Quiz Night and Home
--  2. Match photos: admins add photos to any match page
--  3. Season lock: admins lock a finished season; the scorecard job then keeps its records exactly as they are
--  4. Off-season: the date and note for the next season, shown on Home between seasons
--  5. Admin alerts: scorecard still missing 5 days after a match (daily), weekly summary for head admins (Mondays)
-- Images go to the private "lcl-media" bucket: only signed-in members can see them.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- ───────────────────────── media bucket ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lcl-media', 'lcl-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
drop policy if exists "lcl media: read" on storage.objects;
create policy "lcl media: read" on storage.objects for select to authenticated using (bucket_id = 'lcl-media');
drop policy if exists "lcl media: admin upload" on storage.objects;
create policy "lcl media: admin upload" on storage.objects for insert to authenticated with check (bucket_id = 'lcl-media' and public.is_admin());
drop policy if exists "lcl media: admin delete" on storage.objects;
create policy "lcl media: admin delete" on storage.objects for delete to authenticated using (bucket_id = 'lcl-media' and public.is_admin());

-- ───────────────────────── 1. sponsors ─────────────────────────
create table if not exists public.lcl_sponsors (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 80),
  logo_path text,
  link text,
  spots text[] not null default array['posters', 'auction', 'quiz', 'home'],
  active boolean not null default true,
  starts_on date, ends_on date,
  sort int not null default 0,
  created_at timestamptz not null default now());
alter table public.lcl_sponsors enable row level security;   -- reached only through the functions below

-- sponsors showing today (members only)
create or replace function public.sponsors_active() returns table (id bigint, name text, logo_path text, link text, spots text[])
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.logo_path, s.link, s.spots from public.lcl_sponsors s
  where s.active and auth.uid() is not null
    and (s.starts_on is null or s.starts_on <= (now() at time zone 'Asia/Kolkata')::date)
    and (s.ends_on is null or s.ends_on >= (now() at time zone 'Asia/Kolkata')::date)
  order by s.sort, s.id;
$$;
revoke all on function public.sponsors_active() from public, anon;
grant execute on function public.sponsors_active() to authenticated;

create or replace function public.admin_sponsors() returns setof public.lcl_sponsors
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select * from public.lcl_sponsors order by sort, id;
end $$;

create or replace function public.admin_sponsor_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare k bigint := nullif(p ->> 'id', '')::bigint; sp text[];
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'Please enter the sponsor name.'; end if;
  if coalesce(p ->> 'link', '') <> '' and (p ->> 'link') !~* '^https?://' then raise exception 'The link must start with https://'; end if;
  if coalesce(p ->> 'logo_path', '') <> '' and (p ->> 'logo_path') !~ '^sponsors/[A-Za-z0-9._-]+$' then raise exception 'Invalid logo file.'; end if;
  sp := array(select x from jsonb_array_elements_text(coalesce(p -> 'spots', '[]')) x where x in ('posters', 'auction', 'quiz', 'home'));
  if k is null then
    insert into public.lcl_sponsors (name, logo_path, link, spots, active, starts_on, ends_on, sort)
    values (trim(p ->> 'name'), nullif(p ->> 'logo_path', ''), nullif(p ->> 'link', ''), sp, coalesce((p ->> 'active')::boolean, true),
            nullif(p ->> 'starts_on', '')::date, nullif(p ->> 'ends_on', '')::date, coalesce((p ->> 'sort')::int, 0)) returning id into k;
  else
    update public.lcl_sponsors set name = trim(p ->> 'name'), logo_path = nullif(p ->> 'logo_path', ''), link = nullif(p ->> 'link', ''), spots = sp,
      active = coalesce((p ->> 'active')::boolean, true), starts_on = nullif(p ->> 'starts_on', '')::date, ends_on = nullif(p ->> 'ends_on', '')::date,
      sort = coalesce((p ->> 'sort')::int, 0) where id = k;
    if not found then raise exception 'Sponsor not found.'; end if;
  end if;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'sponsor_save', jsonb_build_object('id', k, 'name', p ->> 'name'));
  return k;
end $$;

create or replace function public.admin_sponsor_delete(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare lp text;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  delete from public.lcl_sponsors where id = p_id returning logo_path into lp;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'sponsor_delete', jsonb_build_object('id', p_id));
  return lp;   -- the page removes the logo file
end $$;

-- ───────────────────────── 2. match photos ─────────────────────────
create table if not exists public.lcl_match_photos (
  id bigint generated always as identity primary key,
  match_id text not null,
  path text not null unique,
  caption text check (caption is null or length(caption) <= 200),
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now());
create index if not exists lcl_match_photos_match on public.lcl_match_photos (match_id, id);
alter table public.lcl_match_photos enable row level security;

create or replace function public.match_photos(p_match text) returns table (id bigint, path text, caption text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select id, path, caption, created_at from public.lcl_match_photos where match_id = p_match and auth.uid() is not null order by id;
$$;
revoke all on function public.match_photos(text) from public, anon;
grant execute on function public.match_photos(text) to authenticated;

-- which matches have photos (for a small camera mark on match cards)
create or replace function public.match_photo_counts() returns table (match_id text, n int)
language sql stable security definer set search_path = public as $$
  select match_id, count(*)::int from public.lcl_match_photos where auth.uid() is not null group by match_id;
$$;
revoke all on function public.match_photo_counts() from public, anon;
grant execute on function public.match_photo_counts() to authenticated;

create or replace function public.admin_match_photo_add(p_match text, p_path text, p_caption text) returns bigint
language plpgsql security definer set search_path = public as $$
declare k bigint;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_path !~ '^matches/[A-Za-z0-9._-]+$' then raise exception 'Invalid file.'; end if;
  if (select count(*) from public.lcl_match_photos where match_id = p_match) >= 30 then raise exception 'A match can have up to 30 photos.'; end if;
  insert into public.lcl_match_photos (match_id, path, caption, added_by) values (p_match, p_path, nullif(left(trim(coalesce(p_caption, '')), 200), ''), auth.uid()) returning id into k;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'match_photo_add', jsonb_build_object('id', k, 'match', p_match));
  return k;
end $$;

create or replace function public.admin_match_photo_remove(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare pth text; mid text;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  delete from public.lcl_match_photos where id = p_id returning path, match_id into pth, mid;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'match_photo_remove', jsonb_build_object('id', p_id, 'match', mid));
  return pth;
end $$;

-- ───────────────────────── 3. season lock ─────────────────────────
create table if not exists public.lcl_season_locks (
  tour_key text primary key,
  name text not null,
  raws text[] not null,            -- the tournament names exactly as written on the scorecards
  matches int not null default 0,
  locked_at timestamptz not null default now(),
  locked_by uuid references public.profiles(id) on delete set null);
alter table public.lcl_season_locks enable row level security;

-- the website's scorecard job (GitHub) reads this list; it holds only tournament names
create or replace function public.season_locks() returns table (tour_key text, name text, raws text[], matches int, locked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select tour_key, name, raws, matches, locked_at from public.lcl_season_locks order by locked_at;
$$;
grant execute on function public.season_locks() to anon, authenticated;

create or replace function public.admin_season_lock(p_key text, p_name text, p_raws text[], p_matches int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if coalesce(array_length(p_raws, 1), 0) = 0 then raise exception 'No scorecards found for this season.'; end if;
  insert into public.lcl_season_locks (tour_key, name, raws, matches, locked_by) values (p_key, p_name, p_raws, coalesce(p_matches, 0), auth.uid())
  on conflict (tour_key) do nothing;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'season_lock', jsonb_build_object('tour', p_key, 'name', p_name, 'matches', p_matches));
end $$;

-- unlocking needs the head admin
create or replace function public.admin_season_unlock(p_key text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_head_admin() then raise exception 'Only the head admin can unlock a season.'; end if;
  delete from public.lcl_season_locks where tour_key = p_key;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'season_unlock', jsonb_build_object('tour', p_key));
end $$;

-- ───────────────────────── 4. off-season ─────────────────────────
create table if not exists public.lcl_site_info (
  id int primary key default 1 check (id = 1),
  next_season_on date, next_season_note text,
  updated_at timestamptz not null default now());
alter table public.lcl_site_info enable row level security;
insert into public.lcl_site_info (id) values (1) on conflict do nothing;

create or replace function public.site_info() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('next_season_on', next_season_on, 'next_season_note', next_season_note) from public.lcl_site_info where id = 1 and auth.uid() is not null;
$$;
revoke all on function public.site_info() from public, anon;
grant execute on function public.site_info() to authenticated;

create or replace function public.admin_site_info_set(p_date date, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.lcl_site_info set next_season_on = p_date, next_season_note = nullif(left(trim(coalesce(p_note, '')), 200), ''), updated_at = now() where id = 1;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'next_season', jsonb_build_object('date', p_date, 'note', p_note));
end $$;

-- ───────────────────────── 5. admin alerts ─────────────────────────
create table if not exists public.lcl_admin_watch (
  id int primary key default 1 check (id = 1),
  req bigint, asked_on date, checked_on date, weekly_on date, last_note text, last_run timestamptz);
alter table public.lcl_admin_watch enable row level security;
insert into public.lcl_admin_watch (id) values (1) on conflict do nothing;

-- pure part (testable): which season matches started 5+ days ago and still have no scorecard, given the ids in the results file
create or replace function public.lcl_overdue_scorecards(p_done text[], p_days int default 5)
returns table (match_id text, title text, team_a text, team_b text, starts_at timestamptz)
language sql stable security definer set search_path = public as $$
  select distinct on (m.starts_at, least(upper(m.team_a), upper(m.team_b)), greatest(upper(m.team_a), upper(m.team_b)))
         m.match_id, m.title, m.team_a, m.team_b, m.starts_at from public.prediction_matches m
  where m.starts_at < now() - make_interval(days => p_days) and m.starts_at > now() - interval '60 days'
    and not (m.match_id = any (coalesce(p_done, '{}')))
    -- the same fixture can be listed under both team orders; skip a row whose mirror has a result
    and not exists (select 1 from public.prediction_matches x where x.match_id = any (coalesce(p_done, '{}'))
                    and x.starts_at = m.starts_at and upper(x.team_a) = upper(m.team_b) and upper(x.team_b) = upper(m.team_a))
  order by m.starts_at, least(upper(m.team_a), upper(m.team_b)), greatest(upper(m.team_a), upper(m.team_b)), m.match_id;
$$;
revoke all on function public.lcl_overdue_scorecards(text[], int) from public, anon, authenticated;

create or replace function public.lcl_admin_summary_send(p_done text[]) returns int
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date; a record; n int := 0; body text;
  mem int; gin numeric; gout numeric; pend int; links int := 0; edits int := 0; reps int := 0; fb int := 0;
begin
  select count(*) into mem from public.profiles where created_at > now() - interval '7 days';
  select coalesce(sum(delta) filter (where delta > 0 and reason not in ('refund', 'win', 'challenge', 'contest')), 0),
         coalesce(-sum(delta) filter (where delta < 0), 0) into gin, gout
    from public.lcl_coin_log where created_at > now() - interval '7 days';
  select count(*) into pend from public.lcl_overdue_scorecards(p_done, 1);
  if to_regclass('public.lcl_player_links') is not null then execute 'select count(*) from public.lcl_player_links where status = ''pending''' into links; end if;
  if to_regclass('public.lcl_player_edits') is not null then execute 'select count(*) from public.lcl_player_edits where status = ''pending''' into edits; end if;
  if to_regclass('public.lcl_quiz_reports') is not null then execute 'select count(*) from public.lcl_quiz_reports where status = ''open''' into reps; end if;
  if to_regclass('public.lcl_feedback') is not null then execute 'select count(*) from public.lcl_feedback where status = ''new''' into fb; end if;
  body := '👥 ' || mem || ' new member' || case when mem = 1 then '' else 's' end || E'\n'
       || '🪙 ' || round(gin, 1) || ' Gold given out (gifts, rewards, mining) · ' || round(gout, 1) || ' spent' || E'\n'
       || '📄 ' || pend || ' scorecard' || case when pend = 1 then '' else 's' end || ' still to upload' || E'\n'
       || '📝 Waiting for you: ' || links || ' player link' || case when links = 1 then '' else 's' end || ', ' || edits || ' profile update' || case when edits = 1 then '' else 's' end
       || ', ' || reps || ' quiz report' || case when reps = 1 then '' else 's' end || ', ' || fb || ' new feedback';
  for a in select id from public.profiles where role::text = 'admin' and head_admin and not coalesce(blocked, false) loop
    perform public.lcl_notify(a.id, 'website', '📊 LCL weekly summary', body, '/admin', 'weekly-' || d, 'normal', true, 'auto');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.lcl_admin_summary_send(text[]) from public, anon, authenticated;

create or replace function public.lcl_admin_overdue_send(p_done text[]) returns int
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date; a record; lst text; k int;
begin
  select count(*), string_agg('• ' || initcap(team_a) || ' v ' || initcap(team_b) || ' (' || to_char(starts_at at time zone 'Asia/Kolkata', 'FMDD Mon') || ')', E'\n' order by starts_at)
    into k, lst from public.lcl_overdue_scorecards(p_done, 5);
  if k = 0 then return 0; end if;
  for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
    perform public.lcl_notify(a.id, 'website', '📄 Scorecard' || case when k = 1 then '' else 's' end || ' overdue (5+ days)',
      'Please upload the STUMPS report' || case when k = 1 then '' else 's' end || ' for:' || E'\n' || lst, '/admin', 'sc-late-' || d, 'high', true, 'auto');
  end loop;
  return k;
end $$;
revoke all on function public.lcl_admin_overdue_send(text[]) from public, anon, authenticated;

-- every 10 minutes: from 9 AM India time, fetch the results file once a day, then send the alerts
create or replace function public.lcl_admin_watch_tick() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare w public.lcl_admin_watch; ist timestamp := now() at time zone 'Asia/Kolkata'; d date := (now() at time zone 'Asia/Kolkata')::date;
  st int; body text; done text[]; note text := 'waiting'; k int;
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
    if now() - w.last_run > interval '2 hours' then update public.lcl_admin_watch set asked_on = null where id = 1; end if;   -- ask again
    return 'no answer yet';
  end if;
  if st <> 200 then update public.lcl_admin_watch set asked_on = null, last_note = 'website answered ' || st, last_run = now() where id = 1; return 'website answered ' || st; end if;
  done := array(select jsonb_array_elements_text(r -> 'ids') from jsonb_array_elements(coalesce(body::jsonb -> 'results', '[]')) r);
  k := public.lcl_admin_overdue_send(done);
  note := k || ' overdue';
  if extract(isodow from ist) = 1 and w.weekly_on is distinct from d then
    perform public.lcl_admin_summary_send(done);
    update public.lcl_admin_watch set weekly_on = d where id = 1;
    note := note || ' · weekly summary sent';
  end if;
  update public.lcl_admin_watch set checked_on = d, last_note = note, last_run = now() where id = 1;
  return note;
end $$;
revoke all on function public.lcl_admin_watch_tick() from public, anon, authenticated;

select cron.schedule('lcl-admin-watch', '5-59/10 * * * *', 'select public.lcl_admin_watch_tick()');

select 'LCL extras installed ✓' as result;
