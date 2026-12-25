-- 25 Dec (h): the morning missing-scorecard reminder goes to admins only (not the captains). Safe to run again.
-- ───────── 3. scorecard chase: next morning 10 AM IST, one reminder to the admins (not the captains) ─────────
create table if not exists public.lcl_chase_auto (id int primary key default 1 check (id = 1), req bigint, asked_on date, sent_on date, last_note text);
insert into public.lcl_chase_auto (id) values (1) on conflict do nothing;
alter table public.lcl_chase_auto enable row level security;
create or replace function public.lcl_chase_tick() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare a public.lcl_chase_auto; ist timestamp := now() at time zone 'Asia/Kolkata'; d date := (now() at time zone 'Asia/Kolkata')::date;
  st int; body text; done text[]; k int; lst text; u uuid;
begin
  select * into a from public.lcl_chase_auto where id = 1;
  if extract(hour from ist) < 10 then return 'before 10 AM'; end if;
  if a.sent_on = d then return 'sent today'; end if;
  if a.asked_on is distinct from d then
    update public.lcl_chase_auto set req = net.http_get('https://lcl-league.github.io/lcl-league/data/s09.json?t=' || extract(epoch from now())::bigint), asked_on = d where id = 1;
    return 'asked';
  end if;
  select status_code, content into st, body from net._http_response where id = a.req;
  if st is null then return 'waiting'; end if;
  if st <> 200 then update public.lcl_chase_auto set asked_on = null, last_note = 'website answered ' || st where id = 1; return 'retry'; end if;
  done := array(select jsonb_array_elements_text(r -> 'ids') from jsonb_array_elements(coalesce(body::jsonb -> 'results', '[]')) r);
  select count(*), string_agg(initcap(o.team_a) || ' v ' || initcap(o.team_b) || ' (' || to_char(o.starts_at at time zone 'Asia/Kolkata', 'DD Mon') || ')', ', ' order by o.starts_at)
    into k, lst from public.lcl_overdue_scorecards(done, 0) o where o.starts_at < now() - interval '12 hours' and o.starts_at > now() - interval '6 days';
  if k > 0 then
    for u in select id from public.profiles where role::text = 'admin' and not coalesce(blocked, false) loop
      perform public.lcl_notify(u, 'website', '📄 ' || k || ' scorecard' || case when k = 1 then '' else 's' end || ' still missing',
        'Not on the website yet: ' || lst || '. Ask the scorer for the STUMPS Match Report PDF and upload it on the admin page.',
        '/admin', 'chase:' || d, 'normal', true, 'admin');
    end loop;
  end if;
  update public.lcl_chase_auto set sent_on = d, last_note = k || ' missing' where id = 1;
  return k || ' missing';
end $$;
revoke all on function public.lcl_chase_tick() from public, anon, authenticated;
select cron.unschedule('lcl-chase') where exists (select 1 from cron.job where jobname = 'lcl-chase');
select cron.schedule('lcl-chase', '12-59/15 * * * *', 'select public.lcl_chase_tick()');

select 'Scorecard reminder: admins only ✓' as status;
