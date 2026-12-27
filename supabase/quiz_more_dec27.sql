-- 43: daily login bonus, 7-day quiz streak reward, invite reward on first quiz, LCL round + Friday Weekly Champion in the daily quizzes,
--     question-bank alert for admins, and stopping old test match #22.
-- PART A: settings, daily bonus, invite reward on the first quiz
alter table public.lcl_quiz_daily add column if not exists champ_dow int not null default 5;          -- Friday (0 = Sunday)
alter table public.lcl_quiz_daily add column if not exists champ_fee numeric not null default 5;
alter table public.lcl_quiz_events add column if not exists champion boolean not null default false;
create table if not exists public.lcl_daily_bonus (user_id uuid not null, day date not null, primary key (user_id, day));
alter table public.lcl_daily_bonus enable row level security;
create table if not exists public.lcl_quiz_streaks (user_id uuid not null, day date not null, primary key (user_id, day));
alter table public.lcl_quiz_streaks enable row level security;
create table if not exists public.lcl_quiz_champions (event_id bigint primary key, user_id uuid not null, points int not null, week date not null, at timestamptz not null default now());
alter table public.lcl_quiz_champions enable row level security;

create or replace function public.lcl_daily_bonus() returns numeric
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null or not public.is_active() then return 0; end if;
  insert into public.lcl_daily_bonus (user_id, day) values (auth.uid(), d) on conflict do nothing;
  if not found then return 0; end if;
  perform public.coin_move(auth.uid(), 1, 'daily_bonus', null);
  return 1;
end $$;
revoke all on function public.lcl_daily_bonus() from public, anon;
grant execute on function public.lcl_daily_bonus() to authenticated;

-- the invite reward (+2 each) also comes when the invited friend enters a quiz for the first time
drop trigger if exists lcl_ref_reward_quiz on public.lcl_quiz_players;
do $$ begin if to_regproc('public.lcl_ref_reward') is not null then
  create trigger lcl_ref_reward_quiz after insert on public.lcl_quiz_players for each row when (new.via is not null) execute function public.lcl_ref_reward(); end if; end $$;

-- Weekly Champions list for the Quiz page
create or replace function public.quiz_champions() returns table (week date, name text, player text, points int)
language sql stable security definer set search_path = public as $$
  select c.week, coalesce(p.full_name, 'Member'), l.player_name, c.points from public.lcl_quiz_champions c
  left join public.profiles p on p.id = c.user_id left join public.lcl_player_links l on l.user_id = c.user_id order by c.week desc limit 12 $$;
grant execute on function public.quiz_champions() to authenticated;

-- stop old test match #22 (on hold since 26 Dec)
do $$ begin if to_regclass('public.mp_matches') is not null then
  update public.mp_matches set status = 'abandoned', done_at = now(), result = jsonb_build_object('winner', null, 'text', 'Test match stopped by admin', 'type', 'nr')
  where id = 22 and test and status not in ('done', 'abandoned'); end if; end $$;
select 'part A ✓' as result;

-- PART B: entering — a quiz pass covers the daily quizzes, not the Friday Weekly Champion quiz
create or replace function public.quiz_enter(p_event bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.lcl_quiz_events; d date; v text := 'gold';
begin
  if not public.quiz_eligible() then raise exception 'Link your player profile to take part.'; end if;
  select * into e from public.lcl_quiz_events where id = p_event;
  if e.id is null or e.cancelled or e.entry_fee <= 0 then raise exception 'This quiz has no entry fee.'; end if;
  if now() >= e.starts_at + interval '3 minutes' then raise exception 'Entry for this quiz is closed.'; end if;
  perform pg_advisory_xact_lock(hashtext('quizenter:' || auth.uid()));
  if exists (select 1 from public.lcl_quiz_players where event_id = p_event and user_id = auth.uid() and via is not null) then return public.quiz_entry(p_event); end if;
  d := (e.starts_at at time zone (select tz from public.lcl_quiz_daily where id = 1))::date;
  if not e.champion and exists (select 1 from public.lcl_quiz_passes where user_id = auth.uid() and d between starts and ends) then v := 'pass';
  else perform public.coin_move(auth.uid(), -e.entry_fee, 'quiz_entry', p_event); end if;
  perform set_config('lcl.quiz_enter', '1', true);
  insert into public.lcl_quiz_players (event_id, user_id, paid, via) values (p_event, auth.uid(), case when v = 'gold' then e.entry_fee else 0 end, v)
  on conflict (event_id, user_id) do update set paid = excluded.paid, via = excluded.via;
  return public.quiz_entry(p_event);
end $$;
create or replace function public.quiz_entry(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events; s public.lcl_quiz_daily; n int;
begin
  select * into e from public.lcl_quiz_events where id = p_event; select * into s from public.lcl_quiz_daily where id = 1;
  select count(*) into n from public.lcl_quiz_players where event_id = p_event and via is not null;
  return jsonb_build_object('fee', e.entry_fee, 'players', n, 'pot', round(e.entry_fee * n * s.prize_pct, 2), 'winners', greatest(1, floor(n * s.win_pct)), 'champion', e.champion,
    'entered', exists (select 1 from public.lcl_quiz_players where event_id = p_event and user_id = auth.uid() and via is not null),
    'open', now() < e.starts_at + interval '3 minutes' and not e.cancelled,
    'coins', (select coins from public.lcl_wallets where user_id = auth.uid()), 'pass_end', public.lcl_quiz_pass_end(auth.uid()),
    'week', round(s.fee * array_length(s.times, 1) * 7 * (1 - s.week_off), 2), 'month', round(s.fee * array_length(s.times, 1) * 30 * (1 - s.month_off), 2),
    'year', round(s.fee * array_length(s.times, 1) * 365 * (1 - s.year_off), 2));
end $$;
select 'part B ✓' as result;

-- PART C1: the 7-day quiz streak reward (+5 Gold at 7, 14, 21 … days in a row)
create or replace function public.lcl_quiz_streak_pay(p_event bigint) returns void
language plpgsql security definer set search_path = public as $$
declare dd date; st int; r record;
begin
  dd := (select (starts_at at time zone (select tz from public.lcl_quiz_daily where id = 1))::date from public.lcl_quiz_events where id = p_event);
  for r in select user_id from public.lcl_quiz_players where event_id = p_event and via is not null loop
    insert into public.lcl_quiz_streaks (user_id, day) values (r.user_id, dd) on conflict do nothing;
    if found then
      st := 0;
      while exists (select 1 from public.lcl_quiz_streaks where user_id = r.user_id and day = dd - st) and st < 400 loop st := st + 1; end loop;
      if st > 0 and st % 7 = 0 then
        perform public.coin_move(r.user_id, 5, 'quiz_streak', p_event);
        perform public.lcl_notify(r.user_id, 'website', '🔥 ' || st || '-day quiz streak: +5 Gold!', 'You played the Quiz Night ' || st || ' days in a row. Keep it going!',
          '#/quiz', 'quizstreak:' || r.user_id || ':' || dd, 'normal', true, 'auto');
      end if;
    end if;
  end loop;
end $$;
revoke all on function public.lcl_quiz_streak_pay(bigint) from public, anon, authenticated;
select 'part C1 ✓' as result;

-- PART C2: share the pot, refunds, streak and the Weekly Champion
create or replace function public.lcl_quiz_pot_pay() returns text
language plpgsql security definer set search_path = public as $$
declare e public.lcl_quiz_events; s public.lcl_quiz_daily; n int; k int; pot numeric; tot numeric; amt numeric; r record; i int; settled int := 0;
begin
  select * into s from public.lcl_quiz_daily where id = 1;
  for e in select * from public.lcl_quiz_events where entry_fee > 0 and paid_at is null and not pay_hold
      and (cancelled or (ends_at < now() - interval '1 minute' and (pay_now or ends_at < now() - interval '30 minutes'))) loop
    select count(*) into n from public.lcl_quiz_players where event_id = e.id and via is not null;
    if e.cancelled or n < s.min_players then
      for r in select user_id, paid from public.lcl_quiz_players where event_id = e.id and paid > 0 loop
        perform public.coin_move(r.user_id, r.paid, 'quiz_refund', e.id);
        perform public.lcl_notify(r.user_id, 'website', '🧠 Quiz entry refunded', r.paid || ' Gold is back in your wallet — ' || e.title ||
          case when e.cancelled then ' was cancelled.' else ' had fewer than ' || s.min_players || ' players.' end, '#/quiz', 'quizrefund:' || e.id || ':' || r.user_id, 'normal', false, 'auto');
      end loop;
    else
      pot := floor(e.entry_fee * n * s.prize_pct * 100) / 100;
      select count(*) into k from public.quiz_rank(e.id) q where q.points > 0 and exists (select 1 from public.lcl_quiz_players p where p.event_id = e.id and p.user_id = q.user_id and p.via is not null);
      k := least(k, greatest(1, floor(n * s.win_pct)::int)); tot := k * (k + 1) / 2.0; i := 0;
      for r in select q.user_id, q.points, q.rnk from public.quiz_rank(e.id) q where q.points > 0
          and exists (select 1 from public.lcl_quiz_players p where p.event_id = e.id and p.user_id = q.user_id and p.via is not null) order by q.rnk limit k loop
        i := i + 1; amt := floor(pot * (k - i + 1) / tot * 100) / 100;
        if i = 1 then amt := amt + (pot - (select coalesce(sum(floor(pot * (k - j + 1) / tot * 100) / 100), 0) from generate_series(1, k) j)); end if;
        if i = 1 and e.champion then
          insert into public.lcl_quiz_champions (event_id, user_id, points, week) values (e.id, r.user_id, r.points, (e.starts_at at time zone s.tz)::date) on conflict do nothing;
          perform public.lcl_notify(r.user_id, 'website', '🏆 You are this week''s LCL Quiz Champion!', 'You won ' || e.title || ' with ' || r.points || ' points. Your name is now on the Champions wall.',
            '#/quiz', 'quizchamp:' || e.id, 'high', true, 'auto');
        end if;
        if amt > 0 then
          perform public.coin_move(r.user_id, amt, 'quiz', e.id);
          perform public.lcl_notify(r.user_id, 'website', '🧠 You won ' || amt || ' Gold in the Quiz Night!', 'You finished #' || i || ' of ' || n || ' in ' || e.title || ' with ' || r.points || ' points. Well played!',
            '#/quiz', 'quizprize:' || e.id || ':' || r.user_id, case when i <= 3 then 'high' else 'normal' end, i <= 3, 'auto');
        end if;
      end loop;
      perform public.lcl_quiz_streak_pay(e.id);
    end if;
    update public.lcl_quiz_events set paid_at = now() where id = e.id; settled := settled + 1;
  end loop;
  return settled || ' paid quiz(zes) settled';
end $$;
revoke all on function public.lcl_quiz_pot_pay() from public, anon, authenticated;
select 'part C2 ✓' as result;

-- PART D1: tell admins when a round has less than 5 days of fresh questions (once a day)
create or replace function public.lcl_quiz_bank_alert() returns void
language plpgsql security definer set search_path = public as $$
declare low text; a uuid;
begin
  -- question bank alert: rounds with less than 5 days of fresh (never used) questions left
  select string_agg(c || ' ' || coalesce(f, 0), ', ') into low from (values ('lclq', 10), ('cricket', 6), ('football', 4), ('sports', 4), ('movies', 6), ('songs', 4), ('cinema', 4),
      ('kerala', 6), ('india', 4), ('world', 4), ('maths', 8)) z(c, need)
    left join lateral (select count(*)::int f from public.lcl_quiz_bank b where b.category = z.c and b.used = 0) y on true where coalesce(f, 0) < need * 5;
  if low is not null then
    for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
      perform public.lcl_notify(a, 'website', '🧠 Quiz questions running low', 'Fresh questions left: ' || low || '. Ask Claude for a new questions file and upload it on Admin → Quiz Night. (LCL questions refill when an admin opens the Admin page.)',
        '#/admin', 'quizbank:' || (now() at time zone 'Asia/Kolkata')::date, 'normal', false, 'auto');
    end loop;
  end if;
end $$;
revoke all on function public.lcl_quiz_bank_alert() from public, anon, authenticated;
select 'part D1 ✓' as result;

-- PART D2: make tomorrow's quizzes: LCL, Sports, Cinema & Music, General Knowledge, Quick maths. Friday 10:30 PM = Weekly Champion quiz.
create or replace function public.lcl_quiz_daily_make() returns text
language plpgsql security definer set search_path = public as $$
declare s public.lcl_quiz_daily; d date; t text; st timestamptz; qs jsonb; ss jsonb; sess int; grp record; part record; lst jsonb; rq jsonb; v bigint; made int := 0;
  champ boolean;
begin
  select * into s from public.lcl_quiz_daily where id = 1;
  if not s.enabled then return 'off'; end if;
  if (select count(*) from public.lcl_quiz_bank where category = 'maths') < 4 then return 'waiting for the question files'; end if;
  for d in select (now() at time zone s.tz)::date + g from generate_series(0, 1) g loop
    foreach t in array s.times loop
      st := (d + t::time) at time zone s.tz;
      if st < now() + interval '20 minutes' or st > now() + interval '26 hours' then continue; end if;
      if exists (select 1 from public.lcl_quiz_events where audience = 'all' and not cancelled and abs(extract(epoch from (starts_at - st))) < 1200) then continue; end if;
      champ := extract(dow from d)::int = s.champ_dow and t = s.times[array_length(s.times, 1)];
      qs := '[]'::jsonb; ss := '[]'::jsonb; sess := 0;
      for grp in select * from (values (0, 'LCL', case when champ then '{lclq:5}' else '{lclq:4}' end),
          (1, 'Sports', '{cricket:3,football:2,sports:2}'), (2, 'Cinema & Music', case when champ then '{movies:3,songs:2,cinema:2}' else '{movies:2,songs:2,cinema:2}' end),
          (3, 'General Knowledge', '{kerala:3,india:2,world:2}'), (4, 'Quick maths', '{maths:4}')) z(o, nm, parts) order by o loop
        rq := '[]'::jsonb;
        for part in select split_part(x, ':', 1) c, split_part(x, ':', 2)::int n from unnest(string_to_array(trim(both '{}' from grp.parts), ',')) x loop
          lst := public.lcl_quiz_bank_take(part.c, part.n); rq := rq || lst;
        end loop;
        if jsonb_array_length(rq) = 0 then continue; end if;
        sess := sess + 1; ss := ss || jsonb_build_object('no', sess, 'name', grp.nm);
        qs := qs || (select jsonb_agg(x || jsonb_build_object('session', sess) order by random()) from jsonb_array_elements(rq) x);
      end loop;
      if jsonb_array_length(qs) < 5 then continue; end if;
      v := public.lcl_quiz_build(jsonb_build_object('title', case when champ then '🏆 Weekly Champion Quiz' else 'LCL Quiz Night — ' || to_char(d + t::time, 'HH12:MI AM') end,
        'starts_at', st, 'audience', 'all', 'sessions', ss, 'prizes', '[]'::jsonb, 'questions', qs, 'break_secs', 30),
        (select id from public.profiles where role::text = 'admin' order by created_at limit 1), true);
      update public.lcl_quiz_events set entry_fee = case when champ then s.champ_fee else s.fee end, champion = champ where id = v; made := made + 1;
    end loop;
  end loop;
  perform public.lcl_quiz_bank_alert();
  return made || ' quiz(zes) made';
end $$;
revoke all on function public.lcl_quiz_daily_make() from public, anon, authenticated;
select public.lcl_quiz_daily_make() as result;
