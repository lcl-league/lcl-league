-- LCL: "Add an admin" search fix + only members with an approved player link can become admins. Safe to run again.
-- (Fixes: typing a name also matched every mobile number, so the list showed everyone A–Z.)
create or replace function public.admin_team_search(q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d text;
begin
  if not public.is_head_admin() then raise exception 'Only the head admin can add admins.'; end if;
  q := trim(coalesce(q, '')); if length(q) < 2 then return '[]'::jsonb; end if;
  d := regexp_replace(q, '\D', '', 'g');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', full_name, 'mobile', mobile, 'role', role, 'player', player_name)), '[]'::jsonb) from (
    select p.id, p.full_name, p.mobile, p.role::text as role, l.player_name
    from public.profiles p join public.lcl_player_links l on l.user_id = p.id and l.status = 'approved'
    where coalesce(p.role::text, '') <> 'admin' and not coalesce(p.blocked, false)
      and (p.full_name ilike '%' || q || '%' or l.player_name ilike '%' || q || '%' or (length(d) >= 3 and p.mobile ilike '%' || d || '%'))
    order by p.full_name limit 15) x);
end $$;

create or replace function public.admin_team_set(p_user uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if not public.is_head_admin() then raise exception 'Only the head admin can add or remove admins.'; end if;
  if p_user = auth.uid() then raise exception 'You can’t change your own admin rights.'; end if;
  if p_admin and not exists (select 1 from public.lcl_player_links where user_id = p_user and status = 'approved') then
    raise exception 'Only members with an approved player link can be admins. Ask them to link their player profile first.'; end if;
  perform set_config('lcl.head_ok', '1', true);
  if p_admin then update public.profiles set role = 'admin', team = null where id = p_user returning full_name into nm;
  else update public.profiles set role = 'user' where id = p_user and role::text = 'admin' and not head_admin returning full_name into nm; end if;
  if nm is null then raise exception 'That member was not found (or is a head admin).'; end if;
  perform public.lcl_notify(p_user, 'website', case when p_admin then '🛡️ You are now an LCL admin' else 'Admin access removed' end,
    case when p_admin then 'You can now approve requests, upload scorecards and use the admin tools. Open the Admin page to start.' else 'Your LCL admin access has been removed.' end,
    '#/admin', 'adminset:' || p_user || ':' || extract(epoch from now())::bigint, 'normal', true, 'auto');
end $$;

revoke all on function public.admin_team_search(text), public.admin_team_set(uuid, boolean) from public, anon;
grant execute on function public.admin_team_search(text), public.admin_team_set(uuid, boolean) to authenticated;
