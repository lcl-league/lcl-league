-- Fantasy battles: your other teams can join too. If the team you chose can't go into the open battle
-- (in a 2-player battle you can't play yourself; bigger battles take up to size-1 of your teams), it goes into
-- the next open battle, or opens a new one. Everything else as before. Safe to run again.
create or replace function public.join_contest(p_match text, p_size int, p_team int default 1, p_fee int default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare c bigint; vf int := coalesce(p_fee, (public.fc_tiers_s(p_match, p_size))[1]); mine int; total int; cap int := least(p_size - 1, 4);
begin
  if p_size not in (2, 3, 5, 10) then raise exception 'Choose a 2, 3, 5 or 10 player contest.'; end if;
  if vf is null or not (vf = any (public.fc_tiers_s(p_match, p_size))) then raise exception 'That entry is not available for this battle.'; end if;
  if not public.fc_can_enter(p_match) or not public.fm_has_team(p_match, p_team) then raise exception 'Save Team % first (players, captain and vice-captain). Contests close when the match locks.', p_team; end if;
  if now() >= public.lock_at(p_match) then raise exception 'The match has locked.'; end if;
  perform pg_advisory_xact_lock(hashtext(p_match || ':' || p_size));
  select count(*) into mine from public.fantasy_contest_entries e join public.fantasy_contests f on f.id = e.contest_id
    where f.match_id = p_match and f.size = p_size and f.fee = vf and f.code is null and e.user_id = auth.uid();
  if mine >= 4 then raise exception 'You can join up to 4 %-player contests of this entry per match.', p_size; end if;
  -- the first open battle that isn't full, doesn't have this team yet, and has room for another of my teams
  select f.id into c from public.fantasy_contests f
    where f.match_id = p_match and f.size = p_size and f.fee = vf and f.code is null
      and (select count(*) from public.fantasy_contest_entries e where e.contest_id = f.id) < f.size
      and not exists (select 1 from public.fantasy_contest_entries e where e.contest_id = f.id and e.user_id = auth.uid() and e.team_no = p_team)
      and (select count(*) from public.fantasy_contest_entries e where e.contest_id = f.id and e.user_id = auth.uid()) < cap
    order by f.id limit 1;
  if c is null then
    select count(*) into total from public.fantasy_contests where match_id = p_match and size = p_size and fee = vf and code is null;
    if total >= 10 then raise exception 'All 10 %-player contests of this entry are full.', p_size; end if;
    insert into public.fantasy_contests (match_id, size, created_by, fee) values (p_match, p_size, auth.uid(), vf) returning id into c;
  end if;
  if vf > 0 then perform public.coin_move(auth.uid(), -vf, 'contest', c); end if;
  insert into public.fantasy_contest_entries (contest_id, user_id, team_no) values (c, auth.uid(), p_team);
  return c;
end $$;
grant execute on function public.join_contest(text, int, int, int) to authenticated;
select 'Fantasy battles: other teams can join ✓' as status;
