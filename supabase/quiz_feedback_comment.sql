-- 45: a comment is compulsory with every quiz rating; quiz_feedback_ever tells the site to stop the next-day pop-up
create or replace function public.quiz_feedback_send(p_night date, p_stars int, p_comment text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_stars not between 1 and 5 then raise exception 'Pick 1 to 5 stars.'; end if;
  if length(trim(coalesce(p_comment, ''))) < 5 then raise exception 'Please write a short comment — what you liked or what we should improve.'; end if;
  if not exists (select 1 from public.lcl_quiz_players p join public.lcl_quiz_events e on e.id = p.event_id
                 where p.user_id = auth.uid() and (e.starts_at at time zone 'Asia/Kolkata')::date = p_night) then raise exception 'Only players of that quiz night can rate it.'; end if;
  insert into public.lcl_quiz_feedback (night, user_id, stars, comment) values (p_night, auth.uid(), p_stars, left(trim(p_comment), 600))
  on conflict (night, user_id) do update set stars = excluded.stars, comment = excluded.comment, at = now();
end $$;
grant execute on function public.quiz_feedback_send(date, int, text) to authenticated;
create or replace function public.quiz_feedback_ever() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lcl_quiz_feedback where user_id = auth.uid() and coalesce(trim(comment), '') <> '') $$;
grant execute on function public.quiz_feedback_ever() to authenticated;
select 'Feedback rules ready ✓' as result;
