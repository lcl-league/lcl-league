-- LCL international trade window (47). Captains release players (admin approves, price goes to the team wallet),
-- players can put themselves on the list (admin approves; their team is paid when they are sold),
-- captains request to buy (money held), the player accepts, admins approve. Fixed prices locked when the window is made.
-- A "trial" window is admin-only: admins can act as any captain or player to see how it works.

-- PART 1 — tables
create table if not exists public.lcl_trade_windows (id bigint generated always as identity primary key, name text not null,
  status text not null default 'open' check (status in ('setup','open','closed')), trial boolean not null default false,
  min_release int not null default 4, opens_at timestamptz, closes_at timestamptz, created_at timestamptz not null default now());
create table if not exists public.lcl_trade_teams (win bigint references public.lcl_trade_windows(id) on delete cascade, team text,
  captain text, vc text, primary key (win, team));
create table if not exists public.lcl_trade_players (win bigint references public.lcl_trade_windows(id) on delete cascade, k text,
  name text not null, team text not null, home text not null, price numeric not null, role text, info jsonb, primary key (win, k));
create table if not exists public.lcl_trade_listings (id bigint generated always as identity primary key,
  win bigint references public.lcl_trade_windows(id) on delete cascade, k text not null, from_team text not null,
  kind text not null check (kind in ('release','self')), status text not null default 'pending'
  check (status in ('pending','listed','rejected','sold','withdrawn')), price numeric not null, by_key text, by_user uuid,
  decided_by uuid, created_at timestamptz not null default now(), decided_at timestamptz);
create table if not exists public.lcl_trade_offers (id bigint generated always as identity primary key,
  win bigint references public.lcl_trade_windows(id) on delete cascade, listing bigint references public.lcl_trade_listings(id) on delete cascade,
  k text not null, to_team text not null, price numeric not null, status text not null default 'player'
  check (status in ('player','admin','approved','declined','expired','cancelled','rejected')), by_key text, by_user uuid,
  created_at timestamptz not null default now(), expires_at timestamptz not null, answered_at timestamptz, decided_by uuid);
create table if not exists public.lcl_trade_ledger (id bigint generated always as identity primary key,
  win bigint references public.lcl_trade_windows(id) on delete cascade, team text not null, amount numeric not null, reason text, at timestamptz not null default now());
create table if not exists public.lcl_trade_events (id bigint generated always as identity primary key,
  win bigint references public.lcl_trade_windows(id) on delete cascade, kind text not null, k text, from_team text, to_team text,
  price numeric, text text, at timestamptz not null default now());
alter table public.lcl_trade_windows enable row level security; alter table public.lcl_trade_teams enable row level security;
alter table public.lcl_trade_players enable row level security; alter table public.lcl_trade_listings enable row level security;
alter table public.lcl_trade_offers enable row level security; alter table public.lcl_trade_ledger enable row level security;
alter table public.lcl_trade_events enable row level security;

-- PART 2 — helpers
create or replace function public.lcl_trade_win(p_win bigint) returns public.lcl_trade_windows
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows;
begin
  select * into w from public.lcl_trade_windows where id = p_win;
  if w.id is null then raise exception 'Trade window not found.'; end if;
  if w.trial and not public.is_admin() then raise exception 'Trade window not found.'; end if;
  -- offers not answered in 48 hours lapse (money is released)
  update public.lcl_trade_offers set status = 'expired' where win = w.id and status in ('player','admin') and expires_at < now();
  return w;
end $$;
-- who is acting: the signed-in member's linked player, or (trial windows only) the player an admin chose to act as
create or replace function public.lcl_trade_who(w public.lcl_trade_windows, p_as text) returns text
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if p_as is not null and p_as <> '' then
    if w.trial and public.is_admin() then return p_as; end if;
    raise exception 'Acting as another player works only in a trial window.';
  end if;
  select player_key into k from public.lcl_player_links where user_id = auth.uid() and status = 'approved';
  if k is null then raise exception 'Link your account to your player profile first (Profile page).'; end if;
  return k;
end $$;
create or replace function public.lcl_trade_cap(w public.lcl_trade_windows, me text, t text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lcl_trade_teams where win = w.id and team = t and me in (captain, vc)) $$;
create or replace function public.lcl_trade_wallet(p_win bigint, t text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(amount) from public.lcl_trade_ledger where win = p_win and team = t), 0)
       - coalesce((select sum(price) from public.lcl_trade_offers where win = p_win and to_team = t and status in ('player','admin')), 0) $$;
create or replace function public.lcl_trade_note(w public.lcl_trade_windows, k text, t text, b text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if w.trial then return; end if;                       -- trial windows never notify members
  if k = '@admins' then
    for u in select id from public.profiles where role::text = 'admin' loop perform public.lcl_notify(u, 'website', t, b, '/trade', null); end loop;
  else
    select user_id into u from public.lcl_player_links where player_key = k and status = 'approved' limit 1;
    if u is not null then perform public.lcl_notify(u, 'website', t, b, '/trade', null); end if;
  end if;
end $$;
revoke all on function public.lcl_trade_note(public.lcl_trade_windows, text, text, text) from public, anon, authenticated;

-- PART 3 — everything the Trade page shows
create or replace function public.trade_state(p_win bigint default null, p_as text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows; adm boolean := public.is_admin(); me text; myteam text;
begin
  if p_win is null then
    select * into p_win from (select id from public.lcl_trade_windows where (not trial or adm)
      order by (status = 'open') desc, created_at desc limit 1) x;
  end if;
  if p_win is null then
    return jsonb_build_object('admin', adm, 'windows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'trial', trial, 'status', status) order by created_at desc), '[]') from public.lcl_trade_windows where adm));
  end if;
  w := public.lcl_trade_win(p_win);
  begin me := public.lcl_trade_who(w, p_as); exception when others then me := null; end;
  select team into myteam from public.lcl_trade_players where win = w.id and k = me;
  return jsonb_build_object('admin', adm, 'me', me, 'myteam', myteam, 'win', to_jsonb(w),
    'windows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'trial', trial, 'status', status) order by created_at desc), '[]') from public.lcl_trade_windows where not trial or adm),
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('team', t.team, 'captain', t.captain, 'vc', t.vc,
        'wallet', public.lcl_trade_wallet(w.id, t.team),
        'held', (select coalesce(sum(price), 0) from public.lcl_trade_offers where win = w.id and to_team = t.team and status in ('player','admin')),
        'released', (select count(*) from public.lcl_trade_listings where win = w.id and from_team = t.team and status in ('listed','sold')),
        'squad', (select count(*) from public.lcl_trade_players where win = w.id and team = t.team)) order by t.team), '[]') from public.lcl_trade_teams t where t.win = w.id),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'name', name, 'team', team, 'home', home, 'price', price, 'role', role, 'info', info) order by team, price desc), '[]') from public.lcl_trade_players where win = w.id),
    'listings', (select coalesce(jsonb_agg(to_jsonb(l) - 'by_user' - 'decided_by' order by l.created_at desc), '[]') from public.lcl_trade_listings l where l.win = w.id and (l.status in ('listed','sold') or adm or l.by_key = me or l.k = me or public.lcl_trade_cap(w, me, l.from_team))),
    'offers', (select coalesce(jsonb_agg(to_jsonb(o) - 'by_user' - 'decided_by' order by o.created_at desc), '[]') from public.lcl_trade_offers o where o.win = w.id and (adm or o.k = me or public.lcl_trade_cap(w, me, o.to_team) or o.status = 'approved')),
    'offerCount', (select coalesce(jsonb_object_agg(listing, n), '{}') from (select listing, count(*) n from public.lcl_trade_offers where win = w.id and status in ('player','admin') group by listing) c),
    'events', (select coalesce(jsonb_agg(to_jsonb(e) order by e.at desc), '[]') from (select * from public.lcl_trade_events where win = w.id order by at desc limit 200) e));
end $$;

-- admins: make (or update) a window. p = {id?, name, trial, min_release, opens_at, closes_at, teams:[{team,captain,vc}], players:[{k,name,team,price,role,info}]}
-- the players' prices are locked: they are loaded only while nothing has been listed yet
create or replace function public.admin_trade_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare i bigint := nullif(p->>'id', '')::bigint; x jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if i is null then
    insert into public.lcl_trade_windows (name, trial, status, min_release, opens_at, closes_at)
    values (coalesce(p->>'name', 'Trade window'), coalesce((p->>'trial')::boolean, false), case when coalesce((p->>'trial')::boolean, false) then 'open' else 'setup' end,
      coalesce((p->>'min_release')::int, 4), nullif(p->>'opens_at', '')::timestamptz, nullif(p->>'closes_at', '')::timestamptz) returning id into i;
  else
    update public.lcl_trade_windows set name = coalesce(p->>'name', name), min_release = coalesce((p->>'min_release')::int, min_release),
      opens_at = nullif(p->>'opens_at', '')::timestamptz, closes_at = nullif(p->>'closes_at', '')::timestamptz where id = i;
  end if;
  if p ? 'teams' then
    for x in select * from jsonb_array_elements(p->'teams') loop
      insert into public.lcl_trade_teams (win, team, captain, vc) values (i, x->>'team', nullif(x->>'captain', ''), nullif(x->>'vc', ''))
      on conflict (win, team) do update set captain = excluded.captain, vc = excluded.vc;
    end loop;
  end if;
  if p ? 'players' and not exists (select 1 from public.lcl_trade_listings where win = i) then
    delete from public.lcl_trade_players where win = i;
    insert into public.lcl_trade_players (win, k, name, team, home, price, role, info)
    select i, e->>'k', e->>'name', e->>'team', e->>'team', (e->>'price')::numeric, e->>'role', e->'info' from jsonb_array_elements(p->'players') e
    where exists (select 1 from public.lcl_trade_teams t where t.win = i and t.team = e->>'team');
  end if;
  return i;
end $$;
create or replace function public.admin_trade_status(p_win bigint, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_status = 'deleted' then
    if not (select trial from public.lcl_trade_windows where id = p_win) then raise exception 'Only a trial window can be deleted.'; end if;
    delete from public.lcl_trade_windows where id = p_win; return;
  end if;
  update public.lcl_trade_windows set status = p_status where id = p_win;
  if p_status = 'closed' then update public.lcl_trade_offers set status = 'cancelled' where win = p_win and status in ('player','admin'); end if;
end $$;

-- PART 4 — releasing and listing
create or replace function public.trade_list(p_win bigint, p_k text, p_as text default null) returns text
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows := public.lcl_trade_win(p_win); me text := public.lcl_trade_who(w, p_as); pl public.lcl_trade_players; kd text;
begin
  if w.status <> 'open' then raise exception 'The trade window is not open.'; end if;
  select * into pl from public.lcl_trade_players where win = w.id and k = p_k;
  if pl.k is null then raise exception 'This player is not in the trade list.'; end if;
  if p_k = me then kd := 'self';
  elsif public.lcl_trade_cap(w, me, pl.team) then kd := 'release';
  else raise exception 'Only the player himself or his captain / vice-captain can do this.'; end if;
  if kd = 'release' and exists (select 1 from public.lcl_trade_teams where win = w.id and team = pl.team and p_k in (captain, vc)) then
    raise exception 'The captain and vice-captain cannot be released.'; end if;
  if exists (select 1 from public.lcl_trade_listings where win = w.id and k = p_k and status in ('pending','listed')) then
    raise exception 'He is already on the trade list (or waiting for admin approval).'; end if;
  if exists (select 1 from public.lcl_trade_listings where win = w.id and k = p_k and status = 'sold') then
    raise exception 'He has already moved team in this window.'; end if;
  insert into public.lcl_trade_listings (win, k, from_team, kind, price, by_key, by_user) values (w.id, p_k, pl.team, kd, pl.price, me, auth.uid());
  perform public.lcl_trade_note(w, '@admins', '🔁 Trade: approval needed', pl.name || case when kd = 'self' then ' wants to go on the trade list.' else ' released by ' || pl.team || '.' end);
  return case when kd = 'self' then 'Sent to admins. Once approved you are on the trade list.' else 'Sent to admins. Once approved, ' || pl.price || ' Cr goes to your team wallet.' end;
end $$;
create or replace function public.trade_unlist(p_listing bigint, p_as text default null) returns void
language plpgsql security definer set search_path = public as $$
declare l public.lcl_trade_listings; w public.lcl_trade_windows; me text;
begin
  select * into l from public.lcl_trade_listings where id = p_listing; w := public.lcl_trade_win(l.win); me := public.lcl_trade_who(w, p_as);
  if l.status <> 'pending' or l.by_key <> me then raise exception 'Only a request still waiting for admins can be taken back, by whoever sent it.'; end if;
  update public.lcl_trade_listings set status = 'withdrawn', decided_at = now() where id = l.id;
end $$;
create or replace function public.admin_trade_listing(p_listing bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare l public.lcl_trade_listings; w public.lcl_trade_windows; nm text;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into l from public.lcl_trade_listings where id = p_listing for update; w := public.lcl_trade_win(l.win);
  if l.status <> 'pending' then raise exception 'Already decided.'; end if;
  select name into nm from public.lcl_trade_players where win = w.id and k = l.k;
  update public.lcl_trade_listings set status = case when p_ok then 'listed' else 'rejected' end, decided_by = auth.uid(), decided_at = now() where id = l.id;
  if p_ok then
    if l.kind = 'release' then insert into public.lcl_trade_ledger (win, team, amount, reason) values (w.id, l.from_team, l.price, 'Released ' || nm); end if;
    insert into public.lcl_trade_events (win, kind, k, from_team, price, text) values (w.id, l.kind, l.k, l.from_team, l.price,
      case when l.kind = 'release' then l.from_team || ' released ' || nm || ' — ' || l.price || ' Cr added to their wallet' else nm || ' (' || l.from_team || ') is available for trade' end);
  end if;
  perform public.lcl_trade_note(w, coalesce(l.by_key, ''), case when p_ok then '✅ Trade list approved' else '❌ Trade list request declined' end, nm || case when p_ok then ' is now on the trade list.' else ' stays with ' || l.from_team || '.' end);
end $$;

-- PART 5 — buying: captain requests (money held) → player accepts → admins approve
create or replace function public.trade_buy(p_listing bigint, p_as text default null) returns text
language plpgsql security definer set search_path = public as $$
declare l public.lcl_trade_listings; w public.lcl_trade_windows; me text; t text; rel int; nm text;
begin
  select * into l from public.lcl_trade_listings where id = p_listing; w := public.lcl_trade_win(l.win); me := public.lcl_trade_who(w, p_as);
  if w.status <> 'open' then raise exception 'The trade window is not open.'; end if;
  if l.status <> 'listed' then raise exception 'This player is not available.'; end if;
  select team into t from public.lcl_trade_teams where win = w.id and me in (captain, vc) limit 1;
  if t is null then raise exception 'Only a captain or vice-captain can buy.'; end if;
  if t = l.from_team then raise exception 'He is already in your team.'; end if;
  select count(*) into rel from public.lcl_trade_listings where win = w.id and from_team = t and status in ('listed','sold');
  if rel < w.min_release then raise exception 'Your team must release at least % players first (released so far: %).', w.min_release, rel; end if;
  if exists (select 1 from public.lcl_trade_listings where win = w.id and k = l.k and from_team = t and status in ('listed','sold')) then raise exception 'You released him in this window.'; end if;
  if exists (select 1 from public.lcl_trade_offers where listing = l.id and to_team = t and status in ('player','admin')) then raise exception 'You have already asked for him.'; end if;
  if public.lcl_trade_wallet(w.id, t) < l.price then raise exception 'Not enough in your wallet (% Cr free, he costs % Cr).', public.lcl_trade_wallet(w.id, t), l.price; end if;
  insert into public.lcl_trade_offers (win, listing, k, to_team, price, by_key, by_user, expires_at) values (w.id, l.id, l.k, t, l.price, me, auth.uid(), now() + interval '48 hours');
  select name into nm from public.lcl_trade_players where win = w.id and k = l.k;
  perform public.lcl_trade_note(w, l.k, '🔁 ' || t || ' want you!', t || ' have asked to buy you for ' || l.price || ' Cr. Open the Trade page to accept or decline (48 hours).');
  return l.price || ' Cr is held from your wallet. ' || nm || ' has 48 hours to accept.';
end $$;
create or replace function public.trade_cancel(p_offer bigint, p_as text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o public.lcl_trade_offers; w public.lcl_trade_windows; me text;
begin
  select * into o from public.lcl_trade_offers where id = p_offer; w := public.lcl_trade_win(o.win); me := public.lcl_trade_who(w, p_as);
  if o.status <> 'player' or not public.lcl_trade_cap(w, me, o.to_team) then raise exception 'Only the buying captain can cancel, before the player answers.'; end if;
  update public.lcl_trade_offers set status = 'cancelled', answered_at = now() where id = o.id;
end $$;
-- the player answers (an admin may answer for a player who has not linked his account)
create or replace function public.trade_answer(p_offer bigint, p_yes boolean, p_as text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o public.lcl_trade_offers; w public.lcl_trade_windows; me text; nm text;
begin
  select * into o from public.lcl_trade_offers where id = p_offer for update; w := public.lcl_trade_win(o.win);
  begin me := public.lcl_trade_who(w, p_as); exception when others then me := null; end;
  if o.status <> 'player' then raise exception 'This request is no longer waiting for an answer.'; end if;
  if coalesce(me, '') <> o.k and not public.is_admin() then raise exception 'Only the player himself can answer.'; end if;
  select name into nm from public.lcl_trade_players where win = w.id and k = o.k;
  if p_yes then
    update public.lcl_trade_offers set status = 'admin', answered_at = now(), expires_at = now() + interval '48 hours' where id = o.id;
    update public.lcl_trade_offers set status = 'cancelled', answered_at = now() where listing = o.listing and id <> o.id and status = 'player';
    perform public.lcl_trade_note(w, '@admins', '🔁 Trade: approval needed', nm || ' accepted ' || o.to_team || ' (' || o.price || ' Cr).');
  else
    update public.lcl_trade_offers set status = 'declined', answered_at = now() where id = o.id;
  end if;
  perform public.lcl_trade_note(w, coalesce(o.by_key, ''), case when p_yes then '👍 ' || nm || ' accepted' else '👎 ' || nm || ' declined' end,
    case when p_yes then 'Now waiting for admin approval.' else 'Your ' || o.price || ' Cr is back in the wallet.' end);
end $$;
create or replace function public.admin_trade_offer(p_offer bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare o public.lcl_trade_offers; l public.lcl_trade_listings; w public.lcl_trade_windows; nm text; rl text; inf jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into o from public.lcl_trade_offers where id = p_offer for update; w := public.lcl_trade_win(o.win);
  if o.status <> 'admin' then raise exception 'This request is not waiting for admins.'; end if;
  select * into l from public.lcl_trade_listings where id = o.listing for update;
  select name, role, info into nm, rl, inf from public.lcl_trade_players where win = w.id and k = o.k;
  if not p_ok then
    update public.lcl_trade_offers set status = 'rejected', decided_by = auth.uid() where id = o.id;
    perform public.lcl_trade_note(w, coalesce(o.by_key, ''), '❌ Trade not approved', nm || ' stays on the trade list; your ' || o.price || ' Cr is back.');
    return;
  end if;
  update public.lcl_trade_offers set status = 'approved', decided_by = auth.uid() where id = o.id;
  update public.lcl_trade_offers set status = 'cancelled' where listing = l.id and id <> o.id and status in ('player','admin');
  update public.lcl_trade_listings set status = 'sold' where id = l.id;
  update public.lcl_trade_players set team = o.to_team where win = w.id and k = o.k;
  insert into public.lcl_trade_ledger (win, team, amount, reason) values (w.id, o.to_team, -o.price, 'Bought ' || nm);
  if l.kind = 'self' then insert into public.lcl_trade_ledger (win, team, amount, reason) values (w.id, l.from_team, o.price, 'Sold ' || nm); end if;
  insert into public.lcl_trade_events (win, kind, k, from_team, to_team, price, text) values (w.id, 'sold', o.k, l.from_team, o.to_team, o.price,
    nm || ' moves ' || l.from_team || ' → ' || o.to_team || ' for ' || o.price || ' Cr' || coalesce(' · ' || rl, '')
    || coalesce(' · last 12 months: ' || (inf->>'m12') || ' matches, ' || (inf->>'r12') || ' runs, ' || (inf->>'w12') || ' wickets', ''));
  perform public.lcl_trade_note(w, o.k, '🎉 Welcome to ' || o.to_team, 'Your move from ' || l.from_team || ' to ' || o.to_team || ' is approved.');
  perform public.lcl_trade_note(w, coalesce(o.by_key, ''), '✅ ' || nm || ' is yours', nm || ' joins ' || o.to_team || ' for ' || o.price || ' Cr.');
end $$;

grant execute on function public.trade_state(bigint, text), public.trade_list(bigint, text, text), public.trade_unlist(bigint, text),
  public.trade_buy(bigint, text), public.trade_cancel(bigint, text), public.trade_answer(bigint, boolean, text),
  public.admin_trade_save(jsonb), public.admin_trade_status(bigint, text), public.admin_trade_listing(bigint, boolean), public.admin_trade_offer(bigint, boolean) to authenticated;
select 'Trade window ready ✓';
