-- 25 Dec (f): what admins still have to check, for the admins-only pop-up on the website. Read-only. Safe to run again.
create or replace function public.admin_pending() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := '[]'; n int; t timestamptz;
begin
  if not public.is_admin() then return null; end if;
  select count(*), max(requested_at) into n, t from public.lcl_player_links where status = 'pending';
  if n > 0 then r := r || jsonb_build_object('k', 'links', 'n', n, 'at', t, 'label', 'Player link request', 'go', '/admin?go=links'); end if;
  select count(*), max(requested_at) into n, t from public.lcl_player_edits where status = 'pending';
  if n > 0 then r := r || jsonb_build_object('k', 'edits', 'n', n, 'at', t, 'label', 'Profile / photo update', 'go', '/admin?go=links'); end if;
  select count(*), max(created_at) into n, t from public.lcl_same_player where status = 'pending';
  if n > 0 then r := r || jsonb_build_object('k', 'same', 'n', n, 'at', t, 'label', '"Same player?" answer', 'go', '/admin?go=same'); end if;
  select count(*), max(created_at) into n, t from public.lcl_feedback where status = 'new';
  if n > 0 then r := r || jsonb_build_object('k', 'feedback', 'n', n, 'at', t, 'label', 'New feedback', 'go', '/admin?go=feedback'); end if;
  select count(*), max(at) into n, t from public.arena_reports where status = 'open';
  if n > 0 then r := r || jsonb_build_object('k', 'arena', 'n', n, 'at', t, 'label', 'Arena report', 'go', '/admin?go=arena'); end if;
  select count(*), max(coalesce(settled_at, closes_at)) into n, t from public.arena_challenges where status = 'disputed';
  if n > 0 then r := r || jsonb_build_object('k', 'disputed', 'n', n, 'at', t, 'label', 'Challenge to decide', 'go', '/admin?go=arena'); end if;
  select count(*), max(at) into n, t from public.lcl_quiz_reports where status = 'open';
  if n > 0 then r := r || jsonb_build_object('k', 'quiz', 'n', n, 'at', t, 'label', 'Quiz answer report', 'go', '/admin?go=quiz'); end if;
  return r;
end $$;
revoke all on function public.admin_pending() from public, anon;
grant execute on function public.admin_pending() to authenticated;
select 'Admin pop-up ready ✓' as status, jsonb_array_length(coalesce(public.admin_pending(), '[]')) as kinds_waiting_for_you;
