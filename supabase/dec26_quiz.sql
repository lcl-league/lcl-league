-- LCL Quiz Night — 26 Dec 2026: three quizzes at 9:30, 10:00 and 10:30 PM India time, for every member with a linked profile.
-- They stay hidden until 1:45 PM India time, then appear on the Quiz page. No notification is sent.
-- Safe to run again: it never makes a second copy.

-- 1) the Quiz page: with several quizzes in one evening, the next quiz takes over 10 minutes before it starts
--    (until then the last one's results stay on the page), and the other quizzes of the day are listed too
create or replace function public.quiz_next() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events;
begin
  -- a quiz that is open (lobby 10 minutes before) or running
  select * into e from public.lcl_quiz_events x where x.ends_at > now() and x.starts_at - interval '10 minutes' <= now() and public.quiz_can_see(x) order by x.starts_at limit 1;
  -- else the one that just finished (results for 30 minutes)
  if e.id is null then
    select * into e from public.lcl_quiz_events x where x.ends_at <= now() and x.ends_at > now() - interval '30 minutes' and public.quiz_can_see(x) order by x.ends_at desc limit 1;
  end if;
  -- else the next one
  if e.id is null then
    select * into e from public.lcl_quiz_events x where x.ends_at > now() and public.quiz_can_see(x) order by x.starts_at limit 1;
  end if;
  if e.id is null then return jsonb_build_object('server_now', now()); end if;
  return jsonb_build_object('server_now', now(), 'eligible', public.quiz_eligible(),
    'event', jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'audience', e.audience, 'sessions', e.sessions, 'prizes', e.prizes,
      'rev', e.rev, 'paused', e.paused_at is not null, 'cancelled', e.cancelled),
    'schedule', (select coalesce(jsonb_agg(jsonb_build_object('idx', idx, 'session', session, 'kind', kind, 't_read', t_read, 't_open', t_open, 't_close', t_close) order by idx), '[]'::jsonb)
                 from public.lcl_quiz_questions where event_id = e.id),
    'more', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'starts_at', x.starts_at, 'ends_at', x.ends_at) order by x.starts_at), '[]'::jsonb)
             from public.lcl_quiz_events x where x.id <> e.id and x.starts_at > now() and x.starts_at < now() + interval '20 hours' and not x.cancelled and public.quiz_can_see(x)));
end $$;

-- 2) the three quizzes (hidden for now: admins can already see them)
do $$
declare st timestamptz; nm text; v bigint; n int; qs jsonb; ss jsonb; k text; rn text; cnt int; sess int; lst jsonb;
begin
  for n, st in select * from (values (1, '2026-12-26 21:30'::timestamp at time zone 'Asia/Kolkata'),
                                     (2, '2026-12-26 22:00'::timestamp at time zone 'Asia/Kolkata'),
                                     (3, '2026-12-26 22:30'::timestamp at time zone 'Asia/Kolkata')) z(n, st) loop
    nm := 'LCL Quiz Night — Quiz ' || n;
    if exists (select 1 from public.lcl_quiz_events where title = nm and starts_at = st) then raise notice '% already exists', nm; continue; end if;
    if st < now() + interval '2 minutes' then raise notice '% start time has passed — not made', nm; continue; end if;
    qs := '[]'::jsonb; ss := '[]'::jsonb; sess := 0;
    for k, rn, cnt in select * from (values ('cricket', 'Real cricket', 8), ('football', 'Football', 6), ('kerala', 'Kerala GK', 6), ('india', 'India GK', 6)) z(k, rn, cnt) loop
      lst := public.lcl_quiz_bank_take(k, cnt); if jsonb_array_length(lst) = 0 then continue; end if;
      sess := sess + 1; ss := ss || jsonb_build_object('no', sess, 'name', rn);
      qs := qs || (select jsonb_agg(x || jsonb_build_object('session', sess)) from jsonb_array_elements(lst) x);
    end loop;
    v := public.lcl_quiz_build(jsonb_build_object('title', nm, 'starts_at', st, 'audience', 'admins', 'sessions', ss,
      'prizes', '[6, 4, 2, 0.1234]'::jsonb, 'questions', qs, 'break_secs', 30),
      (select id from public.profiles where role::text = 'admin' order by created_at limit 1), false);
    raise notice 'made % (quiz %) with % questions in % rounds', nm, v, jsonb_array_length(qs), sess;
  end loop;
end $$;

-- 3) show them to everyone at 1:45 PM India time (08:15 UTC) — or straight away if that time has already passed
create or replace function public.lcl_quiz_publish_dec26() returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update public.lcl_quiz_events set audience = 'all' where title like 'LCL Quiz Night — Quiz _' and starts_at::date between '2026-12-26' and '2026-12-27' and audience = 'admins';
  get diagnostics n = row_count;
  if exists (select 1 from cron.job where jobname = 'lcl-quiz-publish-dec26') then perform cron.unschedule('lcl-quiz-publish-dec26'); end if;
  return n || ' quiz(zes) published';
end $$;
revoke all on function public.lcl_quiz_publish_dec26() from public, anon, authenticated;

select cron.unschedule('lcl-quiz-publish-dec26') where exists (select 1 from cron.job where jobname = 'lcl-quiz-publish-dec26');
select case when now() >= '2026-12-26 13:45'::timestamp at time zone 'Asia/Kolkata'
  then public.lcl_quiz_publish_dec26()
  else (select 'will publish at 1:45 PM IST (job ' || cron.schedule('lcl-quiz-publish-dec26', '15 8 26 12 *', 'select public.lcl_quiz_publish_dec26()') || ')') end as publish;

select title, to_char(starts_at at time zone 'Asia/Kolkata', 'HH12:MI AM') as starts_india, to_char(ends_at at time zone 'Asia/Kolkata', 'HH12:MI AM') as ends_india,
  audience, (select count(*) from public.lcl_quiz_questions q where q.event_id = e.id) as questions, jsonb_array_length(sessions) as rounds
from public.lcl_quiz_events e where title like 'LCL Quiz Night — Quiz _' order by starts_at;
