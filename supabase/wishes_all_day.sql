-- Birthday / anniversary wishes show for the whole of the member's own day (00:00–23:59 on their phone),
-- wherever they are (India, UAE, …). The website gets the names for yesterday, today and tomorrow (India date)
-- and each phone keeps only the ones for its own date. Still names only — no years.
create or replace function public.celebrations_near() returns table (kind text, name text, md text)
language sql stable security definer set search_path = public as $$
  select kind, name, md from public.lcl_celebrations
  where md in (to_char((now() at time zone 'Asia/Kolkata') - interval '1 day', 'MM-DD'), to_char(now() at time zone 'Asia/Kolkata', 'MM-DD'),
               to_char((now() at time zone 'Asia/Kolkata') + interval '1 day', 'MM-DD'))
  order by md, kind, name;
$$;
grant execute on function public.celebrations_near() to anon, authenticated;
select count(*) as wishes_today_and_around from public.celebrations_near();
