-- 63 — Quiz page: never show a cancelled quiz that nobody entered (31 Dec 2026). Safe to run again.
-- Why: file 62 remade tonight's quizzes without the LCL round. The old (cancelled, empty) copy at the same time
-- was still shown first, so the page said "Entry for this quiz is closed" and nobody could enter the new one.
create or replace function public.quiz_next() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events;
begin
  -- a quiz that is open (lobby 10 minutes before) or running
  select * into e from public.lcl_quiz_events x where x.ends_at > now() and x.starts_at - interval '10 minutes' <= now() and public.quiz_can_see(x) and not (x.cancelled and not exists (select 1 from public.lcl_quiz_players pp where pp.event_id = x.id)) order by x.starts_at limit 1;
  -- else the one that just finished (results for 30 minutes)
  if e.id is null then
    select * into e from public.lcl_quiz_events x where x.ends_at <= now() and x.ends_at > now() - interval '30 minutes' and public.quiz_can_see(x) and not (x.cancelled and not exists (select 1 from public.lcl_quiz_players pp where pp.event_id = x.id)) order by x.ends_at desc limit 1;
  end if;
  -- else the next one
  if e.id is null then
    select * into e from public.lcl_quiz_events x where x.ends_at > now() and public.quiz_can_see(x) and not (x.cancelled and not exists (select 1 from public.lcl_quiz_players pp where pp.event_id = x.id)) order by x.starts_at limit 1;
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


-- check: tonight's quizzes (cancelled ones and the remade ones) and how many entered each
select id, title, starts_at at time zone 'Asia/Dubai' as starts_dubai, cancelled,
  (select count(*) from public.lcl_quiz_players p where p.event_id = e.id) as players
from public.lcl_quiz_events e where starts_at > now() - interval '1 day' order by starts_at, id;
