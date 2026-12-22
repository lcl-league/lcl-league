-- LCL admin team: one head admin (the owner) adds and removes admins; every admin change is recorded for the head admin.
-- Safe to run again.
--  • profiles.head_admin marks the head admin(s). Only a head admin can make someone an admin or remove an admin
--    (enforced by a database rule, so no page or tool can get around it). The SQL editor (owner) can always change it.
--  • lcl_admin_audit records what admins change: matches, team lists, settings, scorecards, player links and profile
--    approvals, coins, notifications, roles and blocks. The head admin sees it on the Admin page.

alter table public.profiles add column if not exists head_admin boolean not null default false;

-- the head admin: the admin account named FaDu / Fahad Hameed (change the name below if needed, then run again)
update public.profiles set head_admin = true
where role::text = 'admin' and (lower(coalesce(full_name, '')) like '%fadu%' or lower(coalesce(full_name, '')) like '%fahad hameed%')
  and not exists (select 1 from public.profiles where head_admin);

create or replace function public.is_head_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role::text = 'admin' and head_admin and not coalesce(blocked, false));
$$;

-- only the head admin (or the SQL editor) may give or take admin rights, change the head flag, or block a head admin
-- (runs as the caller, so it can tell the SQL editor from website users and tools)
create or replace function public.lcl_guard_admin_role() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('postgres', 'supabase_admin') or current_setting('lcl.head_ok', true) = '1' then return new; end if;
  if (coalesce(old.role::text, '') = 'admin') <> (coalesce(new.role::text, '') = 'admin') or old.head_admin is distinct from new.head_admin
     or (old.head_admin and old.blocked is distinct from new.blocked) then
    raise exception 'Only the head admin can add or remove admins. Use “Admin team” on the Admin page.';
  end if;
  return new;
end $$;
drop trigger if exists lcl_guard_admin_role on public.profiles;
create trigger lcl_guard_admin_role before update on public.profiles for each row execute function public.lcl_guard_admin_role();

-- ---------- audit log ----------
create table if not exists public.lcl_admin_audit (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor uuid,
  area text not null,
  action text not null,
  target text,
  detail jsonb
);
create index if not exists lcl_admin_audit_at on public.lcl_admin_audit (at desc);
alter table public.lcl_admin_audit enable row level security;

-- what changed in a row (only the columns that differ, values cut short)
create or replace function public.lcl_diff(o jsonb, n jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_object('from', left(coalesce(o ->> k, ''), 120), 'to', left(coalesce(n ->> k, ''), 120))), '{}'::jsonb)
  from (select k from jsonb_object_keys(coalesce(n, '{}'::jsonb) || coalesce(o, '{}'::jsonb)) k) ks
  where k not in ('updated_at', 'last_seen', 'created_at') and (o -> k) is distinct from (n -> k);
$$;

create or replace function public.lcl_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid := auth.uid(); o jsonb; n jsonb; key text;
begin
  -- record changes made by admins (members' own actions — predictions, profile edits — are not logged here)
  if who is null or not exists (select 1 from public.profiles where id = who and role::text = 'admin') then return coalesce(new, old); end if;
  o := case when tg_op <> 'INSERT' then to_jsonb(old) end; n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  key := coalesce(n, o) ->> coalesce(tg_argv[0], 'id');
  if tg_table_name = 'profiles' and tg_op = 'UPDATE' then
    o := jsonb_build_object('role', o -> 'role', 'team', o -> 'team', 'blocked', o -> 'blocked', 'head_admin', o -> 'head_admin');
    n := jsonb_build_object('role', n -> 'role', 'team', n -> 'team', 'blocked', n -> 'blocked', 'head_admin', n -> 'head_admin');
    if o = n then return new; end if;
  end if;
  insert into public.lcl_admin_audit (actor, area, action, target, detail)
  values (who, tg_table_name, lower(tg_op), key, case when tg_op = 'UPDATE' then public.lcl_diff(o, n) else coalesce(n, o) - 'subs' end);
  return coalesce(new, old);
end $$;

do $$
declare t record;
begin
  for t in select * from (values ('profiles', 'id'), ('prediction_matches', 'match_id'), ('team_players', 'id'), ('app_settings', 'key'),
      ('lcl_scorecard_uploads', 'id'), ('lcl_player_links', 'user_id'), ('lcl_player_edits', 'id'), ('lcl_player_public', 'player_key'),
      ('lcl_coin_log', 'id'), ('scheduled_notifications', 'id'), ('lcl_ai_settings', 'id'), ('lcl_celebrations', 'name'), ('lcl_player_private', 'player_key')) v(tbl, k) loop
    if to_regclass('public.' || t.tbl) is not null then
      execute format('drop trigger if exists lcl_audit on public.%I', t.tbl);
      execute format('create trigger lcl_audit after insert or update or delete on public.%I for each row execute function public.lcl_audit(%L)', t.tbl, t.k);
    end if;
  end loop;
end $$;

-- ---------- functions for the Admin page ----------
create or replace function public.admin_team() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object('me_head', public.is_head_admin(), 'admins', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', full_name, 'mobile', mobile, 'head', head_admin, 'blocked', coalesce(blocked, false)) order by head_admin desc, full_name), '[]'::jsonb) from public.profiles where role::text = 'admin'));
end $$;

create or replace function public.admin_team_search(q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_head_admin() then raise exception 'Only the head admin can add admins.'; end if;
  q := trim(coalesce(q, '')); if length(q) < 2 then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', full_name, 'mobile', mobile, 'role', role)), '[]'::jsonb) from (
    select id, full_name, mobile, role::text as role from public.profiles
    where coalesce(role::text, '') <> 'admin' and not coalesce(blocked, false) and (full_name ilike '%' || q || '%' or mobile ilike '%' || regexp_replace(q, '\D', '', 'g') || '%')
    order by full_name limit 10) x);
end $$;

create or replace function public.admin_team_set(p_user uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if not public.is_head_admin() then raise exception 'Only the head admin can add or remove admins.'; end if;
  if p_user = auth.uid() then raise exception 'You can’t change your own admin rights.'; end if;
  perform set_config('lcl.head_ok', '1', true);
  -- plain literals so this works whether role is text or the user_role type
  if p_admin then update public.profiles set role = 'admin', team = null where id = p_user returning full_name into nm;
  else update public.profiles set role = 'user' where id = p_user and role::text = 'admin' and not head_admin returning full_name into nm; end if;
  if nm is null then raise exception 'That member was not found (or is a head admin).'; end if;
  perform public.lcl_notify(p_user, 'website', case when p_admin then '🛡️ You are now an LCL admin' else 'Admin access removed' end,
    case when p_admin then 'You can now approve requests, upload scorecards and use the admin tools. Open the Admin page to start.' else 'Your LCL admin access has been removed.' end,
    '#/admin', 'adminset:' || p_user || ':' || extract(epoch from now())::bigint, 'normal', true, 'auto');
end $$;

-- head admin: everything admins changed, newest first (also the older user-management log)
create or replace function public.admin_activity(p_limit int default 150, p_actor uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_head_admin() then raise exception 'Only the head admin can see the admin activity log.'; end if;
  return (select coalesce(jsonb_agg(x order by x.at desc), '[]'::jsonb) from (
    select a.at, a.actor, p.full_name actor_name, a.area, a.action, a.target, a.detail,
           (select full_name from public.profiles t where a.area = 'profiles' and t.id::text = a.target) target_name
    from public.lcl_admin_audit a left join public.profiles p on p.id = a.actor
    where p_actor is null or a.actor = p_actor
    union all
    select l.at, l.admin_id, p.full_name, 'users', l.action, l.target_id::text, l.detail, t.full_name
    from public.admin_log l left join public.profiles p on p.id = l.admin_id left join public.profiles t on t.id = l.target_id
    where to_regclass('public.admin_log') is not null and (p_actor is null or l.admin_id = p_actor)
    order by 1 desc limit greatest(10, least(500, p_limit))) x);
end $$;

revoke all on function public.admin_team(), public.admin_team_search(text), public.admin_team_set(uuid, boolean), public.admin_activity(int, uuid), public.is_head_admin() from public, anon;
grant execute on function public.admin_team(), public.admin_team_search(text), public.admin_team_set(uuid, boolean), public.admin_activity(int, uuid), public.is_head_admin() to authenticated;

select 'Admin team installed ✓ — head admin: ' || coalesce((select string_agg(coalesce(full_name, id::text), ', ') from public.profiles where head_admin), 'NOBODY YET (edit the name in this file and run again)') as result;
