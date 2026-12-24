-- Quiz report for admins: after every quiz, a short summary of how it went (who joined, scores, hardest and
-- slowest questions, reports, late joins, people who left early, phone switches). Admins also get one alert
-- a few minutes after each quiz ends. Run after quiz.sql and quiz_extras.sql. Safe to run again.

alter table public.lcl_quiz_events add column if not exists report_sent_at timestamptz;

create or replace function public.lcl_quiz_summary(p_event bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  with e as (select * from public.lcl_quiz_events where id = p_event),
  qn as (select q.idx, q.session, q.kind, q.q, q.answer, q.options, q.t_open, q.t_close from public.lcl_quiz_questions q where q.event_id = p_event),
  ans as (select a.* from public.lcl_quiz_answers a where a.event_id = p_event),
  per as (select qn.idx, qn.session, qn.kind, qn.q,
      count(a.user_id) filter (where a.choice is not null) as answered,
      count(a.user_id) filter (where a.correct) as correct,
      round(avg(a.ms) filter (where a.choice is not null))::int as avg_ms,
      (select count(*) from public.lcl_quiz_reports r where r.event_id = p_event and r.idx = qn.idx) as reports
    from qn left join ans a on a.idx = qn.idx group by qn.idx, qn.session, qn.kind, qn.q),
  pl as (select p.user_id, p.joined_at, p.last_seen, coalesce(p.switches, 0) as switches,
      coalesce(pr.full_name, 'Member') as name,
      (select count(*) from ans a where a.user_id = p.user_id and a.choice is not null) as answered,
      (select count(*) from ans a where a.user_id = p.user_id and a.correct) as correct,
      (select coalesce(sum(a.points), 0) from ans a where a.user_id = p.user_id) as points,
      (select count(*) from ans a where a.user_id = p.user_id and a.away) as away
    from public.lcl_quiz_players p left join public.profiles pr on pr.id = p.user_id where p.event_id = p_event)
  select jsonb_build_object(
    'id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at, 'audience', e.audience, 'cancelled', e.cancelled, 'prizes', e.prizes,
    'questions', (select count(*) from qn),
    'joined', (select count(*) from pl),
    'played', (select count(*) from pl where answered > 0),
    'late', (select count(*) from pl where joined_at > e.starts_at + interval '1 minute'),
    'left_early', (select count(*) from pl where answered > 0 and last_seen < e.ends_at - interval '1 minute'),
    'switched', (select count(*) from pl where switches > 0),
    'unanswered', (select count(*) from per where answered = 0),
    'reports', (select coalesce(sum(reports), 0) from per),
    'avg_correct', (select round(100.0 * sum(correct) / nullif(sum(answered), 0)) from per),
    'board', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'points', points, 'correct', correct, 'answered', answered, 'away', away,
        'late', joined_at > e.starts_at + interval '1 minute', 'switches', switches) order by points desc, correct desc) from pl), '[]'::jsonb),
    'hardest', coalesce((select jsonb_agg(x) from (select jsonb_build_object('idx', idx + 1, 'q', q, 'kind', kind, 'answered', answered, 'correct', correct, 'pct', round(100.0 * correct / nullif(answered, 0))) x
        from per where answered > 0 order by correct::numeric / answered, idx limit 3) s), '[]'::jsonb),
    'slowest', coalesce((select jsonb_agg(x) from (select jsonb_build_object('idx', idx + 1, 'q', q, 'kind', kind, 'avg_ms', avg_ms) x
        from per where avg_ms is not null order by avg_ms desc limit 3) s), '[]'::jsonb),
    'reported', coalesce((select jsonb_agg(jsonb_build_object('idx', idx + 1, 'q', q, 'reports', reports)) from per where reports > 0), '[]'::jsonb),
    'rounds', coalesce((select jsonb_agg(jsonb_build_object('session', session, 'kind', kind, 'questions', n, 'pct', pct) order by session) from
        (select session, min(kind) as kind, count(*) as n, round(100.0 * sum(correct) / nullif(sum(answered), 0)) as pct from per group by session) r), '[]'::jsonb))
  from e $$;
revoke all on function public.lcl_quiz_summary(bigint) from public, anon, authenticated;

create or replace function public.admin_quiz_summary(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return public.lcl_quiz_summary(p_event);
end $$;
revoke all on function public.admin_quiz_summary(bigint) from public, anon;
grant execute on function public.admin_quiz_summary(bigint) to authenticated;

-- one alert to every admin a few minutes after each quiz ends
create or replace function public.lcl_quiz_report_alerts() returns text
language plpgsql security definer set search_path = public as $$
declare e public.lcl_quiz_events; s jsonb; a uuid; body text; n int := 0;
begin
  for e in select * from public.lcl_quiz_events where report_sent_at is null and not cancelled
      and ends_at < now() - interval '3 minutes' and ends_at > now() - interval '2 days' loop
    s := public.lcl_quiz_summary(e.id);
    body := (s ->> 'played') || ' played (' || (s ->> 'joined') || ' joined)'
      || coalesce(', ' || (s ->> 'avg_correct') || '% correct', '')
      || case when jsonb_array_length(s -> 'board') > 0 then '. Top: ' || (s -> 'board' -> 0 ->> 'name') || ' ' || (s -> 'board' -> 0 ->> 'points') || ' pts' else '' end
      || case when (s ->> 'reports')::int > 0 then '. ' || (s ->> 'reports') || ' question report(s)' else '' end
      || case when (s ->> 'late')::int > 0 then '. ' || (s ->> 'late') || ' joined late' else '' end
      || '. Tap for the full report.';
    for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
      perform public.lcl_notify(a, 'website', '🧠 Quiz report: ' || e.title, body, '#/admin?go=a-quiz', 'quizreport:' || e.id, 'normal', false, 'auto');
    end loop;
    update public.lcl_quiz_events set report_sent_at = now() where id = e.id; n := n + 1;
  end loop;
  return n || ' report(s)';
end $$;
revoke all on function public.lcl_quiz_report_alerts() from public, anon, authenticated;
-- quizzes that ended long ago don't send an alert now
update public.lcl_quiz_events set report_sent_at = now() where report_sent_at is null and ends_at < now() - interval '2 days';
select cron.unschedule('lcl-quiz-report') where exists (select 1 from cron.job where jobname = 'lcl-quiz-report');
select cron.schedule('lcl-quiz-report', '*/5 * * * *', 'select public.lcl_quiz_report_alerts()');
