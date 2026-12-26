-- LCL Match Room for 150+ watchers. Safe to run again.
-- 1) Any change in a match (ball, call, name, line-up, chat, report) sends one tiny "something changed" signal to every phone
--    in that match room, so phones only fetch when something happened (and check slowly as a backup).
-- 2) Background jobs that are not needed rest while a match is on (match timers, reminders and the auction timer keep running).

create or replace function public.mp_push_hint() returns trigger
language plpgsql security definer set search_path = public as $$
declare m bigint; j jsonb;
begin
  j := to_jsonb(coalesce(new, old));
  m := (case when tg_table_name = 'mp_matches' then j ->> 'id' else j ->> 'match_id' end)::bigint;
  if m is null then return null; end if;
  -- one signal per match per database transaction is enough
  if current_setting('lcl.mph_' || m || '_' || tg_table_name, true) = '1' then return null; end if;
  perform set_config('lcl.mph_' || m || '_' || tg_table_name, '1', true);
  begin
    perform realtime.send(jsonb_build_object('t', tg_table_name), 'chg', 'mp-' || m, false);
  exception when others then null;   -- no live signal available: phones keep asking
  end;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['mp_matches','mp_innings','mp_overs','mp_balls','mp_xi','mp_changes','mp_chat','mp_reports','mp_ready','mp_potm'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists mp_push_hint on public.%I', t);
      execute format('create trigger mp_push_hint after insert or update or delete on public.%I for each row execute function public.mp_push_hint()', t);
    end if;
  end loop;
end $$;

-- quiet background jobs during quizzes, live auctions and live matches
create or replace function public.lcl_quiz_quiet() returns text
language plpgsql set search_path = public as $$
declare quiz boolean; busy boolean; j record; n int := 0; want boolean;
begin
  perform public.lcl_quiz_autovoid();
  select exists (select 1 from public.lcl_quiz_events where not cancelled and starts_at - interval '2 minutes' <= now() and ends_at + interval '10 minutes' >= now()) into quiz;
  select exists (select 1 from public.lcl_auctions where status = 'live' or (status = 'waiting' and starts_at is not null and starts_at <= now() + interval '5 minutes'))
      or exists (select 1 from public.mp_matches where status in ('toss', 'xi', 'live', 'hold', 'break') and start_at between now() - interval '3 hours' and now() + interval '10 minutes') into busy;
  for j in select jobid, jobname, active from cron.job
     where jobname in ('lcl-auction-tick','lcl-match-calls','lcl-match-checkin','lcl-match-portal','lcl-arena','lcl-launch','lcl-notify',
                     'lcl-notify-daily','lcl-notify-players','lcl-shop-auctions','lcl-quiz-payout','lcl-quiz-report','lcl-arena-digest',
                     'lcl-arena-matchday','lcl-arena-daily','lcl-auto-settle','lcl-admin-watch','lcl-notify-admin-posters','lcl-milestones',
                     'lcl-umpire','lcl-rank-top','lcl-sync-fixtures','lcl-night-watch','lcl-chase','lcl-dec24') loop
    want := not (quiz or (busy and j.jobname not in ('lcl-auction-tick','lcl-notify','lcl-match-calls','lcl-match-checkin','lcl-match-portal')));
    if j.active <> want then perform cron.alter_job(j.jobid, active := want); n := n + 1; end if;
  end loop;
  return case when quiz then 'quiz on' when busy then 'auction/match on' else 'quiet off' end || ': ' || n || ' jobs changed';
end $$;

select public.lcl_quiz_quiet() as jobs;
