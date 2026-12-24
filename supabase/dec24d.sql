-- LCL · 24 Dec 2026 (fourth): page usage for admins — which pages members open.
-- Only counts per page per day are stored (views, and members who opened it that day); never who opened what.
-- Run once in Supabase → SQL editor, after dec24c.sql. Safe to run again.

create table if not exists public.lcl_page_views (
  day date not null, path text not null, views int not null default 0, members int not null default 0,
  primary key (day, path));
alter table public.lcl_page_views enable row level security;

-- called by the website when a signed-in member opens a page; p_first = first time today on this device
create or replace function public.track_page(p_path text, p_first boolean) returns void
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null then return; end if;
  p_path := left(regexp_replace(lower(coalesce(p_path, '/')), '[^a-z0-9/*_-]', '', 'g'), 60);
  if p_path = '' then p_path := '/'; end if;
  insert into public.lcl_page_views (day, path, views, members) values (d, p_path, 1, case when p_first then 1 else 0 end)
  on conflict (day, path) do update set views = public.lcl_page_views.views + 1, members = public.lcl_page_views.members + case when p_first then 1 else 0 end;
end $$;
revoke all on function public.track_page(text, boolean) from public, anon;
grant execute on function public.track_page(text, boolean) to authenticated;

-- admins: totals per page for the last p_days days (and the days before that, to compare)
create or replace function public.page_usage(p_days int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date; n int := greatest(1, least(coalesce(p_days, 7), 90));
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'since', (select min(day) from public.lcl_page_views),
    'rows', coalesce((select jsonb_agg(x order by x.views desc) from (
      select path, sum(views) filter (where day > d - n) views, sum(members) filter (where day > d - n) members,
             sum(views) filter (where day <= d - n and day > d - 2 * n) before
      from public.lcl_page_views where day > d - 2 * n group by path) x where x.views > 0), '[]'),
    'daily', coalesce((select jsonb_agg(y order by y.day) from (select day, sum(views) views, sum(members) members from public.lcl_page_views where day > d - n group by day) y), '[]'));
end $$;
revoke all on function public.page_usage(int) from public, anon;
grant execute on function public.page_usage(int) to authenticated;

-- keep a year of counts
create or replace function public.lcl_page_views_trim() returns void language sql security definer set search_path = public as $$
  delete from public.lcl_page_views where day < (now() at time zone 'Asia/Kolkata')::date - 366;
$$;
select cron.schedule('lcl-page-views-trim', '17 3 * * 1', 'select public.lcl_page_views_trim()');

select 'LCL 24 Dec (4) installed ✓' as result;
