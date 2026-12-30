-- 62 — Daily Quiz Nights without the LCL round (owner's decision, 30 Dec 2026). Safe to run again.
-- From now on each quiz has: Sports, Cinema & Music, General Knowledge, Quick maths.
-- Tomorrow's two quizzes were already made with an LCL round; nobody has entered yet, so they are remade without it.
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
      for grp in select * from (values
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

do $$
declare e record; n int := 0;
begin
  for e in select * from public.lcl_quiz_events
     where auto and not cancelled and starts_at > now() + interval '20 minutes'
       and (sessions @> '[{"name": "LCL"}]'::jsonb or exists (select 1 from public.lcl_quiz_questions q where q.event_id = lcl_quiz_events.id and q.kind = 'lclq'))
       and not exists (select 1 from public.lcl_quiz_players p where p.event_id = lcl_quiz_events.id) loop
    -- give the bank questions back, then retire the old version
    update public.lcl_quiz_bank b set used = greatest(0, used - 1) from public.lcl_quiz_questions q
     where q.event_id = e.id and b.q = q.q;
    update public.lcl_quiz_events set cancelled = true where id = e.id;
    n := n + 1;
  end loop;
  raise notice '% upcoming quiz(zes) will be remade without the LCL round', n;
end $$;
select public.lcl_quiz_daily_make() as result;
