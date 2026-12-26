-- LCL Auction for 150+ watchers. Safe to run again.
-- 1) Every change is pushed to all phones at once (one broadcast), so phones rarely need to ask.
-- 2) Asking for the auction picture reads the saved copy (no heavy calculation per phone).
-- 3) "Time's up" checks don't queue up behind each other: nothing is locked unless something is really due.
-- 4) Background jobs that are not needed are paused while an auction is live (auction timer, reminders and match jobs keep running).

-- 1) the saved picture is also broadcast to every phone watching (if this Supabase project supports it; otherwise phones keep asking)
create or replace function public.lcl_auction_publish(a bigint) returns void
language plpgsql security definer set search_path = public as $$
declare s jsonb; r bigint;
begin
  update public.lcl_auctions set rev = rev + 1 where id = a returning rev into r;
  s := public.lcl_auction_state(a);
  insert into public.lcl_auction_live (auction_id, rev, state) values (a, r, s)
  on conflict (auction_id) do update set rev = excluded.rev, state = excluded.state;
  begin
    perform realtime.send(s, 'state', 'auction-' || a, false);
  exception when others then null;   -- no broadcast available: phones fall back to asking
  end;
end $$;

-- 2) the picture for one phone = the saved copy + the server clock + "who am I"
create or replace function public.lcl_auction_cached(a bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s jsonb;
begin
  select state into s from public.lcl_auction_live where auction_id = a;
  if s is null then s := public.lcl_auction_state(a); end if;
  if s is null then return null; end if;
  return s || jsonb_build_object('server_now', now());
end $$;
revoke all on function public.lcl_auction_cached(bigint) from public, anon, authenticated;

create or replace function public.auction_state(p_auction bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to watch the auction.'; end if;
  s := public.lcl_auction_cached(p_auction);
  if s is null then raise exception 'Auction not found.'; end if;
  if s -> 'auction' ->> 'status' = 'draft' and not public.is_admin() and public.lcl_auction_my_team(p_auction) is null then raise exception 'This auction is not open yet.'; end if;
  return s || jsonb_build_object('me', jsonb_build_object('team_id', public.lcl_auction_my_team(p_auction), 'admin', public.is_admin()));
end $$;

-- 3) only take the lock when something is actually due
create or replace function public.lcl_auction_needs_tick(a bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lcl_auctions x where x.id = a and x.status = 'live' and (
      (x.paused and x.timeout_until is not null and now() >= x.timeout_until)
   or (not x.paused and x.auto_next and x.lot_closed_at is not null and now() >= x.lot_closed_at + interval '7 seconds'
        and exists (select 1 from public.lcl_auction_lots l where l.auction_id = a and l.status = 'pending')
        and not exists (select 1 from public.lcl_auction_lots l where l.id = x.current_lot and l.status in ('live', 'rtm')))
   or (not x.paused and exists (select 1 from public.lcl_auction_lots l where l.id = x.current_lot and l.status = 'rtm' and now() >= l.ends_at))))
  or public.lcl_auction_due(a) $$;
revoke all on function public.lcl_auction_needs_tick(bigint) from public, anon, authenticated;

create or replace function public.auction_tick(p_auction bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if public.lcl_auction_needs_tick(p_auction) then perform public.lcl_auction_tick(p_auction); end if;
  return public.auction_state(p_auction);
end $$;

-- 4) quiet background jobs during quizzes and live auctions
create or replace function public.lcl_quiz_quiet() returns text
language plpgsql set search_path = public as $$
declare quiz boolean; auc boolean; j record; n int := 0; want boolean;
begin
  perform public.lcl_quiz_autovoid();
  select exists (select 1 from public.lcl_quiz_events where not cancelled and starts_at - interval '2 minutes' <= now() and ends_at + interval '10 minutes' >= now()) into quiz;
  select exists (select 1 from public.lcl_auctions where status = 'live' or (status = 'waiting' and starts_at is not null and starts_at <= now() + interval '5 minutes')) into auc;
  for j in select jobid, jobname, active from cron.job
     where jobname in ('lcl-auction-tick','lcl-match-calls','lcl-match-checkin','lcl-match-portal','lcl-arena','lcl-launch','lcl-notify',
                     'lcl-notify-daily','lcl-notify-players','lcl-shop-auctions','lcl-quiz-payout','lcl-quiz-report','lcl-arena-digest',
                     'lcl-arena-matchday','lcl-arena-daily','lcl-auto-settle','lcl-admin-watch','lcl-notify-admin-posters','lcl-milestones',
                     'lcl-umpire','lcl-rank-top','lcl-sync-fixtures','lcl-night-watch','lcl-chase','lcl-dec24') loop
    -- during a quiz everything on the list rests; during an auction the auction timer, reminders and match jobs keep running
    want := not (quiz or (auc and j.jobname not in ('lcl-auction-tick','lcl-notify','lcl-match-calls','lcl-match-checkin','lcl-match-portal')));
    if j.active <> want then perform cron.alter_job(j.jobid, active := want); n := n + 1; end if;
  end loop;
  return case when quiz then 'quiz on' when auc then 'auction on' else 'quiet off' end || ': ' || n || ' jobs changed';
end $$;

-- the rehearsal tool for admins reads the same functions as members (nothing to add)
select public.lcl_quiz_quiet() as jobs;
