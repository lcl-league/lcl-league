-- 57 — LCL Legacy Hub on autopilot. Needs 56 legacy hub.sql first. Safe to run again.
-- Every 10 minutes Supabase reads data/legacy.json from the website (rebuilt on every scorecard import) and:
--   • adds each new big achievement (last 14 days) as a ready-written DRAFT — admins only check and approve;
--   • adds History to Watch teasers for players within the admin-set distance (never public until approved);
--   • archives a History to Watch teaser once that milestone is reached or no longer close;
--   • tells every admin when new drafts are waiting.
create extension if not exists pg_net with schema extensions;
create table if not exists public.lcl_legacy_state (id int primary key default 1 check (id = 1), req bigint, last_run timestamptz, last_note text);
alter table public.lcl_legacy_state enable row level security;
insert into public.lcl_legacy_state (id) values (1) on conflict do nothing;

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
  update public.lcl_legacy_state set req = net.http_get('https://lcl-league.github.io/lcl-league/data/legacy.json?t=' || extract(epoch from now())::bigint),
    last_run = now(), last_note = note where id = 1;
  return note;
end $$;
revoke all on function public.lcl_legacy_auto() from public, anon, authenticated;

-- one tap for admins: check → approve → publish (still recorded as two steps in the history log)
create or replace function public.admin_legacy_approve_publish(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare o public.lcl_legacy_posts;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into o from public.lcl_legacy_posts where id = p_id;
  if o.id is null then raise exception 'Post not found.'; end if;
  if o.status = 'draft' then perform public.admin_legacy_save(jsonb_build_object('id', p_id, 'status', 'approved')); end if;
  perform public.admin_legacy_save(jsonb_build_object('id', p_id, 'status', 'published'));
end $$;
revoke all on function public.admin_legacy_approve_publish(bigint) from public, anon;
grant execute on function public.admin_legacy_approve_publish(bigint) to authenticated;

select cron.unschedule('lcl-legacy') where exists (select 1 from cron.job where jobname = 'lcl-legacy');
select cron.schedule('lcl-legacy', '6-59/10 * * * *', 'select public.lcl_legacy_auto()');
select public.lcl_legacy_auto();
select 'Legacy Hub autopilot installed ✓ — first drafts appear within 10 minutes' as result;
