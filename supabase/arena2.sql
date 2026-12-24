-- Challenge Arena extras: search, Challenge of the Match / of the Week, and a personal activity feed.
-- Run after arena.sql. Safe to run again.

-- search challenges by member, player, team or words (and optional status / kind)
create or replace function public.arena_search(p_q text, p_status text default null, p_kind text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); q text := lower(btrim(coalesce(p_q, '')));
begin
  if not public.arena_can(u) then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  return coalesce((select jsonb_agg(public.arena_card(c, u) order by c.id desc) from (
    select * from public.arena_challenges c
    where c.status <> 'cancelled'
      and (p_status is null or p_status = '' or c.status = p_status or (p_status = 'open' and c.status in ('pending', 'active', 'awaiting')))
      and (p_kind is null or p_kind = '' or c.kind = p_kind)
      and (q = '' or lower(c.statement) like '%' || q || '%' or lower(coalesce(c.team_a, '') || ' ' || coalesce(c.team_b, '')) like '%' || q || '%'
           or lower(public.arena_name(c.creator)) like '%' || q || '%' or lower(coalesce(public.arena_name(c.opponent), '')) like '%' || q || '%'
           or lower(coalesce(c.player_name, '') || ' ' || coalesce(c.player2_name, '')) like '%' || q || '%')
    order by c.id desc limit 40) c), '[]');
end $$;
grant execute on function public.arena_search(text, text, text) to authenticated;

-- highlights: the busiest open challenge of each upcoming match, and the challenge of the week
-- (most backers and commenters among challenges decided in the last 7 days)
create or replace function public.arena_highlights() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if not public.arena_can(u) then raise exception 'The Challenge Arena is not open for you yet.'; end if;
  return jsonb_build_object(
    'matches', coalesce((select jsonb_agg(public.arena_card(c, u) order by c.closes_at) from (
      select distinct on (c.match_id) c.* from public.arena_challenges c
      where c.status in ('pending', 'active') and c.closes_at > now()
      order by c.match_id, ((select count(*) from public.arena_supports s where s.challenge_id = c.id)
                            + 2 * (select count(distinct m.user_id) from public.arena_messages m where m.room = 'ch:' || c.id and m.deleted_at is null)) desc, c.id) c), '[]'),
    'week', (select public.arena_card(c, u) from public.arena_challenges c
      where c.status = 'completed' and c.settled_at > now() - interval '7 days'
      order by ((select count(*) from public.arena_supports s where s.challenge_id = c.id)
                + 2 * (select count(distinct m.user_id) from public.arena_messages m where m.room = 'ch:' || c.id and m.deleted_at is null)) desc, c.settled_at desc limit 1));
end $$;
grant execute on function public.arena_highlights() to authenticated;

-- my Challenge Arena activity: challenges to me, answers, comments, replies, mentions and results
create or replace function public.arena_activity() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', n.title, 'body', n.body, 'url', n.url, 'at', n.created_at) order by n.id desc), '[]')
  from (select * from public.notifications where user_id = auth.uid() and source = 'arena' order by id desc limit 40) n $$;
grant execute on function public.arena_activity() to authenticated;

-- badges, worked out from verified results only
create or replace function public.arena_badges(u uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select
    (select count(*) from public.arena_challenges c where c.status = 'completed' and c.winner = u and c.opponent is not null) won,
    (select count(*) from public.arena_points p where p.user_id = u and p.reason = 'predict') picks,
    public.arena_streak(u, true) best,
    (select count(*) from (select least(creator, opponent) a, greatest(creator, opponent) b,
        count(*) filter (where winner = u) w, count(*) filter (where winner is not null and winner <> u) l
      from public.arena_challenges where status = 'completed' and opponent is not null and u in (creator, opponent) group by 1, 2) r where r.w >= 3 and r.w > r.l) rivals)
  select to_jsonb(array_remove(array[
    case when won >= 1 then 'first' end, case when won >= 5 then 'five' end, case when won >= 10 then 'ten' end,
    case when picks >= 10 then 'predictor' end, case when rivals >= 1 then 'rival' end, case when best >= 5 then 'unbeaten' end], null)) from s $$;
grant execute on function public.arena_badges(uuid) to authenticated;

select 'Challenge Arena extras ready' as status;
