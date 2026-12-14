-- ════════════════════════════════════════════════════════════════════════════
-- LCL: (1) admin scorecard uploads   (2) invite a friend (🪙2 each after the friend's first prediction)
-- Safe to run again. Does not change existing wallets, contests, predictions or teams.
-- ════════════════════════════════════════════════════════════════════════════

-- ───────────── 1. scorecard uploads ─────────────
-- PDFs go to a storage bucket (anyone may read — scorecards are public; only admins may upload).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scorecards', 'scorecards', true, 5242880, array['application/pdf'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];
drop policy if exists "scorecards admin upload" on storage.objects;
create policy "scorecards admin upload" on storage.objects for insert to authenticated with check (bucket_id = 'scorecards' and public.is_admin());
drop policy if exists "scorecards admin delete" on storage.objects;
create policy "scorecards admin delete" on storage.objects for delete to authenticated using (bucket_id = 'scorecards' and public.is_admin());

create table if not exists public.lcl_scorecard_uploads (
  id bigint generated always as identity primary key,
  path text not null unique, file_name text,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(), removed boolean not null default false, removed_at timestamptz);
alter table public.lcl_scorecard_uploads enable row level security;   -- reached only through the functions below

create or replace function public.admin_scorecard_add(p_path text, p_name text) returns bigint
language plpgsql security definer set search_path = public as $$
declare k bigint;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_path !~ '^[A-Za-z0-9._-]+\.pdf$' then raise exception 'Invalid file.'; end if;
  insert into public.lcl_scorecard_uploads (path, file_name, uploaded_by) values (p_path, left(p_name, 200), auth.uid()) returning id into k;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'scorecard_upload', jsonb_build_object('id', k, 'file', p_name));
  return k;
end $$;
create or replace function public.admin_scorecard_remove(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.lcl_scorecard_uploads set removed = true, removed_at = now() where id = p_id;
  insert into public.admin_log (admin_id, action, detail) values (auth.uid(), 'scorecard_remove', jsonb_build_object('id', p_id));
end $$;
-- the website's update job (GitHub) reads this list; it holds only file names of public scorecards
create or replace function public.scorecard_queue() returns table (id bigint, path text, file_name text, created_at timestamptz, removed boolean)
language sql stable security definer set search_path = public as $$
  select id, path, file_name, created_at, removed from public.lcl_scorecard_uploads where created_at > now() - interval '30 days' order by id;
$$;
grant execute on function public.scorecard_queue() to anon, authenticated;

-- ───────────── 2. invite a friend ─────────────
create table if not exists public.lcl_invites (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique, created_at timestamptz not null default now());
create table if not exists public.lcl_referrals (
  new_user uuid primary key references public.profiles(id) on delete cascade,
  inviter uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(), rewarded_at timestamptz, paid boolean not null default false);
create index if not exists lcl_referrals_inviter on public.lcl_referrals(inviter);
alter table public.lcl_invites enable row level security;
alter table public.lcl_referrals enable row level security;

-- my link + who I invited
create or replace function public.my_invite() returns jsonb
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.is_active() then return null; end if;
  select code into c from public.lcl_invites where user_id = auth.uid();
  while c is null loop
    c := upper(substr(md5(random()::text || clock_timestamp()::text || auth.uid()::text), 1, 6));
    begin insert into public.lcl_invites (user_id, code) values (auth.uid(), c);
    exception when unique_violation then c := null; end;
  end loop;
  return jsonb_build_object('code', c, 'reward', 2, 'max', 10,
    'earned', (select count(*) from public.lcl_referrals where inviter = auth.uid() and paid),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('name', split_part(coalesce(p.full_name, 'Member'), ' ', 1), 'joined', r.created_at, 'done', r.rewarded_at is not null, 'paid', r.paid) order by r.created_at desc), '[]')
                from public.lcl_referrals r join public.profiles p on p.id = r.new_user where r.inviter = auth.uid()));
end $$;

-- shown on the sign-up page: "Invited by Fahad"
create or replace function public.invite_info(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select split_part(coalesce(p.full_name, 'a friend'), ' ', 1) from public.lcl_invites i join public.profiles p on p.id = i.user_id
  where i.code = upper(trim(p_code)) and not coalesce(p.blocked, false);
$$;
grant execute on function public.invite_info(text) to anon, authenticated;

-- a new member links the invite after signing up (only within 3 days of creating the account, once, never yourself)
create or replace function public.claim_invite(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare inv uuid; mine timestamptz;
begin
  if not public.is_active() then return 'inactive'; end if;
  select user_id into inv from public.lcl_invites where code = upper(trim(p_code));
  if inv is null then return 'unknown'; end if;
  if inv = auth.uid() then return 'self'; end if;
  select created_at into mine from public.profiles where id = auth.uid();
  if mine < now() - interval '3 days' then return 'old'; end if;
  if exists (select 1 from public.predictions where user_id = auth.uid()) then return 'old'; end if;
  insert into public.lcl_referrals (new_user, inviter) values (auth.uid(), inv) on conflict (new_user) do nothing;
  if not found then return 'taken'; end if;
  perform public.lcl_notify(inv, 'tournament', '👋 Your friend joined LCL!',
    split_part(coalesce((select full_name from public.profiles where id = auth.uid()), 'Your friend'), ' ', 1) || ' signed up with your invite. You both get 🪙2 gold after their first prediction.',
    'account.html?tab=rewards', 'ref-join:' || auth.uid(), 'normal');
  return 'ok';
end $$;

-- reward when the invited friend makes the first prediction (max 10 paid invites per fan)
create or replace function public.lcl_ref_reward() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.lcl_referrals; nm text; ok boolean;
begin
  select * into r from public.lcl_referrals where new_user = new.user_id and rewarded_at is null for update;
  if not found then return new; end if;
  ok := (select count(*) from public.lcl_referrals where inviter = r.inviter and paid) < 10
        and exists (select 1 from public.profiles where id = r.inviter and not coalesce(blocked, false));
  update public.lcl_referrals set rewarded_at = now(), paid = ok where new_user = r.new_user;
  if ok then
    perform public.coin_move(r.inviter, 2::numeric, 'referral', null);
    perform public.coin_move(r.new_user, 2::numeric, 'referral', null);
    nm := split_part(coalesce((select full_name from public.profiles where id = r.new_user), 'Your friend'), ' ', 1);
    perform public.lcl_notify(r.inviter, 'tournament', '🎁 Invite reward: +🪙2!', nm || ' made their first prediction. 2 gold coins have been added to your wallet. Invite more friends!', 'account.html?tab=rewards', 'ref-pay:' || r.new_user, 'high');
    perform public.lcl_notify(r.new_user, 'tournament', '🎁 Welcome reward: +🪙2!', 'Thanks for joining LCL with an invite. 2 gold coins have been added to your wallet.', 'account.html?tab=rewards', 'ref-pay:' || r.new_user, 'normal', false);
  end if;
  return new;
exception when others then return new;   -- never block a prediction
end $$;
drop trigger if exists lcl_ref_reward on public.predictions;
create trigger lcl_ref_reward after insert on public.predictions for each row execute function public.lcl_ref_reward();

-- admin view
create or replace function public.admin_invites() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (
    select coalesce(p.full_name, 'Member') name, count(*) n, count(*) filter (where r.paid) paid from public.lcl_referrals r join public.profiles p on p.id = r.inviter group by p.full_name) x);
end $$;

select 'Uploads & invites installed ✓' as result;
