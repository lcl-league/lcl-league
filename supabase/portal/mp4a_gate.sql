-- LCL Match Portal (part 4): admins-only while testing, and test matches where an admin can enter digits for any player.
create table if not exists public.mp_settings (id int primary key default 1 check (id = 1), audience text not null default 'admins' check (audience in ('admins', 'linked')));
insert into public.mp_settings (id) values (1) on conflict do nothing;
alter table public.mp_settings enable row level security;
alter table public.mp_matches add column if not exists test boolean not null default false;
create or replace function public.mp_open() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or ((select audience from public.mp_settings where id = 1) = 'linked'
    and exists (select 1 from public.lcl_player_links where user_id = auth.uid() and status = 'approved')) $$;
grant execute on function public.mp_open() to authenticated;
-- in a test match an admin may enter digits for any player (so a few admins can play a whole match)
create or replace function public.mp_uid_ok(m bigint, k text) returns boolean language sql stable security definer set search_path = public as $$
  select public.mp_uid(m, k) = auth.uid() or (public.is_admin() and coalesce((select test from public.mp_matches where id = m), false)) $$;
revoke all on function public.mp_uid_ok(bigint, text) from public, anon, authenticated;
