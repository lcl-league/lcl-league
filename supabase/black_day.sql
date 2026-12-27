-- 44: LCL Black Day (22 August, in memory of Ajmal): no daily quizzes on that day (India time).
-- Daily quizzes pause from 00:01 IST 21 Aug (so 22 Aug's are never made) and restart at 00:00 IST 23 Aug.
select cron.unschedule(j) from (values ('lcl-blackday-off'), ('lcl-blackday-on')) z(j) where exists (select 1 from cron.job where jobname = j);
select cron.schedule('lcl-blackday-off', '31 18 20 8 *', 'update public.lcl_quiz_daily set enabled = false where id = 1');
select cron.schedule('lcl-blackday-on',  '30 18 22 8 *', 'update public.lcl_quiz_daily set enabled = true where id = 1');
select 'Black Day pause ready ✓' as result;
