-- 54 — other teams' squads and wallets are hidden: a captain sees his own team; other teams' players only once they are
-- approved onto the trade list (or are in his own deals). Admins see everything, except an admin running a team in a trial.
create or replace function public.trade_state(p_win bigint default null, p_as text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows; adm boolean := public.is_admin(); me text; myteam text; capteam text; seeall boolean;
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
  select team into capteam from public.lcl_trade_teams where win = w.id and me in (captain, vc) limit 1;
  -- who sees every squad: admins, except an admin who runs a team in a trial (he sees like a captain)
  seeall := adm and not exists (select 1 from public.lcl_trade_teams where win = w.id and admin_user = auth.uid());
  return jsonb_build_object('admin', adm, 'me', me, 'myteam', myteam, 'win', to_jsonb(w),
    'windows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'trial', trial, 'status', status) order by created_at desc), '[]') from public.lcl_trade_windows where (not trial and status <> 'setup') or adm),
    'teams', (select coalesce(jsonb_agg(jsonb_build_object('team', t.team, 'captain', t.captain, 'vc', t.vc,
        'wallet', case when seeall or t.team = capteam then public.lcl_trade_wallet(w.id, t.team) end,
        'held', case when seeall or t.team = capteam then (select coalesce(sum(price), 0) from public.lcl_trade_offers where win = w.id and to_team = t.team and status in ('player','admin')) end,
        'released', (select count(*) from public.lcl_trade_listings where win = w.id and from_team = t.team and status in ('listed','sold')),
        'squad', (select count(*) from public.lcl_trade_players where win = w.id and team = t.team)) order by t.team), '[]') from public.lcl_trade_teams t where t.win = w.id),
    -- other teams' squads stay hidden: a captain sees his own team, players on the trade list, and players in his own deals
    'players', (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'team', p.team, 'home', p.home, 'price', p.price, 'role', p.role, 'info', p.info) order by p.team, p.price desc), '[]')
      from public.lcl_trade_players p where p.win = w.id and (seeall or p.team = capteam or p.team = myteam or p.k = me or p.home = capteam
        or exists (select 1 from public.lcl_trade_listings l where l.win = w.id and l.k = p.k and l.status in ('listed','sold'))
        or exists (select 1 from public.lcl_trade_offers o where o.win = w.id and o.k = p.k and o.to_team = capteam)
        or exists (select 1 from public.lcl_trade_teams tt where tt.win = w.id and p.k in (tt.captain, tt.vc))
        or exists (select 1 from public.lcl_trade_swaps s where s.win = w.id and p.k = any(s.give || s.gets) and capteam in (s.from_team, s.to_team)))),
    'seeall', seeall, 'capteam', capteam,
    'listings', (select coalesce(jsonb_agg(to_jsonb(l) - 'by_user' - 'decided_by' order by l.created_at desc), '[]') from public.lcl_trade_listings l where l.win = w.id and (l.status in ('listed','sold') or adm or l.by_key = me or l.k = me or public.lcl_trade_cap(w, me, l.from_team))),
    'offers', (select coalesce(jsonb_agg(to_jsonb(o) - 'by_user' - 'decided_by' order by o.created_at desc), '[]') from public.lcl_trade_offers o where o.win = w.id and (adm or o.k = me or public.lcl_trade_cap(w, me, o.to_team) or o.status = 'approved')),
    'offerCount', (select coalesce(jsonb_object_agg(listing, n), '{}') from (select listing, count(*) n from public.lcl_trade_offers where win = w.id and status in ('player','admin') group by listing) c),
    'events', (select coalesce(jsonb_agg(to_jsonb(e) order by e.at desc), '[]') from (select * from public.lcl_trade_events where win = w.id order by at desc limit 200) e));
end $$;

select 'Squads hidden ✓';
