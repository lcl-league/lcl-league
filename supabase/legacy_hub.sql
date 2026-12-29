-- 56 — LCL Legacy Hub: Breaking News / History to Watch announcements with admin approval, settings and an audit trail.
-- Statistics come from the website's scorecards (data/legacy.json); this stores only what admins write, approve and publish.
create table if not exists public.lcl_legacy_posts (
  id bigint generated always as identity primary key,
  key text unique,                                   -- one post per achievement (no duplicates)
  kind text not null check (kind in ('breaking','milestone','record','fastest','first','tournament','hof','watch')),
  title text not null, body text not null,           -- body = the WhatsApp-ready text
  card jsonb not null default '{}',                  -- poster data (big number, line, details)
  player_key text,                                   -- who it is about; NEVER sent to members for 'watch' posts
  status text not null default 'draft' check (status in ('draft','approved','published','archived')),
  featured boolean not null default false,           -- Achievement of the Week
  created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), published_at timestamptz);
create table if not exists public.lcl_legacy_audit (id bigint generated always as identity primary key, post bigint, who uuid default auth.uid(),
  action text, before jsonb, at timestamptz not null default now());
create table if not exists public.lcl_legacy_settings (id int primary key default 1 check (id = 1), s jsonb not null default '{}');
insert into public.lcl_legacy_settings (id, s) values (1, '{"watch":{"r":25,"w":3,"s6":5,"m":2}}') on conflict do nothing;
alter table public.lcl_legacy_posts enable row level security; alter table public.lcl_legacy_audit enable row level security;
alter table public.lcl_legacy_settings enable row level security;

-- members: published posts only; a History to Watch post never carries who it is about
create or replace function public.legacy_public() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'posts', coalesce((select jsonb_agg(case when p.kind = 'watch' then jsonb_build_object('id', p.id, 'kind', p.kind, 'title', p.title, 'body', p.body, 'card', p.card - 'k' - 'n' - 'team' - 'photo', 'published_at', p.published_at, 'featured', p.featured)
      else jsonb_build_object('id', p.id, 'kind', p.kind, 'title', p.title, 'body', p.body, 'card', p.card, 'player_key', p.player_key, 'published_at', p.published_at, 'featured', p.featured) end order by p.published_at desc)
      from public.lcl_legacy_posts p where p.status = 'published'), '[]'),
    'settings', (select s - 'watch' from public.lcl_legacy_settings where id = 1)) $$;

create or replace function public.admin_legacy_list() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object('posts', (select coalesce(jsonb_agg(to_jsonb(p) - 'created_by' order by p.updated_at desc), '[]') from public.lcl_legacy_posts p),
    'settings', (select s from public.lcl_legacy_settings where id = 1),
    'audit', (select coalesce(jsonb_agg(jsonb_build_object('post', a.post, 'action', a.action, 'at', a.at, 'by', coalesce(pr.full_name, 'Admin')) order by a.at desc), '[]')
      from (select * from public.lcl_legacy_audit order by at desc limit 60) a left join public.profiles pr on pr.id = a.who));
end $$;

-- create / edit / approve / publish / archive (p = {id?, key, kind, title, body, card, player_key, status, featured})
create or replace function public.admin_legacy_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare i bigint := nullif(p->>'id', '')::bigint; old public.lcl_legacy_posts; st text := coalesce(p->>'status', 'draft');
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if st not in ('draft','approved','published','archived') then raise exception 'Unknown status.'; end if;
  if i is null then
    if p->>'key' is not null and exists (select 1 from public.lcl_legacy_posts where key = p->>'key') then
      raise exception 'There is already a post for this achievement — open it from the list instead.'; end if;
    if st = 'published' then raise exception 'Approve the announcement first, then publish it.'; end if;
    insert into public.lcl_legacy_posts (key, kind, title, body, card, player_key, status)
    values (nullif(p->>'key', ''), coalesce(p->>'kind', 'breaking'), p->>'title', p->>'body', coalesce(p->'card', '{}'), nullif(p->>'player_key', ''), st) returning id into i;
    insert into public.lcl_legacy_audit (post, action) values (i, 'created as ' || st);
    return i;
  end if;
  select * into old from public.lcl_legacy_posts where id = i for update;
  if old.id is null then raise exception 'Post not found.'; end if;
  if st = 'published' and old.status not in ('approved','published') then raise exception 'Approve the announcement first, then publish it.'; end if;
  if coalesce((p->>'featured')::boolean, false) then update public.lcl_legacy_posts set featured = false where featured and id <> i; end if;
  update public.lcl_legacy_posts set title = coalesce(p->>'title', title), body = coalesce(p->>'body', body), card = coalesce(p->'card', card),
    player_key = case when p ? 'player_key' then nullif(p->>'player_key', '') else player_key end, status = st,
    featured = coalesce((p->>'featured')::boolean, featured), updated_at = now(),
    published_at = case when st = 'published' and old.status <> 'published' then now() else published_at end where id = i;
  insert into public.lcl_legacy_audit (post, action, before) values (i, case when st <> old.status then old.status || ' → ' || st else 'edited' end, to_jsonb(old));
  return i;
end $$;

create or replace function public.admin_legacy_settings(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.lcl_legacy_settings set s = s || p where id = 1;
  insert into public.lcl_legacy_audit (action, before) values ('settings changed', p);
end $$;
revoke all on function public.admin_legacy_list(), public.admin_legacy_save(jsonb), public.admin_legacy_settings(jsonb) from public, anon;
grant execute on function public.legacy_public() to anon, authenticated;
grant execute on function public.admin_legacy_list(), public.admin_legacy_save(jsonb), public.admin_legacy_settings(jsonb) to authenticated;
select 'Legacy Hub ready ✓';
