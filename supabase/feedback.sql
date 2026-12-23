-- LCL: Feedback box. Fans send ideas, problems or praise at any time; admins read them on the Admin page,
-- mark them done and can reply (the fan gets a notification). Safe to run again.
create table if not exists public.lcl_feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'idea' check (kind in ('idea', 'problem', 'praise', 'other')),
  rating int check (rating between 1 and 5),
  message text not null check (length(message) between 3 and 2000),
  status text not null default 'new' check (status in ('new', 'seen', 'done')),
  reply text,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);
alter table public.lcl_feedback enable row level security;
drop policy if exists "own feedback" on public.lcl_feedback;
create policy "own feedback" on public.lcl_feedback for select using (user_id = auth.uid());

create or replace function public.feedback_submit(p_kind text, p_message text, p_rating int default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if (select count(*) from public.lcl_feedback where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Thanks! You have sent a lot today — please try again tomorrow.'; end if;
  insert into public.lcl_feedback (user_id, kind, message, rating)
    values (auth.uid(), coalesce(nullif(p_kind, ''), 'idea'), trim(p_message), p_rating) returning id into v;
  return v;
end $$;

create or replace function public.my_feedback() returns setof public.lcl_feedback
language sql security definer set search_path = public as $$
  select * from public.lcl_feedback where user_id = auth.uid() order by created_at desc limit 30 $$;

create or replace function public.admin_feedback() returns table (id bigint, name text, kind text, rating int, message text, status text, reply text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select f.id, coalesce(p.full_name, 'Member'), f.kind, f.rating, f.message, f.status, f.reply, f.created_at
    from public.lcl_feedback f left join public.profiles p on p.id = f.user_id order by f.created_at desc limit 300;
end $$;

create or replace function public.admin_feedback_set(p_id bigint, p_status text, p_reply text default null) returns void
language plpgsql security definer set search_path = public as $$
declare f public.lcl_feedback;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.lcl_feedback set status = coalesce(p_status, status),
    reply = coalesce(nullif(trim(p_reply), ''), reply), replied_at = case when nullif(trim(p_reply), '') is not null then now() else replied_at end
    where id = p_id returning * into f;
  if nullif(trim(p_reply), '') is not null then
    perform public.lcl_notify(f.user_id, 'website', '💬 The LCL team replied to your feedback', left(trim(p_reply), 280), '#/feedback', 'feedback:' || f.id || ':' || extract(epoch from now())::bigint, 'normal', true, 'auto');
  end if;
end $$;

revoke all on function public.admin_feedback(), public.admin_feedback_set(bigint, text, text) from public, anon;
grant execute on function public.feedback_submit(text, text, int), public.my_feedback(), public.admin_feedback(), public.admin_feedback_set(bigint, text, text) to authenticated;
select 'Feedback box installed ✓' as result;
