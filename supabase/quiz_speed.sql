-- 60 — Quiz Night speed: the Legacy Hub job rests during a quiz and reads a small file. Safe to run again.
-- (1) 'lcl-legacy' now pauses from 2 minutes before a quiz until 10 minutes after,
--     like the other background jobs, so the database is free for players.
-- (2) the Legacy job reads data/legacy_drafts.json (a few KB) instead of the whole 800 KB legacy.json.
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
                     'lcl-umpire','lcl-rank-top','lcl-sync-fixtures','lcl-night-watch','lcl-chase','lcl-dec24','lcl-legacy') loop
    -- during a quiz everything on the list rests; during an auction the auction timer, reminders and match jobs keep running
    want := not (quiz or (auc and j.jobname not in ('lcl-auction-tick','lcl-notify','lcl-match-calls','lcl-match-checkin','lcl-match-portal')));
    if j.active <> want then perform cron.alter_job(j.jobid, active := want); n := n + 1; end if;
  end loop;
  return case when quiz then 'quiz on' when auc then 'auction on' else 'quiet off' end || ': ' || n || ' jobs changed';
end $$;

create or replace function public.lcl_legacy_auto() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare s public.lcl_legacy_state; st int; body text; feed jsonb; th jsonb; n int := 0; nw int := 0; gone int := 0; note text := 'waiting for the file';
begin
  select * into s from public.lcl_legacy_state where id = 1;
  if s.req is not null then
    select status_code, content into st, body from net._http_response where id = s.req;
    if st = 200 then
      feed := body::jsonb;
      select coalesce(x.s->'watch', '{"r":25,"w":3,"s6":5,"m":2}') into th from public.lcl_legacy_settings x where id = 1;
      with ins as (
        insert into public.lcl_legacy_posts (key, kind, title, body, card, player_key, status, created_by)
        select d->>'key', d->>'kind', d->>'title', d->>'body', coalesce(d->'card', '{}'), nullif(d->>'player_key', ''), 'draft', null
          from jsonb_array_elements(coalesce(feed->'drafts', '[]')) d
        on conflict (key) do nothing returning id)
      select count(*) into n from ins;
      with ins as (
        insert into public.lcl_legacy_posts (key, kind, title, body, card, player_key, status, created_by)
        select d->>'key', 'watch', d->>'title', d->>'body', coalesce(d->'card', '{}'), d->>'player_key', 'draft', null
          from jsonb_array_elements(coalesce(feed->'watchDrafts', '[]')) d
          where (d->>'need')::int <= coalesce((th->>(d->>'stat'))::int, 0)
        on conflict (key) do nothing returning id)
      select count(*) into nw from ins;
      -- teasers whose milestone was reached (or the player is no longer close): retire them
      with old as (
        update public.lcl_legacy_posts p set status = 'archived', featured = false, updated_at = now()
         where p.kind = 'watch' and p.status <> 'archived' and p.key like 'watch:%'
           and not exists (select 1 from jsonb_array_elements(coalesce(feed->'watchDrafts', '[]')) d where d->>'key' = p.key)
        returning p.id)
      select count(*) into gone from old;
      if n + nw + gone > 0 then
        insert into public.lcl_legacy_audit (post, who, action) values (null, null, 'auto: ' || n || ' achievement draft(s), ' || nw || ' History to Watch draft(s), ' || gone || ' teaser(s) retired');
      end if;
      if n + nw > 0 then
        perform public.lcl_notify(p.id, 'website', '🏛️ ' || (n + nw) || ' Legacy Hub post' || case when n + nw = 1 then '' else 's' end || ' to approve',
          'New achievements are written and waiting. Check them and tap Approve & publish.', '#/legacy?tab=admin', 'legacy:' || p.id || ':' || md5(body), 'normal', true, 'auto')
          from public.profiles p where p.role::text = 'admin' and not coalesce(p.blocked, false);
      end if;
      note := n || ' new, ' || nw || ' watch, ' || gone || ' retired';
    elsif st is not null then note := 'file not found (' || st || ')';
    end if;
  end if;
  update public.lcl_legacy_state set req = net.http_get('https://lcl-league.github.io/lcl-league/data/legacy_drafts.json?t=' || extract(epoch from now())::bigint),
    last_run = now(), last_note = note where id = 1;
  return note;
end $$;
revoke all on function public.lcl_legacy_auto() from public, anon, authenticated;
select public.lcl_quiz_quiet() as quiet, 'Quiz speed fix installed ✓' as result;
