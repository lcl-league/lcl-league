-- LCL CHALLENGE ARENA: community chat, member-vs-member challenges, team rivalries, supporters, comments,
-- automatic results from the official S09 scorecards, points, leaderboard and rivalries.
-- Friendly game only: points have no cash value and nothing is wagered.
-- Starts for ADMINS ONLY (test mode). Admin → Challenge Arena → "Open to linked members" when ready.
-- Uses the existing accounts, player links, S09 fixtures (prediction_matches) and alerts (lcl_notify).
-- Changes no existing table. Safe to run again.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- ───────────────────────────── settings ─────────────────────────────
create table if not exists public.arena_settings (
  id int primary key default 1 check (id = 1),
  audience text not null default 'admins' check (audience in ('admins', 'linked', 'all')),
  chat_on boolean not null default true, challenges_on boolean not null default true,
  pts_win int not null default 10, pts_predict int not null default 5, pts_streak3 int not null default 10, pts_streak5 int not null default 25,
  blocked_words text[] not null default array['fuck', 'f*ck', 'shit', 'bitch', 'bastard', 'asshole', 'motherfucker', 'dick', 'pussy', 'slut', 'whore', 'myre', 'myru', 'poori', 'thayoli', 'kunna', 'pooru', 'mairu', 'patti', 'pundachi', 'kazhuveri'],
  updated_by uuid, updated_at timestamptz default now());
insert into public.arena_settings (id) values (1) on conflict do nothing;
alter table public.arena_settings enable row level security;

-- members banned from the arena by admins
create table if not exists public.arena_bans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  until timestamptz, reason text, by_user uuid, at timestamptz not null default now());
alter table public.arena_bans enable row level security;

-- who is in: admins always; then linked members (approved player link) or every member, as set
create or replace function public.arena_can(u uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select u is not null and exists (select 1 from public.profiles p where p.id = u and not coalesce(p.blocked, false))
    and not exists (select 1 from public.arena_bans b where b.user_id = u and (b.until is null or b.until > now()))
    and (exists (select 1 from public.profiles p where p.id = u and p.role::text = 'admin')
      or (select audience from public.arena_settings where id = 1) = 'all'
      or ((select audience from public.arena_settings where id = 1) = 'linked'
          and exists (select 1 from public.lcl_player_links l where l.user_id = u and l.status = 'approved'))) $$;
grant execute on function public.arena_can(uuid) to authenticated;

-- a member's name in the arena: his linked player name, else his account name
create or replace function public.arena_name(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select initcap(l.player_name) from public.lcl_player_links l where l.user_id = u and l.status = 'approved'),
                  (select p.full_name from public.profiles p where p.id = u), 'Member') $$;
create or replace function public.arena_key(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select l.player_key from public.lcl_player_links l where l.user_id = u and l.status = 'approved' $$;
revoke all on function public.arena_name(uuid), public.arena_key(uuid) from public, anon;
grant execute on function public.arena_name(uuid), public.arena_key(uuid) to authenticated;

create or replace function public.arena_clean(t text) returns text
language plpgsql stable security definer set search_path = public as $$
declare w text;
begin
  t := btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g'));
  for w in select unnest(blocked_words) from public.arena_settings where id = 1 loop
    if t ~* ('(^|[^a-z])' || regexp_replace(w, '([*+?.()\[\]{}|^$\\])', '\\\1', 'g') || '($|[^a-z])') then
      raise exception 'Please keep it friendly — that word is not allowed in the Challenge Arena.';
    end if;
  end loop;
  return t;
end $$;
revoke all on function public.arena_clean(text) from public, anon, authenticated;

-- ───────────────────────────── chat ─────────────────────────────
-- rooms: 'general', 'match:<match_id>', 'team:<TEAM NAME>', 'ch:<challenge id>'
create table if not exists public.arena_messages (
  id bigint generated always as identity primary key,
  room text not null, user_id uuid not null references auth.users (id) on delete cascade,
  body text not null, reply_to bigint references public.arena_messages (id) on delete set null,
  created_at timestamptz not null default now(), deleted_at timestamptz, deleted_by uuid);
create index if not exists arena_messages_room on public.arena_messages (room, id desc);
create index if not exists arena_messages_user on public.arena_messages (user_id, created_at desc);
create table if not exists public.arena_reactions (
  message_id bigint not null references public.arena_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade, emoji text not null,
  at timestamptz not null default now(), primary key (message_id, user_id, emoji));
create table if not exists public.arena_reads (
  user_id uuid not null references auth.users (id) on delete cascade, room text not null, last_id bigint not null default 0,
  primary key (user_id, room));
create table if not exists public.arena_reports (
  id bigint generated always as identity primary key,
  message_id bigint references public.arena_messages (id) on delete cascade, challenge_id bigint,
  user_id uuid not null references auth.users (id) on delete cascade, reason text,
  at timestamptz not null default now(), status text not null default 'open');
alter table public.arena_messages enable row level security;
alter table public.arena_reactions enable row level security;
alter table public.arena_reads enable row level security;
alter table public.arena_reports enable row level security;

-- team rooms: your own team only (linked player's team, or your profile team); admins see all
create or replace function public.arena_room_ok(r text, u uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select public.arena_can(u) and (r not like 'team:%' or public.is_admin()
    or upper(substr(r, 6)) = upper(coalesce((select l.team from public.lcl_player_links l where l.user_id = u and l.status = 'approved'),
                                            (select p.team from public.profiles p where p.id = u), ''))) $$;
grant execute on function public.arena_room_ok(text, uuid) to authenticated;

-- realtime: members who may read a room get its new messages live (the app then reloads that room)
drop policy if exists arena_messages_read on public.arena_messages;
create policy arena_messages_read on public.arena_messages for select to authenticated using (public.arena_room_ok(room));
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'arena_messages') then
    execute 'alter publication supabase_realtime add table public.arena_messages';
  end if;
end $$;

create or replace function public.arena_rooms() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); myteam text; out jsonb := '[]'::jsonb;
begin
  if not public.arena_can(u) then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  myteam := coalesce((select l.team from public.lcl_player_links l where l.user_id = u and l.status = 'approved'), (select p.team from public.profiles p where p.id = u));
  with rooms as (
    select 'general' as room, '💬 General chat' as title, 'general' as kind, null::timestamptz as at, 0 as ord
    union all
    select 'match:' || m.match_id, '🏏 ' || initcap(coalesce(m.team_a, '?')) || ' v ' || initcap(coalesce(m.team_b, '?')), 'match', m.starts_at, 1
      from public.prediction_matches m where m.starts_at between now() - interval '2 days' and now() + interval '4 days'
    union all
    select 'team:' || t.team, '🛡️ ' || initcap(t.team) || ' room', 'team', null, 2
      from (select distinct upper(team) team from (select team_a team from public.prediction_matches union select team_b from public.prediction_matches) z where team is not null) t
      where public.is_admin() or upper(t.team) = upper(coalesce(myteam, '')))
  select coalesce(jsonb_agg(jsonb_build_object('room', r.room, 'title', r.title, 'kind', r.kind, 'at', r.at,
      'last', (select jsonb_build_object('id', x.id, 'body', left(x.body, 80), 'name', public.arena_name(x.user_id), 'at', x.created_at)
               from public.arena_messages x where x.room = r.room and x.deleted_at is null order by x.id desc limit 1),
      'unread', (select count(*) from public.arena_messages x where x.room = r.room and x.deleted_at is null and x.user_id <> u
                   and x.id > coalesce((select last_id from public.arena_reads rd where rd.user_id = u and rd.room = r.room), 0)))
      order by r.ord, r.at nulls first, r.title), '[]') into out from rooms r;
  return out;
end $$;
grant execute on function public.arena_rooms() to authenticated;

-- messages of a room, newest first, 40 at a time (p_before = older page)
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
      'my_reacts', coalesce((select jsonb_agg(emoji) from public.arena_reactions where message_id = m.id and user_id = u), '[]')) x
    from public.arena_messages m where m.room = p_room and (p_before is null or m.id < p_before)
    order by m.id desc limit least(greatest(coalesce(p_limit, 40), 1), 100)) s), '[]');
end $$;
grant execute on function public.arena_messages_get(text, bigint, int) to authenticated;

create or replace function public.arena_read(p_room text, p_id bigint) returns void
language sql security definer set search_path = public as $$
  insert into public.arena_reads (user_id, room, last_id) values (auth.uid(), p_room, p_id)
  on conflict (user_id, room) do update set last_id = greatest(public.arena_reads.last_id, excluded.last_id) $$;
grant execute on function public.arena_read(text, bigint) to authenticated;

-- @Name mentions: matches a linked member's player name or account name (spaces optional)
create or replace function public.arena_mentions(t text) returns setof uuid
language sql stable security definer set search_path = public as $$
  with tags as (select distinct lower(m[1]) tag from regexp_matches(coalesce(t, ''), '@([A-Za-z][A-Za-z0-9._]{1,30})', 'g') m)
  select distinct p.id from tags, public.profiles p left join public.lcl_player_links l on l.user_id = p.id and l.status = 'approved'
  where lower(replace(coalesce(l.player_name, ''), ' ', '')) = tags.tag or lower(replace(coalesce(p.full_name, ''), ' ', '')) = tags.tag $$;
revoke all on function public.arena_mentions(text) from public, anon, authenticated;

create or replace function public.arena_delete(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare m public.arena_messages;
begin
  select * into m from public.arena_messages where id = p_id;
  if m.id is null then return; end if;
  if m.user_id <> auth.uid() and not public.is_admin() then raise exception 'You can delete only your own messages.'; end if;
  update public.arena_messages set deleted_at = now(), deleted_by = auth.uid() where id = p_id and deleted_at is null;
  if m.user_id <> auth.uid() then
    insert into public.admin_log (admin_id, action, detail, target_id) values (auth.uid(), 'arena_delete_message', jsonb_build_object('id', p_id, 'room', m.room, 'body', m.body), m.user_id);
  end if;
end $$;
grant execute on function public.arena_delete(bigint) to authenticated;

create or replace function public.arena_react(p_id bigint, p_emoji text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.arena_messages;
begin
  select * into m from public.arena_messages where id = p_id and deleted_at is null;
  if m.id is null or not public.arena_room_ok(m.room) then raise exception 'You can''t react here.'; end if;
  if p_emoji not in ('👍', '😂', '🔥', '👏', '😮', '❤️', '🏏', '😢') then raise exception 'Pick one of the reactions.'; end if;
  if exists (select 1 from public.arena_reactions where message_id = p_id and user_id = auth.uid() and emoji = p_emoji) then
    delete from public.arena_reactions where message_id = p_id and user_id = auth.uid() and emoji = p_emoji;
  else insert into public.arena_reactions (message_id, user_id, emoji) values (p_id, auth.uid(), p_emoji); end if;
end $$;
grant execute on function public.arena_react(bigint, text) to authenticated;

create or replace function public.arena_report(p_id bigint, p_reason text, p_challenge bigint default null) returns void
language plpgsql security definer set search_path = public as $$
declare a uuid;
begin
  if not public.arena_can() then raise exception 'Not available.'; end if;
  if exists (select 1 from public.arena_reports where user_id = auth.uid() and coalesce(message_id, -1) = coalesce(p_id, -1) and coalesce(challenge_id, -1) = coalesce(p_challenge, -1)) then return; end if;
  insert into public.arena_reports (message_id, challenge_id, user_id, reason) values (p_id, p_challenge, auth.uid(), left(coalesce(p_reason, ''), 300));
  for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
    perform public.lcl_notify(a, 'website', '🚩 Challenge Arena report', 'A member reported a ' || case when p_id is not null then 'message' else 'challenge' end || '. Open Admin → Challenge Arena.',
      '#/admin?go=a-arena', 'arena-report:' || coalesce(p_id, p_challenge), 'normal', false, 'arena');
  end loop;
end $$;
grant execute on function public.arena_report(bigint, text, bigint) to authenticated;

-- ───────────────────────────── challenges ─────────────────────────────
-- kind: player (a player's runs / wickets / sixes / fours), h2h (one player against another), team_total,
--       team (which team wins: open to everyone), custom (free text, settled by an admin)
-- op: gt "more than", gte "at least", lt "fewer than", lte "no more than"
create table if not exists public.arena_challenges (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('player', 'h2h', 'team_total', 'team', 'custom')),
  creator uuid not null references auth.users (id) on delete cascade,
  opponent uuid references auth.users (id) on delete cascade,
  match_id text not null, team_a text, team_b text,
  player text, player_name text, player2 text, player2_name text, team text,
  metric text check (metric in ('runs', 'wickets', 'sixes', 'fours', 'total', 'win')),
  op text check (op in ('gt', 'gte', 'lt', 'lte')), val numeric,
  statement text not null,
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'cancelled', 'expired', 'awaiting', 'completed', 'void', 'disputed')),
  closes_at timestamptz not null, created_at timestamptz not null default now(), responded_at timestamptz,
  outcome boolean, actual jsonb, winner uuid, void_reason text, settled_at timestamptz, decided_by uuid, closing_sent boolean not null default false);
create index if not exists arena_ch_match on public.arena_challenges (match_id);
create index if not exists arena_ch_status on public.arena_challenges (status, closes_at);
create index if not exists arena_ch_people on public.arena_challenges (creator, opponent);
-- side 'a' = the statement is true (the creator's side), side 'b' = it is false (the opponent's side)
create table if not exists public.arena_supports (
  challenge_id bigint not null references public.arena_challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  side text not null check (side in ('a', 'b')), at timestamptz not null default now(),
  primary key (challenge_id, user_id));
-- points: written only by the database, once per challenge, member and reason
create table if not exists public.arena_points (
  user_id uuid not null references auth.users (id) on delete cascade,
  challenge_id bigint not null references public.arena_challenges (id) on delete cascade,
  reason text not null, points int not null, at timestamptz not null default now(),
  primary key (user_id, challenge_id, reason));
alter table public.arena_challenges enable row level security;
alter table public.arena_supports enable row level security;
alter table public.arena_points enable row level security;

create or replace function public.arena_link(p_room text) returns text
language sql immutable as $$ select case when p_room like 'ch:%' then '#/arena/c/' || substr(p_room, 4) else '#/arena?room=' || p_room end $$;

create or replace function public.arena_send(p_room text, p_body text, p_reply bigint default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); b text; v bigint; who uuid; me text; c public.arena_challenges; rp public.arena_messages;
begin
  if not public.arena_room_ok(p_room, u) then raise exception 'You can''t post in this room.'; end if;
  if not (select chat_on from public.arena_settings where id = 1) and p_room not like 'ch:%' then raise exception 'Chat is switched off for now.'; end if;
  b := public.arena_clean(p_body);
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
    if who <> u and public.arena_room_ok(p_room, who) then
      perform public.lcl_notify(who, 'website', '💬 ' || me || ' mentioned you', left(b, 140), public.arena_link(p_room), 'arena-men:' || v, 'normal', true, 'arena');
    end if;
  end loop;
  if rp.id is not null and rp.user_id <> u then
    perform public.lcl_notify(rp.user_id, 'website', '↩️ ' || me || ' replied to you', left(b, 140), public.arena_link(p_room), 'arena-rep:' || v, 'normal', true, 'arena');
  end if;
  if p_room like 'ch:%' then
    select * into c from public.arena_challenges where id = substr(p_room, 4)::bigint;
    for who in select x from unnest(array[c.creator, c.opponent]) x where x is not null and x <> u loop
      perform public.lcl_notify(who, 'website', '💬 New comment on your challenge', me || ': ' || left(b, 120), public.arena_link(p_room),
        'arena-com:' || c.id || ':' || who || ':' || to_char(now(), 'YYYYMMDDHH24'), 'normal', false, 'arena');
    end loop;
  end if;
  return v;
end $$;

create or replace function public.arena_opword(op text) returns text
language sql immutable as $$ select case op when 'gt' then 'more than' when 'gte' then 'at least' when 'lt' then 'fewer than' when 'lte' then 'no more than' end $$;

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
    'me', case when c.creator = u then 'creator' when c.opponent = u then 'opponent' end) $$;
revoke all on function public.arena_card(public.arena_challenges, uuid) from public, anon;

create or replace function public.arena_create(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); m public.prediction_matches; k text := p ->> 'kind'; opp uuid := nullif(p ->> 'opponent', '')::uuid;
  op text := nullif(p ->> 'op', ''); val numeric := nullif(p ->> 'val', '')::numeric; met text := nullif(p ->> 'metric', '');
  st text; v bigint; me text; tm text := upper(nullif(p ->> 'team', ''));
begin
  if not public.arena_can(u) then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  if not (select challenges_on from public.arena_settings where id = 1) then raise exception 'Challenges are switched off for now.'; end if;
  select * into m from public.prediction_matches where match_id = p ->> 'match_id';
  if m.match_id is null then raise exception 'Pick a match.'; end if;
  if m.starts_at is null or m.starts_at <= now() + interval '5 minutes' then raise exception 'This match has started (or starts in a few minutes) — pick an upcoming match.'; end if;
  if (select count(*) from public.arena_challenges where creator = u and created_at > now() - interval '1 day') >= 10 then raise exception 'You can create up to 10 challenges a day.'; end if;
  if k in ('player', 'h2h', 'team_total', 'custom') then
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
  insert into public.arena_challenges (kind, creator, opponent, match_id, team_a, team_b, player, player_name, player2, player2_name, team, metric, op, val, statement, status, closes_at)
  values (k, u, opp, m.match_id, m.team_a, m.team_b, nullif(p ->> 'player', ''), initcap(nullif(p ->> 'player_name', '')), nullif(p ->> 'player2', ''), initcap(nullif(p ->> 'player2_name', '')),
          tm, met, case when k in ('player', 'team_total') then op end, case when k in ('player', 'team_total') then val end, st,
          case when k = 'team' then 'active' else 'pending' end, m.starts_at)
  returning id into v;
  insert into public.arena_supports (challenge_id, user_id, side) values (v, u, 'a');
  if opp is not null then
    perform public.lcl_notify(opp, 'website', '⚔️ ' || me || ' challenged you!', '"' || st || '" — ' || initcap(m.team_a) || ' v ' || initcap(m.team_b) || '. Accept or reject before the match starts.',
      '#/arena/c/' || v, 'arena-new:' || v, 'high', true, 'arena');
  end if;
  return v;
end $$;
grant execute on function public.arena_create(jsonb) to authenticated;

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
grant execute on function public.arena_respond(bigint, text) to authenticated;

create or replace function public.arena_support(p_id bigint, p_side text) returns void
language plpgsql security definer set search_path = public as $$
declare c public.arena_challenges; u uuid := auth.uid();
begin
  if not public.arena_can(u) then raise exception 'Not available.'; end if;
  select * into c from public.arena_challenges where id = p_id;
  if c.id is null then raise exception 'Challenge not found.'; end if;
  if c.status not in ('pending', 'active') or now() >= c.closes_at then raise exception 'Support is closed — the match has started.'; end if;
  if u in (c.creator, c.opponent) then raise exception 'You are in this challenge, so your side is already set.'; end if;
  if p_side is null or p_side = '' then delete from public.arena_supports where challenge_id = p_id and user_id = u; return; end if;
  if p_side not in ('a', 'b') then raise exception 'Pick a side.'; end if;
  insert into public.arena_supports (challenge_id, user_id, side) values (p_id, u, p_side)
  on conflict (challenge_id, user_id) do update set side = excluded.side, at = now();
end $$;
grant execute on function public.arena_support(bigint, text) to authenticated;

-- the feed: p_filter = all | mine | team | active | done | trending | pending (waiting for me) ; p_user = someone's challenges
create or replace function public.arena_feed(p_filter text default 'all', p_before bigint default null, p_user uuid default null, p_match text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if not public.arena_can(u) then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  if p_filter = 'trending' then
    return coalesce((select jsonb_agg(public.arena_card(c, u) || jsonb_build_object('heat', h.heat) order by h.heat desc, c.id desc) from (
      select c.id, (select count(distinct s.user_id) from public.arena_supports s where s.challenge_id = c.id)
                 + 2 * (select count(distinct m.user_id) from public.arena_messages m where m.room = 'ch:' || c.id and m.deleted_at is null)
                 + 3 * (select count(distinct m.user_id) from public.arena_messages m where m.room = 'ch:' || c.id and m.deleted_at is null and m.created_at > now() - interval '1 day')
                 + (select count(distinct s.user_id) from public.arena_supports s where s.challenge_id = c.id and s.at > now() - interval '1 day') as heat
      from public.arena_challenges c where c.status in ('pending', 'active', 'awaiting') or c.settled_at > now() - interval '2 days') h
      join public.arena_challenges c on c.id = h.id where h.heat > 0 limit 10), '[]');
  end if;
  return coalesce((select jsonb_agg(public.arena_card(c, u) order by c.id desc) from (
    select * from public.arena_challenges c
    where (p_before is null or c.id < p_before) and (p_match is null or c.match_id = p_match)
      and (p_user is null or p_user in (c.creator, c.opponent))
      and case p_filter
        when 'mine' then u in (c.creator, c.opponent) or exists (select 1 from public.arena_supports s where s.challenge_id = c.id and s.user_id = u)
        when 'pending' then c.opponent = u and c.status = 'pending'
        when 'team' then c.kind in ('team', 'team_total')
        when 'active' then c.status in ('pending', 'active', 'awaiting')
        when 'done' then c.status in ('completed', 'void')
        else c.status not in ('cancelled') end
    order by c.id desc limit 20) c), '[]');
end $$;
grant execute on function public.arena_feed(text, bigint, uuid, text) to authenticated;

create or replace function public.arena_get(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.arena_challenges; u uuid := auth.uid();
begin
  if not public.arena_can(u) then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  select * into c from public.arena_challenges where id = p_id;
  if c.id is null then return null; end if;
  return public.arena_card(c, u) || jsonb_build_object(
    'starts_at', (select starts_at from public.prediction_matches where match_id = c.match_id),
    'supporters', coalesce((select jsonb_agg(jsonb_build_object('side', s.side, 'name', public.arena_name(s.user_id), 'key', public.arena_key(s.user_id)) order by s.at)
                            from public.arena_supports s where s.challenge_id = c.id), '[]'),
    'points', coalesce((select jsonb_agg(jsonb_build_object('name', public.arena_name(pt.user_id), 'points', pt.points, 'reason', pt.reason)) from public.arena_points pt where pt.challenge_id = c.id), '[]'));
end $$;
grant execute on function public.arena_get(bigint) to authenticated;

-- upcoming matches to challenge on (the S09 fixtures), plus who can be challenged
create or replace function public.arena_options() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.arena_can() then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  return jsonb_build_object(
    'matches', coalesce((select jsonb_agg(jsonb_build_object('match_id', m.match_id, 'team_a', m.team_a, 'team_b', m.team_b, 'starts_at', m.starts_at, 'title', m.title) order by m.starts_at)
                         from public.prediction_matches m where m.starts_at > now() + interval '5 minutes' and m.starts_at < now() + interval '15 days'), '[]'),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', public.arena_name(p.id), 'key', public.arena_key(p.id),
                           'team', coalesce((select l.team from public.lcl_player_links l where l.user_id = p.id and l.status = 'approved'), p.team)) order by public.arena_name(p.id))
                         from public.profiles p where p.id <> auth.uid() and public.arena_can(p.id)), '[]'));
end $$;
grant execute on function public.arena_options() to authenticated;

-- ───────────────────────────── stats ─────────────────────────────
create or replace function public.arena_streak(u uuid, best boolean default false) returns int
language plpgsql stable security definer set search_path = public as $$
declare r record; cur int := 0; mx int := 0;
begin
  for r in select winner from public.arena_challenges where status = 'completed' and u in (creator, opponent) and opponent is not null order by settled_at, id loop
    if r.winner = u then cur := cur + 1; mx := greatest(mx, cur); else cur := 0; end if;
  end loop;
  return case when best then mx else cur end;
end $$;
revoke all on function public.arena_streak(uuid, boolean) from public, anon;
grant execute on function public.arena_streak(uuid, boolean) to authenticated;

create or replace function public.arena_board() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.arena_can() then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'points')::int desc, (x ->> 'won')::int desc) from (
    select jsonb_build_object('user', p.id, 'name', public.arena_name(p.id), 'key', public.arena_key(p.id),
      'played', (select count(*) from public.arena_challenges c where c.status = 'completed' and c.opponent is not null and p.id in (c.creator, c.opponent)),
      'won', (select count(*) from public.arena_challenges c where c.status = 'completed' and c.winner = p.id and c.opponent is not null),
      'lost', (select count(*) from public.arena_challenges c where c.status = 'completed' and c.opponent is not null and p.id in (c.creator, c.opponent) and c.winner is distinct from p.id),
      'predicted', (select count(*) from public.arena_points pt where pt.user_id = p.id and pt.reason = 'predict'),
      'made', (select count(*) from public.arena_challenges c where c.creator = p.id and c.status not in ('cancelled')),
      'support', (select count(*) from public.arena_supports s join public.arena_challenges c on c.id = s.challenge_id
                  where s.user_id <> p.id and ((s.side = 'a' and c.creator = p.id) or (s.side = 'b' and c.opponent = p.id))),
      'streak', public.arena_streak(p.id), 'best', public.arena_streak(p.id, true),
      'points', coalesce((select sum(points) from public.arena_points pt where pt.user_id = p.id), 0)) x
    from public.profiles p
    where exists (select 1 from public.arena_challenges c where p.id in (c.creator, c.opponent) and c.status not in ('cancelled'))
       or exists (select 1 from public.arena_points pt where pt.user_id = p.id)) s), '[]');
end $$;
grant execute on function public.arena_board() to authenticated;

create or replace function public.arena_rivalries() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.arena_can() then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'total')::int desc, (x ->> 'last_at') desc nulls last) from (
    select jsonb_build_object('a', r.a, 'b', r.b, 'a_name', public.arena_name(r.a), 'b_name', public.arena_name(r.b), 'a_key', public.arena_key(r.a), 'b_key', public.arena_key(r.b),
      'total', count(*) filter (where c.status = 'completed'),
      'a_wins', count(*) filter (where c.status = 'completed' and c.winner = r.a), 'b_wins', count(*) filter (where c.status = 'completed' and c.winner = r.b),
      'active', count(*) filter (where c.status in ('pending', 'active', 'awaiting')),
      'last_winner', (select public.arena_name(c2.winner) from public.arena_challenges c2 where c2.status = 'completed' and least(c2.creator, c2.opponent) = r.a and greatest(c2.creator, c2.opponent) = r.b order by c2.settled_at desc limit 1),
      'last_at', max(c.created_at),
      'mine', auth.uid() in (r.a, r.b)) x
    from (select distinct least(creator, opponent) a, greatest(creator, opponent) b from public.arena_challenges where opponent is not null and status not in ('cancelled', 'rejected', 'expired')) r
    join public.arena_challenges c on least(c.creator, c.opponent) = r.a and greatest(c.creator, c.opponent) = r.b and c.status not in ('cancelled', 'rejected', 'expired')
    group by r.a, r.b) s), '[]');
end $$;
grant execute on function public.arena_rivalries() to authenticated;

-- a member's challenge record, for player profiles (p_key = the player's key; finds the linked member)
create or replace function public.arena_profile(p_key text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid; b jsonb;
begin
  if not public.arena_can() then return null; end if;
  select user_id into u from public.lcl_player_links where player_key = p_key and status = 'approved' limit 1;
  if u is null then return jsonb_build_object('linked', false); end if;
  select x into b from jsonb_array_elements(public.arena_board()) x where x ->> 'user' = u::text;
  return jsonb_build_object('linked', true, 'user', u, 'name', public.arena_name(u), 'me', u = auth.uid(), 'can', public.arena_can(u),
    'stats', coalesce(b, jsonb_build_object('played', 0, 'won', 0, 'lost', 0, 'points', 0, 'streak', 0, 'best', 0)),
    'rank', (select r from (select x ->> 'user' id, row_number() over () r from jsonb_array_elements(public.arena_board()) x) z where id = u::text),
    'recent', public.arena_feed('all', null, u));
end $$;
grant execute on function public.arena_profile(text) to authenticated;

-- ───────────────────────────── results ─────────────────────────────
-- Reads the official S09 results file (same as the contest payouts). A challenge is decided only from the
-- scorecard numbers; supporters never decide anything. Points are written once (primary key).
create table if not exists public.arena_auto (id int primary key default 1 check (id = 1), req bigint, last_run timestamptz, last_note text);
insert into public.arena_auto (id) values (1) on conflict do nothing;
alter table public.arena_auto enable row level security;

create or replace function public.arena_award(c public.arena_challenges) returns void
language plpgsql security definer set search_path = public as $$
declare s public.arena_settings; w uuid; r record; st int;
begin
  select * into s from public.arena_settings where id = 1;
  if c.opponent is not null and c.winner is not null then
    insert into public.arena_points (user_id, challenge_id, reason, points) values (c.winner, c.id, 'win', s.pts_win) on conflict do nothing;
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
revoke all on function public.arena_award(public.arena_challenges) from public, anon, authenticated;

create or replace function public.arena_tell_result(c public.arena_challenges) returns void
language plpgsql security definer set search_path = public as $$
declare who uuid; t text; b text;
begin
  if c.status = 'void' then t := '⚪ Challenge cancelled — no result'; b := '"' || c.statement || '": ' || coalesce(c.void_reason, 'no result');
  elsif c.opponent is not null then t := '🏆 ' || public.arena_name(c.winner) || ' wins the challenge!'; b := '"' || c.statement || '" — ' || coalesce(c.actual ->> 'text', '');
  else t := case when c.outcome then '✅ ' else '❌ ' end || c.statement; b := coalesce(c.actual ->> 'text', '') || '. Right picks got points.'; end if;
  for who in select distinct x from (select c.creator x union select c.opponent union select user_id from public.arena_supports where challenge_id = c.id) z where x is not null loop
    perform public.lcl_notify(who, 'website', t, b, '#/arena/c/' || c.id, 'arena-res:' || c.id, 'normal', who in (c.creator, c.opponent), 'arena');
  end loop;
end $$;
revoke all on function public.arena_tell_result(public.arena_challenges) from public, anon, authenticated;

-- decide one challenge from a results entry of s09.json
create or replace function public.arena_decide(c public.arena_challenges, r jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare ln jsonb; ln2 jsonb; x numeric; y numeric; ok boolean; vr text; txt text; f text; tm text;
begin
  if c.kind = 'custom' then
    update public.arena_challenges set status = 'disputed', actual = jsonb_build_object('text', 'Waiting for an admin to check the result') where id = c.id and status = 'awaiting';
    return;
  end if;
  if coalesce(r ->> 'rtype', '') in ('tie', 'nr', 'draw', 'unknown') and c.kind = 'team' then vr := 'The match had no winner (' || coalesce(r ->> 'text', r ->> 'rtype') || ')'; end if;
  if c.kind = 'team' and vr is null then
    if r ->> 'winner' is null then vr := 'No winner in the scorecard'; else ok := upper(r ->> 'winner') = upper(c.team); txt := initcap(r ->> 'winner') || ' won' || coalesce(' by ' || substring(r ->> 'text' from '(?i)won by (.*)$'), ''); txt := regexp_replace(txt, ' by (.*)$', ' by \1'); end if;
  elsif c.kind = 'team_total' then
    tm := (select key from jsonb_object_keys(coalesce(r -> 'totals', '{}')) key where upper(key) = upper(c.team) limit 1);
    if tm is null then vr := 'No innings for ' || initcap(c.team) || ' in the scorecard';
    else x := (r -> 'totals' ->> tm)::numeric; txt := initcap(c.team) || ' scored ' || x; end if;
  elsif c.kind in ('player', 'h2h') then
    f := case c.metric when 'runs' then 'r' when 'wickets' then 'w' when 'sixes' then 's6' when 'fours' then 'f4' end;
    ln := r -> 'lines' -> c.player;
    if ln is null or (c.metric = 'wickets' and not ln ? 'w') or (c.metric <> 'wickets' and not ln ? 'r') then
      vr := c.player_name || case when c.metric = 'wickets' then ' did not bowl' else ' did not bat' end;
    else x := coalesce((ln ->> f)::numeric, 0); txt := c.player_name || ': ' || x || ' ' || c.metric; end if;
    if c.kind = 'h2h' and vr is null then
      ln2 := r -> 'lines' -> c.player2;
      if ln2 is null or (c.metric = 'wickets' and not ln2 ? 'w') or (c.metric <> 'wickets' and not ln2 ? 'r') then
        vr := c.player2_name || case when c.metric = 'wickets' then ' did not bowl' else ' did not bat' end;
      else y := coalesce((ln2 ->> f)::numeric, 0); txt := txt || ', ' || c.player2_name || ': ' || y || ' ' || c.metric;
        if x = y then vr := 'Level: ' || txt; end if;
      end if;
    end if;
  end if;
  if vr is null and ok is null then
    ok := case when c.kind = 'h2h' then x > y else case c.op when 'gt' then x > c.val when 'gte' then x >= c.val when 'lt' then x < c.val when 'lte' then x <= c.val end end;
  end if;
  if vr is not null then
    update public.arena_challenges set status = 'void', void_reason = vr, actual = jsonb_build_object('text', vr, 'match', r ->> 'match'), settled_at = now() where id = c.id returning * into c;
  else
    update public.arena_challenges set status = 'completed', outcome = ok, settled_at = now(),
      winner = case when opponent is null then null when ok then creator else opponent end,
      actual = jsonb_build_object('text', txt, 'value', x, 'value2', y, 'match', r ->> 'match', 'result', r ->> 'text')
    where id = c.id returning * into c;
    perform public.arena_award(c);
  end if;
  perform public.arena_tell_result(c);
end $$;
revoke all on function public.arena_decide(public.arena_challenges, jsonb) from public, anon, authenticated;

create or replace function public.arena_tick() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare a public.arena_auto; st int; body text; feed jsonb; r jsonb; mid text; c public.arena_challenges; n int := 0; note text := 'no file yet';
begin
  -- 1. close: unanswered ones expire, accepted ones wait for the scorecard
  update public.arena_challenges set status = 'expired' where status = 'pending' and closes_at <= now();
  update public.arena_challenges set status = 'awaiting' where status = 'active' and closes_at <= now();
  -- 2. one reminder an hour before the match for the two members of an accepted challenge
  for c in select * from public.arena_challenges where status = 'active' and not closing_sent and opponent is not null and closes_at <= now() + interval '1 hour' loop
    perform public.lcl_notify(x, 'website', '⏳ Your challenge closes in an hour', '"' || c.statement || '" — support closes when the match starts.', '#/arena/c/' || c.id, 'arena-close:' || c.id || ':' || x, 'normal', false, 'arena')
      from unnest(array[c.creator, c.opponent]) x;
    update public.arena_challenges set closing_sent = true where id = c.id;
  end loop;
  -- 3. results from the official scorecard file
  select * into a from public.arena_auto where id = 1;
  if a.req is not null then
    select status_code, content into st, body from net._http_response where id = a.req;
    if st = 200 then
      feed := body::jsonb; note := 'ok';
      for r in select * from jsonb_array_elements(coalesce(feed -> 'results', '[]')) loop
        for mid in select jsonb_array_elements_text(coalesce(r -> 'ids', '[]')) loop
          for c in select * from public.arena_challenges where match_id = mid and status = 'awaiting' for update skip locked loop
            perform public.arena_decide(c, r); n := n + 1;
          end loop;
        end loop;
      end loop;
    elsif st is not null then note := 'website answered ' || st; end if;
  end if;
  -- 4. no scorecard a week after the match: cancelled / postponed — no points
  for c in select * from public.arena_challenges where status = 'awaiting' and closes_at < now() - interval '7 days' and kind <> 'custom' loop
    update public.arena_challenges set status = 'void', void_reason = 'No scorecard for this match (cancelled or postponed)', settled_at = now() where id = c.id returning * into c;
    perform public.arena_tell_result(c);
  end loop;
  if exists (select 1 from public.arena_challenges where status = 'awaiting') or a.req is null then
    update public.arena_auto set req = net.http_get('https://lcl-league.github.io/lcl-league/data/s09.json?t=' || extract(epoch from now())::bigint), last_run = now(), last_note = note || ' · ' || n || ' decided' where id = 1;
  else update public.arena_auto set last_run = now(), last_note = note || ' · nothing waiting' where id = 1; end if;
  return note || ' · ' || n || ' decided';
end $$;
revoke all on function public.arena_tick() from public, anon, authenticated;
select cron.unschedule('lcl-arena') where exists (select 1 from cron.job where jobname = 'lcl-arena');
select cron.schedule('lcl-arena', '*/5 * * * *', 'select public.arena_tick()');

-- ───────────────────────────── admins ─────────────────────────────
create or replace function public.arena_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object('settings', (select to_jsonb(s) from public.arena_settings s where id = 1),
    'auto', (select to_jsonb(a) - 'req' from public.arena_auto a where id = 1),
    'counts', jsonb_build_object('messages', (select count(*) from public.arena_messages), 'messages_today', (select count(*) from public.arena_messages where created_at > now() - interval '1 day'),
      'challenges', (select count(*) from public.arena_challenges), 'open', (select count(*) from public.arena_challenges where status in ('pending', 'active', 'awaiting')),
      'members', (select count(distinct user_id) from public.arena_messages) ),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'at', r.at, 'by', public.arena_name(r.user_id), 'message_id', r.message_id, 'challenge_id', r.challenge_id,
        'body', m.body, 'author', public.arena_name(m.user_id), 'author_id', m.user_id, 'room', m.room, 'deleted', m.deleted_at is not null) order by r.id desc)
      from public.arena_reports r left join public.arena_messages m on m.id = r.message_id where r.status = 'open'), '[]'),
    'review', coalesce((select jsonb_agg(public.arena_card(c, auth.uid()) order by c.id) from public.arena_challenges c where c.status in ('disputed') or (c.kind = 'custom' and c.status = 'awaiting')), '[]'),
    'bans', coalesce((select jsonb_agg(jsonb_build_object('user', b.user_id, 'name', public.arena_name(b.user_id), 'until', b.until, 'reason', b.reason)) from public.arena_bans b where b.until is null or b.until > now()), '[]'));
end $$;
grant execute on function public.arena_admin() to authenticated;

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
grant execute on function public.arena_admin_do(text, jsonb) to authenticated;

revoke all on function public.arena_send(text, text, bigint) from public, anon;
grant execute on function public.arena_send(text, text, bigint) to authenticated;
revoke all on function public.arena_link(text), public.arena_opword(text) from anon;
grant execute on function public.arena_link(text), public.arena_opword(text) to authenticated;

-- first fetch of the results file
select public.arena_tick();

select 'Challenge Arena ready — admins only for now (audience: ' || audience || ')' as status from public.arena_settings where id = 1;
