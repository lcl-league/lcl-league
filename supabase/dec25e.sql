-- 25 Dec (e): Arena alert settings per member, a first-challenge welcome gift, Arena Hall of Fame,
-- S09 fan awards voting. Changes no cricket data. Safe to run again.

-- ───────── 1. Arena alert settings ─────────
create table if not exists public.arena_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  challenges boolean not null default true,   -- someone challenged you, accepted, declined, closing soon
  results boolean not null default true,      -- your challenge was decided
  mentions boolean not null default true,     -- @mentions
  chat boolean not null default true,         -- replies and messages in your challenge rooms
  matchday boolean not null default true,     -- match-day reminder 2 hours before
  weekly boolean not null default true,       -- weekly digest and monthly champion
  updated_at timestamptz not null default now());
alter table public.arena_prefs enable row level security;
create or replace function public.arena_prefs_get() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select to_jsonb(p) - 'user_id' - 'updated_at' from public.arena_prefs p where p.user_id = auth.uid()),
    '{"challenges":true,"results":true,"mentions":true,"chat":true,"matchday":true,"weekly":true}'::jsonb) $$;
grant execute on function public.arena_prefs_get() to authenticated;
create or replace function public.arena_prefs_set(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into public.arena_prefs (user_id) values (auth.uid()) on conflict do nothing;
  update public.arena_prefs set
    challenges = coalesce((p ->> 'challenges')::boolean, challenges), results = coalesce((p ->> 'results')::boolean, results),
    mentions = coalesce((p ->> 'mentions')::boolean, mentions), chat = coalesce((p ->> 'chat')::boolean, chat),
    matchday = coalesce((p ->> 'matchday')::boolean, matchday), weekly = coalesce((p ->> 'weekly')::boolean, weekly), updated_at = now()
  where user_id = auth.uid();
  return public.arena_prefs_get();
end $$;
grant execute on function public.arena_prefs_set(jsonb) to authenticated;
-- every Arena alert passes here: skipped when the member switched that kind off
create or replace function public.arena_prefs_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.arena_prefs; k text;
begin
  if new.dedupe is null or new.dedupe not like 'arena-%' then return new; end if;
  select * into p from public.arena_prefs where user_id = new.user_id;
  if p.user_id is null then return new; end if;
  k := split_part(split_part(new.dedupe, ':', 1), '-', 2);
  if (k in ('new', 'acc', 'rej', 'close') and not p.challenges) or (k = 'res' and not p.results) or (k = 'men' and not p.mentions)
     or (k = 'com' and not p.chat) or (k = 'md' and not p.matchday) or (k in ('week', 'champ') and not p.weekly) then
    return null; end if;
  return new;
end $$;
drop trigger if exists arena_prefs_filter on public.notifications;
create trigger arena_prefs_filter before insert on public.notifications for each row execute function public.arena_prefs_trg();

-- ───────── 2. first-challenge welcome gift: 2 Gold, once per member (looks only, no money) ─────────
create table if not exists public.arena_first_gift (user_id uuid primary key references public.profiles (id) on delete cascade, at timestamptz default now(), how text);
alter table public.arena_first_gift enable row level security;
create or replace function public.arena_gift(u uuid, how text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if u is null then return; end if;
  insert into public.arena_first_gift (user_id, how) values (u, how) on conflict do nothing;
  if not found then return; end if;
  begin
    perform public.coin_move(u, 2::numeric, 'arena-first', null);
    perform public.lcl_notify(u, 'website', '🎁 +2 Gold — welcome to the Challenge Arena!',
      'Thanks for ' || how || ' your first challenge. 2 Gold has been added to your coins. Good luck!', '#/gold', 'arena-gift', 'normal', true, 'arena');
  exception when others then raise notice 'gift skipped: %', sqlerrm; end;
end $$;
revoke all on function public.arena_gift(uuid, text) from public, anon, authenticated;
create or replace function public.arena_gift_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform public.arena_gift(new.creator, 'throwing');
  elsif new.opponent is not null and old.status = 'pending' and new.status = 'active' then perform public.arena_gift(new.opponent, 'accepting'); end if;
  return new;
end $$;
drop trigger if exists arena_gift on public.arena_challenges;
create trigger arena_gift after insert or update of status on public.arena_challenges for each row execute function public.arena_gift_trg();

-- ───────── 3. Arena Hall of Fame (all-time records) ─────────
create or replace function public.arena_hof() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := '{}'; u record; best int := 0; bu uuid;
begin
  if not public.arena_can() then raise exception 'Not available.'; end if;
  r := r || jsonb_build_object('wins', (select jsonb_build_object('name', public.arena_name(winner), 'key', public.arena_key(winner), 'n', count(*)) from public.arena_challenges
      where status = 'completed' and opponent is not null and winner is not null group by winner order by count(*) desc limit 1));
  r := r || jsonb_build_object('points', (select jsonb_build_object('name', public.arena_name(user_id), 'key', public.arena_key(user_id), 'n', sum(points)) from public.arena_points group by user_id order by sum(points) desc limit 1));
  for u in select distinct x from (select creator x from public.arena_challenges union select opponent from public.arena_challenges) z where x is not null loop
    if public.arena_streak(u.x, true) > best then best := public.arena_streak(u.x, true); bu := u.x; end if;
  end loop;
  if bu is not null then r := r || jsonb_build_object('streak', jsonb_build_object('name', public.arena_name(bu), 'key', public.arena_key(bu), 'n', best)); end if;
  r := r || jsonb_build_object('caller', (select jsonb_build_object('name', public.arena_name(v.user_id), 'key', public.arena_key(v.user_id), 'n', count(*) filter (where v.agree = d.outcome), 'of', count(*))
      from public.arena_daily_votes v join public.arena_daily d on d.id = v.daily_id where d.status = 'done' group by v.user_id order by count(*) filter (where v.agree = d.outcome) desc limit 1));
  r := r || jsonb_build_object('doubles', (select jsonb_build_object('name', public.arena_name(winner), 'key', public.arena_key(winner), 'n', count(*)) from public.arena_challenges
      where status = 'completed' and stake = 2 and winner is not null group by winner order by count(*) desc limit 1));
  r := r || jsonb_build_object('maker', (select jsonb_build_object('name', public.arena_name(creator), 'key', public.arena_key(creator), 'n', count(*)) from public.arena_challenges
      where status not in ('cancelled') group by creator order by count(*) desc limit 1));
  r := r || jsonb_build_object('upset', (select jsonb_build_object('id', c.id, 'statement', c.statement, 'name', public.arena_name(c.winner), 'for', f, 'against', a) from (
      select c.*, (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = case when c.winner = c.creator then 'a' else 'b' end) f,
                  (select count(*) from public.arena_supports s where s.challenge_id = c.id and s.side = case when c.winner = c.creator then 'b' else 'a' end) a
      from public.arena_challenges c where c.status = 'completed' and c.opponent is not null and c.winner is not null) c where a > f order by a - f desc, c.settled_at desc limit 1));
  r := r || jsonb_build_object('rivalry', (select jsonb_build_object('a', public.arena_name(a), 'b', public.arena_name(b), 'n', n) from (
      select least(creator, opponent) a, greatest(creator, opponent) b, count(*) n from public.arena_challenges where status = 'completed' and opponent is not null group by 1, 2 order by 3 desc limit 1) z));
  return r;
end $$;
grant execute on function public.arena_hof() to authenticated;

-- ───────── 4. S09 fan awards: one vote per member per award, results shown when voting closes ─────────
create table if not exists public.lcl_fan_votes (
  award text not null check (award in ('batter', 'bowler', 'allrounder', 'captain', 'favourite', 'emerging')),
  user_id uuid not null references public.profiles (id) on delete cascade, player_key text not null, player_name text not null,
  at timestamptz not null default now(), primary key (award, user_id));
alter table public.lcl_fan_votes enable row level security;
create or replace function public.fan_awards_close() returns timestamptz language sql immutable as $$ select '2027-01-08 18:00+05:30'::timestamptz $$;
create or replace function public.fan_award_vote(p_award text, p_key text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if not exists (select 1 from public.lcl_player_links where user_id = auth.uid() and status = 'approved') and not public.is_admin() then
    raise exception 'Link your player profile first (Profile → Link your player) — one vote per LCL member.'; end if;
  if now() > public.fan_awards_close() then raise exception 'Voting has closed.'; end if;
  insert into public.lcl_fan_votes (award, user_id, player_key, player_name) values (p_award, auth.uid(), lower(p_key), left(p_name, 80))
  on conflict (award, user_id) do update set player_key = excluded.player_key, player_name = excluded.player_name, at = now();
end $$;
grant execute on function public.fan_award_vote(text, text, text) to authenticated;
create or replace function public.fan_awards() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare open boolean := now() <= public.fan_awards_close();
begin
  return jsonb_build_object('closes', public.fan_awards_close(), 'open', open,
    'voters', (select count(distinct user_id) from public.lcl_fan_votes),
    'mine', coalesce((select jsonb_object_agg(award, jsonb_build_object('key', player_key, 'name', player_name)) from public.lcl_fan_votes where user_id = auth.uid()), '{}'),
    'results', case when not open or public.is_admin() then coalesce((select jsonb_object_agg(award, top) from (
        select award, jsonb_agg(jsonb_build_object('key', player_key, 'name', player_name, 'votes', n) order by n desc) filter (where rk <= 5) top from (
          select award, player_key, max(player_name) player_name, count(*) n, row_number() over (partition by award order by count(*) desc) rk from public.lcl_fan_votes group by 1, 2) z group by award) y), '{}') end);
end $$;
grant execute on function public.fan_awards() to authenticated, anon;

select 'Arena alert settings · first-challenge gift · Hall of Fame · S09 fan awards ✓' as status;
