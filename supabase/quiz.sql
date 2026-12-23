-- LCL Quiz Night: a live quiz everyone plays at the same time (session 1: LCL, session 2: real cricket).
-- Questions and answers are never readable directly: each question is released only at its time,
-- and its answer only after the answering window closes. Points are worked out on the server. Safe to run again.

create table if not exists public.lcl_quiz_events (
  id bigint generated always as identity primary key,
  title text not null default 'LCL Quiz Night',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  audience text not null default 'all' check (audience in ('all', 'admins')),
  sessions jsonb not null default '[]'::jsonb,         -- [{"no":1,"name":"LCL"},{"no":2,"name":"Real cricket"}]
  created_by uuid, created_at timestamptz not null default now()
);
create table if not exists public.lcl_quiz_questions (
  event_id bigint not null references public.lcl_quiz_events (id) on delete cascade,
  idx int not null, session int not null, kind text not null default 'lcl',
  q text not null, image text, options jsonb not null, answer text not null,
  t_read timestamptz not null, t_open timestamptz not null, t_close timestamptz not null,
  primary key (event_id, idx)
);
create table if not exists public.lcl_quiz_answers (
  event_id bigint not null references public.lcl_quiz_events (id) on delete cascade,
  idx int not null, user_id uuid not null references auth.users (id) on delete cascade,
  choice text, at timestamptz not null default now(), ms int, correct boolean not null default false,
  points int not null default 0, away boolean not null default false,
  primary key (event_id, idx, user_id)
);
-- who has joined the quiz screen, and when we last heard from them (for the live "online" count)
create table if not exists public.lcl_quiz_players (
  event_id bigint not null references public.lcl_quiz_events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(), last_seen timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.lcl_quiz_players enable row level security;
alter table public.lcl_quiz_players add column if not exists device text;                       -- one phone per player
alter table public.lcl_quiz_events add column if not exists prizes jsonb not null default '[6, 4, 2, 0.1234]'::jsonb;   -- Gold for 1st, 2nd, 3rd
alter table public.lcl_quiz_events add column if not exists paid_at timestamptz;
create table if not exists public.lcl_quiz_bank (
  id bigint generated always as identity primary key,
  q text not null unique, options jsonb not null, answer text not null, level int not null default 2, used int not null default 0
);
alter table public.lcl_quiz_bank add column if not exists category text not null default 'cricket';   -- cricket, football, kerala, india
alter table public.lcl_quiz_events enable row level security;
alter table public.lcl_quiz_questions enable row level security;
alter table public.lcl_quiz_answers enable row level security;
alter table public.lcl_quiz_bank enable row level security;

-- who may play: members with an approved player link (and admins)
create or replace function public.quiz_eligible() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.is_admin() or exists (select 1 from public.lcl_player_links where user_id = auth.uid() and status = 'approved')) $$;

create or replace function public.quiz_can_see(e public.lcl_quiz_events) returns boolean
language sql stable security definer set search_path = public as $$ select e.audience = 'all' or public.is_admin() $$;

-- the current or next quiz (until 30 minutes after it ends), with its timetable but no questions
create or replace function public.quiz_next() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events;
begin
  select * into e from public.lcl_quiz_events x where x.ends_at > now() - interval '30 minutes' and public.quiz_can_see(x) order by x.starts_at limit 1;
  if e.id is null then return jsonb_build_object('server_now', now()); end if;
  return jsonb_build_object('server_now', now(), 'eligible', public.quiz_eligible(),
    'event', jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'audience', e.audience, 'sessions', e.sessions, 'prizes', e.prizes),
    'schedule', (select coalesce(jsonb_agg(jsonb_build_object('idx', idx, 'session', session, 'kind', kind, 't_read', t_read, 't_open', t_open, 't_close', t_close) order by idx), '[]'::jsonb)
                 from public.lcl_quiz_questions where event_id = e.id));
end $$;

-- one question, only from its reading time; options in a different order for each player; never the answer
create or replace function public.quiz_question(p_event bigint, p_idx int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare x public.lcl_quiz_questions; e public.lcl_quiz_events;
begin
  select * into e from public.lcl_quiz_events where id = p_event;
  if e.id is null or not public.quiz_can_see(e) then raise exception 'Quiz not found.'; end if;
  select * into x from public.lcl_quiz_questions where event_id = p_event and idx = p_idx;
  if x.event_id is null then raise exception 'Question not found.'; end if;
  if now() < x.t_read then raise exception 'not yet'; end if;
  return jsonb_build_object('idx', x.idx, 'q', x.q, 'image', x.image,
    'options', (select jsonb_agg(o order by md5(coalesce(auth.uid()::text, '') || x.idx || (o ->> 'id'))) from jsonb_array_elements(x.options) o));
end $$;

-- lock in an answer: only while the question is open; points from the server clock
drop function if exists public.quiz_answer(bigint, int, text);
create or replace function public.quiz_answer(p_event bigint, p_idx int, p_choice text, p_device text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x public.lcl_quiz_questions; ok boolean; left_ms int; pts int := 0;
begin
  if not public.quiz_eligible() then raise exception 'Link your player profile to play.'; end if;
  if p_device is not null and exists (select 1 from public.lcl_quiz_players where event_id = p_event and user_id = auth.uid() and device is not null and device <> p_device) then
    raise exception 'ANOTHER_PHONE'; end if;
  select * into x from public.lcl_quiz_questions where event_id = p_event and idx = p_idx;
  if x.event_id is null then raise exception 'Question not found.'; end if;
  if now() < x.t_open then raise exception 'Answering opens in a moment.'; end if;
  if now() > x.t_close + interval '1.5 seconds' then raise exception 'Time is up for this question.'; end if;
  ok := p_choice = x.answer;
  left_ms := greatest(0, (extract(epoch from (x.t_close - now())) * 1000)::int);
  if ok then pts := 100 + round(100.0 * left_ms / greatest(1, extract(epoch from (x.t_close - x.t_open)) * 1000))::int; end if;
  -- players may change their answer until time is up: the last answer counts (and its speed); not after leaving the screen
  insert into public.lcl_quiz_answers (event_id, idx, user_id, choice, at, ms, correct, points)
  values (p_event, p_idx, auth.uid(), p_choice, now(), (extract(epoch from (now() - x.t_open)) * 1000)::int, ok, pts)
  on conflict (event_id, idx, user_id) do update set choice = excluded.choice, at = excluded.at, ms = excluded.ms, correct = excluded.correct, points = excluded.points
    where not public.lcl_quiz_answers.away;
  return jsonb_build_object('ok', true);
end $$;

-- the player left the quiz screen (another app / tab) while a question was showing: that question scores 0
create or replace function public.quiz_away(p_event bigint, p_idx int) returns void
language plpgsql security definer set search_path = public as $$
declare x public.lcl_quiz_questions;
begin
  if auth.uid() is null then return; end if;
  select * into x from public.lcl_quiz_questions where event_id = p_event and idx = p_idx;
  if x.event_id is null or now() > x.t_close + interval '1.5 seconds' or now() < x.t_read then return; end if;
  insert into public.lcl_quiz_answers (event_id, idx, user_id, choice, correct, points, away) values (p_event, p_idx, auth.uid(), null, false, 0, true)
  on conflict (event_id, idx, user_id) do update set away = true, points = 0, correct = false;
end $$;

-- after a question closes: the right answer, my result and the top 5 so far
create or replace function public.quiz_reveal(p_event bigint, p_idx int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare x public.lcl_quiz_questions; a public.lcl_quiz_answers;
begin
  select * into x from public.lcl_quiz_questions where event_id = p_event and idx = p_idx;
  if x.event_id is null then raise exception 'Question not found.'; end if;
  if now() < x.t_close then raise exception 'not yet'; end if;
  select * into a from public.lcl_quiz_answers where event_id = p_event and idx = p_idx and user_id = auth.uid();
  return jsonb_build_object('answer', x.answer, 'choice', a.choice, 'correct', coalesce(a.correct, false), 'points', coalesce(a.points, 0), 'away', coalesce(a.away, false),
    'right', (select count(*) from public.lcl_quiz_answers where event_id = p_event and idx = p_idx and correct),
    'answered', (select count(*) from public.lcl_quiz_answers where event_id = p_event and idx = p_idx),
    'top', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (select coalesce(p.full_name, 'Member') as name, sum(s.points)::int as points, (s.user_id = auth.uid()) as me,
          coalesce(sum(s.points) filter (where s.idx = p_idx), 0)::int as gain
        from public.lcl_quiz_answers s join public.lcl_quiz_questions q on q.event_id = s.event_id and q.idx = s.idx and q.t_close <= now()
        left join public.profiles p on p.id = s.user_id where s.event_id = p_event group by s.user_id, p.full_name order by 2 desc, min(s.at) limit 200) t),
    'me', (select coalesce(sum(s.points), 0) from public.lcl_quiz_answers s join public.lcl_quiz_questions q on q.event_id = s.event_id and q.idx = s.idx and q.t_close <= now()
        where s.event_id = p_event and s.user_id = auth.uid()));
end $$;

-- leaderboard (questions already closed only)
create or replace function public.quiz_board(p_event bigint) returns table (name text, player text, points int, correct int, avg_ms int, away int, me boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(p.full_name, 'Member'), l.player_name, sum(s.points)::int, count(*) filter (where s.correct)::int,
    coalesce(avg(s.ms) filter (where s.correct), 0)::int, count(*) filter (where s.away)::int, s.user_id = auth.uid()
  from public.lcl_quiz_answers s join public.lcl_quiz_questions q on q.event_id = s.event_id and q.idx = s.idx and q.t_close <= now()
  left join public.profiles p on p.id = s.user_id left join public.lcl_player_links l on l.user_id = s.user_id
  where s.event_id = p_event
  group by s.user_id, p.full_name, l.player_name order by 3 desc, 5 asc $$;

-- live: join the quiz screen, keep saying "I'm here", and see how many are online / answering right now
drop function if exists public.quiz_join(bigint);
-- p_take: this phone takes over (the newest phone to join plays; the other one is told to stop)
create or replace function public.quiz_join(p_event bigint, p_device text default null, p_take boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d text;
begin
  if not public.quiz_eligible() then return jsonb_build_object('ok', false); end if;
  insert into public.lcl_quiz_players (event_id, user_id, device) values (p_event, auth.uid(), p_device)
  on conflict (event_id, user_id) do update set last_seen = now(), device = case when p_take or public.lcl_quiz_players.device is null then excluded.device else public.lcl_quiz_players.device end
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
              where x.event_id = p_event and x.last_seen > now() - interval '25 seconds' order by x.joined_at limit 60) z)) $$;

-- after the quiz: every question with the right answer and what I picked
create or replace function public.quiz_review(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events;
begin
  select * into e from public.lcl_quiz_events where id = p_event;
  if e.id is null or not public.quiz_can_see(e) then raise exception 'Quiz not found.'; end if;
  if now() < e.ends_at then raise exception 'The answers are shown after the quiz ends.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('idx', q.idx, 'session', q.session, 'kind', q.kind, 'q', q.q, 'image', q.image, 'options', q.options, 'answer', q.answer,
      'mine', a.choice, 'away', coalesce(a.away, false), 'points', coalesce(a.points, 0),
      'right', (select count(*) from public.lcl_quiz_answers z where z.event_id = q.event_id and z.idx = q.idx and z.correct),
      'answered', (select count(*) from public.lcl_quiz_answers z where z.event_id = q.event_id and z.idx = q.idx and z.choice is not null)) order by q.idx), '[]'::jsonb)
    from public.lcl_quiz_questions q left join public.lcl_quiz_answers a on a.event_id = q.event_id and a.idx = q.idx and a.user_id = auth.uid()
    where q.event_id = p_event);
end $$;

-- final ranking of one quiz: points, then the faster average answer time (tie-breaker)
create or replace function public.quiz_rank(p_event bigint) returns table (user_id uuid, points int, avg_ms int, rnk int)
language sql stable security definer set search_path = public as $$
  select s.user_id, sum(s.points)::int, coalesce(avg(s.ms) filter (where s.correct), 99999)::int,
    (row_number() over (order by sum(s.points) desc, coalesce(avg(s.ms) filter (where s.correct), 99999)))::int
  from public.lcl_quiz_answers s where s.event_id = p_event group by s.user_id $$;

-- the season table: every finished quiz night (not admin tests) added together
create or replace function public.quiz_season() returns table (name text, player text, points int, quizzes int, wins int, podiums int, me boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(p.full_name, 'Member'), l.player_name, sum(r.points)::int, count(*)::int, count(*) filter (where r.rnk = 1)::int, count(*) filter (where r.rnk <= 3)::int, r.user_id = auth.uid()
  from public.lcl_quiz_events e cross join lateral public.quiz_rank(e.id) r
  left join public.profiles p on p.id = r.user_id left join public.lcl_player_links l on l.user_id = r.user_id and l.status = 'approved'
  where e.audience = 'all' and e.ends_at < now() group by r.user_id, p.full_name, l.player_name order by 3 desc limit 100 $$;

-- top 3 of every finished quiz night, for the badge on player pages (public)
create or replace function public.quiz_honours() returns table (player_key text, title text, at timestamptz, rnk int)
language sql stable security definer set search_path = public as $$
  select l.player_key, e.title, e.starts_at, r.rnk from public.lcl_quiz_events e cross join lateral public.quiz_rank(e.id) r
  join public.lcl_player_links l on l.user_id = r.user_id and l.status = 'approved'
  where e.audience = 'all' and e.ends_at < now() and r.rnk <= 3 and r.points > 0 order by e.starts_at desc $$;

-- prizes: Gold for the top 3, paid automatically a minute after each quiz night ends (cron)
create or replace function public.lcl_quiz_payout() returns text
language plpgsql security definer set search_path = public as $$
-- prizes = [1st, 2nd, 3rd, everyone else who played]; top-3 prizes need points > 0; admin test quizzes pay too when prizes are set
declare e public.lcl_quiz_events; r record; amt numeric; n int := 0;
begin
  for e in select * from public.lcl_quiz_events where paid_at is null and ends_at < now() - interval '1 minute' and jsonb_array_length(coalesce(prizes, '[]'::jsonb)) > 0 loop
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
revoke all on function public.lcl_quiz_payout() from public, anon, authenticated;
select cron.unschedule('lcl-quiz-payout') where exists (select 1 from cron.job where jobname = 'lcl-quiz-payout');
select cron.schedule('lcl-quiz-payout', '*/5 * * * *', 'select public.lcl_quiz_payout()');

revoke all on function public.quiz_review(bigint), public.quiz_rank(bigint), public.quiz_season() from public, anon;
grant execute on function public.quiz_review(bigint), public.quiz_season() to authenticated;
grant execute on function public.quiz_honours() to anon, authenticated;

-- ---------------------------------------------------------------- admins
create or replace function public.admin_quiz_create(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint; t timestamptz := (p ->> 'starts_at')::timestamptz; q jsonb; i int := 0; prev int := null; rd numeric;
  ans numeric := coalesce((p ->> 'answer_secs')::numeric, 8); rev numeric := coalesce((p ->> 'reveal_secs')::numeric, 4); brk numeric := coalesce((p ->> 'break_secs')::numeric, 45);
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if t < now() + interval '1 minute' then raise exception 'Start the quiz at least 1 minute from now.'; end if;
  if jsonb_array_length(coalesce(p -> 'questions', '[]'::jsonb)) < 2 then raise exception 'Add some questions first.'; end if;
  insert into public.lcl_quiz_events (title, starts_at, ends_at, audience, sessions, created_by, prizes)
  values (coalesce(nullif(trim(p ->> 'title'), ''), 'LCL Quiz Night'), t, t, coalesce(p ->> 'audience', 'all'), coalesce(p -> 'sessions', '[]'::jsonb), auth.uid(),
    coalesce(p -> 'prizes', '[6, 4, 2, 0.1234]'::jsonb)) returning id into v;
  for q in select * from jsonb_array_elements(p -> 'questions') loop
    if jsonb_array_length(q -> 'options') not between 3 and 5 then raise exception 'Question % needs 3 to 5 options.', i + 1; end if;
    if not exists (select 1 from jsonb_array_elements(q -> 'options') o where o ->> 'id' = q ->> 'answer') then raise exception 'Question % has no correct option.', i + 1; end if;
    if prev is not null and (q ->> 'session')::int <> prev then t := t + make_interval(secs => brk); end if;
    prev := (q ->> 'session')::int; rd := least(8, greatest(3, coalesce((q ->> 'read_secs')::numeric, 4)));
    insert into public.lcl_quiz_questions (event_id, idx, session, kind, q, image, options, answer, t_read, t_open, t_close)
    values (v, i, prev, coalesce(q ->> 'kind', 'lcl'), q ->> 'q', nullif(q ->> 'image', ''), q -> 'options', q ->> 'answer', t, t + make_interval(secs => rd), t + make_interval(secs => rd + ans));
    t := t + make_interval(secs => rd + ans + rev); i := i + 1;
  end loop;
  if t - (p ->> 'starts_at')::timestamptz > interval '15 minutes' then raise exception 'This quiz would take % minutes — keep it within 15 (use fewer questions).', ceil(extract(epoch from (t - (p ->> 'starts_at')::timestamptz)) / 60); end if;
  update public.lcl_quiz_events set ends_at = t where id = v;
  if q is not null then update public.lcl_quiz_bank b set used = used + 1 from jsonb_array_elements(p -> 'questions') z where z ->> 'kind' <> 'lcl' and b.q = z ->> 'q'; end if;
  return v;
end $$;

drop function if exists public.admin_quiz_events();
create or replace function public.admin_quiz_events() returns table (id bigint, title text, starts_at timestamptz, ends_at timestamptz, audience text, questions int, players int, sessions jsonb, prizes jsonb, paid_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select e.id, e.title, e.starts_at, e.ends_at, e.audience, (select count(*)::int from public.lcl_quiz_questions q where q.event_id = e.id),
    (select count(distinct a.user_id)::int from public.lcl_quiz_answers a where a.event_id = e.id), e.sessions, e.prizes, e.paid_at from public.lcl_quiz_events e order by e.starts_at desc limit 30;
end $$;

create or replace function public.admin_quiz_delete(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  delete from public.lcl_quiz_events where id = p_id;
end $$;

-- random questions from the private bank, by category (least used first)
create or replace function public.admin_quiz_bank_pick(p_n int, p_cat text default 'cricket') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('q', b.q, 'options', b.options, 'answer', b.answer, 'level', b.level, 'category', b.category)), '[]'::jsonb)
    from (select * from public.lcl_quiz_bank where category = coalesce(p_cat, 'cricket') order by used, random() limit greatest(1, least(p_n, 60))) b);
end $$;
drop function if exists public.admin_quiz_bank_pick(int);
create or replace function public.admin_quiz_bank_count() returns int
language plpgsql stable security definer set search_path = public as $$
begin if not public.is_admin() then raise exception 'Admins only.'; end if; return (select count(*)::int from public.lcl_quiz_bank); end $$;
create or replace function public.admin_quiz_bank_counts() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select coalesce(jsonb_object_agg(category, n), '{}'::jsonb) from (select category, count(*) n from public.lcl_quiz_bank group by category) x); end $$;

revoke all on function public.quiz_join(bigint, text, boolean), public.quiz_live(bigint, int) from public, anon;
grant execute on function public.quiz_join(bigint, text, boolean), public.quiz_live(bigint, int) to authenticated;
revoke all on function public.quiz_eligible(), public.quiz_can_see(public.lcl_quiz_events), public.quiz_next(), public.quiz_question(bigint, int), public.quiz_answer(bigint, int, text, text),
  public.quiz_away(bigint, int), public.quiz_reveal(bigint, int), public.quiz_board(bigint), public.admin_quiz_create(jsonb), public.admin_quiz_events(),
  public.admin_quiz_delete(bigint), public.admin_quiz_bank_pick(int, text), public.admin_quiz_bank_count(), public.admin_quiz_bank_counts() from public, anon;
grant execute on function public.quiz_eligible(), public.quiz_next(), public.quiz_question(bigint, int), public.quiz_answer(bigint, int, text, text),
  public.quiz_away(bigint, int), public.quiz_reveal(bigint, int), public.quiz_board(bigint), public.admin_quiz_create(jsonb), public.admin_quiz_events(),
  public.admin_quiz_delete(bigint), public.admin_quiz_bank_pick(int, text), public.admin_quiz_bank_count(), public.admin_quiz_bank_counts() to authenticated;

select 'Quiz Night installed ✓ — now run the question bank file' as result;
