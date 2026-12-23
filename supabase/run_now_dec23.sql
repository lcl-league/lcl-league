-- LCL: paste ALL of this into Supabase → SQL Editor and press Run. Safe to run again.
-- Part 1: campaigns + Family Corner
-- LCL: Campaigns (support pop-ups + floating buttons made on the Admin page) and the LCL Family Corner
-- (members' and friends' YouTube / Instagram channels). Safe to run again.

-- ---------------------------------------------------------------- campaigns
create table if not exists public.lcl_campaigns (
  id bigint generated always as identity primary key,
  title text not null check (length(title) between 2 and 200),
  body text not null default '' check (length(body) <= 6000),
  lang text not null default 'en' check (lang in ('en', 'ml')),
  theme text not null default 'pink' check (theme in ('pink', 'gold', 'blue', 'green')),
  icon text not null default '❤️',
  button_text text not null default 'Open',
  url text not null check (url ~* '^https?://'),
  share_text text not null default '',   -- share button label; empty = no share button
  later_text text not null default 'Later',
  fab_label text not null default '',    -- floating button label; empty = no floating button
  popup boolean not null default true,   -- show as a pop-up after sign-in
  daily boolean not null default true,   -- true: once a day per browser; false: only once per browser
  active boolean not null default true,
  sort int not null default 0,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  views int not null default 0, clicks int not null default 0, shares int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.lcl_campaigns enable row level security;   -- read only through the functions below

create or replace function public.active_campaigns() returns table (id bigint, title text, body text, lang text, theme text, icon text,
  button_text text, url text, share_text text, later_text text, fab_label text, popup boolean, daily boolean, sort int, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, c.body, c.lang, c.theme, c.icon, c.button_text, c.url, c.share_text, c.later_text, c.fab_label, c.popup, c.daily, c.sort, c.updated_at
  from public.lcl_campaigns c where c.active and c.starts_at <= now() and (c.ends_at is null or c.ends_at > now())
  order by c.sort, c.id $$;

create or replace function public.campaign_hit(p_id bigint, p_kind text) returns void
language sql security definer set search_path = public as $$
  update public.lcl_campaigns set views = views + (p_kind = 'view')::int, clicks = clicks + (p_kind = 'click')::int,
    shares = shares + (p_kind = 'share')::int where id = p_id and active $$;

create or replace function public.admin_campaigns() returns setof public.lcl_campaigns
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select * from public.lcl_campaigns order by active desc, sort, id desc;
end $$;

create or replace function public.admin_campaign_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint := nullif(p->>'id', '')::bigint;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if v is null then
    insert into public.lcl_campaigns (title, body, lang, theme, icon, button_text, url, share_text, later_text, fab_label, popup, daily, active, sort, starts_at, ends_at)
    values (trim(p->>'title'), coalesce(p->>'body', ''), coalesce(p->>'lang', 'en'), coalesce(p->>'theme', 'pink'), coalesce(nullif(p->>'icon', ''), '❤️'),
      coalesce(nullif(trim(p->>'button_text'), ''), 'Open'), trim(p->>'url'), coalesce(p->>'share_text', ''), coalesce(nullif(trim(p->>'later_text'), ''), 'Later'),
      coalesce(p->>'fab_label', ''), coalesce((p->>'popup')::boolean, true), coalesce((p->>'daily')::boolean, true), coalesce((p->>'active')::boolean, true),
      coalesce((p->>'sort')::int, 0), coalesce(nullif(p->>'starts_at', '')::timestamptz, now()), nullif(p->>'ends_at', '')::timestamptz)
    returning id into v;
  else
    update public.lcl_campaigns set title = trim(p->>'title'), body = coalesce(p->>'body', ''), lang = coalesce(p->>'lang', lang), theme = coalesce(p->>'theme', theme),
      icon = coalesce(nullif(p->>'icon', ''), icon), button_text = coalesce(nullif(trim(p->>'button_text'), ''), button_text), url = trim(p->>'url'),
      share_text = coalesce(p->>'share_text', ''), later_text = coalesce(nullif(trim(p->>'later_text'), ''), later_text), fab_label = coalesce(p->>'fab_label', ''),
      popup = coalesce((p->>'popup')::boolean, popup), daily = coalesce((p->>'daily')::boolean, daily), active = coalesce((p->>'active')::boolean, active),
      sort = coalesce((p->>'sort')::int, sort), starts_at = coalesce(nullif(p->>'starts_at', '')::timestamptz, starts_at), ends_at = nullif(p->>'ends_at', '')::timestamptz,
      updated_at = now()
    where id = v;
  end if;
  return v;
end $$;

create or replace function public.admin_campaign_delete(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  delete from public.lcl_campaigns where id = p_id;
end $$;

-- ---------------------------------------------------------------- Family Corner channels
create table if not exists public.lcl_channels (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 2 and 80),
  relation text not null default 'player' check (relation in ('player', 'friend', 'family')),
  player_name text not null default '',   -- LCL player name, to link the player's page and photo
  team text not null default '',
  note text not null default '',          -- e.g. "Friend of Anson"
  about text not null default '' check (length(about) <= 600),
  url text not null check (url ~* '^https?://'),
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.lcl_channels enable row level security;

create or replace function public.public_channels() returns table (id bigint, name text, relation text, player_name text, team text, note text, about text, url text, sort int)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.relation, c.player_name, c.team, c.note, c.about, c.url, c.sort from public.lcl_channels c where c.active order by c.sort, c.id $$;

create or replace function public.admin_channels() returns setof public.lcl_channels
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query select * from public.lcl_channels order by active desc, sort, id;
end $$;

create or replace function public.admin_channel_save(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint := nullif(p->>'id', '')::bigint;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if v is null then
    insert into public.lcl_channels (name, relation, player_name, team, note, about, url, sort, active)
    values (trim(p->>'name'), coalesce(p->>'relation', 'player'), coalesce(trim(p->>'player_name'), ''), coalesce(trim(p->>'team'), ''), coalesce(trim(p->>'note'), ''),
      coalesce(trim(p->>'about'), ''), trim(p->>'url'), coalesce((p->>'sort')::int, 0), coalesce((p->>'active')::boolean, true))
    returning id into v;
  else
    update public.lcl_channels set name = trim(p->>'name'), relation = coalesce(p->>'relation', relation), player_name = coalesce(trim(p->>'player_name'), ''),
      team = coalesce(trim(p->>'team'), ''), note = coalesce(trim(p->>'note'), ''), about = coalesce(trim(p->>'about'), ''), url = trim(p->>'url'),
      sort = coalesce((p->>'sort')::int, sort), active = coalesce((p->>'active')::boolean, active)
    where id = v;
  end if;
  return v;
end $$;

create or replace function public.admin_channel_delete(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  delete from public.lcl_channels where id = p_id;
end $$;

grant execute on function public.active_campaigns(), public.campaign_hit(bigint, text), public.public_channels() to anon, authenticated;
grant execute on function public.admin_campaigns(), public.admin_campaign_save(jsonb), public.admin_campaign_delete(bigint),
  public.admin_channels(), public.admin_channel_save(jsonb), public.admin_channel_delete(bigint) to authenticated;

-- ---------------------------------------------------------------- first entries (only added once)
insert into public.lcl_campaigns (title, body, lang, theme, icon, button_text, url, share_text, later_text, fab_label, popup, daily, sort)
select E'ഒരു ചെറിയ സഹായം...\nവലിയൊരു പ്രതീക്ഷ!',
E'# പ്രിയപ്പെട്ട LCL കുടുംബാംഗങ്ങളേ, ❤️\n\nഇന്ന് ക്രിക്കറ്റിനപ്പുറം ഒരു നല്ല കാര്യത്തിനായി നമുക്ക് ഒരുമിക്കാം.\n\nനമ്മുടെ പ്രിയ സുഹൃത്ത് ആൻസന്റെ സുഹൃത്തായ **നസ്രിയ അഷ്\u200cറഫ്** ജന്മനാ SMA (Spinal Muscular Atrophy) എന്ന രോഗം ബാധിച്ച് നടക്കാൻ സാധിക്കാത്ത അവസ്ഥയിലാണ്.\n\nജീവിതത്തിലെ പ്രതിസന്ധികൾക്കിടയിലും നസ്രിയ സ്വന്തമായി ഒരു യൂട്യൂബ് ചാനൽ ആരംഭിച്ചിട്ടുണ്ട്. ❤️\n\nനമുക്ക് എല്ലാവർക്കും സാമ്പത്തികമായി സഹായിക്കാൻ കഴിഞ്ഞെന്നുവരില്ല.\nപക്ഷേ, നമ്മുടെ വിലപ്പെട്ട സമയത്തിൽ നിന്ന് ഏതാനും മിനിറ്റുകൾ മാറ്റിവെച്ചാൽ നസ്രിയയ്ക്ക് വലിയൊരു പിന്തുണ നൽകാൻ സാധിക്കും.\n\n- നസ്രിയയുടെ യൂട്യൂബ് ചാനൽ സബ്\u200cസ്\u200cക്രൈബ് ചെയ്യുക.\n- വീഡിയോകൾ കാണുകയും പ്രോത്സാഹിപ്പിക്കുകയും ചെയ്യുക.\n- സുഹൃത്തുക്കൾക്കും കുടുംബാംഗങ്ങൾക്കും ചാനൽ ഷെയർ ചെയ്യുക.\n- കൂടുതൽ ആളുകളിലേക്ക് ഈ സന്ദേശം എത്തിക്കുക.\n\nനമ്മുടെ ഓരോരുത്തരുടെയും ചെറിയ പിന്തുണ നസ്രിയയുടെ ചാനൽ വളരാനും ഭാവിയിൽ അതിലൂടെ വരുമാനം നേടാനുമുള്ള അവസരങ്ങൾ സൃഷ്ടിക്കും.\n\n> ക്രിക്കറ്റ് കളിക്കളത്തിൽ നമ്മൾ ഒരു ടീമാണ്...\n> ജീവിതത്തിലും നമുക്ക് ഒരുമിച്ച് നിൽക്കാം! ❤️\n\n~ നമ്മുടെ ഒരു സബ്\u200cസ്\u200cക്രിപ്ഷൻ...\n~ നസ്രിയയുടെ നാളെയിലേക്കുള്ള ഒരു പ്രതീക്ഷയാകട്ടെ! ❤️',
  'ml', 'pink', '❤️', E'സബ്\u200cസ്\u200cക്രൈബ് ചെയ്ത് പിന്തുണയ്ക്കൂ ❤️', 'https://youtube.com/@noufinesriscreationzz7206',
  'സുഹൃത്തുക്കൾക്ക് ഷെയർ ചെയ്യൂ', 'പിന്നീട് നോക്കാം', 'ഒരു സുഹൃത്തിനെ സഹായിക്കാം', true, true, 1
where not exists (select 1 from public.lcl_campaigns where url = 'https://youtube.com/@noufinesriscreationzz7206');

insert into public.lcl_channels (name, relation, player_name, team, note, about, url, sort)
select 'Gokul Subhash', 'player', 'Gokul Subhash', 'KKR', '', 'Our own LCL player — please subscribe and support!', 'https://youtube.com/@gokulsubhash', 1
where not exists (select 1 from public.lcl_channels where url = 'https://youtube.com/@gokulsubhash');
insert into public.lcl_channels (name, relation, player_name, team, note, about, url, sort)
select 'Nazriya Ashraf', 'friend', '', '', 'Friend of Anson', 'Nazriya started her own YouTube channel. A subscribe, a view and a share mean a lot ❤️', 'https://youtube.com/@noufinesriscreationzz7206', 2
where not exists (select 1 from public.lcl_channels where url = 'https://youtube.com/@noufinesriscreationzz7206');

-- Part 2: milestone alerts for admins
-- LCL: tell every admin when a player reaches a career milestone (runs, wickets, fours, sixes, matches).
-- Every 10 minutes Supabase reads data/milestones.json from the website (written when scorecards are imported).
-- The first run only remembers the milestones that already exist, so nobody gets old alerts. Safe to run again.
create extension if not exists pg_net with schema extensions;
create table if not exists public.lcl_milestone_seen (id text primary key, seen_at timestamptz not null default now());
alter table public.lcl_milestone_seen enable row level security;
create table if not exists public.lcl_milestone_state (id int primary key default 1 check (id = 1), req bigint, primed boolean not null default false, last_run timestamptz, last_note text);
alter table public.lcl_milestone_state enable row level security;
insert into public.lcl_milestone_state (id) values (1) on conflict do nothing;

create or replace function public.lcl_milestones_check() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare s public.lcl_milestone_state; st int; body text; feed jsonb; fresh jsonb; n int := 0; ttl text; msg text; note text := 'waiting for the file';
begin
  select * into s from public.lcl_milestone_state where id = 1;
  if s.req is not null then
    select status_code, content into st, body from net._http_response where id = s.req;
    if st = 200 then
      feed := body::jsonb;
      select coalesce(jsonb_agg(a order by a->>'d' desc, (a->>'v')::int desc), '[]'::jsonb) into fresh
        from jsonb_array_elements(coalesce(feed->'achieved', '[]'::jsonb)) a
        where not exists (select 1 from public.lcl_milestone_seen x where x.id = a->>'id');
      n := jsonb_array_length(fresh);
      insert into public.lcl_milestone_seen (id) select a->>'id' from jsonb_array_elements(fresh) a on conflict do nothing;
      if n > 0 and s.primed then
        if n = 1 then
          ttl := '🎉 Milestone: ' || (fresh->0->>'n') || ' — ' || (fresh->0->>'v') || ' ' || (fresh->0->>'label');
          msg := (fresh->0->>'n') || ' reached ' || (fresh->0->>'v') || ' career ' || (fresh->0->>'label') || coalesce(' in ' || nullif(fresh->0->>'vs', ''), '') || '. Make a poster or congratulate them!';
        else
          ttl := '🎉 ' || n || ' new player milestones';
          select string_agg((a->>'n') || ' ' || (a->>'v') || ' ' || (a->>'label'), ', ') into msg from (select a from jsonb_array_elements(fresh) a limit 4) z;
          if n > 4 then msg := msg || ' and ' || (n - 4) || ' more'; end if;
        end if;
        perform public.lcl_notify(p.id, 'website', ttl, msg, '#/milestones', 'milestone:' || p.id || ':' || md5(fresh::text), 'normal', true, 'auto')
          from public.profiles p where p.role::text = 'admin' and not coalesce(p.blocked, false);
        note := n || ' new milestone(s), admins told';
      else
        note := case when s.primed then 'nothing new' else 'first run: remembered ' || n || ' existing milestones' end;
      end if;
      update public.lcl_milestone_state set primed = true where id = 1;
    elsif st is not null then note := 'file not found (' || st || ')';
    end if;
  end if;
  update public.lcl_milestone_state set req = net.http_get('https://lcl-league.github.io/lcl-league/data/milestones.json?t=' || extract(epoch from now())::bigint),
    last_run = now(), last_note = note where id = 1;
  return note;
end $$;
revoke all on function public.lcl_milestones_check() from public, anon, authenticated;

select cron.unschedule('lcl-milestones') where exists (select 1 from cron.job where jobname = 'lcl-milestones');
select cron.schedule('lcl-milestones', '4-59/10 * * * *', 'select public.lcl_milestones_check()');
select public.lcl_milestones_check();
select 'Milestone alerts for admins installed ✓' as result;
