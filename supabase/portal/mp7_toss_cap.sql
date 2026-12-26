-- LCL Match Portal (part 7): the coin toss is called (Heads / Tails) by a captain, and any team player can stand in as captain.
alter table public.mp_matches add column if not exists toss_caller text;
alter table public.mp_matches add column if not exists toss_call text;
alter table public.mp_matches add column if not exists toss_coin text;
alter table public.mp_matches add column if not exists acting jsonb not null default '{}';   -- {"TEAM": user} a stand-in captain for this match

-- who leads a team in this match: the stand-in if there is one, otherwise the captain (test matches: the admin playing it)
create or replace function public.mp_capuid(m bigint, p_team text) returns uuid language sql stable security definer set search_path = public as $$
  select case when x.test then case when x.test_ctl -> upper(p_team) ->> 'who' = 'all' then (x.test_ctl -> upper(p_team) ->> 'uid')::uuid end
              else coalesce((x.acting ->> upper(p_team))::uuid, public.mp_cap(p_team)) end
  from public.mp_matches x where x.id = m $$;
create or replace function public.mp_can_cap(m bigint, p_team text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mp_bot() or case when x.test then public.mp_capuid(m, p_team) = auth.uid()
    else public.mp_cap(p_team) = auth.uid() or (x.acting ->> upper(p_team))::uuid = auth.uid() or public.is_admin() end, false)   -- unknown = no
  from public.mp_matches x where x.id = m $$;

-- since when is a captain's decision waiting for this team (null = nothing waiting)
create or replace function public.mp_cap_wait(m bigint, p_team text) returns timestamptz language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; t text := upper(p_team);
begin
  select * into x from public.mp_matches where id = m;
  if x.status = 'toss' and x.toss_winner is null and x.toss_caller = t then return x.updated_at; end if;
  if x.status = 'toss' and x.toss_winner = t then return x.updated_at; end if;
  if x.status = 'xi' and not exists (select 1 from public.mp_xi where match_id = m and team = t) then return x.updated_at; end if;
  if x.status = 'live' then
    select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
    if o.status = 'name_bowler' and r.bowl_team = t then return o.called_at; end if;
    if r.batter is null and r.bat_team = t and o.status in ('name_bowler', 'bowl', 'name_batter') then return o.called_at; end if;
  end if;
  return null;
end $$;
-- a member of the team may take over when the captain has no account, or a captain's call has waited a full minute (the captain can always take it back)
create or replace function public.mp_can_take(m bigint, p_team text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches; t text := upper(p_team); w timestamptz;
begin
  select * into x from public.mp_matches where id = m;
  if x.test or x.status not in ('toss', 'xi', 'live', 'break', 'hold') then return false; end if;
  if not exists (select 1 from public.lcl_player_links where user_id = auth.uid() and status = 'approved' and upper(team) = t) then return false; end if;
  if public.mp_capuid(m, t) = auth.uid() then return false; end if;
  if public.mp_cap(t) = auth.uid() then return true; end if;                  -- the real captain is back
  if public.mp_cap(t) is null then return true; end if;
  w := public.mp_cap_wait(m, t);
  return w is not null and now() >= w + case when x.status = 'live' then interval '30 seconds' else interval '1 minute' end;
end $$;
revoke all on function public.mp_cap_wait(bigint, text) from public, anon, authenticated; revoke all on function public.mp_can_take(bigint, text) from public, anon, authenticated;
create or replace function public.mp_take_cap(m bigint, p_team text) returns void language plpgsql security definer set search_path = public as $$
declare t text := upper(p_team); x public.mp_matches;
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if not public.mp_can_take(m, t) then raise exception 'You can take over only when your captain hasn''t answered for a minute.'; end if;
  update public.mp_matches set acting = case when public.mp_cap(t) = auth.uid() then acting - t else acting || jsonb_build_object(t, auth.uid()) end where id = m;
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, 1, 0, 'note',
    case when public.mp_cap(t) = auth.uid() then '🧢 ' || coalesce(public.arena_name(auth.uid()), 'The captain') || ' is back as captain of ' || initcap(t)
         else '🧢 ' || coalesce(public.arena_name(auth.uid()), 'A player') || ' is standing in as captain of ' || initcap(t) end);
  if public.mp_cap(t) is not null and public.mp_cap(t) <> auth.uid() then
    perform public.lcl_notify(public.mp_cap(t), 'website', '🧢 Someone is leading your team', coalesce(public.arena_name(auth.uid()), 'A player') || ' is standing in as captain of ' || initcap(t) || '. Open the match to take it back.',
      '#/match-room/' || m, 'mp-acting:' || m || ':' || t, 'high', true, 'match');
  end if;
end $$;
revoke all on function public.mp_take_cap(bigint, text) from public, anon; grant execute on function public.mp_take_cap(bigint, text) to authenticated;

create or replace function public.mp_role(m bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches; mine text;
begin
  select * into x from public.mp_matches where id = m;
  mine := (select upper(team) from public.lcl_player_links where user_id = auth.uid() and status = 'approved');
  return jsonb_build_object('admin', public.is_admin(),
    'captain_of', case when x.test then case when public.mp_capuid(m, x.team_a) = auth.uid() then x.team_a when public.mp_capuid(m, x.team_b) = auth.uid() then x.team_b end
                       when public.mp_cap(x.team_a) = auth.uid() or (x.acting ->> x.team_a)::uuid = auth.uid() then x.team_a
                       when public.mp_cap(x.team_b) = auth.uid() or (x.acting ->> x.team_b)::uuid = auth.uid() then x.team_b end,
    'acting', (select k from jsonb_each_text(x.acting) e(k, v) where v::uuid = auth.uid() limit 1),
    'chat_team', public.mp_chat_team(m),
    'following', exists (select 1 from public.mp_follow where match_id = m and user_id = auth.uid()),
    'can_take', case when mine in (x.team_a, x.team_b) and public.mp_can_take(m, mine) then mine end,
    'controls', coalesce((select jsonb_agg(player_key) from public.mp_xi where match_id = m and user_id = auth.uid() and active), '[]'),
    'test_team', (select k from jsonb_each(x.test_ctl) e(k, v) where (v ->> 'uid')::uuid = auth.uid() limit 1),
    'team', mine,
    'player', (select player_key from public.mp_xi where match_id = m and user_id = auth.uid() and active limit 1));
end $$;
revoke all on function public.mp_role(bigint) from public, anon, authenticated;

-- ───────── the toss: the away side (Team B) calls Heads or Tails ─────────
create or replace function public.mp_toss_start(m bigint) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches;
begin
  update public.mp_matches set status = 'toss', toss_caller = team_b, toss_call = null, toss_coin = null, toss_winner = null, updated_at = now() where id = m and status = 'scheduled' returning * into x;
  if x.id is null then return; end if;
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, 1, 1, 0, 'note', '🪙 Toss time — ' || initcap(x.toss_caller) || ' will call Heads or Tails.');
  if public.mp_capuid(m, x.toss_caller) is not null then
    perform public.lcl_notify(public.mp_capuid(m, x.toss_caller), 'website', '🪙 Call the toss!', 'Heads or Tails? You have 1 minute.', '#/match-room/' || m, 'mp-call:' || m, 'high', true, 'match'); end if;
end $$;
create or replace function public.mp_toss_do(m bigint, p_call text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; coin text := case when random() < 0.5 then 'heads' else 'tails' end; w text;
begin
  select * into x from public.mp_matches where id = m;
  w := case when coin = p_call then x.toss_caller else case when x.toss_caller = x.team_a then x.team_b else x.team_a end end;
  update public.mp_matches set toss_call = p_call, toss_coin = coin, toss_winner = w, updated_at = now() where id = m;
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, 1, 1, 0, 'note',
    '🪙 ' || initcap(x.toss_caller) || ' called ' || upper(p_call) || ' — it''s ' || upper(coin) || '! ' || initcap(w) || ' won the toss.');
  if public.mp_capuid(m, w) is not null then
    perform public.lcl_notify(public.mp_capuid(m, w), 'website', '🪙 You won the toss!', 'Choose to bat or bowl within ' || extract(epoch from public.mp_limit(m))::int / 60 || ' minutes.', '#/match-room/' || m, 'mp-toss:' || m, 'high', true, 'match'); end if;
end $$;
revoke all on function public.mp_toss_start(bigint) from public, anon, authenticated; revoke all on function public.mp_toss_do(bigint, text) from public, anon, authenticated;
create or replace function public.mp_toss_call(m bigint, p_call text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches;
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.status <> 'toss' or x.toss_winner is not null then raise exception 'The toss has already been called.'; end if;
  if not public.mp_can_cap(m, x.toss_caller) then raise exception 'Only the % captain calls the toss.', initcap(x.toss_caller); end if;
  if lower(p_call) not in ('heads', 'tails') then raise exception 'Call Heads or Tails.'; end if;
  perform public.mp_toss_do(m, lower(p_call));
end $$;
revoke all on function public.mp_toss_call(bigint, text) from public, anon; grant execute on function public.mp_toss_call(bigint, text) to authenticated;

-- the captain (or whoever leads the team now) hands the captaincy to a teammate; handing it to the captain ends the stand-in
create or replace function public.mp_give_cap(m bigint, p_team text, p_key text) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; t text := upper(p_team); u uuid; nm text;
begin
  if not public.mp_open() then raise exception 'Not available.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if x.test then raise exception 'In test matches the admins playing are the captains.'; end if;
  if x.status in ('done', 'abandoned') then raise exception 'The match is over.'; end if;
  if not coalesce(public.mp_cap(t) = auth.uid() or (x.acting ->> t)::uuid = auth.uid(), false) then raise exception 'Only the captain (or the player leading the team now) can hand over.'; end if;
  select user_id, player_name into u, nm from public.lcl_player_links where player_key = lower(p_key) and status = 'approved' and upper(team) = t limit 1;
  if u is null then raise exception 'Pick a teammate who has a linked account.'; end if;
  if u = auth.uid() then raise exception 'You already lead the team.'; end if;
  update public.mp_matches set acting = case when u = public.mp_cap(t) then acting - t else acting || jsonb_build_object(t, u) end where id = m;
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, 1, 0, 'note',
    '🧢 ' || coalesce(public.arena_name(auth.uid()), 'The captain') || ' handed the captaincy of ' || initcap(t) || ' to ' || coalesce(nm, initcap(p_key)));
  perform public.lcl_notify(u, 'website', '🧢 You lead ' || initcap(t) || ' now', coalesce(public.arena_name(auth.uid()), 'Your captain') || ' handed you the captaincy for this match. Open the match room.',
    '#/match-room/' || m, 'mp-give:' || m || ':' || t || ':' || extract(epoch from now())::bigint, 'high', true, 'match');
end $$;
revoke all on function public.mp_give_cap(bigint, text, text) from public, anon; grant execute on function public.mp_give_cap(bigint, text, text) to authenticated;
-- teammates with an account, for the hand-over list (only for the player leading the team)
create or replace function public.mp_teammates(m bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare x public.mp_matches; t text;
begin
  select * into x from public.mp_matches where id = m;
  if x.test then return '[]'; end if;
  t := case when public.mp_cap(x.team_a) = auth.uid() or (x.acting ->> x.team_a)::uuid = auth.uid() then x.team_a
            when public.mp_cap(x.team_b) = auth.uid() or (x.acting ->> x.team_b)::uuid = auth.uid() then x.team_b end;
  if t is null then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('key', player_key, 'name', player_name, 'captain', user_id = public.mp_cap(t)) order by player_name)
    from public.lcl_player_links where status = 'approved' and upper(team) = t and user_id <> auth.uid()), '[]');
end $$;
revoke all on function public.mp_teammates(bigint) from public, anon; grant execute on function public.mp_teammates(bigint) to authenticated;
