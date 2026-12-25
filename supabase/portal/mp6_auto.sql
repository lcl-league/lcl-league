-- LCL Match Portal (part 6): test matches — the computer plays every player and captain no admin controls, and the umpire is automatic.
create or replace function public.mp_botplayer(m bigint, k text) returns boolean language sql stable security definer set search_path = public as $$
  select x.test and coalesce(x.test_ctl -> p.team ->> 'who', '') not in ('all', p.player_key)
  from public.mp_matches x join public.mp_xi p on p.match_id = x.id and p.player_key = k where x.id = m limit 1 $$;
create or replace function public.mp_shuffle(a int[]) returns int[] language sql volatile as $$ select array_agg(v order by random()) from unnest(a) v $$;
create or replace function public.mp_rand_bowl(pp boolean) returns text language sql volatile as $$
  select case when pp then array_to_string(public.mp_shuffle(array[1, 2, 3, 4, 6] || (array[1, 2, 3, 4, 6])[1 + floor(random() * 5)::int]), '')
         else array_to_string((public.mp_shuffle(array[1, 1, 2, 2, 3, 3, 4, 4, 6, 6]))[1:6], '') end $$;
create or replace function public.mp_rand_bowl_n(n int, pp boolean) returns text language plpgsql volatile as $$
declare dd int[] := public.mp_shuffle(array[1, 2, 3, 4, 6]);
begin
  if pp and n >= 3 then return array_to_string(public.mp_shuffle(dd[1:n - 1] || dd[1]), ''); end if;    -- one digit twice, the rest once
  if pp and n = 2 then return array_to_string(dd[1:2], ''); end if;                                        -- two different digits
  return array_to_string((public.mp_shuffle(array[1, 1, 2, 2, 3, 3, 4, 4, 6, 6]))[1:n], '');
end $$;
create or replace function public.mp_rand_bat(n int) returns text language sql volatile as $$
  select string_agg(((array[0, 1, 2, 3, 4, 6])[1 + floor(random() * 6)::int])::text, '') from generate_series(1, n) $$;

-- one computer / umpire step for a test match (called every few seconds while an admin watches, and every minute by the clock)
create or replace function public.mp_auto_run(m bigint) returns text language plpgsql security definer set search_path = public as $$
declare x public.mp_matches; r public.mp_innings; o public.mp_overs; f public.mp_formats; t text; xi jsonb; me text; k text; wait interval := interval '3 seconds'; did text := 'idle';
begin
  select * into x from public.mp_matches where id = m for update skip locked;
  if x.id is null or not x.test then return 'skip'; end if;
  perform set_config('lcl.mp_bot', '1', true);
  f := public.mp_fmt(m);
  if x.status = 'scheduled' and now() >= x.start_at then
    perform public.mp_toss_start(m); did := 'toss';
  elsif x.status = 'toss' and x.toss_winner is null and (public.mp_botcap(m, x.toss_caller) and now() > x.updated_at + wait or now() > x.updated_at + interval '1 minute') then
    perform public.mp_toss_do(m, case when random() < 0.5 then 'heads' else 'tails' end); did := 'toss call';
  elsif x.status = 'toss' and x.toss_winner is not null and public.mp_botcap(m, x.toss_winner) and now() > x.updated_at + wait then
    perform public.mp_toss_choose(m, case when random() < 0.5 then 'bat' else 'bowl' end); did := 'toss choice';
  elsif x.status = 'xi' and now() > x.updated_at + wait then
    foreach t in array array[x.team_a, x.team_b] loop
      continue when not public.mp_botcap(m, t) or exists (select 1 from public.mp_xi where match_id = m and team = t);
      me := case when x.test_ctl -> t ->> 'who' <> 'all' then x.test_ctl -> t ->> 'who' end;
      select jsonb_agg(v order by (lower(v ->> 'key') = me) desc, n) into xi from (
        select v, n from jsonb_array_elements(coalesce(x.squads -> t, '[]')) with ordinality q(v, n) order by (lower(v ->> 'key') = me) desc, n limit f.players) z;
      if coalesce(jsonb_array_length(xi), 0) < f.players then raise exception 'Not enough players in % to pick a Playing VI.', initcap(t); end if;
      perform public.mp_set_xi(m, t, xi); did := 'xi ' || t; exit;
    end loop;
  elsif x.status = 'hold' and now() > (x.hold ->> 'at')::timestamptz + interval '30 seconds' then      -- automatic umpire: resume after 30 seconds
    select * into r from public.mp_innings where match_id = m and inns = x.inns;
    update public.mp_overs set called_at = now() where match_id = m and inns = x.inns and over_no = r.over_no;
    update public.mp_matches set status = x.hold ->> 'prev', hold = null, updated_at = now() where id = m;
    insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, coalesce(r.over_no, 1), 0, 'note', '🤖 Auto umpire: hold checked — play resumes.');
    did := 'resume';
  elsif x.status = 'break' and now() > x.updated_at + interval '20 seconds' then
    perform public.mp_start_inns(m, 2); did := 'innings 2';
  elsif x.status = 'live' then
    select * into r from public.mp_innings where match_id = m and inns = x.inns; select * into o from public.mp_overs where match_id = m and inns = x.inns and over_no = r.over_no;
    if o.match_id is not null and now() > coalesce(o.called_at, x.updated_at) + wait then
      if r.batter is null and o.status in ('name_bowler', 'bowl', 'name_batter') and public.mp_botcap(m, r.bat_team) then
        select player_key into k from public.mp_xi p where p.match_id = m and p.team = r.bat_team and p.active and p.player_key <> all (r.bat_blocked)
          and not exists (select 1 from public.mp_balls b where b.match_id = m and b.inns = x.inns and b.batter = p.player_key and b.wicket) order by slot limit 1;
        if k is not null then perform public.mp_name(m, 'batter', k); did := 'batter ' || k; end if;
      elsif o.status = 'name_bowler' and public.mp_botcap(m, r.bowl_team) then
        -- an admin playing one player bowls the 1st and 5th overs; otherwise the least-used bowler
        select player_key into k from public.mp_xi p where p.match_id = m and p.team = r.bowl_team and p.active
          and (select count(*) from public.mp_overs v where v.match_id = m and v.inns = x.inns and v.bowler = p.player_key and not v.penalty) < f.max_overs_bowler
          and p.player_key is distinct from (select bowler from public.mp_overs v where v.match_id = m and v.inns = x.inns and v.over_no = r.over_no - 1)
          order by (p.user_id is not null and r.over_no in (1, 5)) desc, (select count(*) from public.mp_overs v where v.match_id = m and v.inns = x.inns and v.bowler = p.player_key) , random() limit 1;
        if k is not null then perform public.mp_name(m, 'bowler', k); did := 'bowler ' || k; end if;
      elsif o.status = 'bowl' and o.bowl_digits is not null and not o.fh_extra and public.mp_botplayer(m, o.bowler) then
        perform public.mp_bowl(m, case when public.mp_check_bowl(f, substr(o.bowl_digits, o.ball_next), r.over_no) is null then substr(o.bowl_digits, o.ball_next)
          else public.mp_rand_bowl_n(7 - o.ball_next, r.over_no = any (f.pp_overs)) end); did := 'bowled again';
      elsif o.status = 'bowl' and public.mp_botplayer(m, o.bowler) then
        perform public.mp_bowl(m, case when o.fh_extra then ((array[1, 2, 3, 4, 6])[1 + floor(random() * 5)::int])::text else public.mp_rand_bowl(r.over_no = any (f.pp_overs)) end); did := 'bowled';
      elsif o.status = 'bat' and public.mp_botplayer(m, r.batter) then
        perform public.mp_bat(m, public.mp_rand_bat(case when o.fh_extra then 1 else 7 - o.ball_next end)); did := 'batted';
      end if;
    end if;
  end if;
  perform set_config('lcl.mp_bot', '', true);
  return did;
end $$;
revoke all on function public.mp_auto_run(bigint) from public, anon, authenticated;
create or replace function public.mp_auto(m bigint) returns text language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return 'skip'; end if;
  return public.mp_auto_run(m);
end $$;
revoke all on function public.mp_auto(bigint) from public, anon; grant execute on function public.mp_auto(bigint) to authenticated;

-- split test: another admin takes Team B
create or replace function public.mp_join(m bigint) returns void language plpgsql security definer set search_path = public as $$
declare x public.mp_matches;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into x from public.mp_matches where id = m for update;
  if not x.test or x.mode <> 'split' then raise exception 'This test match is not a two-admin match.'; end if;
  if (x.test_ctl -> x.team_a ->> 'uid')::uuid = auth.uid() then raise exception 'You already play %.', initcap(x.team_a); end if;
  if x.test_ctl -> x.team_b ->> 'uid' is not null then raise exception '% already has an admin.', initcap(x.team_b); end if;
  update public.mp_matches set test_ctl = jsonb_set(test_ctl, array[team_b], jsonb_build_object('uid', auth.uid(), 'who', 'all')), updated_at = now() where id = m;
  update public.mp_xi set player_key = player_key where match_id = m and team = x.team_b;       -- re-runs the trigger → controls go to the new admin
  insert into public.mp_balls (match_id, inns, over_no, ball, kind, comm) values (m, x.inns, 1, 0, 'note', '🤝 ' || coalesce(public.arena_name(auth.uid()), 'An admin') || ' plays ' || initcap(x.team_b) || '.');
end $$;
revoke all on function public.mp_join(bigint) from public, anon; grant execute on function public.mp_join(bigint) to authenticated;
