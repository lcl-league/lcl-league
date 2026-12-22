-- LCL Creative Studio: AI background settings and usage log. Safe to run again.
--  • lcl_ai_settings: one row the admins control — on/off, who may use it (admins / all members), daily limit, top quality, model.
--  • lcl_ai_usage: every AI request (who, when, prompt, how many images, quality, estimated cost, errors).
-- Only the "ai-background" edge function (service role) writes usage; admins read it through the functions below.

create table if not exists public.lcl_ai_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default true,
  who text not null default 'admins' check (who in ('admins', 'all')),
  daily_limit int not null default 20 check (daily_limit between 0 and 500),
  max_quality text not null default 'medium' check (max_quality in ('low', 'medium', 'high')),
  model text not null default 'gpt-image-1.5',
  updated_at timestamptz not null default now()
);
insert into public.lcl_ai_settings (id) values (1) on conflict (id) do nothing;
alter table public.lcl_ai_settings enable row level security;

create table if not exists public.lcl_ai_usage (
  id bigserial primary key,
  user_id uuid references auth.users (id) on delete set null,
  at timestamptz not null default now(),
  prompt text, n int not null default 0, quality text, ok boolean not null default false, error text, cost_est numeric(8,3) default 0
);
create index if not exists lcl_ai_usage_user_at on public.lcl_ai_usage (user_id, at);
alter table public.lcl_ai_usage enable row level security;

-- anyone signed in: may I use it, and how much is left today?
create or replace function public.ai_quota() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.lcl_ai_settings; used int; can boolean;
begin
  select * into s from public.lcl_ai_settings where id = 1;
  can := coalesce(s.enabled, false) and (s.who = 'all' or public.is_admin());
  select coalesce(sum(n), 0) into used from public.lcl_ai_usage
    where user_id = auth.uid() and lcl_ai_usage.ok and at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata');
  return jsonb_build_object('allowed', can, 'used', used, 'limit', s.daily_limit, 'max_quality', s.max_quality);
end $$;

create or replace function public.ai_settings_admin() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select to_jsonb(s) from public.lcl_ai_settings s where id = 1) || jsonb_build_object(
    'today', (select coalesce(sum(n), 0) from public.lcl_ai_usage where ok and at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')),
    'month', (select coalesce(sum(n), 0) from public.lcl_ai_usage where ok and at >= date_trunc('month', now())),
    'month_cost', (select coalesce(sum(cost_est), 0) from public.lcl_ai_usage where ok and at >= date_trunc('month', now())),
    'recent', (select coalesce(jsonb_agg(x order by x.at desc), '[]'::jsonb) from (
      select u.at, u.n, u.quality, u.ok, u.error, left(u.prompt, 120) prompt, p.full_name
      from public.lcl_ai_usage u left join public.profiles p on p.id = u.user_id order by u.at desc limit 25) x));
end $$;

create or replace function public.ai_settings_set(p_enabled boolean, p_who text, p_daily_limit int, p_max_quality text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.lcl_ai_settings set enabled = p_enabled, who = p_who, daily_limit = p_daily_limit, max_quality = p_max_quality, updated_at = now() where id = 1;
end $$;

revoke all on function public.ai_quota(), public.ai_settings_admin(), public.ai_settings_set(boolean, text, int, text) from public, anon;
grant execute on function public.ai_quota(), public.ai_settings_admin(), public.ai_settings_set(boolean, text, int, text) to authenticated;
select 'AI studio settings installed ✓' as result;
