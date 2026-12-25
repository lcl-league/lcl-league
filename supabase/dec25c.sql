-- Maintenance extended to 2:00 PM IST: the "website is back" alert now goes at 2:00 PM IST instead of 11:00 AM.
create or replace function public.lcl_launch_tick() returns text
language plpgsql security definer set search_path = public as $$
declare u uuid; n int := 0;
begin
  if now() < '2026-12-25 14:00+05:30' then return 'waiting'; end if;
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
select case when exists (select 1 from public.lcl_once where name = 'launch-2026-12-25') then 'Alert was ALREADY sent at 11 AM' else 'Launch alert moved to 2:00 PM IST ✓' end as status;
