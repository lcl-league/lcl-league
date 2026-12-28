-- 48 — trade trial: each admin runs one sample team (as its captain, and answers for its players). Trials are never
-- shown to fans, never notify anyone, and are deleted with "Delete trial" (or automatically after 3 days).
alter table public.lcl_trade_teams add column if not exists admin_user uuid;

-- in a trial, an admin who owns a team acts as that team's captain
create or replace function public.lcl_trade_who(w public.lcl_trade_windows, p_as text) returns text
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if p_as is not null and p_as <> '' then
    if w.trial and public.is_admin() then return p_as; end if;
    raise exception 'Acting as another player works only in a trial window.';
  end if;
  if w.trial then
    select coalesce(captain, vc) into k from public.lcl_trade_teams where win = w.id and admin_user = auth.uid() limit 1;
    if k is not null then return k; end if;
  end if;
  select player_key into k from public.lcl_player_links where user_id = auth.uid() and status = 'approved';
  if k is null then raise exception 'Link your account to your player profile first (Profile page).'; end if;
  return k;
end $$;

create or replace function public.admin_trade_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare i bigint := nullif(p->>'id', '')::bigint; x jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  delete from public.lcl_trade_windows where trial and created_at < now() - interval '3 days';   -- old trials leave no trace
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
      insert into public.lcl_trade_teams (win, team, captain, vc, admin_user) values (i, x->>'team', nullif(x->>'captain', ''), nullif(x->>'vc', ''), nullif(x->>'admin', '')::uuid)
      on conflict (win, team) do update set captain = excluded.captain, vc = excluded.vc, admin_user = excluded.admin_user;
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

-- which admin runs which trial team (names for the page)
create or replace function public.trade_trial_admins(p_win bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then coalesce(jsonb_object_agg(t.team, jsonb_build_object('id', t.admin_user, 'name', p.full_name, 'me', t.admin_user = auth.uid())), '{}') else '{}' end
  from public.lcl_trade_teams t join public.profiles p on p.id = t.admin_user where t.win = p_win $$;
grant execute on function public.trade_trial_admins(bigint) to authenticated;
select 'Trade trial for admins ready ✓';
