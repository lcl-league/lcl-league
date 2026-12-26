-- LCL Match Portal (part 11): who is online (seen by the team's own players), and the net-issue rule:
-- a captain's claim gives 30 seconds; if the website saw that player's connection drop in the last 5 minutes, 30 more (60 in all).
-- Admins only while testing. Safe to run again.

-- every open match room says "I'm here" every few seconds
create table if not exists public.mp_seen (match_id bigint not null references public.mp_matches(id) on delete cascade, user_id uuid not null,
  first_at timestamptz not null default now(), at timestamptz not null default now(), gap_at timestamptz, gaps int not null default 0, primary key (match_id, user_id));
alter table public.mp_seen enable row level security;

create or replace function public.mp_here(m bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.mp_open() or auth.uid() is null then return; end if;
  if not exists (select 1 from public.mp_matches where id = m and status in ('scheduled', 'toss', 'xi', 'live', 'break', 'hold')) then return; end if;
  insert into public.mp_seen (match_id, user_id) values (m, auth.uid())
  on conflict (match_id, user_id) do update set at = now(),
    gap_at = case when public.mp_seen.at < now() - interval '20 seconds' then now() else public.mp_seen.gap_at end,   -- back after a drop
    gaps = public.mp_seen.gaps + case when public.mp_seen.at < now() - interval '20 seconds' then 1 else 0 end;
end $$;
revoke all on function public.mp_here(bigint) from public, anon; grant execute on function public.mp_here(bigint) to authenticated;

-- online players of one team (player keys)
create or replace function public.mp_online_keys(m bigint, t text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(distinct k), '[]'::jsonb) from (
    select p.player_key k from public.mp_xi p join public.mp_seen s on s.match_id = m and s.user_id = p.user_id and s.at > now() - interval '20 seconds' where p.match_id = m and p.team = upper(t)
    union all
    select l.player_key from public.lcl_player_links l join public.mp_seen s on s.match_id = m and s.user_id = l.user_id and s.at > now() - interval '20 seconds'
      join public.mp_matches x on x.id = m and not x.test where l.status = 'approved' and upper(l.team) = upper(t)) z $$;
revoke all on function public.mp_online_keys(bigint, text) from public, anon, authenticated;

-- did this person's connection drop in the last 5 minutes? (back after a gap, or silent now after being here)
create or replace function public.mp_dropped(m bigint, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select s.gap_at > now() - interval '5 minutes' or s.at < now() - interval '20 seconds' from public.mp_seen s where s.match_id = m and s.user_id = u), false) $$;
revoke all on function public.mp_dropped(bigint, uuid) from public, anon, authenticated;

-- the net-issue claim: 30 seconds, and 30 more when the drop is confirmed
create or replace function public.mp_net(m bigint) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; t text; who text; u uuid; ok boolean; add interval;
begin
  if not public.mp_open() or auth.uid() is null then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status <> 'live' then raise exception 'A net issue can only be claimed during play.'; end if;
  select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no for update;
  t := public.mp_turn_team(m);
  if t is null or not coalesce(public.mp_can_cap(m, t), false) then raise exception 'Only the captain of the team whose turn it is can claim a net issue.'; end if;
  if o.net_for is not null and o.net_for = o.called_at then raise exception 'A net issue was already claimed for this turn.'; end if;
  who := case o.status when 'bowl' then coalesce(public.mp_pname(m, o.bowler), 'the bowler') when 'bat' then coalesce(public.mp_pname(m, r.batter), 'the batter') else 'the captain' end;
  u := case o.status when 'bowl' then public.mp_uid(m, o.bowler) when 'bat' then public.mp_uid(m, r.batter) else public.mp_capuid(m, t) end;
  ok := u is not null and public.mp_dropped(m, u);
  add := case when ok then interval '60 seconds' else interval '30 seconds' end;
  update public.mp_overs set called_at = called_at + add, net_for = called_at + add where match_id = m and inns = x.inns and over_no = r.over_no;
  insert into public.mp_net_log (match_id, inns, over_no, team, who, by_uid) values (m, x.inns, r.over_no, t, who || case when ok then ' (drop confirmed)' else '' end, auth.uid());
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, r.over_no, 0, 'note',
    '📶 Net issue claimed by the ' || initcap(t) || ' captain for ' || who || case when ok then ' — connection drop confirmed: 60 seconds added'
      else ' — 30 seconds added (no connection drop seen in the last 5 minutes)' end);
end $$;
revoke all on function public.mp_net(bigint) from public, anon; grant execute on function public.mp_net(bigint) to authenticated;

-- the match extras: + the online players of my own team (only that team's players see them)
create or replace function public.mp_extra(m bigint) returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.mp_open() then null else jsonb_build_object(
    'can_ready', exists (select 1 from public.mp_people(m) where user_id = auth.uid()),
    'me_ready', exists (select 1 from public.mp_ready where match_id = m and user_id = auth.uid()),
    'ready_keys', coalesce((select jsonb_agg(distinct k) from (
        select l.player_key k from public.mp_ready r join public.lcl_player_links l on l.user_id = r.user_id and l.status = 'approved' where r.match_id = m
        union all select p.player_key from public.mp_ready r join public.mp_xi p on p.match_id = m and p.user_id = r.user_id where r.match_id = m) z), '[]'),
    'ready_count', (select count(*) from public.mp_ready where match_id = m),
    'people_count', (select count(*) from public.mp_people(m)),
    'to_stats', (select to_stats from public.mp_matches where id = m),
    'potm', public.mp_potm_state(m),
    'net', public.mp_net_state(m),
    'online_team', public.mp_chat_team(m),
    'online', case when public.mp_chat_team(m) is not null then public.mp_online_keys(m, public.mp_chat_team(m)) end) end $$;
revoke all on function public.mp_extra(bigint) from public, anon; grant execute on function public.mp_extra(bigint) to authenticated;
