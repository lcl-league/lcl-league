-- LCL Quiz upgrade (26 Dec): answer shown for 10 s, auto-cancel of questions nobody could answer, admin live monitor,
-- 10-minute reminder for every quiz, practice questions, leaderboards for tonight / this month, shorter job pause.
-- Safe to run again.

-- 1) questions get a "cancelled" mark (shown in the answers list)
alter table public.lcl_quiz_questions add column if not exists voided boolean not null default false;
alter table public.lcl_quiz_questions add column if not exists void_note text;

-- 2) new quizzes: correct answer stays on screen for 10 seconds (was 4); a quiz may last up to 20 minutes
create or replace function public.lcl_quiz_build(p jsonb, p_by uuid, p_auto boolean default false) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint; t timestamptz := (p ->> 'starts_at')::timestamptz; q jsonb; i int := 0; prev int := null; rd numeric;
  ans numeric := coalesce((p ->> 'answer_secs')::numeric, 8); rev numeric := coalesce((p ->> 'reveal_secs')::numeric, 10); brk numeric := coalesce((p ->> 'break_secs')::numeric, 45);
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
  if t - (p ->> 'starts_at')::timestamptz > interval '20 minutes' then raise exception 'This quiz would take % minutes — keep it within 20 (use fewer questions).', ceil(extract(epoch from (t - (p ->> 'starts_at')::timestamptz)) / 60); end if;
  update public.lcl_quiz_events set ends_at = t where id = v;
  update public.lcl_quiz_bank b set used = used + 1 from jsonb_array_elements(p -> 'questions') z where z ->> 'kind' <> 'lcl' and b.q = z ->> 'q';
  return v;
end $$;
revoke all on function public.lcl_quiz_build(jsonb, uuid, boolean) from public, anon, authenticated;

-- 3) after a quiz: a question that nobody could answer (3+ players joined, 0 answers) is cancelled automatically.
--    Nobody had points for it, so no score changes — it is just marked "cancelled" in the answers list.
create or replace function public.lcl_quiz_autovoid() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.lcl_quiz_questions q set voided = true, void_note = 'Cancelled automatically: nobody could answer it (technical problem).'
   where not q.voided and q.t_close < now() - interval '1 minute'
     and (select count(*) from public.lcl_quiz_players p where p.event_id = q.event_id) >= 3
     and not exists (select 1 from public.lcl_quiz_answers a where a.event_id = q.event_id and a.idx = q.idx and a.choice is not null);
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.lcl_quiz_autovoid() from public, anon, authenticated;

-- admins cancelling a question by hand marks it too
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
    update public.lcl_quiz_questions set answer = p_answer, voided = false, void_note = null where event_id = p_event and idx = p_idx;
    update public.lcl_quiz_answers a set correct = (a.choice = p_answer),
      points = case when a.choice = p_answer and not a.away then 100 + round(100.0 * greatest(0, extract(epoch from (x.t_close - x.t_open)) * 1000 - coalesce(a.ms, 0)) / greatest(1, extract(epoch from (x.t_close - x.t_open)) * 1000))::int else 0 end
      where a.event_id = p_event and a.idx = p_idx;
    update public.lcl_quiz_bank b set answer = (select o ->> 'id' from jsonb_array_elements(b.options) o where o ->> 't' = new_t limit 1)
      where b.q = x.q and exists (select 1 from jsonb_array_elements(b.options) o where o ->> 't' = new_t);
  elsif p_action = 'void' then
    update public.lcl_quiz_answers set correct = false, points = 0 where event_id = p_event and idx = p_idx;
    update public.lcl_quiz_questions set voided = true, void_note = 'Cancelled by the admins.' where event_id = p_event and idx = p_idx;
  elsif p_action = 'drop' then
    delete from public.lcl_quiz_bank where q = x.q;
  elsif p_action <> 'dismiss' then raise exception 'Unknown action.';
  end if;
  update public.lcl_quiz_reports set status = 'done' where event_id = p_event and idx = p_idx;
end $$;

-- answers list after the quiz now says which questions were cancelled
create or replace function public.quiz_review(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events;
begin
  select * into e from public.lcl_quiz_events where id = p_event;
  if e.id is null or not public.quiz_can_see(e) then raise exception 'Quiz not found.'; end if;
  if now() < e.ends_at then raise exception 'The answers are shown after the quiz ends.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('idx', q.idx, 'session', q.session, 'kind', q.kind, 'q', q.q, 'q_ml', q.q_ml, 'image', q.image, 'options', q.options, 'answer', q.answer,
      'mine', a.choice, 'away', coalesce(a.away, false), 'points', coalesce(a.points, 0), 'voided', q.voided, 'void_note', q.void_note,
      'reported', exists (select 1 from public.lcl_quiz_reports r where r.event_id = q.event_id and r.idx = q.idx and r.user_id = auth.uid()),
      'right', (select count(*) from public.lcl_quiz_answers z where z.event_id = q.event_id and z.idx = q.idx and z.correct),
      'answered', (select count(*) from public.lcl_quiz_answers z where z.event_id = q.event_id and z.idx = q.idx and z.choice is not null)) order by q.idx), '[]'::jsonb)
    from public.lcl_quiz_questions q left join public.lcl_quiz_answers a on a.event_id = q.event_id and a.idx = q.idx and a.user_id = auth.uid()
    where q.event_id = p_event);
end $$;

-- 4) admin live monitor: every question with answers / right answers, and who is online now
create or replace function public.admin_quiz_monitor(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object('server_now', now(),
    'online', (select count(*) from public.lcl_quiz_players where event_id = p_event and last_seen > now() - interval '25 seconds'),
    'joined', (select count(*) from public.lcl_quiz_players where event_id = p_event),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('idx', q.idx, 'session', q.session, 't_read', q.t_read, 't_close', q.t_close, 'voided', q.voided, 'q', left(q.q, 70),
        'answered', (select count(*) from public.lcl_quiz_answers a where a.event_id = q.event_id and a.idx = q.idx and a.choice is not null),
        'right', (select count(*) from public.lcl_quiz_answers a where a.event_id = q.event_id and a.idx = q.idx and a.correct),
        'away', (select count(*) from public.lcl_quiz_answers a where a.event_id = q.event_id and a.idx = q.idx and a.away)) order by q.idx), '[]'::jsonb)
      from public.lcl_quiz_questions q where q.event_id = p_event));
end $$;
revoke all on function public.admin_quiz_monitor(bigint) from public, anon;
grant execute on function public.admin_quiz_monitor(bigint) to authenticated;

-- 5) a reminder 10 minutes before every public quiz (also quizzes made by hand), for members who allow website alerts
create or replace function public.lcl_quiz_remind_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.audience = 'all' and not new.cancelled and new.starts_at > now() + interval '11 minutes'
     and not exists (select 1 from public.scheduled_notifications s where s.url = 'index.html#/quiz' and s.status = 'scheduled'
                     and abs(extract(epoch from (s.send_at - (new.starts_at - interval '10 minutes')))) < 120) then
    insert into public.scheduled_notifications (title, body, category, audience, url, priority, popup, send_at, source)
    values ('🧠 ' || new.title || ' starts in 10 minutes!', 'Open the LCL website and tap Join on the Quiz page.' ||
      case when coalesce((new.prizes ->> 0)::numeric, 0) > 0 then ' Prizes: ' || (new.prizes ->> 0) || ' / ' || (new.prizes ->> 1) || ' / ' || (new.prizes ->> 2) || ' Gold.' else '' end,
      'website', 'all', 'index.html#/quiz', 'high', false, new.starts_at - interval '10 minutes', 'quiz:' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists lcl_quiz_remind on public.lcl_quiz_events;
create trigger lcl_quiz_remind after insert or update of audience, starts_at on public.lcl_quiz_events for each row execute function public.lcl_quiz_remind_trg();

-- 6) practice: random questions from finished quizzes and the bank, with their answers (nothing is saved)
create or replace function public.quiz_practice(p_n int default 12) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('q', z.q, 'q_ml', z.q_ml, 'image', z.image, 'options', z.options, 'answer', z.answer, 'kind', z.kind)), '[]'::jsonb)
  from (select q.q, q.q_ml, q.image, q.options, q.answer, q.kind from public.lcl_quiz_questions q join public.lcl_quiz_events e on e.id = q.event_id
        where e.ends_at < now() and e.audience = 'all' and not q.voided order by random() limit least(greatest(p_n, 3), 30)) z $$;
revoke all on function public.quiz_practice(int) from public, anon;
grant execute on function public.quiz_practice(int) to authenticated;

-- 7) leaderboards for any period (tonight, this month, the season); the month's leader is the Quiz Champion
create or replace function public.quiz_board_period(p_from timestamptz, p_to timestamptz) returns table (name text, player text, points int, quizzes int, wins int, podiums int, me boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(p.full_name, 'Member'), l.player_name, sum(r.points)::int, count(*)::int, count(*) filter (where r.rnk = 1)::int, count(*) filter (where r.rnk <= 3)::int, r.user_id = auth.uid()
  from public.lcl_quiz_events e cross join lateral public.quiz_rank(e.id) r
  left join public.profiles p on p.id = r.user_id left join public.lcl_player_links l on l.user_id = r.user_id and l.status = 'approved'
  where e.audience = 'all' and not e.cancelled and e.ends_at < now() and e.starts_at >= p_from and e.starts_at < p_to
  group by r.user_id, p.full_name, l.player_name order by 3 desc limit 100 $$;
grant execute on function public.quiz_board_period(timestamptz, timestamptz) to authenticated, anon;

-- 8) background jobs: paused from 2 minutes before a quiz until 10 minutes after it (the 10-minute reminder still goes out)
create or replace function public.lcl_quiz_quiet() returns text
language plpgsql set search_path = public as $$
declare busy boolean; n int := 0; j bigint;
begin
  perform public.lcl_quiz_autovoid();
  select exists (select 1 from public.lcl_quiz_events where not cancelled and starts_at - interval '2 minutes' <= now() and ends_at + interval '10 minutes' >= now()) into busy;
  for j in select jobid from cron.job
     where jobname in ('lcl-auction-tick','lcl-match-calls','lcl-match-checkin','lcl-match-portal','lcl-arena','lcl-launch','lcl-notify',
                     'lcl-notify-daily','lcl-notify-players','lcl-shop-auctions','lcl-quiz-payout','lcl-quiz-report','lcl-arena-digest',
                     'lcl-arena-matchday','lcl-arena-daily','lcl-auto-settle','lcl-admin-watch','lcl-notify-admin-posters','lcl-milestones',
                     'lcl-umpire','lcl-rank-top','lcl-sync-fixtures','lcl-night-watch','lcl-chase','lcl-dec24')
       and active = busy loop
    perform cron.alter_job(j, active := not busy); n := n + 1;
  end loop;
  return case when busy then 'quiz on: ' || n || ' jobs paused' else 'no quiz: ' || n || ' jobs back on' end;
end $$;

select public.lcl_quiz_autovoid() as questions_cancelled, public.lcl_quiz_quiet() as jobs;
