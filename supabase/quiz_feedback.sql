-- LCL Quiz Night feedback: everyone who played tonight's quizzes is asked for 1–5 stars and a comment.
-- Safe to run again (each player is asked once per quiz night, and can rate once).
create table if not exists public.lcl_quiz_feedback (
  night date not null, user_id uuid not null, stars int not null check (stars between 1 and 5), comment text,
  at timestamptz not null default now(), primary key (night, user_id));
alter table public.lcl_quiz_feedback enable row level security;   -- read and written only through the functions below

-- the quiz night (India date) a player still has to rate, if any (nights in the last 3 days they played in)
create or replace function public.quiz_feedback_pending() returns jsonb
language sql stable security definer set search_path = public as $$
  select (select jsonb_build_object('night', d, 'quizzes', n) from (
      select (e.starts_at at time zone 'Asia/Kolkata')::date d, count(distinct e.id) n
      from public.lcl_quiz_players p join public.lcl_quiz_events e on e.id = p.event_id
      where p.user_id = auth.uid() and e.audience = 'all' and not e.cancelled and e.ends_at < now() and e.starts_at > now() - interval '3 days'
      group by 1 order by 1 desc limit 1) z
    where not exists (select 1 from public.lcl_quiz_feedback f where f.night = z.d and f.user_id = auth.uid())) $$;
grant execute on function public.quiz_feedback_pending() to authenticated;

create or replace function public.quiz_feedback_send(p_night date, p_stars int, p_comment text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_stars not between 1 and 5 then raise exception 'Pick 1 to 5 stars.'; end if;
  if not exists (select 1 from public.lcl_quiz_players p join public.lcl_quiz_events e on e.id = p.event_id
                 where p.user_id = auth.uid() and (e.starts_at at time zone 'Asia/Kolkata')::date = p_night) then raise exception 'Only players of that quiz night can rate it.'; end if;
  insert into public.lcl_quiz_feedback (night, user_id, stars, comment) values (p_night, auth.uid(), p_stars, left(nullif(trim(p_comment), ''), 600))
  on conflict (night, user_id) do update set stars = excluded.stars, comment = excluded.comment, at = now();
end $$;
grant execute on function public.quiz_feedback_send(date, int, text) to authenticated;

-- admins: the results per night
create or replace function public.admin_quiz_feedback() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select coalesce(jsonb_agg(x order by x ->> 'night' desc), '[]'::jsonb) from (
    select jsonb_build_object('night', f.night, 'count', count(*), 'avg', round(avg(f.stars), 2),
      'players', (select count(distinct p.user_id) from public.lcl_quiz_players p join public.lcl_quiz_events e on e.id = p.event_id where (e.starts_at at time zone 'Asia/Kolkata')::date = f.night and e.audience = 'all'),
      'stars', jsonb_build_object('5', count(*) filter (where stars = 5), '4', count(*) filter (where stars = 4), '3', count(*) filter (where stars = 3), '2', count(*) filter (where stars = 2), '1', count(*) filter (where stars = 1)),
      'comments', coalesce(jsonb_agg(jsonb_build_object('name', coalesce(pr.full_name, 'Member'), 'stars', f.stars, 'comment', f.comment, 'at', f.at) order by f.at desc) filter (where f.comment is not null), '[]'::jsonb)) x
    from public.lcl_quiz_feedback f left join public.profiles pr on pr.id = f.user_id group by f.night) q);
end $$;
grant execute on function public.admin_quiz_feedback() to authenticated;

-- ask tonight's players now (one website alert each, opens the rating box)
do $$
declare u uuid; n int := 0;
begin
  for u in select distinct p.user_id from public.lcl_quiz_players p join public.lcl_quiz_events e on e.id = p.event_id
           where e.audience = 'all' and not e.cancelled and (e.starts_at at time zone 'Asia/Kolkata')::date = '2026-12-26'
             and not exists (select 1 from public.lcl_quiz_feedback f where f.night = '2026-12-26' and f.user_id = p.user_id) loop
    perform public.lcl_notify(u, 'website', '🧠 How was Quiz Night?', 'Thanks for playing tonight! Give it 1 to 5 stars and tell us what to improve — it takes 20 seconds.',
      '#/quiz?rate=1', 'quizrate:2026-12-26', 'normal', true, 'auto');
    n := n + 1;
  end loop;
  raise notice 'asked % players', n;
end $$;
select count(distinct p.user_id) as players_asked from public.lcl_quiz_players p join public.lcl_quiz_events e on e.id = p.event_id
 where e.audience = 'all' and (e.starts_at at time zone 'Asia/Kolkata')::date = '2026-12-26';
