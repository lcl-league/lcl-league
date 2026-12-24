-- Challenge Arena 3: open challenges, double-or-nothing rematches, quick polls, fan wars, monthly arena season
-- with champions, stickers, mute, and an admin "challenge of the match" pin. Run after arena.sql, arena2.sql
-- and upgrades.sql. Changes no cricket data. Safe to run again.

alter table public.arena_challenges add column if not exists open boolean not null default false;
alter table public.arena_challenges add column if not exists stake int not null default 1 check (stake in (1, 2));
alter table public.arena_challenges add column if not exists rematch_of bigint references public.arena_challenges (id) on delete set null;
alter table public.arena_challenges add column if not exists pinned_at timestamptz;

-- quick polls in chat (a poll is posted as a message that carries it)
create table if not exists public.arena_polls (
  id bigint generated always as identity primary key, room text not null, user_id uuid not null references auth.users (id) on delete cascade,
  question text not null, options jsonb not null, created_at timestamptz not null default now(), closes_at timestamptz);
create table if not exists public.arena_poll_votes (
  poll_id bigint not null references public.arena_polls (id) on delete cascade, user_id uuid not null references auth.users (id) on delete cascade,
  opt int not null, at timestamptz not null default now(), primary key (poll_id, user_id));
alter table public.arena_messages add column if not exists poll_id bigint references public.arena_polls (id) on delete set null;
alter table public.arena_polls enable row level security;
alter table public.arena_poll_votes enable row level security;

-- mute a room or a member (fewer alerts; a muted member's messages are folded away)
create table if not exists public.arena_mutes (user_id uuid not null references auth.users (id) on delete cascade, target text not null, at timestamptz not null default now(), primary key (user_id, target));
alter table public.arena_mutes enable row level security;
create or replace function public.arena_muted(u uuid, t text) returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from public.arena_mutes where user_id = u and target = t) $$;
revoke all on function public.arena_muted(uuid, text) from public, anon, authenticated;
create or replace function public.arena_mute(p_target text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.arena_can() then raise exception 'Not available.'; end if;
  if p_target !~ '^(room:.+|user:[0-9a-f-]{36})$' then raise exception 'Bad target.'; end if;
  if p_on then insert into public.arena_mutes (user_id, target) values (auth.uid(), p_target) on conflict do nothing;
  else delete from public.arena_mutes where user_id = auth.uid() and target = p_target; end if;
end $$;
grant execute on function public.arena_mute(text, boolean) to authenticated;
create or replace function public.arena_mutes_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('target', m.target, 'name', case when m.target like 'user:%' then public.arena_name(substr(m.target, 6)::uuid) end)), '[]') from public.arena_mutes m where m.user_id = auth.uid() $$;
grant execute on function public.arena_mutes_mine() to authenticated;


create or replace function public.arena_messages_get(p_room text, p_before bigint default null, p_limit int default 40) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if not public.arena_room_ok(p_room, u) then raise exception 'You can''t open this room.'; end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'id')::bigint) from (
    select jsonb_build_object('id', m.id, 'user', m.user_id, 'name', public.arena_name(m.user_id), 'key', public.arena_key(m.user_id),
      'body', case when m.deleted_at is null then m.body end, 'deleted', m.deleted_at is not null, 'at', m.created_at, 'mine', m.user_id = u,
      'reply', (select jsonb_build_object('id', r.id, 'name', public.arena_name(r.user_id), 'body', case when r.deleted_at is null then left(r.body, 90) end)
                from public.arena_messages r where r.id = m.reply_to),
      'reacts', coalesce((select jsonb_object_agg(e.emoji, e.n) from (select emoji, count(*) n from public.arena_reactions where message_id = m.id group by emoji) e), '{}'),
      'my_reacts', coalesce((select jsonb_agg(emoji) from public.arena_reactions where message_id = m.id and user_id = u), '[]'),
      'muted', public.arena_muted(u, 'user:' || m.user_id),
      'poll', case when m.poll_id is not null then (select jsonb_build_object('id', pl.id, 'q', pl.question, 'options', pl.options, 'closes_at', pl.closes_at,
          'counts', coalesce((select jsonb_object_agg(v.opt, v.n) from (select opt, count(*) n from public.arena_poll_votes where poll_id = pl.id group by opt) v), '{}'),
          'mine', (select opt from public.arena_poll_votes where poll_id = pl.id and user_id = u)) from public.arena_polls pl where pl.id = m.poll_id) end) x
    from public.arena_messages m where m.room = p_room and (p_before is null or m.id < p_before)
    order by m.id desc limit least(greatest(coalesce(p_limit, 40), 1), 100)) s), '[]');
end $$;

create or replace function public.arena_send(p_room text, p_body text, p_reply bigint default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); b text; v bigint; who uuid; me text; c public.arena_challenges; rp public.arena_messages;
begin
  if not public.arena_room_ok(p_room, u) then raise exception 'You can''t post in this room.'; end if;
  if not (select chat_on from public.arena_settings where id = 1) and p_room not like 'ch:%' then raise exception 'Chat is switched off for now.'; end if;
  b := public.arena_clean(p_body);
  if b like ':stk:%' and b !~ '^:stk:(howzat|six|four|bowled|duck|catch|wicket|century|fifty|appeal|dropped|umpire|trophy|fire|clap)$' then raise exception 'Unknown sticker.'; end if;
  if length(b) < 1 then raise exception 'Type a message first.'; end if;
  if length(b) > 500 then raise exception 'Keep it under 500 characters.'; end if;
  if (select count(*) from public.arena_messages where user_id = u and created_at > now() - interval '10 seconds') >= 4
     or (select count(*) from public.arena_messages where user_id = u and created_at > now() - interval '1 minute') >= 15 then
    raise exception 'Slow down a little — too many messages in a short time.'; end if;
  if exists (select 1 from public.arena_messages where user_id = u and room = p_room and body = b and created_at > now() - interval '2 minutes') then
    raise exception 'You just sent that.'; end if;
  if p_reply is not null then select * into rp from public.arena_messages where id = p_reply and room = p_room; if rp.id is null then p_reply := null; end if; end if;
  insert into public.arena_messages (room, user_id, body, reply_to) values (p_room, u, b, p_reply) returning id into v;
  perform public.arena_read(p_room, v);
  me := public.arena_name(u);
  -- alerts: mentions, replies, and comments on your challenge (at most one an hour per room)
  for who in select * from public.arena_mentions(b) loop
    if who <> u and public.arena_room_ok(p_room, who) and not public.arena_muted(who, 'user:' || u) then
      perform public.lcl_notify(who, 'website', '💬 ' || me || ' mentioned you', left(b, 140), public.arena_link(p_room), 'arena-men:' || v, 'normal', true, 'arena');
    end if;
  end loop;
  if rp.id is not null and rp.user_id <> u and not public.arena_muted(rp.user_id, 'user:' || u) then
    perform public.lcl_notify(rp.user_id, 'website', '↩️ ' || me || ' replied to you', left(b, 140), public.arena_link(p_room), 'arena-rep:' || v, 'normal', true, 'arena');
  end if;
  if p_room like 'ch:%' then
    select * into c from public.arena_challenges where id = substr(p_room, 4)::bigint;
    for who in select x from unnest(array[c.creator, c.opponent]) x where x is not null and x <> u and not public.arena_muted(x, 'room:' || p_room) and not public.arena_muted(x, 'user:' || u) loop
      perform public.lcl_notify(who, 'website', '💬 New comment on your challenge', me || ': ' || left(b, 120), public.arena_link(p_room),
        'arena-com:' || c.id || ':' || who || ':' || to_char(now(), 'YYYYMMDDHH24'), 'normal', false, 'arena');
    end loop;
  end if;
  return v;
end $$;

create or replace function public.arena_card(c public.arena_challenges, u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'kind', c.kind, 'status', c.status, 'statement', c.statement,
    'creator', c.creator, 'creator_name', public.arena_name(c.creator), 'creator_key', public.arena_key(c.creator),
    'opponent', c.opponent, 'opponent_name', case when c.opponent is not null then public.arena_name(c.opponent) end, 'opponent_key', case when c.opponent is not null then public.arena_key(c.opponent) end,
    'match_id', c.match_id, 'team_a', c.team_a, 'team_b', c.team_b, 'team', c.team, 'player', c.player, 'player_name', c.player_name, 'player2', c.player2, 'player2_name', c.player2_name,
    'metric', c.metric, 'op', c.op, 'val', c.val, 'closes_at', c.closes_at, 'created_at', c.created_at,
    'outcome', c.outcome, 'actual', c.actual, 'winner', c.winner, 'winner_name', case when c.winner is not null then public.arena_name(c.winner) end, 'void_reason', c.void_reason, 'settled_at', c.settled_at,
    'sup_a', (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = 'a'),
    'sup_b', (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = 'b'),
    'comments', (select count(*) from public.arena_messages m where m.room = 'ch:' || c.id and m.deleted_at is null),
    'my_side', (select s.side from public.arena_supports s where s.challenge_id = c.id and s.user_id = u),
    'me', case when c.creator = u then 'creator' when c.opponent = u then 'opponent' end,
    'open', c.open, 'stake', c.stake, 'rematch_of', c.rematch_of, 'pinned', c.pinned_at is not null) $$;

create or replace function public.arena_create(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); isopen boolean := coalesce((p ->> 'open')::boolean, false); stk int := 1; prev public.arena_challenges; m public.prediction_matches; k text := p ->> 'kind'; opp uuid := nullif(p ->> 'opponent', '')::uuid;
  op text := nullif(p ->> 'op', ''); val numeric := nullif(p ->> 'val', '')::numeric; met text := nullif(p ->> 'metric', '');
  st text; v bigint; me text; tm text := upper(nullif(p ->> 'team', ''));
begin
  if not public.arena_can(u) then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  if not (select challenges_on from public.arena_settings where id = 1) then raise exception 'Challenges are switched off for now.'; end if;
  select * into m from public.prediction_matches where match_id = p ->> 'match_id';
  if m.match_id is null then raise exception 'Pick a match.'; end if;
  if m.starts_at is null or m.starts_at <= now() + interval '5 minutes' then raise exception 'This match has started (or starts in a few minutes) — pick an upcoming match.'; end if;
  if (select count(*) from public.arena_challenges where creator = u and created_at > now() - interval '1 day') >= 10 then raise exception 'You can create up to 10 challenges a day.'; end if;
  -- double or nothing: a rematch worth double points, only for the member who lost the last one
  if coalesce((p ->> 'double')::boolean, false) then
    select * into prev from public.arena_challenges where id = (p ->> 'rematch_of')::bigint;
    if prev.id is null or prev.status <> 'completed' or prev.opponent is null or u not in (prev.creator, prev.opponent) or prev.winner = u then
      raise exception 'Double or nothing is only for a rematch of a challenge you lost.'; end if;
    if exists (select 1 from public.arena_challenges where rematch_of = prev.id and stake = 2 and status not in ('rejected', 'cancelled', 'expired')) then raise exception 'There is already a double-or-nothing rematch for this one.'; end if;
    opp := case when prev.creator = u then prev.opponent else prev.creator end; stk := 2; isopen := false;
  end if;
  if isopen and k <> 'team' then opp := null; end if;
  if k in ('player', 'h2h', 'team_total', 'custom') and isopen then null;   -- open: no opponent yet
  elsif k in ('player', 'h2h', 'team_total', 'custom') then
    if opp is null then raise exception 'Pick the member you are challenging.'; end if;
    if opp = u then raise exception 'You can''t challenge yourself.'; end if;
    if not public.arena_can(opp) then raise exception 'That member can''t use the Challenge Arena yet.'; end if;
    if (select count(*) from public.arena_challenges where creator = u and opponent = opp and status = 'pending') >= 3 then raise exception 'You already have 3 challenges waiting for this member to answer.'; end if;
  elsif k = 'team' then opp := null;
  else raise exception 'Pick a challenge type.'; end if;
  if k in ('player', 'team_total', 'custom') and op is not null and op not in ('gt', 'gte', 'lt', 'lte') then raise exception 'Pick more than / at least / fewer than / no more than.'; end if;
  me := public.arena_name(u);
  if k = 'player' then
    if met not in ('runs', 'wickets', 'sixes', 'fours') or op is null or val is null or val < 0 or val > 500 or nullif(p ->> 'player', '') is null then raise exception 'Fill in the player, what, and the number.'; end if;
    st := initcap(p ->> 'player_name') || ' will ' || case met when 'runs' then 'score ' else 'take ' end || public.arena_opword(op) || ' ' || val ||
          case met when 'runs' then ' runs' when 'wickets' then ' wickets' when 'sixes' then ' sixes' else ' fours' end;
    if met in ('sixes', 'fours') then st := initcap(p ->> 'player_name') || ' will hit ' || public.arena_opword(op) || ' ' || val || ' ' || met; end if;
  elsif k = 'h2h' then
    if met not in ('runs', 'wickets', 'sixes') or nullif(p ->> 'player', '') is null or nullif(p ->> 'player2', '') is null or p ->> 'player' = p ->> 'player2' then raise exception 'Pick two different players and what to compare.'; end if;
    st := initcap(p ->> 'player_name') || ' will ' || case met when 'runs' then 'score more runs' when 'wickets' then 'take more wickets' else 'hit more sixes' end || ' than ' || initcap(p ->> 'player2_name');
  elsif k = 'team_total' then
    if tm is null or tm not in (upper(m.team_a), upper(m.team_b)) or op is null or val is null or val < 0 or val > 999 then raise exception 'Pick the team and the total.'; end if;
    met := 'total'; st := initcap(tm) || ' will score ' || public.arena_opword(op) || ' ' || val || ' runs';
  elsif k = 'team' then
    if tm is null or tm not in (upper(m.team_a), upper(m.team_b)) then raise exception 'Pick the team you say will win.'; end if;
    met := 'win'; st := initcap(tm) || ' will beat ' || initcap(case when upper(m.team_a) = tm then m.team_b else m.team_a end);
  else
    st := public.arena_clean(p ->> 'statement');
    if length(st) < 8 or length(st) > 160 then raise exception 'Write the challenge in 8 to 160 characters.'; end if;
    met := null; op := null; val := null;
  end if;
  st := public.arena_clean(st);
  insert into public.arena_challenges (open, stake, rematch_of, kind, creator, opponent, match_id, team_a, team_b, player, player_name, player2, player2_name, team, metric, op, val, statement, status, closes_at)
  values (isopen and k <> 'team', stk, nullif(p ->> 'rematch_of', '')::bigint, k, u, opp, m.match_id, m.team_a, m.team_b, nullif(p ->> 'player', ''), initcap(nullif(p ->> 'player_name', '')), nullif(p ->> 'player2', ''), initcap(nullif(p ->> 'player2_name', '')),
          tm, met, case when k in ('player', 'team_total') then op end, case when k in ('player', 'team_total') then val end, st,
          case when k = 'team' then 'active' else 'pending' end, m.starts_at)
  returning id into v;
  insert into public.arena_supports (challenge_id, user_id, side) values (v, u, 'a');
  if isopen and k <> 'team' then   -- tell the match room: anyone can take it
    insert into public.arena_messages (room, user_id, body) values ('match:' || m.match_id, u, '⚔️ Open challenge: "' || st || '" — who dares? Accept it in the Challenge Arena (challenge #' || v || ').');
  end if;
  if opp is not null then
    perform public.lcl_notify(opp, 'website', case when stk = 2 then '⚔️ ' || me || ' wants DOUBLE OR NOTHING!' else '⚔️ ' || me || ' challenged you!' end, '"' || st || '" — ' || initcap(m.team_a) || ' v ' || initcap(m.team_b) || '. Accept or reject before the match starts.',
      '#/arena/c/' || v, 'arena-new:' || v, 'high', true, 'arena');
  end if;
  return v;
end $$;

create or replace function public.arena_respond(p_id bigint, p_action text) returns text
language plpgsql security definer set search_path = public as $$
declare c public.arena_challenges; u uuid := auth.uid(); me text;
begin
  select * into c from public.arena_challenges where id = p_id for update;
  if c.id is null then raise exception 'Challenge not found.'; end if;
  me := public.arena_name(u);
  if p_action = 'cancel' then
    if c.creator <> u then raise exception 'Only the member who made it can cancel it.'; end if;
    if c.status not in ('pending') and not (c.kind = 'team' and c.status = 'active' and (select count(*) from public.arena_supports where challenge_id = c.id) <= 1) then
      raise exception 'It can be cancelled only before it is accepted.'; end if;
    update public.arena_challenges set status = 'cancelled', responded_at = now() where id = c.id;
    return 'cancelled';
  end if;
  -- open challenge: the first member to accept becomes the opponent
  if c.open and c.opponent is null and p_action = 'accept' and c.status = 'pending' then
    if u = c.creator then raise exception 'You can''t accept your own challenge.'; end if;
    if not public.arena_can(u) then raise exception 'Not available.'; end if;
    update public.arena_challenges set opponent = u where id = c.id returning * into c;
    delete from public.arena_supports where challenge_id = c.id and user_id = u;
  end if;
  if c.opponent is distinct from u then raise exception 'Only the challenged member can answer.'; end if;
  if c.status <> 'pending' then raise exception 'This challenge has already been answered.'; end if;
  if now() >= c.closes_at then update public.arena_challenges set status = 'expired' where id = c.id; raise exception 'Too late — the match has started.'; end if;
  if p_action = 'accept' then
    update public.arena_challenges set status = 'active', responded_at = now() where id = c.id;
    insert into public.arena_supports (challenge_id, user_id, side) values (c.id, u, 'b') on conflict (challenge_id, user_id) do update set side = 'b', at = now();
    perform public.lcl_notify(c.creator, 'website', '✅ ' || me || ' accepted your challenge', '"' || c.statement || '" is on! Members can now support a side.', '#/arena/c/' || c.id, 'arena-acc:' || c.id, 'high', true, 'arena');
    return 'active';
  elsif p_action = 'reject' then
    update public.arena_challenges set status = 'rejected', responded_at = now() where id = c.id;
    perform public.lcl_notify(c.creator, 'website', '❌ ' || me || ' turned down your challenge', '"' || c.statement || '"', '#/arena/c/' || c.id, 'arena-rej:' || c.id, 'normal', true, 'arena');
    return 'rejected';
  end if;
  raise exception 'Unknown action.';
end $$;

create or replace function public.arena_award(c public.arena_challenges) returns void
language plpgsql security definer set search_path = public as $$
declare s public.arena_settings; w uuid; r record; st int;
begin
  select * into s from public.arena_settings where id = 1;
  if c.opponent is not null and c.winner is not null then
    insert into public.arena_points (user_id, challenge_id, reason, points) values (c.winner, c.id, 'win', s.pts_win * coalesce(c.stake, 1)) on conflict do nothing;
    st := public.arena_streak(c.winner);
    if st = 3 then insert into public.arena_points (user_id, challenge_id, reason, points) values (c.winner, c.id, 'streak3', s.pts_streak3) on conflict do nothing; end if;
    if st = 5 then insert into public.arena_points (user_id, challenge_id, reason, points) values (c.winner, c.id, 'streak5', s.pts_streak5) on conflict do nothing; end if;
  end if;
  -- open team challenges: everyone who picked the right side made a correct prediction
  if c.kind = 'team' and c.outcome is not null then
    for r in select user_id from public.arena_supports where challenge_id = c.id and side = case when c.outcome then 'a' else 'b' end loop
      insert into public.arena_points (user_id, challenge_id, reason, points) values (r.user_id, c.id, 'predict', s.pts_predict) on conflict do nothing;
    end loop;
  end if;
end $$;

create or replace function public.arena_admin_do(p_action text, p jsonb default '{}'::jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare c public.arena_challenges; u uuid := auth.uid();
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_action = 'settings' then
    update public.arena_settings set audience = coalesce(p ->> 'audience', audience), chat_on = coalesce((p ->> 'chat_on')::boolean, chat_on),
      challenges_on = coalesce((p ->> 'challenges_on')::boolean, challenges_on), pts_win = coalesce((p ->> 'pts_win')::int, pts_win),
      pts_predict = coalesce((p ->> 'pts_predict')::int, pts_predict), pts_streak3 = coalesce((p ->> 'pts_streak3')::int, pts_streak3), pts_streak5 = coalesce((p ->> 'pts_streak5')::int, pts_streak5),
      blocked_words = coalesce((select array_agg(lower(btrim(w))) from jsonb_array_elements_text(p -> 'blocked_words') w where btrim(w) <> ''), blocked_words),
      updated_by = u, updated_at = now() where id = 1;
  elsif p_action = 'decide' then   -- custom or disputed: p = {id, result: 'a'|'b'|'void', note}
    select * into c from public.arena_challenges where id = (p ->> 'id')::bigint for update;
    if c.id is null then raise exception 'Not found.'; end if;
    if c.status = 'completed' then   -- correcting a result: take back its points first
      delete from public.arena_points where challenge_id = c.id;
    end if;
    if p ->> 'result' = 'void' then
      update public.arena_challenges set status = 'void', void_reason = coalesce(nullif(p ->> 'note', ''), 'Cancelled by an admin'), outcome = null, winner = null, settled_at = now(), decided_by = u where id = c.id returning * into c;
    else
      update public.arena_challenges set status = 'completed', outcome = (p ->> 'result') = 'a', settled_at = now(), decided_by = u,
        winner = case when opponent is null then null when (p ->> 'result') = 'a' then creator else opponent end,
        actual = coalesce(actual, '{}'::jsonb) || jsonb_build_object('text', coalesce(nullif(p ->> 'note', ''), 'Decided by an admin'))
      where id = c.id returning * into c;
      perform public.arena_award(c);
    end if;
    perform public.arena_tell_result(c);
  elsif p_action = 'delete_challenge' then
    update public.arena_challenges set status = 'cancelled', void_reason = 'Removed by an admin' where id = (p ->> 'id')::bigint;
    delete from public.arena_points where challenge_id = (p ->> 'id')::bigint;
  elsif p_action = 'pin' then   -- one pinned challenge per match: the admin's "challenge of the match"
    select * into c from public.arena_challenges where id = (p ->> 'id')::bigint;
    if c.id is null then raise exception 'Not found.'; end if;
    if c.pinned_at is not null then update public.arena_challenges set pinned_at = null where id = c.id;
    else update public.arena_challenges set pinned_at = null where match_id = c.match_id and pinned_at is not null;
      update public.arena_challenges set pinned_at = now() where id = c.id; end if;
  elsif p_action = 'report_done' then
    update public.arena_reports set status = 'done' where id = (p ->> 'id')::bigint;
  elsif p_action = 'ban' then
    insert into public.arena_bans (user_id, until, reason, by_user) values ((p ->> 'user')::uuid, case when (p ->> 'days')::int > 0 then now() + make_interval(days => (p ->> 'days')::int) end, p ->> 'reason', u)
    on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, by_user = u, at = now();
  elsif p_action = 'unban' then
    delete from public.arena_bans where user_id = (p ->> 'user')::uuid;
  else raise exception 'Unknown action.'; end if;
  insert into public.admin_log (admin_id, action, detail, target_id) values (u, 'arena_' || p_action, p, nullif(p ->> 'user', '')::uuid);
  return 'ok';
end $$;

create or replace function public.arena_highlights() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if not public.arena_can(u) then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  return jsonb_build_object(
    'matches', coalesce((select jsonb_agg(public.arena_card(c, u) order by c.closes_at) from (
      select distinct on (c.match_id) c.* from public.arena_challenges c
      where c.status in ('pending', 'active') and c.closes_at > now()
      order by c.match_id, (c.pinned_at is not null) desc, ((select count(*) from public.arena_supports s where s.challenge_id = c.id)
                            + 2 * (select count(distinct m.user_id) from public.arena_messages m where m.room = 'ch:' || c.id and m.deleted_at is null)) desc, c.id) c), '[]'),
    'week', (select public.arena_card(c, u) from public.arena_challenges c
      where c.status = 'completed' and c.settled_at > now() - interval '7 days'
      order by ((select count(*) from public.arena_supports s where s.challenge_id = c.id)
                + 2 * (select count(distinct m.user_id) from public.arena_messages m where m.room = 'ch:' || c.id and m.deleted_at is null)) desc, c.settled_at desc limit 1));
end $$;
-- ───────── quick polls ─────────
create or replace function public.arena_poll_create(p_room text, p_q text, p_options jsonb, p_hours int default 24) returns bigint
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); q text; opts jsonb; pid bigint; mid bigint;
begin
  if not public.arena_room_ok(p_room, u) or p_room like 'ch:%' then raise exception 'You can''t post a poll here.'; end if;
  q := public.arena_clean(p_q);
  if length(q) < 4 or length(q) > 140 then raise exception 'Write the question in 4 to 140 characters.'; end if;
  select jsonb_agg(public.arena_clean(o)) into opts from (select btrim(o) o from jsonb_array_elements_text(p_options) o where btrim(o) <> '' limit 4) z;
  if jsonb_array_length(coalesce(opts, '[]')) < 2 then raise exception 'Give at least two answers.'; end if;
  if (select count(*) from public.arena_polls where user_id = u and created_at > now() - interval '1 hour') >= 3 then raise exception 'Up to 3 polls an hour.'; end if;
  insert into public.arena_polls (room, user_id, question, options, closes_at) values (p_room, u, q, opts, now() + make_interval(hours => least(greatest(coalesce(p_hours, 24), 1), 72))) returning id into pid;
  insert into public.arena_messages (room, user_id, body, poll_id) values (p_room, u, '📊 ' || q, pid) returning id into mid;
  perform public.arena_read(p_room, mid);
  return pid;
end $$;
grant execute on function public.arena_poll_create(text, text, jsonb, int) to authenticated;

create or replace function public.arena_poll_vote(p_poll bigint, p_opt int) returns void
language plpgsql security definer set search_path = public as $$
declare pl public.arena_polls;
begin
  select * into pl from public.arena_polls where id = p_poll;
  if pl.id is null or not public.arena_room_ok(pl.room) then raise exception 'Poll not found.'; end if;
  if pl.closes_at is not null and now() > pl.closes_at then raise exception 'This poll has closed.'; end if;
  if p_opt is null or p_opt < 0 or p_opt >= jsonb_array_length(pl.options) then raise exception 'Pick an answer.'; end if;
  insert into public.arena_poll_votes (poll_id, user_id, opt) values (p_poll, auth.uid(), p_opt)
  on conflict (poll_id, user_id) do update set opt = excluded.opt, at = now();
end $$;
grant execute on function public.arena_poll_vote(bigint, int) to authenticated;

-- ───────── fan wars: challenge points added up by each member's team ─────────
create or replace function public.arena_team_of(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select upper(coalesce((select l.team from public.lcl_player_links l where l.user_id = u and l.status = 'approved'), (select p.team from public.profiles p where p.id = u))) $$;
revoke all on function public.arena_team_of(uuid) from public, anon, authenticated;
create or replace function public.arena_fanwars(p_month text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.arena_can() then raise exception 'Not available.'; end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'points')::int desc, (x ->> 'fans')::int desc) from (
    select jsonb_build_object('team', t.team, 'points', coalesce(sum(pt.points), 0), 'fans', count(distinct pt.user_id),
      'top', (select public.arena_name(pp.user_id) from public.arena_points pp where public.arena_team_of(pp.user_id) = t.team
                and (p_month is null or to_char(pp.at at time zone 'Asia/Kolkata', 'YYYY-MM') = p_month) group by pp.user_id order by sum(pp.points) desc limit 1)) x
    from (select distinct public.arena_team_of(user_id) team from public.arena_points) t
    left join public.arena_points pt on public.arena_team_of(pt.user_id) = t.team and (p_month is null or to_char(pt.at at time zone 'Asia/Kolkata', 'YYYY-MM') = p_month)
    where t.team is not null group by t.team) s), '[]');
end $$;
grant execute on function public.arena_fanwars(text) to authenticated;

-- ───────── monthly arena season ─────────
-- the month's table (India time); the all-time table stays as it is
create or replace function public.arena_board_month(p_month text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.arena_can() then raise exception 'Not available.'; end if;
  if p_month !~ '^\d{4}-\d{2}$' then raise exception 'Month as YYYY-MM.'; end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'points')::int desc, (x ->> 'won')::int desc) from (
    select jsonb_build_object('user', u.user_id, 'name', public.arena_name(u.user_id), 'key', public.arena_key(u.user_id),
      'points', sum(u.points),
      'won', (select count(*) from public.arena_challenges c where c.status = 'completed' and c.winner = u.user_id and c.opponent is not null and to_char(c.settled_at at time zone 'Asia/Kolkata', 'YYYY-MM') = p_month),
      'played', (select count(*) from public.arena_challenges c where c.status = 'completed' and c.opponent is not null and u.user_id in (c.creator, c.opponent) and to_char(c.settled_at at time zone 'Asia/Kolkata', 'YYYY-MM') = p_month),
      'predicted', (select count(*) from public.arena_points pp where pp.user_id = u.user_id and pp.reason = 'predict' and to_char(pp.at at time zone 'Asia/Kolkata', 'YYYY-MM') = p_month)) x
    from public.arena_points u where to_char(u.at at time zone 'Asia/Kolkata', 'YYYY-MM') = p_month group by u.user_id) s), '[]');
end $$;
grant execute on function public.arena_board_month(text) to authenticated;

-- champions of finished months (the top of each month's table)
create or replace function public.arena_champions() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x ->> 'month' desc), '[]') from (
    select distinct on (mo) jsonb_build_object('month', mo, 'user', user_id, 'name', public.arena_name(user_id), 'key', public.arena_key(user_id), 'points', pts) x
    from (select to_char(at at time zone 'Asia/Kolkata', 'YYYY-MM') mo, user_id, sum(points) pts from public.arena_points group by 1, 2) t
    where mo < to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM')
    order by mo, pts desc, user_id) z $$;
grant execute on function public.arena_champions() to authenticated;

-- monthly champion alert + badge: on the 1st, once
create table if not exists public.arena_month_log (month text primary key, sent_at timestamptz default now());
alter table public.arena_month_log enable row level security;
create or replace function public.arena_month_tick() returns text
language plpgsql security definer set search_path = public as $$
declare last text := to_char((now() at time zone 'Asia/Kolkata') - interval '1 month', 'YYYY-MM'); ch jsonb; u uuid;
begin
  if exists (select 1 from public.arena_month_log where month = last) then return 'sent'; end if;
  select x into ch from jsonb_array_elements(public.arena_champions()) x where x ->> 'month' = last;
  insert into public.arena_month_log (month) values (last);
  if ch is null then return 'no champion'; end if;
  for u in select p.id from public.profiles p where public.arena_can(p.id) loop
    perform public.lcl_notify(u, 'website', '👑 Arena champion of ' || to_char(to_date(last || '-01', 'YYYY-MM-DD'), 'FMMonth') || ': ' || (ch ->> 'name'),
      (ch ->> 'name') || ' topped the Challenge Arena with ' || (ch ->> 'points') || ' points. A new month has started — the table is back to zero!', '#/arena?tab=board', 'arena-champ-' || last, 'normal', u = (ch ->> 'user')::uuid, 'arena');
  end loop;
  return 'champion ' || (ch ->> 'name');
end $$;
revoke all on function public.arena_month_tick() from public, anon, authenticated;
select cron.unschedule('lcl-arena-month') where exists (select 1 from cron.job where jobname = 'lcl-arena-month');
select cron.schedule('lcl-arena-month', '20 * 1 * *', 'select public.arena_month_tick()');

-- badges: + 👑 monthly champion
create or replace function public.arena_badges(u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select
    (select count(*) from public.arena_challenges c where c.creator = u and c.status not in ('cancelled')) made,
    (select count(*) from public.arena_challenges c where c.status = 'completed' and c.winner = u and c.opponent is not null) won,
    (select count(*) from public.arena_points p where p.user_id = u and p.reason = 'predict') picks,
    public.arena_streak(u, true) best,
    (select count(*) from jsonb_array_elements(public.arena_champions()) x where x ->> 'user' = u::text) crowns,
    (select count(*) from (select least(creator, opponent) a, greatest(creator, opponent) b,
        count(*) filter (where winner = u) w, count(*) filter (where winner is not null and winner <> u) l
      from public.arena_challenges where status = 'completed' and opponent is not null and u in (creator, opponent) group by 1, 2) r where r.w >= 3 and r.w > r.l) rivals)
  select to_jsonb(array_remove(array[case when crowns >= 1 then 'champion' end, case when made >= 1 then 'starter' end,
    case when won >= 1 then 'first' end, case when won >= 5 then 'five' end, case when won >= 10 then 'ten' end,
    case when picks >= 10 then 'predictor' end, case when rivals >= 1 then 'rival' end, case when best >= 5 then 'unbeaten' end], null)) from s $$;
grant execute on function public.arena_badges(uuid) to authenticated;

select 'Challenge Arena 3 ready ✓' as status;
