-- Quiz Night every day at 10:00 and 10:30 PM India time, 2 Gold entry; 80% of the entries is the prize pot, shared by the top 40%. Weekly / monthly / yearly passes.
-- PART 1: settings, entries, passes
create table if not exists public.lcl_quiz_daily (id int primary key default 1, enabled boolean not null default true,
  times text[] not null default '{22:00,22:30}', tz text not null default 'Asia/Kolkata', fee numeric not null default 2,
  week_off numeric not null default 0.10, year_off numeric not null default 0.25, min_players int not null default 5, win_pct numeric not null default 0.40);
insert into public.lcl_quiz_daily (id) values (1) on conflict do nothing;
alter table public.lcl_quiz_daily add column if not exists month_off numeric not null default 0.25;
alter table public.lcl_quiz_daily add column if not exists prize_pct numeric not null default 0.80;
update public.lcl_quiz_daily set week_off = 0.10, month_off = 0.25, year_off = 0.50, prize_pct = 0.80 where id = 1;
alter table public.lcl_quiz_daily enable row level security;
alter table public.lcl_quiz_events add column if not exists entry_fee numeric not null default 0;
alter table public.lcl_quiz_players add column if not exists paid numeric not null default 0;
alter table public.lcl_quiz_players add column if not exists via text;
create table if not exists public.lcl_quiz_passes (id bigserial primary key, user_id uuid not null, kind text not null,
  starts date not null, ends date not null, price numeric not null, at timestamptz not null default now());
create index if not exists lcl_quiz_passes_user on public.lcl_quiz_passes (user_id, ends);
alter table public.lcl_quiz_passes enable row level security;

-- paid quizzes: nobody plays without an entry
create or replace function public.lcl_quiz_need_entry() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce((select entry_fee from public.lcl_quiz_events where id = new.event_id), 0) > 0 then
    if tg_table_name = 'lcl_quiz_players' and coalesce(current_setting('lcl.quiz_enter', true), '') <> '1'
      and not exists (select 1 from public.lcl_quiz_players p where p.event_id = new.event_id and p.user_id = new.user_id and p.via is not null) then raise exception 'Pay the entry fee first.'; end if;
    if tg_table_name = 'lcl_quiz_answers' and not exists (select 1 from public.lcl_quiz_players p where p.event_id = new.event_id and p.user_id = new.user_id and p.via is not null)
      then raise exception 'Pay the entry fee first.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists lcl_quiz_need_entry on public.lcl_quiz_players;
create trigger lcl_quiz_need_entry before insert on public.lcl_quiz_players for each row execute function public.lcl_quiz_need_entry();
drop trigger if exists lcl_quiz_need_entry on public.lcl_quiz_answers;
create trigger lcl_quiz_need_entry before insert on public.lcl_quiz_answers for each row execute function public.lcl_quiz_need_entry();

create or replace function public.lcl_quiz_pass_end(u uuid) returns date language sql stable security definer set search_path = public as $$
  select max(ends) from public.lcl_quiz_passes where user_id = u $$;
select 'part 1 ✓' as result;

-- PART 2: enter a quiz, buy a pass, see the pot
create or replace function public.quiz_entry(p_event bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.lcl_quiz_events; s public.lcl_quiz_daily; n int;
begin
  select * into e from public.lcl_quiz_events where id = p_event; select * into s from public.lcl_quiz_daily where id = 1;
  select count(*) into n from public.lcl_quiz_players where event_id = p_event and via is not null;
  return jsonb_build_object('fee', e.entry_fee, 'players', n, 'pot', round(e.entry_fee * n * s.prize_pct, 2), 'winners', greatest(1, floor(n * s.win_pct)),
    'entered', exists (select 1 from public.lcl_quiz_players where event_id = p_event and user_id = auth.uid() and via is not null),
    'open', now() < e.starts_at + interval '3 minutes' and not e.cancelled,
    'coins', (select coins from public.lcl_wallets where user_id = auth.uid()), 'pass_end', public.lcl_quiz_pass_end(auth.uid()),
    'week', round(s.fee * array_length(s.times, 1) * 7 * (1 - s.week_off), 2), 'month', round(s.fee * array_length(s.times, 1) * 30 * (1 - s.month_off), 2),
    'year', round(s.fee * array_length(s.times, 1) * 365 * (1 - s.year_off), 2));
end $$;

create or replace function public.quiz_enter(p_event bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.lcl_quiz_events; d date; v text := 'gold';
begin
  if not public.quiz_eligible() then raise exception 'Link your player profile to take part.'; end if;
  select * into e from public.lcl_quiz_events where id = p_event;
  if e.id is null or e.cancelled or e.entry_fee <= 0 then raise exception 'This quiz has no entry fee.'; end if;
  if now() >= e.starts_at + interval '3 minutes' then raise exception 'Entry for this quiz is closed.'; end if;
  perform pg_advisory_xact_lock(hashtext('quizenter:' || auth.uid()));
  if exists (select 1 from public.lcl_quiz_players where event_id = p_event and user_id = auth.uid() and via is not null) then return public.quiz_entry(p_event); end if;
  d := (e.starts_at at time zone (select tz from public.lcl_quiz_daily where id = 1))::date;
  if exists (select 1 from public.lcl_quiz_passes where user_id = auth.uid() and d between starts and ends) then v := 'pass';
  else perform public.coin_move(auth.uid(), -e.entry_fee, 'quiz_entry', p_event); end if;
  perform set_config('lcl.quiz_enter', '1', true);
  insert into public.lcl_quiz_players (event_id, user_id, paid, via) values (p_event, auth.uid(), case when v = 'gold' then e.entry_fee else 0 end, v)
  on conflict (event_id, user_id) do update set paid = excluded.paid, via = excluded.via;
  return public.quiz_entry(p_event);
end $$;

create or replace function public.quiz_pass_buy(p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.lcl_quiz_daily; days int; price numeric; st date; en date;
begin
  if not public.quiz_eligible() then raise exception 'Link your player profile to take part.'; end if;
  select * into s from public.lcl_quiz_daily where id = 1;
  days := case p_kind when 'week' then 7 when 'month' then 30 when 'year' then 365 else 0 end; if days = 0 then raise exception 'Choose a weekly, monthly or yearly pass.'; end if;
  price := round(s.fee * array_length(s.times, 1) * days * (1 - case days when 7 then s.week_off when 30 then s.month_off else s.year_off end), 2);
  perform pg_advisory_xact_lock(hashtext('quizenter:' || auth.uid()));
  -- a pass starts today, or tomorrow once today's last quiz has started
  st := (now() at time zone s.tz)::date + case when (now() at time zone s.tz)::time >= s.times[array_length(s.times, 1)]::time then 1 else 0 end;
  st := greatest(st, coalesce(public.lcl_quiz_pass_end(auth.uid()) + 1, st));
  en := st + days - 1;
  perform public.coin_move(auth.uid(), -price, 'quiz_pass', null);
  insert into public.lcl_quiz_passes (user_id, kind, starts, ends, price) values (auth.uid(), p_kind, st, en, price);
  return jsonb_build_object('ok', true, 'starts', st, 'ends', en, 'price', price);
end $$;
revoke all on function public.quiz_entry(bigint), public.quiz_enter(bigint), public.quiz_pass_buy(text) from public, anon;
grant execute on function public.quiz_entry(bigint), public.quiz_enter(bigint), public.quiz_pass_buy(text) to authenticated;
select 'part 2 ✓' as result;

-- PART 3: share the pot (80% of entries; top 40%, bigger shares at the top) and refunds
create or replace function public.lcl_quiz_pot_pay() returns text
language plpgsql security definer set search_path = public as $$
declare e public.lcl_quiz_events; s public.lcl_quiz_daily; n int; k int; pot numeric; tot numeric; amt numeric; r record; i int; settled int := 0;
begin
  select * into s from public.lcl_quiz_daily where id = 1;
  for e in select * from public.lcl_quiz_events where entry_fee > 0 and paid_at is null and not pay_hold
      and (cancelled or (ends_at < now() - interval '1 minute' and (pay_now or ends_at < now() - interval '30 minutes'))) loop
    select count(*) into n from public.lcl_quiz_players where event_id = e.id and via is not null;
    if e.cancelled or n < s.min_players then
      for r in select user_id, paid from public.lcl_quiz_players where event_id = e.id and paid > 0 loop
        perform public.coin_move(r.user_id, r.paid, 'quiz_refund', e.id);
        perform public.lcl_notify(r.user_id, 'website', '🧠 Quiz entry refunded', r.paid || ' Gold is back in your wallet — ' || e.title ||
          case when e.cancelled then ' was cancelled.' else ' had fewer than ' || s.min_players || ' players.' end, '#/quiz', 'quizrefund:' || e.id || ':' || r.user_id, 'normal', false, 'auto');
      end loop;
    else
      pot := floor(e.entry_fee * n * s.prize_pct * 100) / 100;   -- 80% of the entries is the prize pot
      select count(*) into k from public.quiz_rank(e.id) q where q.points > 0 and exists (select 1 from public.lcl_quiz_players p where p.event_id = e.id and p.user_id = q.user_id and p.via is not null);
      k := least(k, greatest(1, floor(n * s.win_pct)::int)); tot := k * (k + 1) / 2.0; i := 0;
      for r in select q.user_id, q.points, q.rnk from public.quiz_rank(e.id) q where q.points > 0
          and exists (select 1 from public.lcl_quiz_players p where p.event_id = e.id and p.user_id = q.user_id and p.via is not null) order by q.rnk limit k loop
        i := i + 1; amt := floor(pot * (k - i + 1) / tot * 100) / 100;
        if i = 1 then amt := amt + (pot - (select coalesce(sum(floor(pot * (k - j + 1) / tot * 100) / 100), 0) from generate_series(1, k) j)); end if;
        if amt > 0 then
          perform public.coin_move(r.user_id, amt, 'quiz', e.id);
          perform public.lcl_notify(r.user_id, 'website', '🧠 You won ' || amt || ' Gold in the Quiz Night!', 'You finished #' || i || ' of ' || n || ' in ' || e.title || ' with ' || r.points || ' points. Well played!',
            '#/quiz', 'quizprize:' || e.id || ':' || r.user_id, case when i <= 3 then 'high' else 'normal' end, i <= 3, 'auto');
        end if;
      end loop;
    end if;
    update public.lcl_quiz_events set paid_at = now() where id = e.id; settled := settled + 1;
  end loop;
  return settled || ' paid quiz(zes) settled';
end $$;
revoke all on function public.lcl_quiz_pot_pay() from public, anon, authenticated;
select 'part 3 ✓' as result;

-- PART 4: make tomorrow's quizzes every hour (Sports, Cinema & Music, General Knowledge, Quick maths)
create or replace function public.lcl_quiz_daily_make() returns text
language plpgsql security definer set search_path = public as $$
declare s public.lcl_quiz_daily; d date; t text; st timestamptz; qs jsonb; ss jsonb; sess int; grp record; part record; lst jsonb; rq jsonb; v bigint; made int := 0;
begin
  select * into s from public.lcl_quiz_daily where id = 1;
  if not s.enabled then return 'off'; end if;
  if (select count(*) from public.lcl_quiz_bank where category = 'maths') < 4 then return 'waiting for the question files'; end if;
  for d in select (now() at time zone s.tz)::date + g from generate_series(0, 1) g loop
    foreach t in array s.times loop
      st := (d + t::time) at time zone s.tz;
      if st < now() + interval '20 minutes' or st > now() + interval '26 hours' then continue; end if;
      if exists (select 1 from public.lcl_quiz_events where audience = 'all' and not cancelled and abs(extract(epoch from (starts_at - st))) < 1200) then continue; end if;
      qs := '[]'::jsonb; ss := '[]'::jsonb; sess := 0;
      for grp in select * from (values (1, 'Sports', '{cricket:3,football:2,sports:2}'), (2, 'Cinema & Music', '{movies:2,songs:2,cinema:2}'),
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
      v := public.lcl_quiz_build(jsonb_build_object('title', 'LCL Quiz Night — ' || to_char(d + t::time, 'HH12:MI AM'), 'starts_at', st, 'audience', 'all', 'sessions', ss,
        'prizes', '[]'::jsonb, 'questions', qs, 'break_secs', 30), (select id from public.profiles where role::text = 'admin' order by created_at limit 1), true);
      update public.lcl_quiz_events set entry_fee = s.fee where id = v; made := made + 1;
    end loop;
  end loop;
  return made || ' quiz(zes) made';
end $$;
revoke all on function public.lcl_quiz_daily_make() from public, anon, authenticated;
select cron.unschedule(j) from (values ('lcl-quiz-daily'), ('lcl-quiz-pot')) z(j) where exists (select 1 from cron.job where jobname = j);
select cron.schedule('lcl-quiz-daily', '11 * * * *', 'select public.lcl_quiz_daily_make()');
select cron.schedule('lcl-quiz-pot', '*/5 * * * *', 'select public.lcl_quiz_pot_pay()');
select public.lcl_quiz_daily_make() as result;   -- '2 quiz(zes) made' (or 'waiting for the question files' until they are uploaded)
