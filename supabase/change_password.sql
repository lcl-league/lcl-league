-- 59 — Change password: the server checks the current password itself (not only the phone/browser). Safe to run again.
-- Answers: 'ok', 'wrong' (current password not correct), 'locked' (5 wrong tries in 15 min).
-- The current password is compared with the stored (bcrypt) password; only if it matches is the new one saved.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.lcl_pw_tries (user_id uuid not null, at timestamptz not null default now());
alter table public.lcl_pw_tries enable row level security;

create or replace function public.change_my_password(p_current text, p_new text) returns text
language plpgsql security definer set search_path = public, auth, extensions as $$
declare h text; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Please sign in again.'; end if;
  -- at most 5 wrong tries in 15 minutes
  if (select count(*) from public.lcl_pw_tries where user_id = uid and at > now() - interval '15 minutes') >= 5 then
    return 'locked'; end if;
  select encrypted_password into h from auth.users where id = uid;
  if h is null or h = '' or coalesce(p_current, '') = '' or extensions.crypt(p_current, h) <> h then
    insert into public.lcl_pw_tries (user_id) values (uid);
    return 'wrong';   -- a returned answer (not an error) so the wrong try is counted
  end if;
  if length(coalesce(p_new, '')) < 8 or p_new !~ '[A-Z]' or p_new !~ '[a-z]' or p_new !~ '[0-9]' or p_new !~ '[^A-Za-z0-9]' then
    raise exception 'New password needs 8+ characters with uppercase, lowercase, a number and a symbol.'; end if;
  if extensions.crypt(p_new, h) = h then raise exception 'Your new password must be different from the old one.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_new, extensions.gen_salt('bf', 10)), updated_at = now() where id = uid;
  delete from public.lcl_pw_tries where user_id = uid;
  return 'ok';
end $$;
revoke all on function public.change_my_password(text, text) from public, anon;
grant execute on function public.change_my_password(text, text) to authenticated;
select 'Password change now checked on the server ✓' as result;
