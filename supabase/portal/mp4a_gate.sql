-- LCL Match Portal (part 4): admins-only while testing, and test matches where an admin can enter digits for any player.
create table if not exists public.mp_settings (id int primary key default 1 check (id = 1), audience text not null default 'admins' check (audience in ('admins', 'linked')));
insert into public.mp_settings (id) values (1) on conflict do nothing;
alter table public.mp_settings enable row level security;
alter table public.mp_matches add column if not exists test boolean not null default false;
create or replace function public.mp_bot() returns boolean language sql stable as $$ select coalesce(current_setting('lcl.mp_bot', true), '') = '1' $$;
create or replace function public.mp_open() returns boolean language sql stable security definer set search_path = public as $$
  select public.mp_bot() or public.is_admin() or ((select audience from public.mp_settings where id = 1) = 'linked'
    and exists (select 1 from public.lcl_player_links where user_id = auth.uid() and status = 'approved')) $$;
grant execute on function public.mp_open() to authenticated;
-- test matches: who controls each side. test_ctl = {"TEAM": {"uid": admin|null, "who": "all" | player key}}; a team missing from it is played by the computer.
alter table public.mp_matches add column if not exists mode text;            -- solo | team | split | squad (test matches only)
alter table public.mp_matches add column if not exists test_ctl jsonb not null default '{}';
alter table public.mp_matches add column if not exists squads jsonb not null default '{}';
-- the human who controls a test team's captain decisions (null = computer)
create or replace function public.mp_capuid(m bigint, p_team text) returns uuid language sql stable security definer set search_path = public as $$
  select case when x.test then case when x.test_ctl -> upper(p_team) ->> 'who' = 'all' then (x.test_ctl -> upper(p_team) ->> 'uid')::uuid end else public.mp_cap(p_team) end
  from public.mp_matches x where x.id = m $$;
create or replace function public.mp_botcap(m bigint, p_team text) returns boolean language sql stable security definer set search_path = public as $$
  select x.test and coalesce(x.test_ctl -> upper(p_team) ->> 'who', '') <> 'all' from public.mp_matches x where x.id = m $$;
create or replace function public.mp_can_cap(m bigint, p_team text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mp_bot() or case when x.test then public.mp_capuid(m, p_team) = auth.uid() else public.mp_cap(p_team) = auth.uid() or public.is_admin() end, false)
  from public.mp_matches x where x.id = m $$;
create or replace function public.mp_uid_ok(m bigint, k text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mp_bot() or public.mp_uid(m, k) = auth.uid(), false) $$;      -- a player with no account: nobody can play for him (the clock decides)
-- in a test match a player's account is the admin who controls him (never the real player — no alerts reach real players)
create or replace function public.mp_xi_trg() returns trigger language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; c jsonb;
begin
  select * into x from public.mp_matches where id = new.match_id;
  if x.test then c := x.test_ctl -> upper(new.team);
    if jsonb_array_length(coalesce(c -> 'members', '[]')) > 0 then
      new.user_id := (c -> 'members' ->> ((new.slot - 1) % jsonb_array_length(c -> 'members')))::uuid;
    else new.user_id := case when c ->> 'who' = 'all' or c ->> 'who' = new.player_key then (c ->> 'uid')::uuid end; end if;
  end if;
  return new;
end $$;
drop trigger if exists mp_xi_ctl on public.mp_xi;
create trigger mp_xi_ctl before insert or update of player_key on public.mp_xi for each row execute function public.mp_xi_trg();
revoke all on function public.mp_capuid(bigint, text) from public, anon, authenticated; revoke all on function public.mp_botcap(bigint, text) from public, anon, authenticated;
revoke all on function public.mp_can_cap(bigint, text) from public, anon, authenticated; revoke all on function public.mp_uid_ok(bigint, text) from public, anon, authenticated;
revoke all on function public.mp_xi_trg() from public, anon, authenticated;
