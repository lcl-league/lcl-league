-- LCL Quiz Night extras: question reports and fixes, fair-play check, pause / resume / cancel, prize hold,
-- results on the News page, weekly repeat, Malayalam questions, prizes for everyone who plays.
-- Run after quiz.sql. Safe to run again.

alter table public.lcl_quiz_events add column if not exists rev int not null default 0;              -- bumps on pause / resume / cancel, so phones reload the timetable
alter table public.lcl_quiz_events add column if not exists paused_at timestamptz;
alter table public.lcl_quiz_events add column if not exists cancelled boolean not null default false;
alter table public.lcl_quiz_events add column if not exists pay_hold boolean not null default false; -- admins hold the prizes
alter table public.lcl_quiz_events add column if not exists pay_now boolean not null default false;  -- admins pay before the 30-minute check time
alter table public.lcl_quiz_events add column if not exists auto boolean not null default false;     -- made by the weekly repeat
alter table public.lcl_quiz_events alter column prizes set default '[6, 4, 2, 0.1234]'::jsonb;
alter table public.lcl_quiz_questions add column if not exists q_ml text;                              -- Malayalam question (options carry "ml")
alter table public.lcl_quiz_bank add column if not exists q_ml text;
alter table public.lcl_quiz_players add column if not exists switches int not null default 0;        -- times the player moved to another phone

create table if not exists public.lcl_quiz_dq (
  event_id bigint not null references public.lcl_quiz_events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text, by_user uuid, at timestamptz not null default now(), primary key (event_id, user_id));
create table if not exists public.lcl_quiz_reports (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.lcl_quiz_events (id) on delete cascade, idx int not null,
  user_id uuid not null references auth.users (id) on delete cascade, note text, at timestamptz not null default now(),
  status text not null default 'open', unique (event_id, idx, user_id));
create table if not exists public.lcl_quiz_repeat (
  id int primary key default 1 check (id = 1), enabled boolean not null default false,
  weekday int not null default 5 check (weekday between 0 and 6), at_time time not null default '20:00', tz text not null default 'Asia/Kolkata',
  title text not null default 'LCL Quiz Night', counts jsonb not null default '{"cricket": 40}'::jsonb,
  prizes jsonb not null default '[6, 4, 2, 0.1234]'::jsonb, updated_by uuid, updated_at timestamptz default now());
alter table public.lcl_quiz_dq enable row level security;
alter table public.lcl_quiz_reports enable row level security;
alter table public.lcl_quiz_repeat enable row level security;

-- ------------------------------------------------------------------ players
create or replace function public.quiz_next() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events;
begin
  select * into e from public.lcl_quiz_events x where x.ends_at > now() - interval '30 minutes' and public.quiz_can_see(x) order by x.starts_at limit 1;
  if e.id is null then return jsonb_build_object('server_now', now()); end if;
  return jsonb_build_object('server_now', now(), 'eligible', public.quiz_eligible(),
    'event', jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'audience', e.audience, 'sessions', e.sessions, 'prizes', e.prizes,
      'rev', e.rev, 'paused', e.paused_at is not null, 'cancelled', e.cancelled),
    'schedule', (select coalesce(jsonb_agg(jsonb_build_object('idx', idx, 'session', session, 'kind', kind, 't_read', t_read, 't_open', t_open, 't_close', t_close) order by idx), '[]'::jsonb)
                 from public.lcl_quiz_questions where event_id = e.id));
end $$;

-- the timetable of one quiz again (after admins pause, resume or cancel it)
create or replace function public.quiz_schedule(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events;
begin
  select * into e from public.lcl_quiz_events where id = p_event;
  if e.id is null or not public.quiz_can_see(e) then raise exception 'Quiz not found.'; end if;
  return jsonb_build_object('server_now', now(), 'ends_at', e.ends_at, 'rev', e.rev, 'paused', e.paused_at is not null, 'cancelled', e.cancelled,
    'schedule', (select coalesce(jsonb_agg(jsonb_build_object('idx', idx, 'session', session, 'kind', kind, 't_read', t_read, 't_open', t_open, 't_close', t_close) order by idx), '[]'::jsonb)
                 from public.lcl_quiz_questions where event_id = e.id));
end $$;

create or replace function public.quiz_question(p_event bigint, p_idx int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare x public.lcl_quiz_questions; e public.lcl_quiz_events;
begin
  select * into e from public.lcl_quiz_events where id = p_event;
  if e.id is null or not public.quiz_can_see(e) then raise exception 'Quiz not found.'; end if;
  select * into x from public.lcl_quiz_questions where event_id = p_event and idx = p_idx;
  if x.event_id is null then raise exception 'Question not found.'; end if;
  if now() < x.t_read then raise exception 'not yet'; end if;
  return jsonb_build_object('idx', x.idx, 'q', x.q, 'q_ml', x.q_ml, 'image', x.image,
    'options', (select jsonb_agg(o order by md5(coalesce(auth.uid()::text, '') || x.idx || (o ->> 'id'))) from jsonb_array_elements(x.options) o));
end $$;

create or replace function public.quiz_join(p_event bigint, p_device text default null, p_take boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d text;
begin
  if not public.quiz_eligible() then return jsonb_build_object('ok', false); end if;
  insert into public.lcl_quiz_players (event_id, user_id, device) values (p_event, auth.uid(), p_device)
  on conflict (event_id, user_id) do update set last_seen = now(),
    switches = public.lcl_quiz_players.switches + case when p_take and public.lcl_quiz_players.device is not null and public.lcl_quiz_players.device <> excluded.device then 1 else 0 end,
    device = case when p_take or public.lcl_quiz_players.device is null then excluded.device else public.lcl_quiz_players.device end
  returning device into d;
  return jsonb_build_object('ok', true, 'mine', p_device is null or d = p_device);
end $$;

create or replace function public.quiz_live(p_event bigint, p_idx int default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('server_now', now(),
    'online', (select count(*) from public.lcl_quiz_players where event_id = p_event and last_seen > now() - interval '25 seconds'),
    'joined', (select count(*) from public.lcl_quiz_players where event_id = p_event),
    'answered', (select count(*) from public.lcl_quiz_answers where event_id = p_event and idx = p_idx and choice is not null),
    'names', (select coalesce(jsonb_agg(n), '[]'::jsonb) from (select coalesce(p.full_name, 'Member') n from public.lcl_quiz_players x left join public.profiles p on p.id = x.user_id
              where x.event_id = p_event and x.last_seen > now() - interval '25 seconds' order by x.joined_at limit 60) z),
    'rev', (select rev from public.lcl_quiz_events where id = p_event),
    'paused', (select paused_at is not null from public.lcl_quiz_events where id = p_event),
    'cancelled', (select cancelled from public.lcl_quiz_events where id = p_event)) $$;

-- ranking leaves out players the admins disqualified
create or replace function public.quiz_rank(p_event bigint) returns table (user_id uuid, points int, avg_ms int, rnk int)
language sql stable security definer set search_path = public as $$
  select s.user_id, sum(s.points)::int, coalesce(avg(s.ms) filter (where s.correct), 99999)::int,
    (row_number() over (order by sum(s.points) desc, coalesce(avg(s.ms) filter (where s.correct), 99999)))::int
  from public.lcl_quiz_answers s where s.event_id = p_event
    and not exists (select 1 from public.lcl_quiz_dq d where d.event_id = s.event_id and d.user_id = s.user_id) group by s.user_id $$;

create or replace function public.quiz_board(p_event bigint) returns table (name text, player text, points int, correct int, avg_ms int, away int, me boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(p.full_name, 'Member'), l.player_name, sum(s.points)::int, count(*) filter (where s.correct)::int,
    coalesce(avg(s.ms) filter (where s.correct), 0)::int, count(*) filter (where s.away)::int, s.user_id = auth.uid()
  from public.lcl_quiz_answers s join public.lcl_quiz_questions q on q.event_id = s.event_id and q.idx = s.idx and q.t_close <= now()
  left join public.profiles p on p.id = s.user_id left join public.lcl_player_links l on l.user_id = s.user_id
  where s.event_id = p_event and not exists (select 1 from public.lcl_quiz_dq d where d.event_id = s.event_id and d.user_id = s.user_id)
  group by s.user_id, p.full_name, l.player_name order by 3 desc, coalesce(avg(s.ms) filter (where s.correct), 99999) asc $$;

create or replace function public.quiz_review(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events;
begin
  select * into e from public.lcl_quiz_events where id = p_event;
  if e.id is null or not public.quiz_can_see(e) then raise exception 'Quiz not found.'; end if;
  if now() < e.ends_at then raise exception 'The answers are shown after the quiz ends.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('idx', q.idx, 'session', q.session, 'kind', q.kind, 'q', q.q, 'q_ml', q.q_ml, 'image', q.image, 'options', q.options, 'answer', q.answer,
      'mine', a.choice, 'away', coalesce(a.away, false), 'points', coalesce(a.points, 0),
      'reported', exists (select 1 from public.lcl_quiz_reports r where r.event_id = q.event_id and r.idx = q.idx and r.user_id = auth.uid()),
      'right', (select count(*) from public.lcl_quiz_answers z where z.event_id = q.event_id and z.idx = q.idx and z.correct),
      'answered', (select count(*) from public.lcl_quiz_answers z where z.event_id = q.event_id and z.idx = q.idx and z.choice is not null)) order by q.idx), '[]'::jsonb)
    from public.lcl_quiz_questions q left join public.lcl_quiz_answers a on a.event_id = q.event_id and a.idx = q.idx and a.user_id = auth.uid()
    where q.event_id = p_event);
end $$;

-- "this answer looks wrong": any player, after the question has closed
create or replace function public.quiz_report(p_event bigint, p_idx int, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_quiz_questions;
begin
  if not public.quiz_eligible() then raise exception 'Link your player profile first.'; end if;
  select * into x from public.lcl_quiz_questions where event_id = p_event and idx = p_idx;
  if x.event_id is null or now() < x.t_close then raise exception 'You can report a question after its answer is shown.'; end if;
  insert into public.lcl_quiz_reports (event_id, idx, user_id, note) values (p_event, p_idx, auth.uid(), left(nullif(trim(p_note), ''), 300))
  on conflict (event_id, idx, user_id) do update set note = coalesce(excluded.note, public.lcl_quiz_reports.note), at = now(), status = 'open';
end $$;

-- finished quiz nights for the News page: top 10 of each (last 60 days)
create or replace function public.quiz_results_public() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'at', e.starts_at, 'questions', (select count(*) from public.lcl_quiz_questions q where q.event_id = e.id),
      'players', (select count(distinct a.user_id) from public.lcl_quiz_answers a where a.event_id = e.id), 'prizes', e.prizes,
      'top', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(p.full_name, 'Member'), 'player', l.player_name, 'key', l.player_key, 'points', r.points) order by r.rnk), '[]'::jsonb)
              from public.quiz_rank(e.id) r left join public.profiles p on p.id = r.user_id left join public.lcl_player_links l on l.user_id = r.user_id and l.status = 'approved' where r.rnk <= 10))
    order by e.starts_at desc), '[]'::jsonb)
  from public.lcl_quiz_events e where e.audience = 'all' and not e.cancelled and e.ends_at < now() and e.starts_at > now() - interval '60 days' $$;

-- ------------------------------------------------------------------ prizes: paid 30 minutes after the end (time for the fair-play check), unless held
create or replace function public.lcl_quiz_payout() returns text
language plpgsql security definer set search_path = public as $$
-- prizes = [1st, 2nd, 3rd, everyone else who played]; top-3 prizes need points > 0
declare e public.lcl_quiz_events; r record; amt numeric; n int := 0;
begin
  for e in select * from public.lcl_quiz_events where paid_at is null and not cancelled and not pay_hold and jsonb_array_length(coalesce(prizes, '[]'::jsonb)) > 0
      and ends_at < now() - interval '1 minute' and (pay_now or ends_at < now() - interval '30 minutes') loop
    for r in select * from public.quiz_rank(e.id) order by rnk loop
      if r.points <= 0 and r.rnk <= 3 then r.rnk := 4; end if;
      amt := coalesce((e.prizes ->> (least(r.rnk, 4) - 1)::int)::numeric, 0);
      if amt > 0 then
        perform public.coin_move(r.user_id, amt, 'quiz', e.id);
        perform public.lcl_notify(r.user_id, 'website',
          case when r.rnk <= 3 then '🧠 You won ' || amt || ' Gold in the Quiz Night!' else '🧠 ' || amt || ' Gold for playing the Quiz Night' end,
          'You finished ' || case r.rnk when 1 then '1st 🥇' when 2 then '2nd 🥈' when 3 then '3rd 🥉' else '#' || r.rnk end || ' in ' || e.title || ' with ' || r.points || ' points. ' || case when r.rnk <= 3 then 'Well played!' else 'Thanks for playing!' end,
          '#/quiz', 'quizprize:' || e.id || ':' || r.user_id, case when r.rnk <= 3 then 'high' else 'normal' end, r.rnk <= 3, 'auto');
        n := n + 1;
      end if;
    end loop;
    update public.lcl_quiz_events set paid_at = now() where id = e.id;
  end loop;
  return n || ' prize(s) paid';
end $$;

-- ------------------------------------------------------------------ admins: making a quiz (also used by the weekly repeat)
create or replace function public.lcl_quiz_build(p jsonb, p_by uuid, p_auto boolean default false) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint; t timestamptz := (p ->> 'starts_at')::timestamptz; q jsonb; i int := 0; prev int := null; rd numeric;
  ans numeric := coalesce((p ->> 'answer_secs')::numeric, 8); rev numeric := coalesce((p ->> 'reveal_secs')::numeric, 4); brk numeric := coalesce((p ->> 'break_secs')::numeric, 45);
begin
  if t < now() + interval '1 minute' then raise exception 'Start the quiz at least 1 minute from now.'; end if;
  if jsonb_array_length(coalesce(p -> 'questions', '[]'::jsonb)) < 2 then raise exception 'Add some questions first.'; end if;
  insert into public.lcl_quiz_events (title, starts_at, ends_at, audience, sessions, created_by, prizes, auto)
  values (coalesce(nullif(trim(p ->> 'title'), ''), 'LCL Quiz Night'), t, t, coalesce(p ->> 'audience', 'all'), coalesce(p -> 'sessions', '[]'::jsonb), p_by,
    coalesce(p -> 'prizes', '[6, 4, 2, 0.1234]'::jsonb), p_auto) returning id into v;
  for q in select * from jsonb_array_elements(p -> 'questions') loop
    if jsonb_array_length(q -> 'options') not between 3 and 5 then raise exception 'Question % needs 3 to 5 options.', i + 1; end if;
    if not exists (select 1 from jsonb_array_elements(q -> 'options') o where o ->> 'id' = q ->> 'answer') then raise exception 'Question % has no correct option.', i + 1; end if;
    if prev is not null and (q ->> 'session')::int <> prev then t := t + make_interval(secs => brk); end if;
    prev := (q ->> 'session')::int; rd := least(8, greatest(3, coalesce((q ->> 'read_secs')::numeric, 4)));
    insert into public.lcl_quiz_questions (event_id, idx, session, kind, q, q_ml, image, options, answer, t_read, t_open, t_close)
    values (v, i, prev, coalesce(q ->> 'kind', 'lcl'), q ->> 'q', nullif(q ->> 'q_ml', ''), nullif(q ->> 'image', ''), q -> 'options', q ->> 'answer', t, t + make_interval(secs => rd), t + make_interval(secs => rd + ans));
    t := t + make_interval(secs => rd + ans + rev); i := i + 1;
  end loop;
  if t - (p ->> 'starts_at')::timestamptz > interval '15 minutes' then raise exception 'This quiz would take % minutes — keep it within 15 (use fewer questions).', ceil(extract(epoch from (t - (p ->> 'starts_at')::timestamptz)) / 60); end if;
  update public.lcl_quiz_events set ends_at = t where id = v;
  update public.lcl_quiz_bank b set used = used + 1 from jsonb_array_elements(p -> 'questions') z where z ->> 'kind' <> 'lcl' and b.q = z ->> 'q';
  return v;
end $$;
revoke all on function public.lcl_quiz_build(jsonb, uuid, boolean) from public, anon, authenticated;

create or replace function public.admin_quiz_create(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return public.lcl_quiz_build(p, auth.uid(), false);
end $$;

-- bank questions with their options shuffled (the bank keeps the right answer as "a")
create or replace function public.lcl_quiz_bank_take(p_cat text, p_n int, p_skip text[] default '{}') returns jsonb
language sql volatile security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', b.category, 'q', b.q, 'q_ml', b.q_ml, 'options', sh.opts, 'answer', sh.ans,
      'read_secs', least(7, greatest(3, round(2 + array_length(regexp_split_to_array(trim(b.q), '\s+'), 1) / 4.0))))), '[]'::jsonb)
  from (select * from public.lcl_quiz_bank where category = p_cat and not (q = any (coalesce(p_skip, '{}'))) order by used, random() limit greatest(0, p_n)) b
  cross join lateral (
    select jsonb_agg(jsonb_build_object('id', substr('abcde', o.rn::int, 1), 't', o.e ->> 't') || case when o.e ? 'ml' then jsonb_build_object('ml', o.e -> 'ml') else '{}'::jsonb end order by o.rn) as opts,
      max(case when o.e ->> 'id' = b.answer then substr('abcde', o.rn::int, 1) end) as ans
    from (select e, row_number() over (order by random()) rn from jsonb_array_elements(b.options) e) o) sh $$;
revoke all on function public.lcl_quiz_bank_take(text, int, text[]) from public, anon, authenticated;

-- ------------------------------------------------------------------ admins: during and after a quiz
create or replace function public.admin_quiz_pause(p_event bigint) returns void
language plpgsql security definer set search_path = public as $$
declare e public.lcl_quiz_events;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into e from public.lcl_quiz_events where id = p_event for update;
  if e.id is null or e.cancelled or e.ends_at < now() then raise exception 'This quiz is not running.'; end if;
  if e.paused_at is not null then return; end if;
  -- questions not started yet move far ahead; the one on screen finishes normally
  update public.lcl_quiz_questions set t_read = t_read + interval '30 days', t_open = t_open + interval '30 days', t_close = t_close + interval '30 days'
    where event_id = p_event and t_read > now();
  update public.lcl_quiz_events set paused_at = now(), rev = rev + 1, ends_at = ends_at + interval '30 days' where id = p_event;
end $$;

create or replace function public.admin_quiz_resume(p_event bigint) returns void
language plpgsql security definer set search_path = public as $$
declare e public.lcl_quiz_events; first_t timestamptz; d interval;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into e from public.lcl_quiz_events where id = p_event for update;
  if e.id is null or e.paused_at is null then return; end if;
  select min(t_read) into first_t from public.lcl_quiz_questions where event_id = p_event and t_read > now();
  if first_t is not null then
    d := (now() + interval '10 seconds') - first_t;     -- the next question starts 10 seconds after "Resume"
    update public.lcl_quiz_questions set t_read = t_read + d, t_open = t_open + d, t_close = t_close + d where event_id = p_event and t_read > now();
  end if;
  update public.lcl_quiz_events set paused_at = null, rev = rev + 1,
    ends_at = greatest(now(), (select max(t_close) + interval '4 seconds' from public.lcl_quiz_questions where event_id = p_event)) where id = p_event;
end $$;

-- cancel: stops at once, nobody gets prizes, the questions not yet asked go back to the bank
create or replace function public.admin_quiz_cancel(p_event bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.lcl_quiz_bank b set used = greatest(0, used - 1) from public.lcl_quiz_questions q where q.event_id = p_event and q.t_read > now() and q.kind <> 'lcl' and b.q = q.q;
  delete from public.lcl_quiz_answers a using public.lcl_quiz_questions q where q.event_id = p_event and a.event_id = q.event_id and a.idx = q.idx and q.t_close > now();
  delete from public.lcl_quiz_questions where event_id = p_event and t_close > now();
  update public.lcl_quiz_events set cancelled = true, paused_at = null, rev = rev + 1, ends_at = least(ends_at, now()) where id = p_event;
end $$;

create or replace function public.admin_quiz_pay(p_event bigint, p_action text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_action = 'hold' then update public.lcl_quiz_events set pay_hold = true where id = p_event and paid_at is null;
  elsif p_action = 'release' then update public.lcl_quiz_events set pay_hold = false where id = p_event;
  elsif p_action = 'now' then update public.lcl_quiz_events set pay_hold = false, pay_now = true where id = p_event and ends_at < now(); perform public.lcl_quiz_payout();
  else raise exception 'Unknown action.'; end if;
end $$;

-- fair-play check: per player, how they answered
create or replace function public.admin_quiz_fairplay(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select coalesce(jsonb_agg(t order by t.dq, t.points desc), '[]'::jsonb) from (
    select s.user_id as id, coalesce(p.full_name, 'Member') as name, l.player_name as player, sum(s.points)::int as points,
      count(*) filter (where s.choice is not null)::int as answered, count(*) filter (where s.correct)::int as correct,
      count(*) filter (where s.away)::int as away, coalesce(avg(s.ms) filter (where s.correct), 0)::int as avg_ms,
      coalesce(min(s.ms) filter (where s.correct), 0)::int as fastest_ms,
      count(*) filter (where s.correct and s.ms < 1200)::int as very_fast,
      coalesce((select switches from public.lcl_quiz_players x where x.event_id = s.event_id and x.user_id = s.user_id), 0) as phones_changed,
      exists (select 1 from public.lcl_quiz_dq d where d.event_id = s.event_id and d.user_id = s.user_id) as dq
    from public.lcl_quiz_answers s left join public.profiles p on p.id = s.user_id left join public.lcl_player_links l on l.user_id = s.user_id
    where s.event_id = p_event group by s.event_id, s.user_id, p.full_name, l.player_name) t);
end $$;

create or replace function public.admin_quiz_dq(p_event bigint, p_user uuid, p_on boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if exists (select 1 from public.lcl_quiz_events where id = p_event and paid_at is not null) then raise exception 'Prizes for this quiz are already paid.'; end if;
  if p_on then insert into public.lcl_quiz_dq (event_id, user_id, reason, by_user) values (p_event, p_user, p_reason, auth.uid()) on conflict do nothing;
  else delete from public.lcl_quiz_dq where event_id = p_event and user_id = p_user; end if;
end $$;

-- reported questions, newest first
create or replace function public.admin_quiz_reports() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select coalesce(jsonb_agg(t order by t.last desc), '[]'::jsonb) from (
    select r.event_id, r.idx, e.title, e.paid_at is not null as paid, q.kind, q.q, q.options, q.answer, count(*)::int as reports, max(r.at) as last,
      jsonb_agg(jsonb_build_object('name', coalesce(p.full_name, 'Member'), 'note', r.note)) as notes,
      (select coalesce(jsonb_object_agg(c, n), '{}'::jsonb) from (select a.choice c, count(*) n from public.lcl_quiz_answers a where a.event_id = r.event_id and a.idx = r.idx and a.choice is not null group by a.choice) z) as picks,
      exists (select 1 from public.lcl_quiz_bank b where b.q = q.q) as in_bank
    from public.lcl_quiz_reports r join public.lcl_quiz_questions q on q.event_id = r.event_id and q.idx = r.idx join public.lcl_quiz_events e on e.id = r.event_id
    left join public.profiles p on p.id = r.user_id where r.status = 'open'
    group by r.event_id, r.idx, e.title, e.paid_at, q.kind, q.q, q.options, q.answer) t);
end $$;

-- fix a question: 'answer' (another option is right — re-mark everyone and fix the bank), 'void' (nobody scores), 'drop' (take it out of the bank), 'dismiss'
create or replace function public.admin_quiz_fix(p_event bigint, p_idx int, p_action text, p_answer text default null) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_quiz_questions; new_t text;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into x from public.lcl_quiz_questions where event_id = p_event and idx = p_idx;
  if x.event_id is null then raise exception 'Question not found.'; end if;
  if p_action = 'answer' then
    new_t := (select o ->> 't' from jsonb_array_elements(x.options) o where o ->> 'id' = p_answer);
    if new_t is null then raise exception 'Pick one of the options.'; end if;
    update public.lcl_quiz_questions set answer = p_answer where event_id = p_event and idx = p_idx;
    update public.lcl_quiz_answers a set correct = (a.choice = p_answer),
      points = case when a.choice = p_answer and not a.away then 100 + round(100.0 * greatest(0, extract(epoch from (x.t_close - x.t_open)) * 1000 - coalesce(a.ms, 0)) / greatest(1, extract(epoch from (x.t_close - x.t_open)) * 1000))::int else 0 end
      where a.event_id = p_event and a.idx = p_idx;
    update public.lcl_quiz_bank b set answer = (select o ->> 'id' from jsonb_array_elements(b.options) o where o ->> 't' = new_t limit 1)
      where b.q = x.q and exists (select 1 from jsonb_array_elements(b.options) o where o ->> 't' = new_t);
  elsif p_action = 'void' then
    update public.lcl_quiz_answers set correct = false, points = 0 where event_id = p_event and idx = p_idx;
  elsif p_action = 'drop' then
    delete from public.lcl_quiz_bank where q = x.q;
  elsif p_action <> 'dismiss' then raise exception 'Unknown action.';
  end if;
  update public.lcl_quiz_reports set status = 'done' where event_id = p_event and idx = p_idx;
end $$;

-- the questions of a scheduled quiz, to check before it starts, and swapping one for another from the bank
create or replace function public.admin_quiz_questions(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('idx', idx, 'session', session, 'kind', kind, 'q', q, 'q_ml', q_ml, 'image', image, 'options', options, 'answer', answer, 'started', t_read <= now()) order by idx), '[]'::jsonb)
    from public.lcl_quiz_questions where event_id = p_event);
end $$;

create or replace function public.admin_quiz_swap(p_event bigint, p_idx int) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_quiz_questions; n jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into x from public.lcl_quiz_questions where event_id = p_event and idx = p_idx;
  if x.event_id is null then raise exception 'Question not found.'; end if;
  if x.t_read < now() + interval '1 minute' then raise exception 'Too late to change this question.'; end if;
  if x.kind = 'lcl' then raise exception 'LCL questions are swapped in the planner before publishing.'; end if;
  n := public.lcl_quiz_bank_take(x.kind, 1, array(select q from public.lcl_quiz_questions where event_id = p_event)) -> 0;
  if n is null then raise exception 'No other questions left in this round.'; end if;
  update public.lcl_quiz_questions set q = n ->> 'q', q_ml = n ->> 'q_ml', options = n -> 'options', answer = n ->> 'answer' where event_id = p_event and idx = p_idx;
  update public.lcl_quiz_bank set used = used + 1 where q = n ->> 'q';
  update public.lcl_quiz_bank set used = greatest(0, used - 1) where q = x.q;
end $$;

-- ------------------------------------------------------------------ weekly repeat: the quiz is made 1 day ahead from the bank, admins can check it, members get reminded
create or replace function public.admin_quiz_repeat_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return coalesce((select to_jsonb(r) from public.lcl_quiz_repeat r where id = 1), '{"enabled": false, "weekday": 5, "at_time": "20:00:00", "tz": "Asia/Kolkata", "title": "LCL Quiz Night", "counts": {"cricket": 40}, "prizes": [6, 4, 2, 0.1234]}'::jsonb);
end $$;

create or replace function public.admin_quiz_repeat_set(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  insert into public.lcl_quiz_repeat (id, enabled, weekday, at_time, tz, title, counts, prizes, updated_by, updated_at)
  values (1, coalesce((p ->> 'enabled')::boolean, false), coalesce((p ->> 'weekday')::int, 5), coalesce((p ->> 'at_time')::time, '20:00'), coalesce(p ->> 'tz', 'Asia/Kolkata'),
    coalesce(nullif(trim(p ->> 'title'), ''), 'LCL Quiz Night'), coalesce(p -> 'counts', '{"cricket": 40}'::jsonb), coalesce(p -> 'prizes', '[6, 4, 2, 0.1234]'::jsonb), auth.uid(), now())
  on conflict (id) do update set enabled = excluded.enabled, weekday = excluded.weekday, at_time = excluded.at_time, tz = excluded.tz, title = excluded.title,
    counts = excluded.counts, prizes = excluded.prizes, updated_by = excluded.updated_by, updated_at = now();
  perform public.lcl_quiz_auto();
end $$;

create or replace function public.lcl_quiz_auto() returns text
language plpgsql security definer set search_path = public as $$
declare r public.lcl_quiz_repeat; loc timestamp; d date; st timestamptz; qs jsonb := '[]'::jsonb; ss jsonb := '[]'::jsonb; k text; nm text; n int; sess int := 0; lst jsonb; v bigint; a uuid;
begin
  select * into r from public.lcl_quiz_repeat where id = 1;
  if r.id is null or not r.enabled then return 'off'; end if;
  loc := now() at time zone r.tz;
  d := loc::date + ((r.weekday - extract(dow from loc)::int + 7) % 7);
  if d + r.at_time <= loc then d := d + 7; end if;
  st := (d + r.at_time) at time zone r.tz;
  if st > now() + interval '26 hours' then return 'not yet'; end if;
  if exists (select 1 from public.lcl_quiz_events where audience = 'all' and abs(extract(epoch from (starts_at - st))) < 3600) then return 'already made'; end if;
  for k, nm in select * from (values ('cricket', 'Real cricket'), ('football', 'Football'), ('kerala', 'Kerala GK'), ('india', 'India GK')) z(k, nm) loop
    n := coalesce((r.counts ->> k)::int, 0); if n <= 0 then continue; end if;
    lst := public.lcl_quiz_bank_take(k, n); if jsonb_array_length(lst) = 0 then continue; end if;
    sess := sess + 1; ss := ss || jsonb_build_object('no', sess, 'name', nm);
    qs := qs || (select jsonb_agg(x || jsonb_build_object('session', sess)) from jsonb_array_elements(lst) x);
  end loop;
  if jsonb_array_length(qs) < 2 then return 'not enough questions'; end if;
  v := public.lcl_quiz_build(jsonb_build_object('title', r.title, 'starts_at', st, 'audience', 'all', 'sessions', ss, 'prizes', r.prizes, 'questions', qs,
    'break_secs', case when sess > 2 then 30 else 45 end), r.updated_by, true);
  insert into public.scheduled_notifications (title, body, category, audience, url, priority, popup, send_at, source)
  values ('🧠 LCL Quiz Night starts soon!', r.title || ' starts in 10 minutes. Open the website and tap Join.' ||
      case when coalesce((r.prizes ->> 0)::numeric, 0) > 0 then ' Prizes: ' || (r.prizes ->> 0) || ' / ' || (r.prizes ->> 1) || ' / ' || (r.prizes ->> 2) || ' Gold' ||
        case when coalesce((r.prizes ->> 3)::numeric, 0) > 0 then ', and ' || (r.prizes ->> 3) || ' Gold for everyone who plays.' else '.' end else '' end,
    'website', 'all', 'index.html#/quiz', 'high', true, st - interval '10 minutes', 'auto');
  for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
    perform public.lcl_notify(a, 'website', '🧠 Next Quiz Night is ready — please check the questions',
      r.title || ' on ' || to_char(st at time zone r.tz, 'Dy DD Mon, HH12:MI AM') || ' (' || r.tz || '). Open Admin → Quiz Night → Questions to check or swap any of them.',
      '#/admin', 'quizauto:' || v, 'high', false, 'auto');
  end loop;
  return 'made quiz ' || v;
end $$;
revoke all on function public.lcl_quiz_auto() from public, anon, authenticated;
select cron.unschedule('lcl-quiz-auto') where exists (select 1 from cron.job where jobname = 'lcl-quiz-auto');
select cron.schedule('lcl-quiz-auto', '7 * * * *', 'select public.lcl_quiz_auto()');

drop function if exists public.admin_quiz_events();
create or replace function public.admin_quiz_events() returns table (id bigint, title text, starts_at timestamptz, ends_at timestamptz, audience text, questions int, players int,
  sessions jsonb, prizes jsonb, paid_at timestamptz, paused boolean, cancelled boolean, pay_hold boolean, auto boolean, reports int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select e.id, e.title, e.starts_at, e.ends_at, e.audience, (select count(*)::int from public.lcl_quiz_questions q where q.event_id = e.id),
    (select count(distinct a.user_id)::int from public.lcl_quiz_answers a where a.event_id = e.id), e.sessions, e.prizes, e.paid_at,
    e.paused_at is not null, e.cancelled, e.pay_hold, e.auto,
    (select count(*)::int from public.lcl_quiz_reports r where r.event_id = e.id and r.status = 'open')
  from public.lcl_quiz_events e order by e.starts_at desc limit 30;
end $$;

-- admin pickers also carry the Malayalam text
create or replace function public.admin_quiz_bank_pick(p_n int, p_cat text default 'cricket') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('q', b.q, 'q_ml', b.q_ml, 'options', b.options, 'answer', b.answer, 'level', b.level, 'category', b.category)), '[]'::jsonb)
    from (select * from public.lcl_quiz_bank where category = coalesce(p_cat, 'cricket') order by used, random() limit greatest(1, least(p_n, 60))) b);
end $$;

revoke all on function public.quiz_schedule(bigint), public.quiz_report(bigint, int, text), public.admin_quiz_pause(bigint), public.admin_quiz_resume(bigint),
  public.admin_quiz_cancel(bigint), public.admin_quiz_pay(bigint, text), public.admin_quiz_fairplay(bigint), public.admin_quiz_dq(bigint, uuid, boolean, text),
  public.admin_quiz_reports(), public.admin_quiz_fix(bigint, int, text, text), public.admin_quiz_questions(bigint), public.admin_quiz_swap(bigint, int),
  public.admin_quiz_repeat_get(), public.admin_quiz_repeat_set(jsonb), public.admin_quiz_events() from public, anon;
grant execute on function public.quiz_schedule(bigint), public.quiz_report(bigint, int, text), public.admin_quiz_pause(bigint), public.admin_quiz_resume(bigint),
  public.admin_quiz_cancel(bigint), public.admin_quiz_pay(bigint, text), public.admin_quiz_fairplay(bigint), public.admin_quiz_dq(bigint, uuid, boolean, text),
  public.admin_quiz_reports(), public.admin_quiz_fix(bigint, int, text, text), public.admin_quiz_questions(bigint), public.admin_quiz_swap(bigint, int),
  public.admin_quiz_repeat_get(), public.admin_quiz_repeat_set(jsonb), public.admin_quiz_events() to authenticated;
grant execute on function public.quiz_results_public() to anon, authenticated;
revoke all on function public.lcl_quiz_payout() from public, anon, authenticated;

-- tonight's admin test (id 2) is a demo with no prizes; quizzes that already finished stay as they were
update public.lcl_quiz_events set prizes = '[]'::jsonb where id = 2 and title like 'Admin test%';
update public.lcl_quiz_events set paid_at = now() where paid_at is null and ends_at < now();

select 'Quiz Night extras installed ✓ — now run the question bank file again (it adds the Malayalam questions)' as result;
