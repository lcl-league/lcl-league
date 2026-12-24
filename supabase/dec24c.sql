-- LCL · 24 Dec 2026 (third): "Is this also you?" — linked players confirm their duplicate names, admins approve,
-- and the website merges them automatically (the update job reads the approved list every few minutes).
-- Run once in Supabase → SQL editor, after dec24b.sql. Safe to run again.

create table if not exists public.lcl_same_player (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  my_key text not null, my_name text not null,             -- the member's approved player
  other_key text not null, other_name text not null,       -- the possible duplicate
  answer text not null check (answer in ('same', 'different')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(), decided_by uuid, decided_at timestamptz,
  unique (my_key, other_key));
alter table public.lcl_same_player enable row level security;

-- the member answers for one possible duplicate of his own (approved) player
create or replace function public.same_player_answer(p_other_key text, p_other_name text, p_answer text) returns text
language plpgsql security definer set search_path = public as $$
declare l record; o record;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into l from public.lcl_player_links where user_id = auth.uid() and status = 'approved';
  if l is null then raise exception 'Link your account to your player profile first.'; end if;
  p_other_key := lower(trim(p_other_key));
  if p_answer not in ('same', 'different') then raise exception 'Bad answer'; end if;
  if p_other_key = l.player_key or p_other_key = '' then raise exception 'That is your own profile.'; end if;
  -- someone else is linked to that name: then it is a different person
  select * into o from public.lcl_player_links where player_key = p_other_key and status = 'approved' and user_id <> auth.uid() limit 1;
  if o is not null and p_answer = 'same' then raise exception 'Another member is linked to %, so it is a different player. Ask an admin if this is wrong.', p_other_name; end if;
  insert into public.lcl_same_player (user_id, my_key, my_name, other_key, other_name, answer)
  values (auth.uid(), l.player_key, l.player_name, p_other_key, left(p_other_name, 80), p_answer)
  on conflict (my_key, other_key) do update set answer = excluded.answer, user_id = excluded.user_id, status = 'pending', created_at = now(), decided_by = null, decided_at = null
  where public.lcl_same_player.status <> 'approved';
  if not found then return 'already approved'; end if;
  perform public.lcl_notify(p.id, 'website', '👥 Player check: ' || l.player_name,
    l.player_name || ' says "' || p_other_name || '" is ' || case when p_answer = 'same' then 'the same player' else 'a different player' end || '. Please check and approve.',
    '/admin?go=same', 'same-' || l.player_key || '-' || p_other_key, 'normal', false, 'auto')
  from public.profiles p where p.role::text = 'admin';
  return 'saved';
end $$;
revoke all on function public.same_player_answer(text, text, text) from public, anon;
grant execute on function public.same_player_answer(text, text, text) to authenticated;

create or replace function public.same_player_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('other_key', s.other_key, 'answer', s.answer, 'status', s.status) order by s.created_at), '[]')
  from public.lcl_same_player s join public.lcl_player_links l on l.user_id = auth.uid() and l.status = 'approved' and l.player_key = s.my_key;
$$;
revoke all on function public.same_player_mine() from public, anon;
grant execute on function public.same_player_mine() to authenticated;

-- admins: the queue (pending first, then the last 30 decided)
create or replace function public.admin_same_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select jsonb_agg(x) from (
    select s.id, s.my_key, s.my_name, s.other_key, s.other_name, s.answer, s.status, s.created_at, s.decided_at, coalesce(p.full_name, 'Member') member,
           (select count(*) from public.lcl_player_links o where o.player_key = s.other_key and o.status = 'approved' and o.user_id <> s.user_id) other_linked
    from public.lcl_same_player s left join public.profiles p on p.id = s.user_id
    order by (s.status = 'pending') desc, coalesce(s.decided_at, s.created_at) desc limit 80) x), '[]');
end $$;
revoke all on function public.admin_same_queue() from public, anon;
grant execute on function public.admin_same_queue() to authenticated;

create or replace function public.admin_same_decide(p_id bigint, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into s from public.lcl_same_player where id = p_id; if s is null then raise exception 'Not found'; end if;
  if p_approve and s.answer = 'same' and exists (select 1 from public.lcl_player_links where player_key = s.other_key and status = 'approved' and user_id <> s.user_id) then
    raise exception 'Another member is linked to %; they are different players.', s.other_name; end if;
  update public.lcl_same_player set status = case when p_approve then 'approved' else 'rejected' end, decided_by = auth.uid(), decided_at = now() where id = p_id;
  perform public.lcl_notify(s.user_id, 'website', case when p_approve then '✅ Player profile check approved' else 'Player profile check' end,
    case when not p_approve then 'An admin did not approve your answer about "' || s.other_name || '". Contact an admin if you think this is wrong.'
         when s.answer = 'same' then '"' || s.other_name || '" will be merged into your profile within a few minutes.'
         else 'Noted: "' || s.other_name || '" is a different player.' end, '/profile', 'same-done-' || s.id, 'normal', true, 'auto');
end $$;
revoke all on function public.admin_same_decide(bigint, boolean) from public, anon;
grant execute on function public.admin_same_decide(bigint, boolean) to authenticated;

-- read by the website update job (with the public key): only the approved name pairs, nothing personal
create or replace function public.same_player_merges() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'same', coalesce((select jsonb_agg(jsonb_build_object('from', other_key, 'to', my_key, 'name', my_name) order by decided_at) from public.lcl_same_player where status = 'approved' and answer = 'same'), '[]'),
    'different', coalesce((select jsonb_agg(jsonb_build_object('a', my_key, 'b', other_key) order by decided_at) from public.lcl_same_player where status = 'approved' and answer = 'different'), '[]'));
$$;
grant execute on function public.same_player_merges() to anon, authenticated;

select 'LCL 24 Dec (3) installed ✓' as result;
