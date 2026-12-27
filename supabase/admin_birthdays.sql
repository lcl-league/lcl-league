-- Admins only: the next birthdays and wedding anniversaries (from the league's wish list).
-- Members never see dates — this function refuses everyone who is not an admin.
create or replace function public.admin_celebrations_upcoming(p_days int default 60)
returns table (kind text, name text, md text, on_date date, days int, years int, player_key text)
language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query
  with c as (
    select x.kind, x.name, x.md,
      -- next date this MM-DD comes round (29 Feb falls on 28 Feb in other years)
      (select min(d) from (values
          (make_date(extract(year from today)::int, split_part(x.md, '-', 1)::int, least(split_part(x.md, '-', 2)::int, extract(day from (make_date(extract(year from today)::int, split_part(x.md, '-', 1)::int, 1) + interval '1 month - 1 day'))::int))),
          (make_date(extract(year from today)::int + 1, split_part(x.md, '-', 1)::int, least(split_part(x.md, '-', 2)::int, extract(day from (make_date(extract(year from today)::int + 1, split_part(x.md, '-', 1)::int, 1) + interval '1 month - 1 day'))::int)))) v(d)
        where d >= today) as nd
    from public.lcl_celebrations x)
  select c.kind, c.name, c.md, c.nd, (c.nd - today)::int,
    (select (extract(year from c.nd) - extract(year from case when c.kind = 'bday' then p.dob else p.anniv end))::int
       from public.lcl_player_private p where lower(p.name) = lower(c.name) and (case when c.kind = 'bday' then p.dob else p.anniv end) is not null limit 1),
    (select p.player_key from public.lcl_player_private p where lower(p.name) = lower(c.name) limit 1)
  from c where c.nd - today <= greatest(1, least(p_days, 366))
  order by c.nd, c.kind, c.name;
end $$;
revoke all on function public.admin_celebrations_upcoming(int) from public, anon;
grant execute on function public.admin_celebrations_upcoming(int) to authenticated;
select count(*) as wishes_on_the_list from public.lcl_celebrations;
