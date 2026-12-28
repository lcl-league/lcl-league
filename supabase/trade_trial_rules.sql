-- 49 — trade trial rules (and: a real window being prepared stays hidden from fans until it is opened): players accept automatically, only the head admin approves, and some players ask to leave
-- PART A — buying in a trial skips the player step (goes straight to the head admin)
create or replace function public.lcl_trade_autoaccept() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'player' and (select trial from public.lcl_trade_windows where id = new.win) then
    new.status := 'admin'; new.answered_at := now(); new.expires_at := now() + interval '48 hours';
  end if;
  return new;
end $$;
drop trigger if exists lcl_trade_autoaccept on public.lcl_trade_offers;
create trigger lcl_trade_autoaccept before insert on public.lcl_trade_offers for each row execute function public.lcl_trade_autoaccept();

-- PART B — in a trial only the head admin approves releases, "leave" requests and transfers
create or replace function public.lcl_trade_headonly() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select trial from public.lcl_trade_windows where id = new.win) and new.status is distinct from old.status
     and new.status in ('listed', 'rejected', 'approved', 'sold') and not public.is_head_admin() and auth.uid() is not null then
    raise exception 'In this trial only the head admin approves.';
  end if;
  return new;
end $$;
drop trigger if exists lcl_trade_headonly_l on public.lcl_trade_listings;
create trigger lcl_trade_headonly_l before update on public.lcl_trade_listings for each row execute function public.lcl_trade_headonly();
drop trigger if exists lcl_trade_headonly_o on public.lcl_trade_offers;
create trigger lcl_trade_headonly_o before update on public.lcl_trade_offers for each row execute function public.lcl_trade_headonly();

-- PART C — some players ask to leave on their own (trial only): n per team, never the captain or vice-captain
create or replace function public.admin_trade_trial_leavers(p_win bigint, p_n int default 2) returns int
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows := public.lcl_trade_win(p_win); c int;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not w.trial then raise exception 'Only in a trial window.'; end if;
  insert into public.lcl_trade_listings (win, k, from_team, kind, price, by_key)
  select w.id, k, team, 'self', price, k from (
    select p.*, row_number() over (partition by p.team order by random()) rn from public.lcl_trade_players p
    join public.lcl_trade_teams t on t.win = p.win and t.team = p.team
    where p.win = w.id and p.k not in (coalesce(t.captain, ''), coalesce(t.vc, ''))
      and not exists (select 1 from public.lcl_trade_listings l where l.win = w.id and l.k = p.k)) x where rn <= p_n;
  get diagnostics c = row_count;
  return c;
end $$;
grant execute on function public.admin_trade_trial_leavers(bigint, int) to authenticated;

-- PART D — a window closes by itself at its closing time
create or replace function public.lcl_trade_win(p_win bigint) returns public.lcl_trade_windows
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows;
begin
  update public.lcl_trade_windows set status = 'closed' where id = p_win and status = 'open' and closes_at is not null and closes_at < now();
  select * into w from public.lcl_trade_windows where id = p_win;
  if w.id is null then raise exception 'Trade window not found.'; end if;
  if (w.trial or w.status = 'setup') and not public.is_admin() then raise exception 'Trade window not found.'; end if;
  update public.lcl_trade_offers set status = 'expired' where win = w.id and status in ('player','admin') and expires_at < now();
  if w.status = 'closed' then update public.lcl_trade_offers set status = 'cancelled' where win = w.id and status in ('player','admin'); end if;
  return w;
end $$;
-- PART E — a real window being prepared (status 'setup') is seen by admins only, until it is opened
create or replace function public.trade_state(p_win bigint default null, p_as text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows; adm boolean := public.is_admin(); me text; myteam text;
begin
  if p_win is null then
    select * into p_win from (select id from public.lcl_trade_windows where ((not trial and status <> 'setup') or adm)
      order by (status = 'open') desc, created_at desc limit 1) x;
  end if;
  if p_win is null then
    return jsonb_build_object('admin', adm, 'windows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'trial', trial, 'status', status) order by created_at desc), '[]') from public.lcl_trade_windows where adm));
  end if;
  w := public.lcl_trade_win(p_win);
  begin me := public.lcl_trade_who(w, p_as); exception when others then me := null; end;
  select team into myteam from public.lcl_trade_players where win = w.id and k = me;
  return jsonb_build_object('admin', adm, 'me', me, 'myteam', myteam, 'win', to_jsonb(w),
    'windows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'trial', trial, 'status', status) order by created_at desc), '[]') from public.lcl_trade_windows where (not trial and status <> 'setup') or adm),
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

select 'Trade trial rules ready ✓';
