-- LCL Auction Center: live player auctions with captains bidding from their phones, an admin control room,
-- members watching live, a TV screen, practice (mock) auctions and permanent results.
-- Everything is decided on the server: prices, the countdown, budgets, squad limits and who may bid.
-- New tables only — nothing existing is changed. Safe to run again.

create table if not exists public.lcl_auctions (
  id bigint generated always as identity primary key,
  name text not null, mode text not null default 'real' check (mode in ('real', 'mock')),
  status text not null default 'draft' check (status in ('draft', 'waiting', 'live', 'completed')),
  paused boolean not null default false, paused_left_ms int,
  starts_at timestamptz, unit text not null default 'points',
  countdown_secs int not null default 15 check (countdown_secs between 5 and 120),
  increment numeric not null default 100 check (increment > 0),
  base_price numeric not null default 1000 check (base_price >= 0),
  budget numeric not null default 10000 check (budget > 0),
  max_squad int not null default 15 check (max_squad between 1 and 40),
  min_squad int not null default 0 check (min_squad >= 0),
  auto_next boolean not null default true,
  current_lot bigint, lot_closed_at timestamptz,
  announcement text, announcement_at timestamptz,
  rev bigint not null default 0,
  created_by uuid, created_at timestamptz not null default now(), started_at timestamptz, completed_at timestamptz
);
create table if not exists public.lcl_auction_teams (
  id bigint generated always as identity primary key,
  auction_id bigint not null references public.lcl_auctions (id) on delete cascade,
  code text not null, name text not null, budget numeric not null, spent numeric not null default 0, players int not null default 0,
  unique (auction_id, code)
);
create table if not exists public.lcl_auction_captains (
  auction_id bigint not null references public.lcl_auctions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  team_id bigint not null references public.lcl_auction_teams (id) on delete cascade,
  granted_by uuid, granted_at timestamptz not null default now(), revoked boolean not null default false,
  primary key (auction_id, user_id)
);
create table if not exists public.lcl_auction_lots (
  id bigint generated always as identity primary key,
  auction_id bigint not null references public.lcl_auctions (id) on delete cascade,
  ord int not null, round int not null default 1,
  player_key text, name text not null, photo text, note text,
  base_price numeric not null,
  status text not null default 'pending' check (status in ('pending', 'live', 'sold', 'unsold', 'skipped')),
  price numeric, team_id bigint references public.lcl_auction_teams (id),
  opened_at timestamptz, ends_at timestamptz, closed_at timestamptz
);
create index if not exists lcl_auction_lots_a on public.lcl_auction_lots (auction_id, status, ord);
create table if not exists public.lcl_auction_bids (
  id bigint generated always as identity primary key,
  auction_id bigint not null references public.lcl_auctions (id) on delete cascade,
  lot_id bigint not null references public.lcl_auction_lots (id) on delete cascade,
  team_id bigint not null references public.lcl_auction_teams (id), user_id uuid, amount numeric not null,
  client_id text, at timestamptz not null default now(),
  cancelled boolean not null default false, cancel_reason text, cancelled_by uuid, cancelled_at timestamptz,
  by_admin boolean not null default false
);
create unique index if not exists lcl_auction_bids_client on public.lcl_auction_bids (client_id) where client_id is not null;
create index if not exists lcl_auction_bids_lot on public.lcl_auction_bids (lot_id, id);
create table if not exists public.lcl_auction_leaves (
  lot_id bigint not null references public.lcl_auction_lots (id) on delete cascade,
  team_id bigint not null references public.lcl_auction_teams (id) on delete cascade,
  user_id uuid, at timestamptz not null default now(), primary key (lot_id, team_id)
);
create table if not exists public.lcl_auction_log (
  id bigint generated always as identity primary key,
  auction_id bigint not null references public.lcl_auctions (id) on delete cascade,
  at timestamptz not null default now(), actor uuid, kind text not null, detail jsonb
);
create table if not exists public.lcl_auction_presence (
  auction_id bigint not null references public.lcl_auctions (id) on delete cascade,
  user_id uuid not null, last_seen timestamptz not null default now(), primary key (auction_id, user_id)
);
-- the live state of each auction, for instant updates on every phone (Supabase Realtime)
create table if not exists public.lcl_auction_live (auction_id bigint primary key references public.lcl_auctions (id) on delete cascade, rev bigint not null, state jsonb not null);

-- version 2: sets, retentions, Right to Match, timeouts, fan guesses, captain targets, faster rounds
alter table public.lcl_auctions add column if not exists sets jsonb not null default '[]'::jsonb;          -- [{name, price}] in order
alter table public.lcl_auctions add column if not exists retain_max int not null default 2;
alter table public.lcl_auctions add column if not exists rtm_cards int not null default 1;
alter table public.lcl_auctions add column if not exists rtm_secs int not null default 20;
alter table public.lcl_auctions add column if not exists timeouts_per_team int not null default 1;
alter table public.lcl_auctions add column if not exists timeout_secs int not null default 60;
alter table public.lcl_auctions add column if not exists timeout_team bigint;
alter table public.lcl_auctions add column if not exists timeout_until timestamptz;
alter table public.lcl_auctions add column if not exists guess_gold numeric not null default 0.1;
alter table public.lcl_auctions add column if not exists guess_secs int not null default 10;
alter table public.lcl_auction_teams add column if not exists rtm_left int not null default 0;
alter table public.lcl_auction_teams add column if not exists timeouts_left int not null default 0;
alter table public.lcl_auction_teams add column if not exists retained int not null default 0;
alter table public.lcl_auction_lots add column if not exists set_no int not null default 0;
alter table public.lcl_auction_lots add column if not exists set_name text;
alter table public.lcl_auction_lots add column if not exists prev_team text;          -- former team's code (for Right to Match)
alter table public.lcl_auction_lots add column if not exists prev_price numeric;       -- last auction's price, to compare
alter table public.lcl_auction_lots add column if not exists prev_unit text;
alter table public.lcl_auction_lots add column if not exists retained boolean not null default false;
alter table public.lcl_auction_lots add column if not exists rtm_used boolean not null default false;
alter table public.lcl_auction_lots drop constraint if exists lcl_auction_lots_status_check;
alter table public.lcl_auction_lots add constraint lcl_auction_lots_status_check check (status in ('pending', 'live', 'rtm', 'sold', 'unsold', 'skipped'));
create table if not exists public.lcl_auction_targets (
  user_id uuid not null references auth.users (id) on delete cascade, lot_id bigint not null references public.lcl_auction_lots (id) on delete cascade,
  auction_id bigint not null references public.lcl_auctions (id) on delete cascade, max_price numeric, at timestamptz not null default now(), primary key (user_id, lot_id));
create table if not exists public.lcl_auction_guesses (
  lot_id bigint not null references public.lcl_auction_lots (id) on delete cascade, user_id uuid not null references auth.users (id) on delete cascade,
  team_id bigint not null references public.lcl_auction_teams (id) on delete cascade, at timestamptz not null default now(), paid numeric, primary key (lot_id, user_id));
alter table public.lcl_auction_targets enable row level security;
alter table public.lcl_auction_guesses enable row level security;

alter table public.lcl_auctions enable row level security;
alter table public.lcl_auction_teams enable row level security;
alter table public.lcl_auction_captains enable row level security;
alter table public.lcl_auction_lots enable row level security;
alter table public.lcl_auction_bids enable row level security;
alter table public.lcl_auction_leaves enable row level security;
alter table public.lcl_auction_log enable row level security;
alter table public.lcl_auction_presence enable row level security;
alter table public.lcl_auction_live enable row level security;
-- signed-in members may read the live state (read-only); every change goes through the functions below
drop policy if exists lcl_auction_live_read on public.lcl_auction_live;
create policy lcl_auction_live_read on public.lcl_auction_live for select to authenticated using (true);
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'lcl_auction_live') then
    execute 'alter publication supabase_realtime add table public.lcl_auction_live';
  end if;
end $$;

-- ------------------------------------------------------------------ helpers
create or replace function public.lcl_auction_log_add(a bigint, k text, d jsonb) returns void
language sql security definer set search_path = public as $$ insert into public.lcl_auction_log (auction_id, actor, kind, detail) values (a, auth.uid(), k, d) $$;

-- notifications: big moments to every member (real auctions), player-by-player only to the captains
create or replace function public.lcl_auction_tell(a bigint, who text, ttl text, body text) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; ids uuid[];
begin
  select * into x from public.lcl_auctions where id = a;
  if who = 'all' and x.mode = 'real' then ids := array(select id from public.profiles where not coalesce(blocked, false));
  else ids := array(select distinct u from (select user_id u from public.lcl_auction_captains where auction_id = a and not revoked
                    union select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false)) z); end if;
  begin
    perform public.lcl_notify(u, 'tournament', left(ttl, 120), left(body, 600), '#/auction-center/' || a, 'auction:' || a || ':' || md5(ttl || body) || ':' || u, case when who = 'all' then 'high' else 'normal' end, false, 'auto') from unnest(ids) u;
  exception when others then null;   -- a notification problem must never stop the auction
  end;
end $$;

create or replace function public.lcl_auction_my_team(a bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select team_id from public.lcl_auction_captains where auction_id = a and user_id = auth.uid() and not revoked $$;

-- the money a team must keep for the players it still has to buy (minimum squad rule)
create or replace function public.lcl_auction_reserve(x public.lcl_auctions, t public.lcl_auction_teams) returns numeric
language sql immutable as $$ select greatest(0, x.min_squad - t.players - 1) * x.base_price $$;

-- everything a phone needs to draw the auction
create or replace function public.lcl_auction_state(a bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; last public.lcl_auction_lots;
begin
  select * into x from public.lcl_auctions where id = a;
  if x.id is null then return null; end if;
  select * into l from public.lcl_auction_lots where id = x.current_lot;
  select * into last from public.lcl_auction_lots where auction_id = a and status in ('sold', 'unsold') order by closed_at desc nulls last limit 1;
  return jsonb_build_object('server_now', now(), 'rev', x.rev,
    'auction', jsonb_build_object('id', x.id, 'name', x.name, 'mode', x.mode, 'status', x.status, 'paused', x.paused, 'paused_left_ms', x.paused_left_ms,
      'starts_at', x.starts_at, 'unit', x.unit, 'countdown_secs', x.countdown_secs, 'increment', x.increment, 'base_price', x.base_price, 'budget', x.budget,
      'max_squad', x.max_squad, 'min_squad', x.min_squad, 'auto_next', x.auto_next, 'announcement', x.announcement, 'announcement_at', x.announcement_at,
      'lot_closed_at', x.lot_closed_at, 'started_at', x.started_at, 'completed_at', x.completed_at,
      'sets', x.sets, 'retain_max', x.retain_max, 'rtm_cards', x.rtm_cards, 'rtm_secs', x.rtm_secs, 'timeouts_per_team', x.timeouts_per_team, 'timeout_secs', x.timeout_secs,
      'timeout_team', x.timeout_team, 'timeout_until', x.timeout_until, 'guess_gold', x.guess_gold, 'guess_secs', x.guess_secs),
    'lot', case when l.id is null then null else jsonb_build_object('id', l.id, 'ord', l.ord, 'round', l.round, 'player_key', l.player_key, 'name', l.name, 'photo', l.photo, 'note', l.note,
      'base_price', l.base_price, 'status', l.status, 'price', l.price, 'team_id', l.team_id, 'opened_at', l.opened_at, 'ends_at', l.ends_at, 'closed_at', l.closed_at,
      'next_bid', case when l.price is null then l.base_price + x.increment else l.price + x.increment end,
      'set_no', l.set_no, 'set_name', l.set_name, 'prev_team', l.prev_team, 'prev_price', l.prev_price, 'prev_unit', l.prev_unit, 'retained', l.retained, 'rtm_used', l.rtm_used) end,
    'guesses', case when l.id is null then '{}'::jsonb else (select coalesce(jsonb_object_agg(team_id::text, n), '{}'::jsonb) from (select team_id, count(*) n from public.lcl_auction_guesses where lot_id = l.id group by team_id) g) end,
    'leaves', (select coalesce(jsonb_agg(team_id), '[]'::jsonb) from public.lcl_auction_leaves where lot_id = l.id),
    'bids', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'team_id', b.team_id, 'amount', b.amount, 'at', b.at, 'cancelled', b.cancelled, 'reason', b.cancel_reason) order by b.id desc), '[]'::jsonb)
             from (select * from public.lcl_auction_bids where lot_id = l.id order by id desc limit 25) b),
    'last', case when last.id is null then null else jsonb_build_object('id', last.id, 'name', last.name, 'player_key', last.player_key, 'photo', last.photo, 'status', last.status, 'price', last.price, 'team_id', last.team_id, 'closed_at', last.closed_at,
      'prev_price', last.prev_price, 'prev_unit', last.prev_unit, 'rtm_used', last.rtm_used, 'set_name', last.set_name, 'base_price', last.base_price, 'retained', last.retained) end,
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'code', t.code, 'name', t.name, 'budget', t.budget, 'spent', t.spent, 'left', t.budget - t.spent, 'players', t.players,
        'rtm_left', t.rtm_left, 'timeouts_left', t.timeouts_left, 'retained', t.retained,
        'max_bid', case when t.players >= x.max_squad then 0 else greatest(0, t.budget - t.spent - public.lcl_auction_reserve(x, t)) end,
        'captains', (select coalesce(jsonb_agg(jsonb_build_object('user_id', c.user_id, 'name', coalesce(p.full_name, 'Captain'),
              'online', exists (select 1 from public.lcl_auction_presence z where z.auction_id = a and z.user_id = c.user_id and z.last_seen > now() - interval '25 seconds'),
              'seen', exists (select 1 from public.lcl_auction_presence z where z.auction_id = a and z.user_id = c.user_id))), '[]'::jsonb)
            from public.lcl_auction_captains c left join public.profiles p on p.id = c.user_id where c.auction_id = a and c.team_id = t.id and not c.revoked)) order by t.id), '[]'::jsonb)
      from public.lcl_auction_teams t where t.auction_id = a),
    'counts', (select jsonb_build_object('total', count(*), 'sold', count(*) filter (where status = 'sold'), 'unsold', count(*) filter (where status = 'unsold'),
        'pending', count(*) filter (where status = 'pending'), 'spent', coalesce(sum(price) filter (where status = 'sold'), 0)) from public.lcl_auction_lots where auction_id = a),
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'base_price', base_price, 'player_key', player_key, 'set_name', set_name) order by round, set_no, ord), '[]'::jsonb)
                 from (select * from public.lcl_auction_lots where auction_id = a and status = 'pending' order by round, set_no, ord limit 6) u),
    'watching', (select count(*) from public.lcl_auction_presence where auction_id = a and last_seen > now() - interval '25 seconds'));
end $$;

-- save the state for Realtime (every phone gets it at once) and bump the version
create or replace function public.lcl_auction_publish(a bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.lcl_auctions set rev = rev + 1 where id = a;
  insert into public.lcl_auction_live (auction_id, rev, state) values (a, (select rev from public.lcl_auctions where id = a), public.lcl_auction_state(a))
  on conflict (auction_id) do update set rev = excluded.rev, state = excluded.state;
end $$;

-- open a player for bidding
create or replace function public.lcl_auction_open(a bigint, p_lot bigint) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots;
begin
  select * into x from public.lcl_auctions where id = a;
  select * into l from public.lcl_auction_lots where id = p_lot and auction_id = a;
  if l.id is null then raise exception 'Player not found in this auction.'; end if;
  if l.status not in ('pending', 'skipped') then raise exception 'This player is already done — use Reopen.'; end if;
  update public.lcl_auction_lots set status = 'pending' where id = x.current_lot and status = 'live';    -- put back a player that was still open
  delete from public.lcl_auction_leaves where lot_id = p_lot;
  update public.lcl_auction_lots set status = 'live', price = null, team_id = null, opened_at = now(), closed_at = null,
    ends_at = case when x.paused then null else now() + make_interval(secs => x.countdown_secs) end where id = p_lot;
  update public.lcl_auctions set current_lot = p_lot, lot_closed_at = null, paused_left_ms = case when paused then countdown_secs * 1000 else null end where id = a;
  perform public.lcl_auction_log_add(a, 'player_open', jsonb_build_object('lot', p_lot, 'name', l.name, 'base', l.base_price));
  perform public.lcl_auction_tell(a, 'captains', '🔨 Now on auction: ' || l.name, 'Starting price ' || l.base_price || ' ' || x.unit || '. Open the Auction Center to bid.');
end $$;

-- a sale: the team pays, the squad grows, fans who guessed the buyer get their Gold (real auctions)
create or replace function public.lcl_auction_sell(a bigint, p_lot bigint, p_team bigint, why text) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; t public.lcl_auction_teams; g record;
begin
  select * into x from public.lcl_auctions where id = a;
  select * into l from public.lcl_auction_lots where id = p_lot for update;
  if l.status not in ('live', 'rtm') then return; end if;   -- never sell twice
  update public.lcl_auction_lots set status = 'sold', team_id = p_team, closed_at = now(), ends_at = null where id = l.id;
  update public.lcl_auction_teams set spent = spent + l.price, players = players + 1 where id = p_team returning * into t;
  perform public.lcl_auction_log_add(a, 'sold', jsonb_build_object('lot', l.id, 'name', l.name, 'team', t.name, 'price', l.price, 'why', why));
  perform public.lcl_auction_tell(a, 'captains', '✅ SOLD: ' || l.name, l.name || ' goes to ' || t.name || ' for ' || l.price || ' ' || x.unit || case when why = 'rtm' then ' (Right to Match)' else '' end || '.');
  if x.mode = 'real' and x.guess_gold > 0 then
    for g in select * from public.lcl_auction_guesses where lot_id = l.id and team_id = p_team and paid is null loop
      begin perform public.coin_move(g.user_id, x.guess_gold, 'auction_guess', l.id); update public.lcl_auction_guesses set paid = x.guess_gold where lot_id = l.id and user_id = g.user_id;
      exception when others then null; end;
    end loop;
  end if;
  update public.lcl_auctions set lot_closed_at = now() where id = a;
end $$;

-- close the open player: sold to the highest bid, or unsold. If the player's former team can use Right to Match, it gets a few seconds to decide first.
create or replace function public.lcl_auction_close(a bigint, why text) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; f public.lcl_auction_teams;
begin
  select * into x from public.lcl_auctions where id = a;
  select * into l from public.lcl_auction_lots where id = x.current_lot for update;
  if l.id is null or l.status <> 'live' then return; end if;
  if l.team_id is not null then
    select * into f from public.lcl_auction_teams where auction_id = a and code = l.prev_team;
    if f.id is not null and f.id <> l.team_id and not l.rtm_used and f.rtm_left > 0 and f.players < x.max_squad
       and f.budget - f.spent - public.lcl_auction_reserve(x, f) >= l.price then
      update public.lcl_auction_lots set status = 'rtm', ends_at = now() + make_interval(secs => x.rtm_secs) where id = l.id;
      perform public.lcl_auction_log_add(a, 'rtm_offer', jsonb_build_object('lot', l.id, 'name', l.name, 'team', f.name, 'price', l.price));
      return;
    end if;
    perform public.lcl_auction_sell(a, l.id, l.team_id, why);
  else
    update public.lcl_auction_lots set status = 'unsold', closed_at = now(), ends_at = null where id = l.id;
    perform public.lcl_auction_log_add(a, 'unsold', jsonb_build_object('lot', l.id, 'name', l.name, 'why', why));
    perform public.lcl_auction_tell(a, 'captains', 'UNSOLD: ' || l.name, l.name || ' got no bids.');
    update public.lcl_auctions set lot_closed_at = now() where id = a;
  end if;
end $$;

-- Right to Match decision (former team's captain, or an admin): use it = buy at the winning price; pass = sold to the winning bid
create or replace function public.lcl_auction_rtm_decide(a bigint, use_it boolean, why text) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; f public.lcl_auction_teams;
begin
  select * into x from public.lcl_auctions where id = a;
  select * into l from public.lcl_auction_lots where id = x.current_lot for update;
  if l.id is null or l.status <> 'rtm' then raise exception 'CLOSED: There is no Right to Match decision now.'; end if;
  select * into f from public.lcl_auction_teams where auction_id = a and code = l.prev_team for update;
  if use_it then
    update public.lcl_auction_teams set rtm_left = rtm_left - 1 where id = f.id;
    update public.lcl_auction_lots set rtm_used = true where id = l.id;
    perform public.lcl_auction_log_add(a, 'rtm_used', jsonb_build_object('lot', l.id, 'name', l.name, 'team', f.name, 'price', l.price, 'by', why));
    perform public.lcl_auction_sell(a, l.id, f.id, 'rtm');
  else
    perform public.lcl_auction_log_add(a, 'rtm_pass', jsonb_build_object('lot', l.id, 'name', l.name, 'team', f.name, 'by', why));
    perform public.lcl_auction_sell(a, l.id, l.team_id, 'countdown');
  end if;
end $$;

create or replace function public.auction_rtm(p_auction bigint, p_lot bigint, p_use boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; tm bigint := public.lcl_auction_my_team(p_auction);
begin
  select * into x from public.lcl_auctions where id = p_auction for update;
  select * into l from public.lcl_auction_lots where id = x.current_lot;
  if l.id is null or l.id <> p_lot or l.status <> 'rtm' then raise exception 'CLOSED: The Right to Match time is over.'; end if;
  if tm is null or tm <> (select id from public.lcl_auction_teams where auction_id = p_auction and code = l.prev_team) then raise exception 'NOT_CAPTAIN: Only the former team''s captain decides.'; end if;
  perform public.lcl_auction_rtm_decide(p_auction, p_use, 'captain');
  perform public.lcl_auction_publish(p_auction);
  return jsonb_build_object('ok', true);
end $$;

-- a team's timeout: the countdown stops for a minute so the captain can talk to the team (once per auction by default)
create or replace function public.auction_timeout(p_auction bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; t public.lcl_auction_teams; tm bigint := public.lcl_auction_my_team(p_auction);
begin
  if tm is null then raise exception 'NOT_CAPTAIN: Only captains can take a timeout.'; end if;
  select * into x from public.lcl_auctions where id = p_auction for update;
  if x.status <> 'live' or x.paused then raise exception 'PAUSED: The auction is already paused.'; end if;
  select * into l from public.lcl_auction_lots where id = x.current_lot;
  if l.id is null or l.status <> 'live' then raise exception 'CLOSED: Take a timeout while a player is on auction.'; end if;
  select * into t from public.lcl_auction_teams where id = tm for update;
  if t.timeouts_left <= 0 then raise exception 'NO_TIMEOUT: Your team has used its timeout.'; end if;
  update public.lcl_auction_teams set timeouts_left = timeouts_left - 1 where id = tm;
  update public.lcl_auctions set paused = true, paused_left_ms = greatest(1000, (extract(epoch from (l.ends_at - now())) * 1000)::int),
    timeout_team = tm, timeout_until = now() + make_interval(secs => x.timeout_secs) where id = p_auction;
  update public.lcl_auction_lots set ends_at = null where id = l.id;
  perform public.lcl_auction_log_add(p_auction, 'timeout', jsonb_build_object('team', t.name, 'secs', x.timeout_secs));
  perform public.lcl_auction_publish(p_auction);
  return jsonb_build_object('ok', true);
end $$;

-- start the countdown again after a pause or a timeout
create or replace function public.lcl_auction_resume(a bigint) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions;
begin
  select * into x from public.lcl_auctions where id = a;
  if not x.paused then return; end if;
  update public.lcl_auction_lots set ends_at = now() + make_interval(secs => greatest(5, coalesce(x.paused_left_ms, x.countdown_secs * 1000) / 1000.0)) where id = x.current_lot and status = 'live';
  update public.lcl_auctions set paused = false, paused_left_ms = null, timeout_team = null, timeout_until = null where id = a;
  perform public.lcl_auction_log_add(a, 'resume', '{}'::jsonb);
end $$;

-- fans guess the buyer in the first seconds of each player (captains can't); right guesses earn a little Gold in real auctions
create or replace function public.auction_guess(p_auction bigint, p_lot bigint, p_team bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if public.lcl_auction_my_team(p_auction) is not null then raise exception 'CAPTAIN: Captains can''t guess — you are bidding!'; end if;
  select * into x from public.lcl_auctions where id = p_auction;
  select * into l from public.lcl_auction_lots where id = x.current_lot;
  if l.id is null or l.id <> p_lot or l.status <> 'live' then raise exception 'CLOSED: Guessing has closed for this player.'; end if;
  if now() > l.opened_at + make_interval(secs => x.guess_secs) then raise exception 'CLOSED: Guesses close % seconds after a player comes up.', x.guess_secs; end if;
  if not exists (select 1 from public.lcl_auction_teams where id = p_team and auction_id = p_auction) then raise exception 'Team not found.'; end if;
  insert into public.lcl_auction_guesses (lot_id, user_id, team_id) values (l.id, auth.uid(), p_team) on conflict (lot_id, user_id) do update set team_id = excluded.team_id, at = now();
  return jsonb_build_object('ok', true);
end $$;

-- my own guesses (to show "you guessed right") and my private target list
create or replace function public.auction_mine(p_auction bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'guesses', (select coalesce(jsonb_object_agg(g.lot_id::text, jsonb_build_object('team_id', g.team_id, 'paid', g.paid)), '{}'::jsonb) from public.lcl_auction_guesses g join public.lcl_auction_lots l on l.id = g.lot_id where l.auction_id = p_auction and g.user_id = auth.uid()),
    'targets', (select coalesce(jsonb_object_agg(lot_id::text, max_price), '{}'::jsonb) from public.lcl_auction_targets where auction_id = p_auction and user_id = auth.uid())) $$;

create or replace function public.auction_target(p_auction bigint, p_lot bigint, p_max numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.lcl_auction_lots where id = p_lot and auction_id = p_auction) then raise exception 'Player not found.'; end if;
  if p_max is null then delete from public.lcl_auction_targets where user_id = auth.uid() and lot_id = p_lot;
  else insert into public.lcl_auction_targets (user_id, lot_id, auction_id, max_price) values (auth.uid(), p_lot, p_auction, p_max) on conflict (user_id, lot_id) do update set max_price = excluded.max_price, at = now(); end if;
end $$;

-- is bidding over? (time is up, or no other team can still bid)
create or replace function public.lcl_auction_due(a bigint) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; open_teams int;
begin
  select * into x from public.lcl_auctions where id = a;
  if x.status <> 'live' or x.paused then return false; end if;
  select * into l from public.lcl_auction_lots where id = x.current_lot;
  if l.id is null or l.status <> 'live' then return false; end if;
  if l.ends_at is not null and now() >= l.ends_at then return true; end if;
  -- teams that could still bid: not leading, not left, squad not full, enough money for the next bid
  select count(*) into open_teams from public.lcl_auction_teams t
  where t.auction_id = a and t.id is distinct from l.team_id and t.players < x.max_squad
    and not exists (select 1 from public.lcl_auction_leaves v where v.lot_id = l.id and v.team_id = t.id)
    and t.budget - t.spent - public.lcl_auction_reserve(x, t) >= coalesce(l.price + x.increment, l.base_price + x.increment);
  return open_teams = 0;
end $$;

-- the heartbeat: anyone's phone calls this when the countdown hits zero; it closes the player and (if set) opens the next one
create or replace function public.lcl_auction_tick(p_auction bigint) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; nxt bigint; changed boolean := false;
begin
  select * into x from public.lcl_auctions where id = p_auction for update;     -- one at a time
  if x.id is null then raise exception 'Auction not found.'; end if;
  if x.status = 'live' and x.paused and x.timeout_until is not null and now() >= x.timeout_until then perform public.lcl_auction_resume(p_auction); changed := true; end if;
  if public.lcl_auction_due(p_auction) then perform public.lcl_auction_close(p_auction, 'countdown'); changed := true; end if;
  if exists (select 1 from public.lcl_auction_lots l join public.lcl_auctions z on z.current_lot = l.id where z.id = p_auction and l.status = 'rtm' and now() >= l.ends_at and not z.paused) then
    perform public.lcl_auction_rtm_decide(p_auction, false, 'time ran out'); changed := true;
  end if;
  select * into x from public.lcl_auctions where id = p_auction;
  if x.status = 'live' and not x.paused and x.auto_next and x.lot_closed_at is not null and now() >= x.lot_closed_at + interval '7 seconds' then
    select id into nxt from public.lcl_auction_lots where auction_id = p_auction and status = 'pending' order by round, set_no, ord limit 1;
    if nxt is not null then perform public.lcl_auction_open(p_auction, nxt); changed := true; end if;
  end if;
  if changed then perform public.lcl_auction_publish(p_auction); end if;
end $$;
create or replace function public.auction_tick(p_auction bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.lcl_auction_tick(p_auction);
  return public.auction_state(p_auction);
end $$;

-- ------------------------------------------------------------------ members and captains
create or replace function public.auction_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'mode', x.mode, 'status', x.status, 'paused', x.paused, 'starts_at', x.starts_at, 'unit', x.unit,
      'teams', (select count(*) from public.lcl_auction_teams t where t.auction_id = x.id), 'players', (select count(*) from public.lcl_auction_lots l where l.auction_id = x.id),
      'sold', (select count(*) from public.lcl_auction_lots l where l.auction_id = x.id and l.status = 'sold'), 'completed_at', x.completed_at,
      'my_team', (select t.name from public.lcl_auction_captains c join public.lcl_auction_teams t on t.id = c.team_id where c.auction_id = x.id and c.user_id = auth.uid() and not c.revoked))
    order by case x.status when 'live' then 0 when 'waiting' then 1 when 'draft' then 2 else 3 end, coalesce(x.starts_at, x.created_at) desc), '[]'::jsonb)
  from public.lcl_auctions x where auth.uid() is not null and (x.status <> 'draft' or public.is_admin() or exists (select 1 from public.lcl_auction_captains c where c.auction_id = x.id and c.user_id = auth.uid())) $$;

create or replace function public.auction_state(p_auction bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in to watch the auction.'; end if;
  s := public.lcl_auction_state(p_auction);
  if s is null then raise exception 'Auction not found.'; end if;
  if s -> 'auction' ->> 'status' = 'draft' and not public.is_admin() and public.lcl_auction_my_team(p_auction) is null then raise exception 'This auction is not open yet.'; end if;
  return s || jsonb_build_object('me', jsonb_build_object('team_id', public.lcl_auction_my_team(p_auction), 'admin', public.is_admin()));
end $$;

-- "I'm here" every 10 seconds (captains' online lights, number watching)
create or replace function public.auction_ping(p_auction bigint) returns void
language plpgsql security definer set search_path = public as $$
declare was timestamptz;
begin
  if auth.uid() is null then return; end if;
  select last_seen into was from public.lcl_auction_presence where auction_id = p_auction and user_id = auth.uid();
  insert into public.lcl_auction_presence (auction_id, user_id) values (p_auction, auth.uid()) on conflict (auction_id, user_id) do update set last_seen = now();
  -- a captain coming online (or back) updates the lights for everyone
  if (was is null or was < now() - interval '25 seconds') and public.lcl_auction_my_team(p_auction) is not null then perform public.lcl_auction_publish(p_auction); end if;
end $$;

-- BID: the server works out the price (current price + increment); a team can't outbid itself, overspend, or bid after leaving
create or replace function public.lcl_auction_bid_core(p_auction bigint, p_lot bigint, p_team bigint, p_client text, p_admin boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; t public.lcl_auction_teams; amt numeric; bid_id bigint;
begin
  if p_client is not null and exists (select 1 from public.lcl_auction_bids where client_id = p_client) then
    return jsonb_build_object('ok', true, 'duplicate', true);                     -- the same tap arrived twice
  end if;
  select * into x from public.lcl_auctions where id = p_auction for update;      -- every bid waits its turn here
  if x.id is null then raise exception 'Auction not found.'; end if;
  if x.status <> 'live' then raise exception 'NOT_LIVE: The auction is not running.'; end if;
  if x.paused then raise exception 'PAUSED: The auction is paused.'; end if;
  select * into l from public.lcl_auction_lots where id = x.current_lot;
  if l.id is null or l.status <> 'live' then raise exception 'CLOSED: Bidding for this player has closed.'; end if;
  if p_lot is not null and l.id <> p_lot then raise exception 'CLOSED: That player is no longer on auction.'; end if;
  if l.ends_at is null or now() > l.ends_at then raise exception 'CLOSED: Time is up for this player.'; end if;
  select * into t from public.lcl_auction_teams where id = p_team and auction_id = p_auction;
  if t.id is null then raise exception 'Team not found.'; end if;
  if exists (select 1 from public.lcl_auction_leaves where lot_id = l.id and team_id = t.id) then raise exception 'LEFT: Your team left the bidding for this player.'; end if;
  if l.team_id = t.id then raise exception 'LEADING: You already have the highest bid.'; end if;
  if t.players >= x.max_squad then raise exception 'SQUAD_FULL: Your squad is full (% players).', x.max_squad; end if;
  amt := coalesce(l.price, l.base_price) + x.increment;
  if t.budget - t.spent - amt < public.lcl_auction_reserve(x, t) then
    raise exception 'BUDGET: Not enough budget: % % left%.', t.budget - t.spent, x.unit,
      case when public.lcl_auction_reserve(x, t) > 0 then ' (' || public.lcl_auction_reserve(x, t) || ' must be kept for the minimum squad)' else '' end;
  end if;
  insert into public.lcl_auction_bids (auction_id, lot_id, team_id, user_id, amount, client_id, by_admin) values (p_auction, l.id, t.id, auth.uid(), amt, p_client, p_admin) returning id into bid_id;
  update public.lcl_auction_lots set price = amt, team_id = t.id, ends_at = now() + make_interval(secs => x.countdown_secs) where id = l.id;
  perform public.lcl_auction_log_add(p_auction, 'bid', jsonb_build_object('lot', l.id, 'team', t.name, 'amount', amt, 'bid', bid_id, 'admin', p_admin));
  perform public.lcl_auction_publish(p_auction);
  return jsonb_build_object('ok', true, 'bid', bid_id, 'amount', amt);
end $$;

create or replace function public.auction_bid(p_auction bigint, p_lot bigint, p_client text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tm bigint := public.lcl_auction_my_team(p_auction);
begin
  if tm is null then raise exception 'NOT_CAPTAIN: Only the captains chosen by the admins can bid.'; end if;
  return public.lcl_auction_bid_core(p_auction, p_lot, tm, p_client, false);
end $$;

-- LEAVE BID: the team is out for this player for good (not for the next one). The leading team can't leave.
create or replace function public.auction_leave(p_auction bigint, p_lot bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; tm bigint := public.lcl_auction_my_team(p_auction);
begin
  if tm is null then raise exception 'NOT_CAPTAIN: Only captains can leave bidding.'; end if;
  select * into x from public.lcl_auctions where id = p_auction for update;
  select * into l from public.lcl_auction_lots where id = x.current_lot;
  if l.id is null or l.status <> 'live' or l.id <> p_lot then raise exception 'CLOSED: Bidding for this player has closed.'; end if;
  if l.team_id = tm then raise exception 'LEADING: You have the highest bid — you can''t leave unless another team outbids you.'; end if;
  insert into public.lcl_auction_leaves (lot_id, team_id, user_id) values (l.id, tm, auth.uid()) on conflict do nothing;
  perform public.lcl_auction_log_add(p_auction, 'leave', jsonb_build_object('lot', l.id, 'team', (select name from public.lcl_auction_teams where id = tm)));
  if public.lcl_auction_due(p_auction) then perform public.lcl_auction_close(p_auction, 'all others left'); end if;
  perform public.lcl_auction_publish(p_auction);
  return jsonb_build_object('ok', true);
end $$;

-- every player in an auction with the result (for the leaderboard, squads and history)
create or replace function public.auction_lots(p_auction bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if (select status from public.lcl_auctions where id = p_auction) = 'draft' and not public.is_admin() and public.lcl_auction_my_team(p_auction) is null then raise exception 'This auction is not open yet.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'ord', l.ord, 'round', l.round, 'player_key', l.player_key, 'name', l.name, 'photo', l.photo, 'note', l.note,
      'base_price', l.base_price, 'status', l.status, 'price', l.price, 'team_id', l.team_id, 'closed_at', l.closed_at,
      'set_no', l.set_no, 'set_name', l.set_name, 'prev_team', l.prev_team, 'prev_price', l.prev_price, 'prev_unit', l.prev_unit, 'retained', l.retained, 'rtm_used', l.rtm_used,
      'bids', (select count(*) from public.lcl_auction_bids b where b.lot_id = l.id and not b.cancelled)) order by l.round, l.set_no, l.ord), '[]'::jsonb)
    from public.lcl_auction_lots l where l.auction_id = p_auction);
end $$;

-- the complete bidding history and activity log (members can see it; nothing private in it)
create or replace function public.auction_history(p_auction bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if (select status from public.lcl_auctions where id = p_auction) = 'draft' and not public.is_admin() then raise exception 'This auction is not open yet.'; end if;
  return jsonb_build_object(
    'bids', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'lot_id', b.lot_id, 'player', l.name, 'team', t.name, 'amount', b.amount, 'at', b.at, 'cancelled', b.cancelled, 'reason', b.cancel_reason, 'by_admin', b.by_admin) order by b.id), '[]'::jsonb)
             from public.lcl_auction_bids b join public.lcl_auction_lots l on l.id = b.lot_id join public.lcl_auction_teams t on t.id = b.team_id where b.auction_id = p_auction),
    'log', (select coalesce(jsonb_agg(jsonb_build_object('at', g.at, 'kind', g.kind, 'detail', g.detail, 'by', coalesce(p.full_name, '')) order by g.id), '[]'::jsonb)
            from public.lcl_auction_log g left join public.profiles p on p.id = g.actor where g.auction_id = p_auction));
end $$;

-- a player's auction history (real, finished auctions) for his player page: who bought him, for how much, when
create or replace function public.auction_player_info(p_key text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('auction', x.name, 'auction_id', x.id, 'at', coalesce(x.completed_at, x.started_at), 'status', l.status, 'price', l.price, 'unit', x.unit,
      'team', t.name, 'code', t.code, 'retained', l.retained, 'rtm', l.rtm_used) order by coalesce(x.completed_at, x.started_at) desc), '[]'::jsonb)
  from public.lcl_auction_lots l join public.lcl_auctions x on x.id = l.auction_id left join public.lcl_auction_teams t on t.id = l.team_id
  where l.player_key = p_key and x.mode = 'real' and x.status = 'completed' and l.status in ('sold', 'unsold') $$;
grant execute on function public.auction_player_info(text) to anon, authenticated;

-- ------------------------------------------------------------------ admins: setting up
-- p: {id?, name, mode, starts_at, unit, countdown_secs, increment, base_price, budget, max_squad, min_squad, auto_next,
--     teams: [{code, name, budget?}], captains: [{user_id, team_code}], players: [{player_key?, name, photo?, note?, base_price?}]}
-- Teams and players can only be replaced while the auction has not started.
create or replace function public.admin_auction_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare a bigint := nullif(p ->> 'id', '')::bigint; x public.lcl_auctions; z jsonb; i int := 0;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if coalesce(trim(p ->> 'name'), '') = '' then raise exception 'Give the auction a name.'; end if;
  if a is null then
    insert into public.lcl_auctions (name, mode, created_by) values (trim(p ->> 'name'), coalesce(p ->> 'mode', 'real'), auth.uid()) returning id into a;
  end if;
  select * into x from public.lcl_auctions where id = a for update;
  if x.status not in ('draft', 'waiting') then raise exception 'This auction has started — use the live controls to change it.'; end if;
  update public.lcl_auctions set name = trim(p ->> 'name'), mode = coalesce(p ->> 'mode', mode), starts_at = nullif(p ->> 'starts_at', '')::timestamptz,
    unit = coalesce(nullif(trim(p ->> 'unit'), ''), 'points'), countdown_secs = coalesce((p ->> 'countdown_secs')::int, 15), increment = coalesce((p ->> 'increment')::numeric, 100),
    base_price = coalesce((p ->> 'base_price')::numeric, 1000), budget = coalesce((p ->> 'budget')::numeric, 10000), max_squad = coalesce((p ->> 'max_squad')::int, 15),
    min_squad = coalesce((p ->> 'min_squad')::int, 0), auto_next = coalesce((p ->> 'auto_next')::boolean, true),
    sets = coalesce(p -> 'sets', sets), retain_max = coalesce((p ->> 'retain_max')::int, 2), rtm_cards = coalesce((p ->> 'rtm_cards')::int, 1), rtm_secs = coalesce((p ->> 'rtm_secs')::int, 20),
    timeouts_per_team = coalesce((p ->> 'timeouts_per_team')::int, 1), timeout_secs = coalesce((p ->> 'timeout_secs')::int, 60),
    guess_gold = coalesce((p ->> 'guess_gold')::numeric, 0.1), guess_secs = coalesce((p ->> 'guess_secs')::int, 10) where id = a returning * into x;
  if x.min_squad > x.max_squad then raise exception 'Minimum squad can''t be more than the maximum.'; end if;
  if p ? 'teams' then
    update public.lcl_auction_lots set team_id = null where auction_id = a;
    delete from public.lcl_auction_captains where auction_id = a;
    delete from public.lcl_auction_teams where auction_id = a;
    insert into public.lcl_auction_teams (auction_id, code, name, budget, rtm_left, timeouts_left)
      select a, upper(trim(t ->> 'code')), trim(t ->> 'name'), coalesce((t ->> 'budget')::numeric, x.budget), x.rtm_cards, x.timeouts_per_team from jsonb_array_elements(p -> 'teams') t;
    if (select count(*) from public.lcl_auction_teams where auction_id = a) < 2 then raise exception 'Choose at least 2 teams.'; end if;
  end if;
  if p ? 'captains' then
    delete from public.lcl_auction_captains where auction_id = a;
    insert into public.lcl_auction_captains (auction_id, user_id, team_id, granted_by)
      select a, (c ->> 'user_id')::uuid, t.id, auth.uid() from jsonb_array_elements(p -> 'captains') c join public.lcl_auction_teams t on t.auction_id = a and t.code = upper(c ->> 'team_code')
      on conflict (auction_id, user_id) do update set team_id = excluded.team_id, revoked = false;
  end if;
  if p ? 'players' then
    delete from public.lcl_auction_lots where auction_id = a;
    for z in select * from jsonb_array_elements(p -> 'players') loop
      i := i + 1;
      insert into public.lcl_auction_lots (auction_id, ord, player_key, name, photo, note, base_price, set_no, set_name, prev_team, prev_price, prev_unit)
      values (a, i, nullif(z ->> 'player_key', ''), trim(z ->> 'name'), nullif(z ->> 'photo', ''), nullif(z ->> 'note', ''), coalesce((z ->> 'base_price')::numeric, x.base_price),
        coalesce((z ->> 'set_no')::int, 0), nullif(z ->> 'set_name', ''), nullif(upper(z ->> 'prev_team'), ''), nullif(z ->> 'prev_price', '')::numeric, nullif(z ->> 'prev_unit', ''));
      -- a retained player: already in the team's squad at a fixed price
      if nullif(z ->> 'retain_team', '') is not null then
        update public.lcl_auction_lots l set status = 'sold', retained = true, price = coalesce(nullif(z ->> 'retain_price', '')::numeric, l.base_price), closed_at = now(),
          team_id = (select id from public.lcl_auction_teams where auction_id = a and code = upper(z ->> 'retain_team'))
          where l.auction_id = a and l.ord = i;
        if (select team_id from public.lcl_auction_lots where auction_id = a and ord = i) is null then raise exception 'Retained player % has a team that is not in this auction.', z ->> 'name'; end if;
      end if;
    end loop;
    update public.lcl_auction_teams t set spent = coalesce((select sum(price) from public.lcl_auction_lots l where l.team_id = t.id and l.retained), 0),
      players = (select count(*) from public.lcl_auction_lots l where l.team_id = t.id and l.retained),
      retained = (select count(*) from public.lcl_auction_lots l where l.team_id = t.id and l.retained) where t.auction_id = a;
    if exists (select 1 from public.lcl_auction_teams where auction_id = a and retained > x.retain_max) then raise exception 'A team can retain at most % players.', x.retain_max; end if;
    if exists (select 1 from public.lcl_auction_teams where auction_id = a and spent > budget) then raise exception 'A team''s retentions cost more than its budget.'; end if;
  end if;
  perform public.lcl_auction_log_add(a, 'settings', jsonb_build_object('teams', p ? 'teams', 'players', p ? 'players', 'captains', p ? 'captains'));
  perform public.lcl_auction_publish(a);
  return a;
end $$;

-- the full setup of one auction, for the admin editor
create or replace function public.admin_auction_detail(p_auction bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select to_jsonb(x) || jsonb_build_object(
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('code', t.code, 'name', t.name, 'budget', t.budget) order by t.id), '[]'::jsonb) from public.lcl_auction_teams t where t.auction_id = x.id),
    'captains', (select coalesce(jsonb_agg(jsonb_build_object('user_id', c.user_id, 'team_code', t.code, 'name', coalesce(p.full_name, ''), 'mobile', coalesce(p.mobile, ''), 'revoked', c.revoked)), '[]'::jsonb)
                 from public.lcl_auction_captains c join public.lcl_auction_teams t on t.id = c.team_id left join public.profiles p on p.id = c.user_id where c.auction_id = x.id),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('player_key', l.player_key, 'name', l.name, 'photo', l.photo, 'note', l.note, 'base_price', l.base_price,
                  'set_no', l.set_no, 'set_name', l.set_name, 'prev_team', l.prev_team, 'prev_price', l.prev_price, 'prev_unit', l.prev_unit,
                  'retain_team', case when l.retained then (select code from public.lcl_auction_teams t where t.id = l.team_id) end, 'retain_price', case when l.retained then l.price end) order by l.ord), '[]'::jsonb)
                from public.lcl_auction_lots l where l.auction_id = x.id))
    from public.lcl_auctions x where x.id = p_auction);
end $$;

create or replace function public.admin_auction_members(q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select coalesce(jsonb_agg(z), '[]'::jsonb) from (select p.id as user_id, coalesce(p.full_name, 'Member') as name, coalesce(p.mobile, '') as mobile, l.player_name as player
    from public.profiles p left join public.lcl_player_links l on l.user_id = p.id and l.status = 'approved'
    where not coalesce(p.blocked, false) and length(trim(coalesce(q, ''))) >= 2
      and (p.full_name ilike '%' || trim(q) || '%' or l.player_name ilike '%' || trim(q) || '%' or (regexp_replace(q, '\D', '', 'g') <> '' and p.mobile like '%' || regexp_replace(q, '\D', '', 'g') || '%'))
    order by p.full_name limit 12) z);
end $$;

-- ------------------------------------------------------------------ admins: running the auction
create or replace function public.admin_auction_action(p_auction bigint, p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x public.lcl_auctions; l public.lcl_auction_lots; b public.lcl_auction_bids; prev public.lcl_auction_bids; t public.lcl_auction_teams; n bigint; left_ms int; r jsonb := '{}'::jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into x from public.lcl_auctions where id = p_auction for update;
  if x.id is null then raise exception 'Auction not found.'; end if;
  if p_action = 'bid_for' then   -- practice auctions only: an admin bids for a team (to test, or to stand in for a missing captain)
    if x.mode <> 'mock' then raise exception 'Admins can bid for a team only in practice auctions.'; end if;
    return public.lcl_auction_bid_core(p_auction, null, (p ->> 'team_id')::bigint, p ->> 'client_id', true);
  end if;
  if x.status = 'completed' and p_action not in ('reset', 'reopen_auction', 'reopen', 'delete', 'publish_squads', 'restore_squads') then raise exception 'This auction is completed — reopen it first to make changes.'; end if;
  select * into l from public.lcl_auction_lots where id = x.current_lot;

  if p_action = 'open_waiting' then
    if x.status <> 'draft' then raise exception 'Already open.'; end if;
    if (select count(*) from public.lcl_auction_lots where auction_id = p_auction) = 0 then raise exception 'Add players first.'; end if;
    update public.lcl_auctions set status = 'waiting' where id = p_auction;
    perform public.lcl_auction_tell(p_auction, 'all', '🔨 ' || x.name || ' — auction scheduled',
      coalesce('Starts ' || to_char(x.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') || ' India time. ', '') || 'Watch it live in the LCL Auction Center.');
    if x.mode = 'real' and x.starts_at > now() + interval '12 minutes' then
      begin
        insert into public.scheduled_notifications (title, body, category, audience, url, priority, popup, send_at, source)
        select '🔨 ' || x.name || ' starts in 10 minutes', 'Captains: open the Auction Center and join the waiting room. Everyone else: watch it live!', 'tournament', 'all', '#/auction-center/' || p_auction, 'high', false, x.starts_at - interval '10 minutes', 'auto';
      exception when others then null; end;
    end if;
  elsif p_action = 'start' then
    if x.status not in ('draft', 'waiting') then raise exception 'Already started.'; end if;
    update public.lcl_auctions set status = 'live', started_at = now(), paused = false where id = p_auction;
    select id into n from public.lcl_auction_lots where auction_id = p_auction and status = 'pending' order by round, set_no, ord limit 1;
    if n is null then raise exception 'No players to auction.'; end if;
    perform public.lcl_auction_log_add(p_auction, 'start', '{}'::jsonb);
    perform public.lcl_auction_tell(p_auction, 'all', '🔴 LIVE: ' || x.name, 'The auction has started. Watch every bid live in the LCL Auction Center.');
    perform public.lcl_auction_open(p_auction, n);
  elsif p_action = 'pause' then
    if x.status <> 'live' or x.paused then raise exception 'Not running.'; end if;
    left_ms := case when l.status = 'live' and l.ends_at is not null then greatest(1000, (extract(epoch from (l.ends_at - now())) * 1000)::int) end;
    update public.lcl_auctions set paused = true, paused_left_ms = left_ms, timeout_team = null, timeout_until = null where id = p_auction;
    update public.lcl_auction_lots set ends_at = null where id = l.id and status = 'live';
    perform public.lcl_auction_log_add(p_auction, 'pause', jsonb_build_object('left_ms', left_ms, 'reason', p ->> 'reason'));
    perform public.lcl_auction_tell(p_auction, 'all', '⏸ ' || x.name || ' paused', coalesce(nullif(p ->> 'reason', ''), 'The admins paused the auction. It will continue shortly.'));
  elsif p_action = 'resume' then
    if not x.paused then raise exception 'Not paused.'; end if;
    perform public.lcl_auction_resume(p_auction);
    perform public.lcl_auction_tell(p_auction, 'all', '▶ ' || x.name || ' resumed', 'Bidding is open again.');
  elsif p_action = 'next' then   -- open the chosen player (or the next in order)
    if x.status <> 'live' then raise exception 'Start the auction first.'; end if;
    n := coalesce(nullif(p ->> 'lot_id', '')::bigint, (select id from public.lcl_auction_lots where auction_id = p_auction and status = 'pending' and id <> coalesce(x.current_lot, 0) order by round, set_no, ord limit 1));
    if n is null then raise exception 'No players left — finish the auction or start a round for the unsold players.'; end if;
    if l.status = 'live' and l.team_id is not null then raise exception 'This player has bids — mark SOLD or UNSOLD first.'; end if;
    perform public.lcl_auction_open(p_auction, n);
  elsif p_action = 'skip' then
    if l.status <> 'live' then raise exception 'No player is open.'; end if;
    if l.team_id is not null then raise exception 'This player has bids — mark SOLD or UNSOLD instead.'; end if;
    update public.lcl_auction_lots set status = 'skipped', ends_at = null, closed_at = now() where id = l.id;
    update public.lcl_auctions set lot_closed_at = now() where id = p_auction;
    perform public.lcl_auction_log_add(p_auction, 'skip', jsonb_build_object('lot', l.id, 'name', l.name));
  elsif p_action = 'sold_now' then
    if l.status = 'rtm' then perform public.lcl_auction_rtm_decide(p_auction, false, 'admin'); perform public.lcl_auction_publish(p_auction); return jsonb_build_object('ok', true); end if;
    if l.status <> 'live' or l.team_id is null then raise exception 'No bid to sell to.'; end if;
    perform public.lcl_auction_close(p_auction, 'admin');
  elsif p_action = 'unsold_now' then
    if l.status <> 'live' then raise exception 'No player is open.'; end if;
    update public.lcl_auction_lots set team_id = null, price = null where id = l.id;
    update public.lcl_auction_bids set cancelled = true, cancel_reason = coalesce(nullif(p ->> 'reason', ''), 'marked unsold by admin'), cancelled_by = auth.uid(), cancelled_at = now() where lot_id = l.id and not cancelled;
    perform public.lcl_auction_close(p_auction, 'admin');
  elsif p_action = 'reopen' then   -- a correction: put a finished player back up (a sale is undone and the money returned)
    select * into l from public.lcl_auction_lots where id = (p ->> 'lot_id')::bigint and auction_id = p_auction for update;
    if l.id is null then raise exception 'Player not found.'; end if;
    if coalesce(trim(p ->> 'reason'), '') = '' then raise exception 'Write the reason for reopening.'; end if;
    if l.status = 'sold' then
      update public.lcl_auction_teams set spent = spent - l.price, players = players - 1 where id = l.team_id;
      update public.lcl_auction_bids set cancelled = true, cancel_reason = 'reopened: ' || (p ->> 'reason'), cancelled_by = auth.uid(), cancelled_at = now() where lot_id = l.id and not cancelled;
    end if;
    perform public.lcl_auction_log_add(p_auction, 'reopen', jsonb_build_object('lot', l.id, 'name', l.name, 'was', l.status, 'price', l.price, 'reason', p ->> 'reason'));
    update public.lcl_auction_lots set status = 'pending', price = null, team_id = null, closed_at = null where id = l.id;
    if x.status = 'live' and coalesce((p ->> 'open_now')::boolean, true) and (select status from public.lcl_auction_lots where id = x.current_lot) is distinct from 'live' then perform public.lcl_auction_open(p_auction, l.id); end if;
  elsif p_action = 'cancel_bid' then   -- an invalid bid: cancelled with a reason; the price goes back to the bid before it
    if coalesce(trim(p ->> 'reason'), '') = '' then raise exception 'Write the reason for cancelling the bid.'; end if;
    select * into b from public.lcl_auction_bids where id = (p ->> 'bid_id')::bigint and auction_id = p_auction for update;
    if b.id is null or b.cancelled then raise exception 'Bid not found.'; end if;
    if b.lot_id <> l.id or l.status <> 'live' then raise exception 'Only bids on the player now on auction can be cancelled (use Reopen for finished players).'; end if;
    update public.lcl_auction_bids set cancelled = true, cancel_reason = p ->> 'reason', cancelled_by = auth.uid(), cancelled_at = now() where id = b.id;
    select * into prev from public.lcl_auction_bids where lot_id = l.id and not cancelled order by id desc limit 1;
    update public.lcl_auction_lots set price = prev.amount, team_id = prev.team_id,
      ends_at = case when x.paused then null else now() + make_interval(secs => x.countdown_secs) end where id = l.id;
    perform public.lcl_auction_log_add(p_auction, 'cancel_bid', jsonb_build_object('bid', b.id, 'amount', b.amount, 'team', (select name from public.lcl_auction_teams where id = b.team_id), 'reason', p ->> 'reason'));
  elsif p_action = 'readd_team' then   -- a correction: let a team that left bid again on this player
    delete from public.lcl_auction_leaves where lot_id = l.id and team_id = (p ->> 'team_id')::bigint;
    perform public.lcl_auction_log_add(p_auction, 'readd_team', jsonb_build_object('lot', l.id, 'team_id', p ->> 'team_id', 'reason', p ->> 'reason'));
  elsif p_action = 'round2' then   -- unsold and skipped players come back in a faster round, optionally cheaper
    update public.lcl_auction_lots set status = 'pending', round = round + 1, closed_at = null,
      base_price = coalesce(nullif(p ->> 'base_price', '')::numeric, base_price) where auction_id = p_auction and status in ('unsold', 'skipped');
    if nullif(p ->> 'countdown_secs', '') is not null then update public.lcl_auctions set countdown_secs = greatest(5, (p ->> 'countdown_secs')::int) where id = p_auction; end if;
    perform public.lcl_auction_log_add(p_auction, 'new_round', jsonb_build_object('base_price', p ->> 'base_price', 'countdown_secs', p ->> 'countdown_secs'));
  elsif p_action = 'rtm' then
    perform public.lcl_auction_rtm_decide(p_auction, coalesce((p ->> 'use')::boolean, false), 'admin');
  elsif p_action = 'publish_squads' then   -- the results become the official squads in Management → Squads (the old lists are kept in History to restore)
    if x.mode <> 'real' or x.status <> 'completed' then raise exception 'Finish a real auction first.'; end if;
    perform public.lcl_auction_log_add(p_auction, 'squads_backup', jsonb_build_object('rows',
      (select coalesce(jsonb_agg(to_jsonb(tp)), '[]'::jsonb) from public.team_players tp where upper(tp.team) in (select upper(name) from public.lcl_auction_teams where auction_id = p_auction))));
    delete from public.team_players where upper(team) in (select upper(name) from public.lcl_auction_teams where auction_id = p_auction);
    insert into public.team_players (team, player_name, status, is_captain)
      select upper(tt.name), lx.name, 'approved', false from public.lcl_auction_lots lx join public.lcl_auction_teams tt on tt.id = lx.team_id where lx.auction_id = p_auction and lx.status = 'sold';
    perform public.lcl_auction_log_add(p_auction, 'squads_published', jsonb_build_object('players', (select count(*) from public.lcl_auction_lots where auction_id = p_auction and status = 'sold')));
  elsif p_action = 'restore_squads' then
    if not exists (select 1 from public.lcl_auction_log where auction_id = p_auction and kind = 'squads_backup') then raise exception 'Nothing to restore.'; end if;
    delete from public.team_players where upper(team) in (select upper(name) from public.lcl_auction_teams where auction_id = p_auction);
    insert into public.team_players overriding system value select * from jsonb_populate_recordset(null::public.team_players,
      (select detail -> 'rows' from public.lcl_auction_log where auction_id = p_auction and kind = 'squads_backup' order by id limit 1));
    perform public.lcl_auction_log_add(p_auction, 'squads_restored', '{}'::jsonb);
  elsif p_action = 'announce' then
    update public.lcl_auctions set announcement = nullif(trim(p ->> 'text'), ''), announcement_at = now() where id = p_auction;
    perform public.lcl_auction_log_add(p_auction, 'announce', jsonb_build_object('text', p ->> 'text'));
  elsif p_action = 'grant' then
    select * into t from public.lcl_auction_teams where id = (p ->> 'team_id')::bigint and auction_id = p_auction;
    if t.id is null then raise exception 'Team not found.'; end if;
    insert into public.lcl_auction_captains (auction_id, user_id, team_id, granted_by) values (p_auction, (p ->> 'user_id')::uuid, t.id, auth.uid())
    on conflict (auction_id, user_id) do update set team_id = excluded.team_id, revoked = false, granted_by = auth.uid(), granted_at = now();
    perform public.lcl_auction_log_add(p_auction, 'grant', jsonb_build_object('user', p ->> 'user_id', 'team', t.name));
  elsif p_action = 'revoke' then
    update public.lcl_auction_captains set revoked = true where auction_id = p_auction and user_id = (p ->> 'user_id')::uuid;
    perform public.lcl_auction_log_add(p_auction, 'revoke', jsonb_build_object('user', p ->> 'user_id'));
  elsif p_action = 'finish' then
    if l.status = 'live' and l.team_id is not null then raise exception 'This player has bids — mark SOLD or UNSOLD first.'; end if;
    update public.lcl_auction_lots set status = 'pending' where id = l.id and status = 'live';
    update public.lcl_auctions set status = 'completed', completed_at = now(), paused = false, current_lot = null where id = p_auction;
    perform public.lcl_auction_log_add(p_auction, 'finish', '{}'::jsonb);
    perform public.lcl_auction_tell(p_auction, 'all', '🏆 ' || x.name || ' completed',
      (select count(*) filter (where status = 'sold') || ' players sold for ' || coalesce(sum(price) filter (where status = 'sold'), 0) || ' ' || x.unit || '. See the final squads in the Auction Center.' from public.lcl_auction_lots where auction_id = p_auction));
  elsif p_action = 'reset' then   -- practice auctions only: back to the start, nothing kept
    if x.mode <> 'mock' then raise exception 'Only practice auctions can be reset.'; end if;
    delete from public.lcl_auction_bids where auction_id = p_auction;
    delete from public.lcl_auction_leaves where lot_id in (select id from public.lcl_auction_lots where auction_id = p_auction);
    delete from public.lcl_auction_guesses where lot_id in (select id from public.lcl_auction_lots where auction_id = p_auction);
    update public.lcl_auction_lots set status = 'pending', round = 1, price = null, team_id = null, opened_at = null, ends_at = null, closed_at = null, rtm_used = false where auction_id = p_auction and not retained;
    update public.lcl_auction_teams t set spent = coalesce((select sum(price) from public.lcl_auction_lots l where l.team_id = t.id and l.retained), 0), players = t.retained,
      rtm_left = x.rtm_cards, timeouts_left = x.timeouts_per_team where auction_id = p_auction;
    update public.lcl_auctions set status = 'waiting', paused = false, paused_left_ms = null, timeout_team = null, timeout_until = null, current_lot = null, lot_closed_at = null, started_at = null, completed_at = null, announcement = null where id = p_auction;
    delete from public.lcl_auction_log where auction_id = p_auction;
    perform public.lcl_auction_log_add(p_auction, 'reset', '{}'::jsonb);
  elsif p_action = 'reopen_auction' then   -- a completed auction goes back to live (e.g. to sell a player after a correction)
    if x.status <> 'completed' then raise exception 'The auction is not completed.'; end if;
    update public.lcl_auctions set status = 'live', completed_at = null, paused = false where id = p_auction;
    perform public.lcl_auction_log_add(p_auction, 'reopen_auction', jsonb_build_object('reason', p ->> 'reason'));
  elsif p_action = 'delete' then
    if x.mode = 'real' and x.status <> 'draft' then raise exception 'Real auctions can only be deleted before they open.'; end if;
    delete from public.lcl_auctions where id = p_auction;
    return jsonb_build_object('deleted', true);
  else raise exception 'Unknown action.';
  end if;
  perform public.lcl_auction_publish(p_auction);
  return jsonb_build_object('ok', true);
end $$;

-- safety net: once a minute, close any player whose time ran out even if no phone was open
create or replace function public.lcl_auction_tick_all() returns void
language plpgsql security definer set search_path = public as $$
declare a bigint;
begin
  for a in select id from public.lcl_auctions where status = 'live' and (not paused or timeout_until is not null) loop
    begin perform public.lcl_auction_tick(a); exception when others then null; end;
  end loop;
end $$;
select cron.unschedule('lcl-auction-tick') where exists (select 1 from cron.job where jobname = 'lcl-auction-tick');
select cron.schedule('lcl-auction-tick', '* * * * *', 'select public.lcl_auction_tick_all()');

revoke all on function public.lcl_auction_log_add(bigint, text, jsonb), public.lcl_auction_tell(bigint, text, text, text), public.lcl_auction_state(bigint), public.lcl_auction_publish(bigint),
  public.lcl_auction_open(bigint, bigint), public.lcl_auction_close(bigint, text), public.lcl_auction_due(bigint), public.lcl_auction_bid_core(bigint, bigint, bigint, text, boolean),
  public.lcl_auction_tick_all(), public.lcl_auction_tick(bigint), public.lcl_auction_my_team(bigint) from public, anon, authenticated;
revoke all on function public.lcl_auction_sell(bigint, bigint, bigint, text), public.lcl_auction_rtm_decide(bigint, boolean, text), public.lcl_auction_resume(bigint) from public, anon, authenticated;
revoke all on function public.auction_rtm(bigint, bigint, boolean), public.auction_timeout(bigint), public.auction_guess(bigint, bigint, bigint), public.auction_mine(bigint), public.auction_target(bigint, bigint, numeric) from public, anon;
grant execute on function public.auction_rtm(bigint, bigint, boolean), public.auction_timeout(bigint), public.auction_guess(bigint, bigint, bigint), public.auction_mine(bigint), public.auction_target(bigint, bigint, numeric) to authenticated;
revoke all on function public.auction_list(), public.auction_state(bigint), public.auction_ping(bigint), public.auction_bid(bigint, bigint, text), public.auction_leave(bigint, bigint),
  public.auction_tick(bigint), public.auction_lots(bigint), public.auction_history(bigint), public.admin_auction_save(jsonb), public.admin_auction_detail(bigint),
  public.admin_auction_members(text), public.admin_auction_action(bigint, text, jsonb) from public, anon;
grant execute on function public.auction_list(), public.auction_state(bigint), public.auction_ping(bigint), public.auction_bid(bigint, bigint, text), public.auction_leave(bigint, bigint),
  public.auction_tick(bigint), public.auction_lots(bigint), public.auction_history(bigint), public.admin_auction_save(jsonb), public.admin_auction_detail(bigint),
  public.admin_auction_members(text), public.admin_auction_action(bigint, text, jsonb) to authenticated;

select 'LCL Auction Center installed ✓' as result;
