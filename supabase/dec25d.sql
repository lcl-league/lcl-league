-- 25 Dec (d): Challenge Arena for linked members only; "looks fine" for scorecard health warnings;
-- admins decide possible duplicate players directly; the 2 PM launch alert tells unlinked members to link first.
-- Safe to run again.

-- 1. Arena: everyone with an approved player link (admins always)
update public.arena_settings set audience = 'linked';

-- 2. scorecard health: warnings an admin has checked and accepted (e.g. penalty runs STUMPS doesn't list)
create table if not exists public.lcl_health_ok (
  card_id text not null, issue text not null, by uuid references public.profiles (id) on delete set null, at timestamptz not null default now(),
  primary key (card_id, issue));
alter table public.lcl_health_ok enable row level security;
create or replace function public.health_ok_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('card', card_id, 'issue', issue)) from public.lcl_health_ok), '[]');
end $$;
grant execute on function public.health_ok_list() to authenticated;
create or replace function public.health_ok_set(p_card text, p_issue text, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_ok then insert into public.lcl_health_ok (card_id, issue, by) values (p_card, left(p_issue, 300), auth.uid()) on conflict (card_id, issue) do nothing;
  else delete from public.lcl_health_ok where card_id = p_card and issue = left(p_issue, 300); end if;
end $$;
grant execute on function public.health_ok_set(text, text, boolean) to authenticated;

-- 3. possible duplicates: an admin decides directly (same = merge "other" into "keep"; different = stop showing the pair)
create or replace function public.admin_same_direct(p_keep_key text, p_keep_name text, p_other_key text, p_other_name text, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_answer not in ('same', 'different') then raise exception 'Answer same or different.'; end if;
  if p_keep_key = p_other_key then raise exception 'Pick two different names.'; end if;
  if p_answer = 'same' and exists (select 1 from public.lcl_player_links a join public.lcl_player_links b on a.status = 'approved' and b.status = 'approved' and a.user_id <> b.user_id
      where a.player_key = p_keep_key and b.player_key = p_other_key) then
    raise exception 'Two different members are linked to these names, so they are different players.'; end if;
  if p_answer = 'same' and exists (select 1 from public.lcl_player_links where player_key = p_other_key and status = 'approved') then
    raise exception '% is linked to a member — keep that name instead (swap the two).', p_other_name; end if;
  insert into public.lcl_same_player (user_id, my_key, my_name, other_key, other_name, answer, status, decided_by, decided_at)
  values (auth.uid(), p_keep_key, p_keep_name, p_other_key, p_other_name, p_answer, 'approved', auth.uid(), now())
  on conflict (my_key, other_key) do update set answer = excluded.answer, status = 'approved', decided_by = auth.uid(), decided_at = now();
end $$;
revoke all on function public.admin_same_direct(text, text, text, text, text) from public, anon;
grant execute on function public.admin_same_direct(text, text, text, text, text) to authenticated;

-- 4. launch alert at 2 PM IST: linked members are invited to the Arena, the others to link their profile first
create or replace function public.lcl_launch_tick() returns text
language plpgsql security definer set search_path = public as $$
declare u record; n int := 0; lk boolean;
begin
  if now() < '2026-12-25 14:00+05:30' then return 'waiting'; end if;
  if exists (select 1 from public.lcl_once where name = 'launch-2026-12-25') then perform cron.unschedule('lcl-launch'); return 'sent'; end if;
  insert into public.lcl_once (name) values ('launch-2026-12-25');
  for u in select id from public.profiles loop
    lk := public.arena_can(u.id);
    perform public.lcl_notify(u.id, 'website', '🎄 The LCL website is back — Merry Christmas!',
      case when lk then 'Thanks for waiting. New: 🔥 Challenge Arena — chat with LCL members, challenge each other on real S09 matches, back your side and climb the table. Just for fun, no money.'
           else 'Thanks for waiting. New: 🔥 Challenge Arena for linked players — link your player profile (Profile → Link your player) to chat, challenge members and climb the table.' end,
      case when lk then '#/arena' else '#/profile' end, 'launch-2026-12-25', 'high', true, 'launch');
    n := n + 1;
  end loop;
  perform cron.unschedule('lcl-launch');
  return 'sent to ' || n;
end $$;
revoke all on function public.lcl_launch_tick() from public, anon, authenticated;

select 'Arena for linked members · health "looks fine" · admin duplicate review · launch alert updated ✓' as status,
  (select audience from public.arena_settings limit 1) as arena_audience;
