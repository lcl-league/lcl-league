-- Challenge Arena 5: match-day reminders, monthly Gold bonus for the Arena top 3, two new titles
-- (🎯 Sharpshooter, 🦆 Duck Hunter) and a nightly Arena report for admins. Run after arena4.sql. Safe to run again.

-- ───────── match-day reminder: 2 hours before each match ─────────
create table if not exists public.arena_md_log (match_id text primary key, sent_at timestamptz default now());
alter table public.arena_md_log enable row level security;
create or replace function public.arena_matchday_tick() returns text
language plpgsql security definer set search_path = public as $$
declare pm record; u uuid; oc int; dp text; n int := 0; mine boolean;
begin
  for pm in select * from public.prediction_matches m where m.starts_at between now() + interval '100 minutes' and now() + interval '140 minutes'
             and not exists (select 1 from public.arena_md_log l where l.match_id = m.match_id) loop
    insert into public.arena_md_log (match_id) values (pm.match_id);
    select count(*) into oc from public.arena_challenges where match_id = pm.match_id and status = 'pending' and open and opponent is null;
    select statement into dp from public.arena_daily where match_id = pm.match_id and status = 'open';
    for u in select p.id from public.profiles p where public.arena_can(p.id) and not public.arena_muted(p.id, 'room:match:' || pm.match_id) loop
      mine := exists (select 1 from public.arena_challenges c where c.match_id = pm.match_id and c.status in ('pending', 'active') and u in (c.creator, c.opponent));
      perform public.lcl_notify(u, 'website', '🔥 ' || initcap(pm.team_a) || ' v ' || initcap(pm.team_b) || ' in 2 hours',
        concat_ws(' · ', case when mine then 'You have a challenge on this match' end,
          case when oc > 0 then oc || ' open challenge' || case when oc = 1 then '' else 's' end || ' waiting' end,
          case when dp is not null then 'Daily pick: "' || dp || '"' end, 'Throw a challenge before the start!'),
        '#/arena?tab=chat&room=match:' || pm.match_id, 'arena-md-' || pm.match_id, 'normal', mine, 'arena');
      n := n + 1;
    end loop;
  end loop;
  return n || ' reminders';
end $$;
revoke all on function public.arena_matchday_tick() from public, anon, authenticated;
select cron.unschedule('lcl-arena-matchday') where exists (select 1 from cron.job where jobname = 'lcl-arena-matchday');
select cron.schedule('lcl-arena-matchday', '*/10 * * * *', 'select public.arena_matchday_tick()');

-- ───────── monthly champion alert + Gold bonus for the top 3 (5 / 3 / 2 gold — looks only, no money) ─────────
create or replace function public.arena_month_tick() returns text
language plpgsql security definer set search_path = public as $$
declare last text := to_char((now() at time zone 'Asia/Kolkata') - interval '1 month', 'YYYY-MM'); ch jsonb; u uuid; r jsonb; i int := 0; g int;
begin
  if exists (select 1 from public.arena_month_log where month = last) then return 'sent'; end if;
  select x into ch from jsonb_array_elements(public.arena_champions()) x where x ->> 'month' = last;
  insert into public.arena_month_log (month) values (last);
  if ch is null then return 'no champion'; end if;
  for r in select x from jsonb_array_elements(public.arena_board_month_all(last)) x limit 3 loop
    i := i + 1; g := (array[5, 3, 2])[i];
    begin
      perform public.coin_move((r ->> 'user')::uuid, g::numeric, 'arena-month-' || last, null);
      perform public.lcl_notify((r ->> 'user')::uuid, 'website', '🪙 +' || g || ' Gold — Arena #' || i || ' of ' || to_char(to_date(last || '-01', 'YYYY-MM-DD'), 'FMMonth'),
        'You finished #' || i || ' in the Challenge Arena with ' || (r ->> 'points') || ' points. ' || g || ' Gold has been added to your coins.', '#/gold', 'arena-gold-' || last, 'normal', true, 'arena');
    exception when others then raise notice 'gold bonus skipped: %', sqlerrm; end;
  end loop;
  for u in select p.id from public.profiles p where public.arena_can(p.id) loop
    perform public.lcl_notify(u, 'website', '👑 Arena champion of ' || to_char(to_date(last || '-01', 'YYYY-MM-DD'), 'FMMonth') || ': ' || (ch ->> 'name'),
      (ch ->> 'name') || ' topped the Challenge Arena with ' || (ch ->> 'points') || ' points. A new month has started — the table is back to zero!', '#/arena?tab=board', 'arena-champ-' || last, 'normal', u = (ch ->> 'user')::uuid, 'arena');
  end loop;
  return 'champion ' || (ch ->> 'name');
end $$;
revoke all on function public.arena_month_tick() from public, anon, authenticated;
-- the month's table without the "can you see the Arena" check (for the job above)
create or replace function public.arena_board_month_all(p_month text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user', user_id, 'points', pts) order by pts desc, user_id), '[]')
  from (select user_id, sum(points) pts from public.arena_points where to_char(at at time zone 'Asia/Kolkata', 'YYYY-MM') = p_month group by 1) t $$;
revoke all on function public.arena_board_month_all(text) from public, anon, authenticated;

-- ───────── titles: + 🎯 Sharpshooter (5 right daily picks in a row), 🦆 Duck Hunter (3 wins calling a player under a score) ─────────
create or replace function public.arena_daily_run(u uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare r record; cur int := 0; best int := 0;
begin
  for r in select v.agree = d.outcome ok from public.arena_daily_votes v join public.arena_daily d on d.id = v.daily_id where v.user_id = u and d.status = 'done' order by d.closes_at loop
    if r.ok then cur := cur + 1; best := greatest(best, cur); else cur := 0; end if;
  end loop;
  return best;
end $$;
revoke all on function public.arena_daily_run(uuid) from public, anon, authenticated;

create or replace function public.arena_badges(u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select
    (select count(*) from public.arena_challenges c where c.creator = u and c.status not in ('cancelled')) made,
    (select count(*) from public.arena_challenges c where c.status = 'completed' and c.winner = u and c.opponent is not null) won,
    (select count(*) from public.arena_points p where p.user_id = u and p.reason = 'predict') picks,
    public.arena_streak(u, true) best,
    (select count(*) from jsonb_array_elements(public.arena_champions()) x where x ->> 'user' = u::text) crowns,
    public.arena_daily_run(u) sharp,
    (select count(*) from public.arena_challenges c where c.status = 'completed' and c.winner = u and c.kind = 'player' and coalesce(c.metric, 'runs') = 'runs'
       and ((c.creator = u and c.op in ('lt', 'lte')) or (c.opponent = u and c.op in ('gt', 'gte')))) hunter,
    (select count(*) from (select least(creator, opponent) a, greatest(creator, opponent) b,
        count(*) filter (where winner = u) w, count(*) filter (where winner is not null and winner <> u) l
      from public.arena_challenges where status = 'completed' and opponent is not null and u in (creator, opponent) group by 1, 2) r where r.w >= 3 and r.w > r.l) rivals)
  select to_jsonb(array_remove(array[case when crowns >= 1 then 'champion' end, case when made >= 1 then 'starter' end,
    case when won >= 1 then 'first' end, case when won >= 5 then 'five' end, case when won >= 10 then 'ten' end,
    case when picks >= 10 then 'predictor' end, case when rivals >= 1 then 'rival' end, case when best >= 5 then 'unbeaten' end,
    case when sharp >= 5 then 'sharp' end, case when hunter >= 3 then 'hunter' end], null)) from s $$;
grant execute on function public.arena_badges(uuid) to authenticated;

-- ───────── nightly Arena report for admins (11:15 PM India time) ─────────
create or replace function public.arena_report_tick() returns text
language plpgsql security definer set search_path = public as $$
declare c int; dc int; m int; act int; rep int; dv int; a uuid; t text;
begin
  select count(*) into c from public.arena_challenges where created_at > now() - interval '24 hours';
  select count(*) into dc from public.arena_challenges where settled_at > now() - interval '24 hours' and status = 'completed';
  select count(*) into m from public.arena_messages where created_at > now() - interval '24 hours' and not sys;
  select count(*) into dv from public.arena_daily_votes where at > now() - interval '24 hours';
  select count(distinct x) into act from (select user_id x from public.arena_messages where created_at > now() - interval '24 hours' and user_id is not null
    union select creator from public.arena_challenges where created_at > now() - interval '24 hours'
    union select user_id from public.arena_supports where at > now() - interval '24 hours'
    union select user_id from public.arena_daily_votes where at > now() - interval '24 hours') z;
  select count(*) into rep from public.arena_reports where coalesce(status, 'open') = 'open';
  t := act || ' active member' || case when act = 1 then '' else 's' end || ' · ' || c || ' new challenges · ' || dc || ' decided · ' || m || ' messages · ' || dv || ' daily-pick votes'
    || case when rep > 0 then ' · ⚠️ ' || rep || ' report' || case when rep = 1 then '' else 's' end || ' to check' else '' end;
  for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
    perform public.lcl_notify(a, 'website', '📊 Arena today', t, '#/profile#a-arena', 'arena-report-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), 'normal', rep > 0, 'admin');
  end loop;
  return t;
end $$;
revoke all on function public.arena_report_tick() from public, anon, authenticated;
select cron.unschedule('lcl-arena-report') where exists (select 1 from cron.job where jobname = 'lcl-arena-report');
select cron.schedule('lcl-arena-report', '45 17 * * *', 'select public.arena_report_tick()');

select 'Challenge Arena 5 ready ✓' as status;
