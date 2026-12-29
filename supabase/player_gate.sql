-- 58 — "Are you an LCL player?" at sign-in. Safe to run again.
-- Members answer once. Players must link their player profile before they can use the website; fans go straight in.
-- Once answered, only an admin can change the answer (so a player can't skip linking by switching to "fan").
alter table public.profiles add column if not exists lcl_player boolean;

-- everyone who already linked (or asked to link) a player profile is a player
update public.profiles p set lcl_player = true
 where p.lcl_player is null and exists (select 1 from public.lcl_player_links l where l.user_id = p.id and l.status in ('pending', 'approved'));
-- admins and team owners are never asked
update public.profiles set lcl_player = coalesce(lcl_player, false) where role::text in ('admin', 'team_owner');

create or replace function public.lcl_player_lock() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.lcl_player is not null and new.lcl_player is distinct from old.lcl_player and not coalesce(public.is_admin(), false) then
    new.lcl_player := old.lcl_player;
  end if;
  return new;
end $$;
drop trigger if exists lcl_player_lock on public.profiles;
create trigger lcl_player_lock before update of lcl_player on public.profiles for each row execute function public.lcl_player_lock();

create or replace function public.set_lcl_player(p_yes boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare cur boolean;
begin
  if auth.uid() is null then raise exception 'Please sign in again.'; end if;
  select lcl_player into cur from public.profiles where id = auth.uid();
  if cur is not null then return cur; end if;            -- already answered: only an admin can change it
  update public.profiles set lcl_player = p_yes where id = auth.uid();
  return p_yes;
end $$;
revoke all on function public.set_lcl_player(boolean) from public, anon;
grant execute on function public.set_lcl_player(boolean) to authenticated;

-- admins: change a member's answer (null = ask again at next sign-in)
create or replace function public.admin_set_lcl_player(p_user uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.profiles set lcl_player = p_yes where id = p_user;
end $$;
revoke all on function public.admin_set_lcl_player(uuid, boolean) from public, anon;
grant execute on function public.admin_set_lcl_player(uuid, boolean) to authenticated;
select 'Player question ready ✓ — ' || (select count(*) from public.profiles where lcl_player is null) || ' members will be asked at their next visit' as result;
