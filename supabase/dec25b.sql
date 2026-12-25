-- Admins Quiz Trial 3 moved to 10:30 AM IST: removes the 10:25 copy if it was made (and hasn't started), then makes it again.
delete from public.lcl_quiz_events where title = 'Admins Quiz Trial 3' and starts_at > now();
-- Admins Quiz Trial 3: 25 Dec 2026, 10:30 AM India time. Admins only, no prizes (nothing is paid).
-- Questions come from the question bank in 4 short rounds (8 each). Safe to run again: it will not make a second copy.
do $$
declare st timestamptz := '2026-12-25 10:30:00'::timestamp at time zone 'Asia/Kolkata';
  qs jsonb := '[]'::jsonb; ss jsonb := '[]'::jsonb; k text; nm text; sess int := 0; lst jsonb; v bigint; a uuid;
begin
  if exists (select 1 from public.lcl_quiz_events where title = 'Admins Quiz Trial 3') then raise notice 'Admins Quiz Trial 3 already exists'; return; end if;
  for k, nm in select * from (values ('cricket', 'Real cricket'), ('football', 'Football'), ('kerala', 'Kerala GK'), ('india', 'India GK')) z(k, nm) loop
    lst := public.lcl_quiz_bank_take(k, 8); if jsonb_array_length(lst) = 0 then continue; end if;
    sess := sess + 1; ss := ss || jsonb_build_object('no', sess, 'name', nm);
    qs := qs || (select jsonb_agg(x || jsonb_build_object('session', sess)) from jsonb_array_elements(lst) x);
  end loop;
  v := public.lcl_quiz_build(jsonb_build_object('title', 'Admins Quiz Trial 3', 'starts_at', st, 'audience', 'admins', 'sessions', ss,
    'prizes', '[]'::jsonb, 'questions', qs, 'break_secs', 30),
    (select id from public.profiles where role::text = 'admin' order by created_at limit 1), false);
  for a in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
    perform public.lcl_notify(a, 'website', '🧠 Admins Quiz Trial 3 — today 10:30 AM IST',
      'Admins-only test quiz at 10:30 AM India time (9:00 AM UAE). No prizes. Open the website → Quiz now and tap Join.',
      '#/quiz', 'quiztrial3:' || v, 'high', true, 'admin');
  end loop;
  raise notice 'made quiz % with % questions in % rounds', v, jsonb_array_length(qs), sess;
end $$;

select id, title, starts_at at time zone 'Asia/Kolkata' as starts_india, ends_at at time zone 'Asia/Kolkata' as ends_india, audience, prizes,
  (select count(*) from public.lcl_quiz_questions q where q.event_id = e.id) as questions
from public.lcl_quiz_events e where title = 'Admins Quiz Trial 3';
