-- LCL: 8:00 AM India time on every match day, tell admins that today's match posters are ready in the Creative Studio.
-- Safe to run again. Uses the same match list as the player match-day alerts (prediction_matches).
create or replace function public.lcl_notify_admin_posters() returns void
language plpgsql security definer set search_path = public as $$
declare dday date := (now() at time zone 'Asia/Kolkata')::date; games text;
begin
  if extract(hour from now() at time zone 'Asia/Kolkata') < 8 then return; end if;
  select string_agg(initcap(lower(m.team_a)) || ' v ' || initcap(lower(m.team_b)), ' and ' order by m.starts_at) into games
    from public.prediction_matches m where (m.starts_at at time zone 'Asia/Kolkata')::date = dday;
  if games is null then return; end if;
  perform public.lcl_notify(a.id, 'website', '🎨 Today''s match posters are ready',
    games || ' — open the Creative Studio to download and share them.',
    '#/studio', 'posters:' || a.id || ':' || dday, 'normal', true, 'auto')
  from public.profiles a where a.role::text = 'admin' and not coalesce(a.blocked, false);
end $$;
revoke all on function public.lcl_notify_admin_posters() from public, anon, authenticated;
select cron.unschedule('lcl-notify-admin-posters') where exists (select 1 from cron.job where jobname = 'lcl-notify-admin-posters');
select cron.schedule('lcl-notify-admin-posters', '3-59/10 * * * *', 'select public.lcl_notify_admin_posters()');
select 'Match-day poster alerts installed ✓' as result;
