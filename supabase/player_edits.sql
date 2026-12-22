-- LCL: linked players update their own photo and details; an admin approves before anything is published. Safe to run again.
--  • Only a fan with an APPROVED player link can send changes, and only for that player.
--  • Each request (new photo and/or details) waits as "pending"; admins get an alert.
--  • An admin publishes the photo, the details, both, or rejects it; the fan gets an alert.
--  • Published profiles are read by the website for every player page, card and avatar.
-- Needs supabase/player_links.sql first.

create table if not exists public.lcl_player_edits (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  player_key text not null,
  player_name text not null,
  photo_path text,                 -- file in the private "player-photos" bucket: <user id>/<time>.jpg
  info jsonb,                      -- full, district, location, natTeam, role, bat, bowl, jersey, fav, about (published)
  private jsonb,                   -- dob, anniv: never published, used only for birthday / anniversary wishes
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  published text,                  -- what an admin published: photo / info / both
  note text,
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid
);
create index if not exists lcl_player_edits_pending on public.lcl_player_edits (status, requested_at);
alter table public.lcl_player_edits add column if not exists private jsonb;
alter table public.lcl_player_edits enable row level security;

-- private dates (admins only). Approved dates feed lcl_celebrations (the league's birthday/anniversary wishes and rewards).
create table if not exists public.lcl_player_private (
  player_key text primary key,
  name text not null,              -- the name used in the wishes
  dob date, anniv date,
  updated_at timestamptz not null default now()
);
alter table public.lcl_player_private enable row level security;

create table if not exists public.lcl_player_public (
  player_key text primary key,
  photo_path text,
  info jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.lcl_player_public enable row level security;

-- private bucket: fans upload into their own folder; everyone signed in can see only PUBLISHED photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create or replace function public.player_photo_is_public(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lcl_player_public where photo_path = p);
$$;
grant execute on function public.player_photo_is_public(text) to anon, authenticated;

drop policy if exists "player photos: upload own" on storage.objects;
create policy "player photos: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'player-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "player photos: read" on storage.objects;
create policy "player photos: read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'player-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin() or public.player_photo_is_public(name)));
drop policy if exists "player photos: delete" on storage.objects;
create policy "player photos: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'player-photos' and not public.player_photo_is_public(name)
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- the website reads these for every player
create or replace function public.player_public_profiles() returns setof public.lcl_player_public
language sql stable security definer set search_path = public as $$
  select * from public.lcl_player_public;
$$;

-- keep only the fields the website shows, trimmed and length-limited
create or replace function public.lcl_clean_player_info(i jsonb) returns jsonb
language plpgsql immutable as $$
declare o jsonb := '{}'::jsonb; k text; v text;
  lim jsonb := '{"full":60,"district":60,"location":60,"natTeam":4,"role":30,"bat":30,"bowl":40,"jersey":3,"fav":60,"about":300}';
  lbl jsonb := '{"full":"Full name","district":"Home town","location":"Current location","natTeam":"Country","role":"Playing role","bat":"Batting style","bowl":"Bowling style","jersey":"Jersey number","fav":"Favourite cricketer","about":"About me"}';
begin
  if i is null or jsonb_typeof(i) <> 'object' then return null; end if;
  for k in select jsonb_object_keys(lim) loop
    if i ? k then
      v := regexp_replace(trim(coalesce(i ->> k, '')), '\s+', ' ', 'g');
      if length(v) > (lim ->> k)::int then raise exception '% is too long (max % characters).', lbl ->> k, lim ->> k; end if;
      if k = 'jersey' and v <> '' and v !~ '^\d{1,3}$' then raise exception 'Jersey number must be 0–999.'; end if;
      o := o || jsonb_build_object(k, v);
    end if;
  end loop;
  return case when o = '{}'::jsonb then null else o end;
end $$;

-- fan: my requests (latest first)
create or replace function public.my_player_edits() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(e) - 'decided_by' order by e.requested_at desc), '[]'::jsonb)
  from (select * from public.lcl_player_edits where user_id = auth.uid() order by requested_at desc limit 10) e;
$$;

-- fan: send a new photo and/or details. Replaces any request still waiting. Returns photos no longer needed.
drop function if exists public.player_edit_submit(text, jsonb);
create or replace function public.lcl_clean_private(i jsonb) returns jsonb
language plpgsql stable as $$
declare o jsonb := '{}'::jsonb; d date; k text;
begin
  if i is null or jsonb_typeof(i) <> 'object' then return null; end if;
  foreach k in array array['dob', 'anniv'] loop
    if i ? k then
      if coalesce(i ->> k, '') = '' then o := o || jsonb_build_object(k, ''); continue; end if;
      begin d := (i ->> k)::date; exception when others then raise exception 'Please pick a valid date.'; end;
      if k = 'dob' and (d < date '1940-01-01' or d > current_date - interval '8 years') then raise exception 'Please check the date of birth.'; end if;
      if k = 'anniv' and (d < date '1960-01-01' or d > current_date) then raise exception 'Please check the wedding anniversary date.'; end if;
      o := o || jsonb_build_object(k, d::text);
    end if;
  end loop;
  return case when o = '{}'::jsonb then null else o end;
end $$;

create or replace function public.player_edit_submit(p_photo text, p_info jsonb, p_private jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.lcl_player_links; me text; old text[]; inf jsonb := public.lcl_clean_player_info(p_info); prv jsonb := public.lcl_clean_private(p_private);
begin
  if auth.uid() is null or not public.is_active() then raise exception 'Please sign in again.'; end if;
  select * into l from public.lcl_player_links where user_id = auth.uid() and status = 'approved';
  if not found then raise exception 'Link your account to your player first (an admin must approve the link).'; end if;
  p_photo := nullif(trim(coalesce(p_photo, '')), '');
  if p_photo is not null and split_part(p_photo, '/', 1) <> auth.uid()::text then raise exception 'That photo is not yours.'; end if;
  if p_photo is null and inf is null and prv is null then raise exception 'Nothing to send — add a photo or change a detail.'; end if;
  select array_agg(photo_path) filter (where photo_path is not null and photo_path is distinct from p_photo) into old
    from public.lcl_player_edits where user_id = auth.uid() and status = 'pending';
  update public.lcl_player_edits set status = 'cancelled', decided_at = now() where user_id = auth.uid() and status = 'pending';
  insert into public.lcl_player_edits (user_id, player_key, player_name, photo_path, info, private) values (auth.uid(), l.player_key, l.player_name, p_photo, inf, prv);
  select coalesce(full_name, 'A fan') into me from public.profiles where id = auth.uid();
  perform public.lcl_notify(a.id, 'website', '🖼️ Player profile update', me || ' sent ' ||
      case when p_photo is not null and (inf is not null or prv is not null) then 'a new photo and details' when p_photo is not null then 'a new photo' else 'new details' end
      || ' for ' || l.player_name || '. Check it on the Admin page.',
    '#/admin', 'pedit:' || auth.uid() || ':' || extract(epoch from now())::bigint, 'normal', true, 'auto')
  from public.profiles a where a.role = 'admin' and not coalesce(a.blocked, false);
  return jsonb_build_object('stale', coalesce(to_jsonb(old), '[]'::jsonb));
end $$;

create or replace function public.player_edit_cancel(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare ph text;
begin
  update public.lcl_player_edits set status = 'cancelled', decided_at = now() where id = p_id and user_id = auth.uid() and status = 'pending' returning photo_path into ph;
  return ph;
end $$;

-- admin: requests with the fan's name and what is published now
drop function if exists public.admin_player_edits();
create or replace function public.admin_player_edits() returns table (id bigint, user_id uuid, full_name text, mobile text, player_key text, player_name text,
  photo_path text, info jsonb, private jsonb, status text, published text, note text, requested_at timestamptz, decided_at timestamptz, cur_photo text, cur_info jsonb, cur_private jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select e.id, e.user_id, p.full_name, p.mobile, e.player_key, e.player_name, e.photo_path, e.info, e.private, e.status, e.published, e.note,
      e.requested_at, e.decided_at, c.photo_path, c.info, (select jsonb_build_object('dob', v.dob, 'anniv', v.anniv) from public.lcl_player_private v where v.player_key = e.player_key)
    from public.lcl_player_edits e left join public.profiles p on p.id = e.user_id left join public.lcl_player_public c on c.player_key = e.player_key
    where e.status <> 'cancelled' and (e.status = 'pending' or e.decided_at > now() - interval '30 days')
    order by (e.status = 'pending') desc, e.requested_at desc limit 100;
end $$;

-- keep the league's wish list (lcl_celebrations: MM-DD, kind, name) in step with a player's private dates
create or replace function public.lcl_sync_celebrations(p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare v public.lcl_player_private; old text;
begin
  if to_regclass('public.lcl_celebrations') is null then return; end if;
  select * into v from public.lcl_player_private where player_key = p_key; if not found then return; end if;
  delete from public.lcl_celebrations where name = v.name;
  if v.dob is not null then insert into public.lcl_celebrations (md, kind, name) values (to_char(v.dob, 'MM-DD'), 'bday', v.name) on conflict do nothing; end if;
  if v.anniv is not null then insert into public.lcl_celebrations (md, kind, name) values (to_char(v.anniv, 'MM-DD'), 'anniv', v.name) on conflict do nothing; end if;
end $$;

-- everyone: today's wishes (names only — no dates or years are ever returned)
create or replace function public.celebrations_today() returns table (kind text, name text)
language sql stable security definer set search_path = public as $$
  select kind, name from public.lcl_celebrations where md = to_char(now() at time zone 'Asia/Kolkata', 'MM-DD') order by kind, name;
$$;
grant execute on function public.celebrations_today() to anon, authenticated;

-- admin: publish the photo and/or details, or reject (both false)
create or replace function public.admin_player_edit_decide(p_id bigint, p_photo boolean, p_info boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare e public.lcl_player_edits; ph boolean; inf boolean; what text;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into e from public.lcl_player_edits where id = p_id and status = 'pending';
  if not found then raise exception 'That request was already handled.'; end if;
  ph := coalesce(p_photo, false) and e.photo_path is not null; inf := coalesce(p_info, false) and (e.info is not null or e.private is not null);
  what := case when ph and inf then 'both' when ph then 'photo' when inf then 'info' end;
  if inf and e.private is not null then
    -- private dates: kept for admins, and the wish lists updated (dates are never shown on the website)
    insert into public.lcl_player_private as v (player_key, name, dob, anniv)
    values (e.player_key, coalesce(nullif(e.info ->> 'full', ''), (select info ->> 'full' from public.lcl_player_public where player_key = e.player_key), e.player_name),
            nullif(e.private ->> 'dob', '')::date, nullif(e.private ->> 'anniv', '')::date)
    on conflict (player_key) do update set name = excluded.name,
      dob = case when e.private ? 'dob' then excluded.dob else v.dob end, anniv = case when e.private ? 'anniv' then excluded.anniv else v.anniv end, updated_at = now();
    perform public.lcl_sync_celebrations(e.player_key);
  end if;
  if what is not null and (ph or e.info is not null) then
    insert into public.lcl_player_public as c (player_key, photo_path, info, updated_at)
    values (e.player_key, case when ph then e.photo_path end, case when inf then coalesce(e.info, '{}'::jsonb) else '{}'::jsonb end, now())
    on conflict (player_key) do update set photo_path = case when ph then e.photo_path else c.photo_path end,
      info = case when inf and e.info is not null then c.info || e.info else c.info end, updated_at = now();
  end if;
  update public.lcl_player_edits set status = case when what is null then 'rejected' else 'approved' end, published = what,
    note = nullif(trim(coalesce(p_note, '')), ''), decided_at = now(), decided_by = auth.uid() where id = p_id;
  perform public.lcl_notify(e.user_id, 'website',
    case when what is null then 'Profile update not approved' else '✅ Your player profile is updated' end,
    case when what is null then 'Your update for ' || e.player_name || ' was not approved.'
         when what = 'both' or (what = 'photo' and e.info is null) or (what = 'info' and e.photo_path is null) then 'Your changes to ' || e.player_name || ' are now live on the LCL website.'
         when what = 'photo' then 'Your new photo is live. Your other details were not approved.'
         else 'Your new details are live. Your photo was not approved.' end || coalesce(' ' || nullif(trim(coalesce(p_note, '')), ''), ''),
    '#/profile', 'peditdone:' || e.id, 'normal', true, 'auto');
end $$;

revoke all on function public.admin_player_edits(), public.admin_player_edit_decide(bigint, boolean, boolean, text),
  public.my_player_edits(), public.player_edit_submit(text, jsonb, jsonb), public.player_edit_cancel(bigint), public.lcl_sync_celebrations(text) from public, anon;
grant execute on function public.admin_player_edits(), public.admin_player_edit_decide(bigint, boolean, boolean, text),
  public.my_player_edits(), public.player_edit_submit(text, jsonb, jsonb), public.player_edit_cancel(bigint) to authenticated;
grant execute on function public.player_public_profiles() to anon, authenticated;
select 'Player profile updates installed ✓' as result;
