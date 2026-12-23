-- LCL: (1) proper "Forgot password" for mobile and email accounts, plus an email field on the Profile page;
--      (2) player links also keep the player's international team. Safe to run again.
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------- 1. email on the profile
-- Members who signed up with only a mobile number can add an email here, so "Forgot password" can email them.
-- Updates the sign-in email too (mobile sign-in keeps working: it looks the email up from the profile).
create or replace function public.set_my_email(p_email text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare e text := lower(trim(coalesce(p_email, '')));
begin
  if auth.uid() is null then raise exception 'Please sign in again.'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' or e like '%@members.lcl-league.netlify.app' then raise exception 'That email doesn’t look right.'; end if;
  if exists (select 1 from auth.users where lower(email) = e and id <> auth.uid()) then raise exception 'That email is already used by another LCL account.'; end if;
  update auth.users set email = e, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = auth.uid();
  update auth.identities set identity_data = jsonb_set(coalesce(identity_data, '{}'::jsonb), '{email}', to_jsonb(e)), updated_at = now()
    where user_id = auth.uid() and provider = 'email';
  update public.profiles set email = e where id = auth.uid();
  return e;
end $$;
revoke all on function public.set_my_email(text) from public, anon;
grant execute on function public.set_my_email(text) to authenticated;

-- ---------------------------------------------------------------- 1b. forgot password (mobile or email)
create table if not exists public.lcl_password_help (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  asked text not null,               -- what was typed (mobile or email)
  kind text not null,                -- 'email' (reset link sent) or 'admin' (no email: admins help)
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now()
);
alter table public.lcl_password_help enable row level security;

create or replace function public.password_forgot(p_id text, p_redirect text default null) returns jsonb
language plpgsql security definer set search_path = public, auth, extensions as $$
declare raw text := trim(coalesce(p_id, '')); mob text; u record; masked text; redir text;
begin
  if raw = '' then raise exception 'Enter your mobile number or email.'; end if;
  -- at most 3 requests an hour for the same number or email
  if (select count(*) from public.lcl_password_help where asked = lower(raw) and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Too many requests. Please wait an hour and try again, or message an LCL admin.'; end if;
  if raw like '%@%' then
    select a.id, a.email, p.full_name, p.mobile into u from auth.users a left join public.profiles p on p.id = a.id where lower(a.email) = lower(raw) limit 1;
  else
    mob := '+' || regexp_replace(raw, '\D', '', 'g');
    select a.id, a.email, p.full_name, p.mobile into u from public.profiles p join auth.users a on a.id = p.id where p.mobile = mob limit 1;
    raw := mob;
  end if;
  if u.id is null then return jsonb_build_object('kind', 'none'); end if;
  if u.email is not null and u.email not like '%@members.lcl-league.netlify.app' then
    redir := case when coalesce(p_redirect, '') like 'https://lcl-league.github.io/lcl-league%' then p_redirect else 'https://lcl-league.github.io/lcl-league/' end;
    perform net.http_post(url := 'https://irowyqudtcthbgjciguy.supabase.co/auth/v1/recover?redirect_to=' || replace(replace(redir, ':', '%3A'), '/', '%2F'),
      headers := jsonb_build_object('apikey', 'sb_publishable_hy_BLGeyceUp1kid2i-sJA_kuqEPirp', 'Content-Type', 'application/json'),
      body := jsonb_build_object('email', u.email));
    insert into public.lcl_password_help (user_id, asked, kind) values (u.id, lower(raw), 'email');
    masked := left(split_part(u.email, '@', 1), 2) || repeat('•', greatest(1, length(split_part(u.email, '@', 1)) - 2)) || '@' || split_part(u.email, '@', 2);
    return jsonb_build_object('kind', 'email', 'to', masked);
  end if;
  -- no email on the account: tell the admins, who set a temporary password and send it on WhatsApp
  insert into public.lcl_password_help (user_id, asked, kind) values (u.id, lower(raw), 'admin');
  perform public.lcl_notify(a.id, 'website', '🔑 Password help: ' || coalesce(u.full_name, 'a member'),
    coalesce(u.full_name, 'A member') || ' (' || coalesce(u.mobile, '') || ') forgot their password and has no email. Open Management → Members, make a temporary password and send it to them on WhatsApp.',
    '#/manage?tab=members&q=' || coalesce(u.mobile, ''), 'pwhelp:' || a.id || ':' || u.id || ':' || to_char(now(), 'YYYYMMDDHH24'), 'high', true, 'auto')
    from public.profiles a where a.role::text = 'admin' and not coalesce(a.blocked, false);
  return jsonb_build_object('kind', 'admin');
end $$;
revoke all on function public.password_forgot(text, text) from public;
grant execute on function public.password_forgot(text, text) to anon, authenticated;

-- admins: open requests from members without an email
create or replace function public.admin_password_help() returns table (id bigint, user_id uuid, name text, mobile text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select h.id, h.user_id, p.full_name, p.mobile, h.created_at from public.lcl_password_help h left join public.profiles p on p.id = h.user_id
    where h.kind = 'admin' and h.status = 'new' and h.created_at > now() - interval '14 days' order by h.created_at desc;
end $$;
create or replace function public.admin_password_help_done(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.lcl_password_help set status = 'done' where user_id = p_user and kind = 'admin' and status = 'new';
end $$;
revoke all on function public.admin_password_help(), public.admin_password_help_done(uuid) from public, anon;
grant execute on function public.admin_password_help(), public.admin_password_help_done(uuid) to authenticated;

-- ---------------------------------------------------------------- 2. international team on player links
alter table public.lcl_player_links add column if not exists intl_team text;

-- the member sets it with their request; admins can set or correct it
create or replace function public.player_link_set_intl(p_intl text) returns void
language sql security definer set search_path = public as $$
  update public.lcl_player_links set intl_team = nullif(trim(p_intl), '') where user_id = auth.uid() $$;
create or replace function public.admin_link_set_intl(p_user uuid, p_intl text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.lcl_player_links set intl_team = nullif(trim(p_intl), '') where user_id = p_user;
end $$;
revoke all on function public.player_link_set_intl(text), public.admin_link_set_intl(uuid, text) from public, anon;
grant execute on function public.player_link_set_intl(text), public.admin_link_set_intl(uuid, text) to authenticated;

drop function if exists public.admin_player_links();
create function public.admin_player_links() returns table (user_id uuid, full_name text, mobile text, player_key text, player_name text, team text, intl_team text, status text, note text, requested_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select l.user_id, p.full_name, p.mobile, l.player_key, l.player_name, l.team, l.intl_team, l.status, l.note, l.requested_at, l.decided_at
    from public.lcl_player_links l left join public.profiles p on p.id = l.user_id
    order by (l.status = 'pending') desc, l.requested_at desc;
end $$;
revoke all on function public.admin_player_links() from public, anon;
grant execute on function public.admin_player_links() to authenticated;

select 'Forgot password + international teams installed ✓' as result;
