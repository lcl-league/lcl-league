-- LCL: link your account to your player profile (admin approves), then get match-day alerts. Safe to run again.
--  • A fan picks his player on the website → request is "pending" → admins get an alert.
--  • An admin approves or rejects it (one account per player).
--  • Approved fans get, for their team's matches:
--      - a morning alert at 8:00 AM India time (IST) on match days
--      - a reminder 15 minutes before the start
--    Both use the "Match updates" notification setting and reach phones like every other alert.

create table if not exists public.lcl_player_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  player_key text not null,
  player_name text not null,
  team text,                                   -- STUMPS team name, e.g. PUNJAB KINGS (matches prediction_matches.team_a / team_b)
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note text,
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);
create unique index if not exists lcl_player_links_one_owner on public.lcl_player_links (player_key) where status = 'approved';
alter table public.lcl_player_links enable row level security;   -- no direct access; only the functions below

-- the signed-in fan's link (or null)
create or replace function public.my_player_link() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(l) - 'decided_by' from public.lcl_player_links l where l.user_id = auth.uid();
$$;

-- which players are already linked (approved), so the picker can show them as taken
create or replace function public.player_links_taken() returns setof text
language sql stable security definer set search_path = public as $$
  select player_key from public.lcl_player_links where status = 'approved';
$$;

create or replace function public.player_link_request(p_key text, p_name text, p_team text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text;
begin
  if auth.uid() is null or not public.is_active() then raise exception 'Please sign in again.'; end if;
  p_key := lower(trim(coalesce(p_key, ''))); p_name := trim(coalesce(p_name, '')); p_team := nullif(upper(trim(coalesce(p_team, ''))), '');
  if p_key = '' or p_name = '' then raise exception 'Pick your player first.'; end if;
  if exists (select 1 from public.lcl_player_links where player_key = p_key and status = 'approved' and user_id <> auth.uid()) then
    raise exception 'That player is already linked to another account. If that is a mistake, message an LCL admin.';
  end if;
  insert into public.lcl_player_links (user_id, player_key, player_name, team, status, note, requested_at, decided_at, decided_by)
  values (auth.uid(), p_key, p_name, p_team, 'pending', null, now(), null, null)
  on conflict (user_id) do update set player_key = excluded.player_key, player_name = excluded.player_name, team = excluded.team,
    status = 'pending', note = null, requested_at = now(), decided_at = null, decided_by = null;
  select coalesce(full_name, 'A fan') into me from public.profiles where id = auth.uid();
  perform public.lcl_notify(a.id, 'website', '🔗 Player link request', me || ' wants to link their account to ' || p_name || coalesce(' (' || initcap(p_team) || ')', '') || '. Approve it on the Admin page.',
    'v2/#/admin', 'plink:' || auth.uid() || ':' || extract(epoch from now())::bigint, 'normal', true, 'auto')
  from public.profiles a where a.role = 'admin' and not coalesce(a.blocked, false);
  return public.my_player_link();
end $$;

create or replace function public.player_link_cancel() returns void
language sql security definer set search_path = public as $$
  delete from public.lcl_player_links where user_id = auth.uid();
$$;

-- admin: every request with the fan's name
create or replace function public.admin_player_links() returns table (user_id uuid, full_name text, mobile text, player_key text, player_name text, team text, status text, note text, requested_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select l.user_id, p.full_name, p.mobile, l.player_key, l.player_name, l.team, l.status, l.note, l.requested_at, l.decided_at
    from public.lcl_player_links l left join public.profiles p on p.id = l.user_id
    order by (l.status = 'pending') desc, l.requested_at desc;
end $$;

create or replace function public.admin_player_link_decide(p_user uuid, p_approve boolean, p_team text default null, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare l public.lcl_player_links;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into l from public.lcl_player_links where user_id = p_user;
  if not found then raise exception 'That request no longer exists.'; end if;
  if p_approve and exists (select 1 from public.lcl_player_links where player_key = l.player_key and status = 'approved' and user_id <> p_user) then
    raise exception 'Another account is already linked to that player. Remove that link first.';
  end if;
  update public.lcl_player_links set status = case when p_approve then 'approved' else 'rejected' end,
    team = coalesce(nullif(upper(trim(coalesce(p_team, ''))), ''), team), note = nullif(trim(coalesce(p_note, '')), ''),
    decided_at = now(), decided_by = auth.uid() where user_id = p_user;
  perform public.lcl_notify(p_user, 'website',
    case when p_approve then '✅ Player profile linked' else 'Player link not approved' end,
    case when p_approve then 'Your account is now linked to ' || l.player_name || '. You’ll get a reminder on match days and 15 minutes before each match.'
         else 'Your request to link ' || l.player_name || ' was not approved.' || coalesce(' ' || nullif(trim(coalesce(p_note, '')), ''), '') end,
    'v2/#/profile', 'plinkdone:' || p_user || ':' || extract(epoch from now())::bigint, 'normal', true, 'auto');
end $$;

-- admin: remove a link completely
create or replace function public.admin_player_link_remove(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  delete from public.lcl_player_links where user_id = p_user;
end $$;

-- match-day alerts for linked players (runs every 5 minutes)
create or replace function public.lcl_notify_players() returns text
language plpgsql security definer set search_path = public as $$
declare ist timestamp := now() at time zone 'Asia/Kolkata'; dday date := (now() at time zone 'Asia/Kolkata')::date; n int := 0; r record;
  tm text := 'FMHH12:MI AM';
begin
  -- morning alert, from 8:00 AM India time, once per player per day
  if extract(hour from ist) >= 8 then
    for r in select l.user_id, l.player_name, m.match_id, m.team_a, m.team_b, m.starts_at,
               row_number() over (partition by l.user_id order by m.starts_at) k
             from public.lcl_player_links l
             join public.prediction_matches m on upper(m.team_a) = l.team or upper(m.team_b) = l.team
             where l.status = 'approved' and l.team is not null
               and (m.starts_at at time zone 'Asia/Kolkata')::date = dday and m.starts_at > now() loop
      if r.k > 1 then continue; end if;
      n := n + coalesce((select 1 where public.lcl_notify(r.user_id, 'match', '🏏 You have a match today!',
        initcap(r.team_a) || ' vs ' || initcap(r.team_b) || ' at ' || to_char(r.starts_at at time zone 'Asia/Dubai', tm) || ' UAE / '
          || to_char(r.starts_at at time zone 'Asia/Kolkata', tm) || ' IST. Good luck, ' || r.player_name || '!',
        'index.html', 'plday:' || r.user_id || ':' || dday, 'high') is not null), 0);
    end loop;
  end if;
  -- 15 minutes before the start
  for r in select l.user_id, l.player_name, m.match_id, m.team_a, m.team_b, m.starts_at
           from public.lcl_player_links l
           join public.prediction_matches m on upper(m.team_a) = l.team or upper(m.team_b) = l.team
           where l.status = 'approved' and l.team is not null
             and m.starts_at > now() + interval '8 minutes' and m.starts_at <= now() + interval '20 minutes' loop
    n := n + coalesce((select 1 where public.lcl_notify(r.user_id, 'match', '⏰ Your match starts in 15 minutes',
      initcap(r.team_a) || ' vs ' || initcap(r.team_b) || ' starts at ' || to_char(r.starts_at at time zone 'Asia/Dubai', tm) || ' UAE / '
        || to_char(r.starts_at at time zone 'Asia/Kolkata', tm) || ' IST. Be ready, ' || r.player_name || '!',
      'index.html', 'pl15:' || r.user_id || ':' || r.match_id, 'high') is not null), 0);
  end loop;
  return n || ' player alert(s)';
end $$;

revoke all on function public.lcl_notify_players() from public, anon, authenticated;
revoke all on function public.admin_player_links(), public.admin_player_link_decide(uuid, boolean, text, text), public.admin_player_link_remove(uuid) from public, anon;
revoke all on function public.my_player_link(), public.player_links_taken(), public.player_link_request(text, text, text), public.player_link_cancel() from public, anon;
grant execute on function public.my_player_link(), public.player_links_taken(), public.player_link_request(text, text, text), public.player_link_cancel(),
  public.admin_player_links(), public.admin_player_link_decide(uuid, boolean, text, text), public.admin_player_link_remove(uuid) to authenticated;

select cron.unschedule('lcl-notify-players') where exists (select 1 from cron.job where jobname = 'lcl-notify-players');
select cron.schedule('lcl-notify-players', '1-59/5 * * * *', 'select public.lcl_notify_players()');
select 'Player links installed ✓' as result;
