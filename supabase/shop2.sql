-- LCL Gold shop, bigger: badges, profile banners, chat bubbles, team fan packs; gifts, selling back, trades, and a showcase on player pages.
-- Everything is just for fun: no advantage in predictions, fantasy or battles, and Gold has no cash value. Safe to run again.

-- ───────── catalog: more kinds, and how each item looks (meta) ─────────
alter table public.lcl_looks_catalog add column if not exists meta jsonb not null default '{}'::jsonb;
alter table public.lcl_looks_catalog add column if not exists hidden boolean not null default false;     -- parts of a fan pack (not sold alone)
alter table public.lcl_looks_catalog drop constraint if exists lcl_looks_catalog_kind_check;
alter table public.lcl_looks_catalog add constraint lcl_looks_catalog_kind_check check (kind in ('frame', 'title', 'color', 'badge', 'banner', 'bubble', 'pack'));
alter table public.lcl_looks_worn add column if not exists badge text;
alter table public.lcl_looks_worn add column if not exists banner text;
alter table public.lcl_looks_worn add column if not exists bubble text;
alter table public.lcl_looks_worn add column if not exists showcase boolean not null default true;
alter table public.lcl_looks_owned add column if not exists came text not null default 'bought';     -- bought, gift, trade, pack

insert into public.lcl_looks_catalog (item, kind, name, price, sort, meta) values
 -- the first 12 (unchanged prices) now carry their colours
 ('frame_gold', 'frame', 'Gold frame', 10, 1, '{"ring":"#f5b942"}'), ('frame_fire', 'frame', 'Fire frame', 15, 2, '{"ring":"#ff6a2b"}'), ('frame_ocean', 'frame', 'Ocean frame', 15, 3, '{"ring":"#36b6ff"}'), ('frame_neon', 'frame', 'Neon frame', 20, 4, '{"ring":"#c45bff"}'),
 ('frame_silver', 'frame', 'Silver frame', 8, 5, '{"ring":"#cfd6e3"}'), ('frame_emerald', 'frame', 'Emerald frame', 15, 6, '{"ring":"#22c55e"}'), ('frame_rainbow', 'frame', 'Rainbow frame', 30, 7, '{"ring":"#ff5bd1","ring2":"#5cc8ff"}'), ('frame_diamond', 'frame', 'Diamond frame', 40, 8, '{"ring":"#9be7ff","ring2":"#ffffff"}'),
 ('title_superfan', 'title', 'Super Fan', 10, 1, '{}'), ('title_12th', 'title', '12th Man', 15, 2, '{}'), ('title_captain', 'title', 'Captain''s Pick', 20, 3, '{}'), ('title_legend', 'title', 'LCL Legend Fan', 25, 4, '{}'),
 ('title_digit', 'title', 'Digit Master', 15, 5, '{}'), ('title_freehit', 'title', 'Free Hit King', 15, 6, '{}'), ('title_quiz', 'title', 'Quiz Genius', 15, 7, '{}'), ('title_hattrick', 'title', 'Hat-trick Hero', 20, 8, '{}'), ('title_goat', 'title', 'Stadium GOAT', 35, 9, '{}'),
 ('color_gold', 'color', 'Gold name', 8, 1, '{"hex":"#f5b942"}'), ('color_sky', 'color', 'Sky name', 8, 2, '{"hex":"#5cc8ff"}'), ('color_pink', 'color', 'Pink name', 8, 3, '{"hex":"#ff7ab8"}'), ('color_green', 'color', 'Green name', 8, 4, '{"hex":"#4fdc8b"}'),
 ('color_orange', 'color', 'Orange name', 8, 5, '{"hex":"#ff9a3c"}'), ('color_violet', 'color', 'Violet name', 8, 6, '{"hex":"#b98cff"}'), ('color_red', 'color', 'Red name', 8, 7, '{"hex":"#ff5c5c"}'), ('color_rainbow', 'color', 'Rainbow name', 25, 8, '{"hex":"#ff7ab8","grad":"linear-gradient(90deg,#ff5c5c,#f5b942,#4fdc8b,#5cc8ff,#b98cff)"}'),
 -- badges: a small icon next to your name
 ('badge_fire', 'badge', 'On Fire', 6, 1, '{"emoji":"🔥"}'), ('badge_bat', 'badge', 'Bat Lover', 6, 2, '{"emoji":"🏏"}'), ('badge_target', 'badge', 'Wicket Hunter', 6, 3, '{"emoji":"🎯"}'), ('badge_star', 'badge', 'Star', 8, 4, '{"emoji":"⭐"}'),
 ('badge_lion', 'badge', 'Lion Heart', 10, 5, '{"emoji":"🦁"}'), ('badge_brain', 'badge', 'Quiz Brain', 10, 6, '{"emoji":"🧠"}'), ('badge_mic', 'badge', 'Commentator', 8, 7, '{"emoji":"🎙️"}'), ('badge_rocket', 'badge', 'Rocket', 10, 8, '{"emoji":"🚀"}'),
 ('badge_elephant', 'badge', 'Kerala Tusker', 12, 9, '{"emoji":"🐘"}'), ('badge_crown', 'badge', 'Crown', 15, 10, '{"emoji":"👑"}'), ('badge_diamond', 'badge', 'Diamond', 20, 11, '{"emoji":"💎"}'),
 -- banners: the background of your profile header
 ('banner_stadium', 'banner', 'Stadium Night', 12, 1, '{"bg":"linear-gradient(135deg,#0b1a3d,#1d3f8f 55%,#0b1a3d)"}'), ('banner_sunset', 'banner', 'Sunset', 12, 2, '{"bg":"linear-gradient(135deg,#ff7a45,#ff3d77 50%,#6a2c91)"}'),
 ('banner_kerala', 'banner', 'Kerala Green', 12, 3, '{"bg":"linear-gradient(135deg,#0f5132,#1f9d55 55%,#b7e36b)"}'), ('banner_ocean', 'banner', 'Arabian Sea', 12, 4, '{"bg":"linear-gradient(135deg,#023e8a,#0096c7 55%,#90e0ef)"}'),
 ('banner_lightning', 'banner', 'Lightning', 15, 5, '{"bg":"linear-gradient(135deg,#1a1a2e,#3a0ca3 45%,#f5b942)"}'), ('banner_galaxy', 'banner', 'Galaxy', 18, 6, '{"bg":"radial-gradient(circle at 30% 30%,#7b2ff7,#1b1035 60%,#05030f)"}'),
 ('banner_gold', 'banner', 'Royal Gold', 20, 7, '{"bg":"linear-gradient(135deg,#3b2a05,#b8860b 45%,#f5d27a)"}'),
 -- chat bubbles: how your messages look in the Challenge Arena chat
 ('bubble_gold', 'bubble', 'Gold bubble', 8, 1, '{"bg":"rgba(245,185,66,.22)","ring":"#f5b942"}'), ('bubble_ocean', 'bubble', 'Ocean bubble', 8, 2, '{"bg":"rgba(54,182,255,.2)","ring":"#36b6ff"}'),
 ('bubble_neon', 'bubble', 'Neon bubble', 10, 3, '{"bg":"rgba(196,91,255,.2)","ring":"#c45bff"}'), ('bubble_fire', 'bubble', 'Fire bubble', 10, 4, '{"bg":"rgba(255,106,43,.2)","ring":"#ff6a2b"}'),
 ('bubble_mint', 'bubble', 'Mint bubble', 8, 5, '{"bg":"rgba(79,220,139,.18)","ring":"#4fdc8b"}')
on conflict (item) do update set kind = excluded.kind, name = excluded.name, price = excluded.price, sort = excluded.sort, meta = excluded.meta, hidden = false;

-- team fan packs: a frame, a fan title and a name colour in the team's colours (no logos), cheaper than three items
do $$
declare t record; n int := 0;
begin
  for t in select * from (values
    ('csk', 'Chennai Super Kings', 'CSK', '#f9cd05', '#1c3f94'), ('mi', 'Mumbai Indians', 'MI', '#2f7de1', '#d1ab3e'), ('rcb', 'Royal Challengers Bangalore', 'RCB', '#e0282e', '#c8a756'),
    ('kkr', 'Kolkata Knight Riders', 'KKR', '#7a4fc4', '#d9b84a'), ('srh', 'Sunrisers Hyderabad', 'SRH', '#ff7a1a', '#1b1b1b'), ('dc', 'Delhi Capitals', 'DC', '#2b62d9', '#ef1b23'),
    ('rr', 'Rajasthan Royals', 'RR', '#ea1a85', '#254aa5'), ('pbks', 'Punjab Kings', 'PBKS', '#e5333f', '#c9ccd1'), ('gt', 'Gujarat Titans', 'GT', '#c8a756', '#1b2a4a'), ('lsg', 'Lucknow Super Giants', 'LSG', '#3aa0ff', '#c2185b')) z(k, nm, code, c1, c2) loop
    n := n + 1;
    insert into public.lcl_looks_catalog (item, kind, name, price, sort, meta, hidden) values
      ('frame_t_' || t.k, 'frame', t.code || ' fan frame', 6, 100 + n, jsonb_build_object('ring', t.c1, 'ring2', t.c2, 'pack', 'pack_' || t.k), true),
      ('title_t_' || t.k, 'title', t.code || ' Ultra', 6, 100 + n, jsonb_build_object('pack', 'pack_' || t.k), true),
      ('color_t_' || t.k, 'color', t.code || ' colours', 6, 100 + n, jsonb_build_object('hex', t.c1, 'pack', 'pack_' || t.k), true),
      ('pack_' || t.k, 'pack', t.nm || ' fan pack', 18, n, jsonb_build_object('c1', t.c1, 'c2', t.c2, 'code', t.code, 'team', upper(t.nm),
        'items', jsonb_build_array('frame_t_' || t.k, 'title_t_' || t.k, 'color_t_' || t.k)), false)
    on conflict (item) do update set kind = excluded.kind, name = excluded.name, price = excluded.price, sort = excluded.sort, meta = excluded.meta, hidden = excluded.hidden;
  end loop;
end $$;

-- ───────── what I have ─────────
create table if not exists public.lcl_looks_trades (id bigint generated always as identity primary key, from_uid uuid not null references public.profiles(id) on delete cascade,
  to_uid uuid not null references public.profiles(id) on delete cascade, give text not null references public.lcl_looks_catalog(item), want text not null references public.lcl_looks_catalog(item),
  note text, status text not null default 'open' check (status in ('open', 'accepted', 'declined', 'cancelled', 'expired')), at timestamptz not null default now(), done_at timestamptz);
alter table public.lcl_looks_trades enable row level security;
create table if not exists public.lcl_looks_gifts (id bigint generated always as identity primary key, from_uid uuid not null, to_uid uuid not null, item text not null, note text, at timestamptz not null default now());
alter table public.lcl_looks_gifts enable row level security;

create or replace function public.looks_name(u uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(full_name), ''), 'LCL member') from public.profiles where id = u $$;
revoke all on function public.looks_name(uuid) from public, anon, authenticated;

create or replace function public.my_looks() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'catalog', (select jsonb_agg(jsonb_build_object('item', item, 'kind', kind, 'name', name, 'price', price, 'meta', meta, 'hidden', hidden) order by kind, sort) from public.lcl_looks_catalog),
    'owned', coalesce((select jsonb_agg(item) from public.lcl_looks_owned where user_id = auth.uid()), '[]'),
    'came', coalesce((select jsonb_object_agg(item, came) from public.lcl_looks_owned where user_id = auth.uid()), '{}'),
    'worn', (select to_jsonb(w) - 'user_id' from public.lcl_looks_worn w where user_id = auth.uid()),
    'trades', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'mine', t.from_uid = auth.uid(), 'who', public.looks_name(case when t.from_uid = auth.uid() then t.to_uid else t.from_uid end),
        'give', t.give, 'want', t.want, 'note', t.note, 'status', t.status, 'at', t.at) order by t.at desc)
      from public.lcl_looks_trades t where (t.from_uid = auth.uid() or t.to_uid = auth.uid()) and (t.status = 'open' or t.done_at > now() - interval '14 days')), '[]'),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('from', public.looks_name(g.from_uid), 'item', g.item, 'note', g.note, 'at', g.at) order by g.at desc)
      from (select * from public.lcl_looks_gifts where to_uid = auth.uid() order by at desc limit 10) g), '[]'))
  where auth.uid() is not null;
$$;
revoke all on function public.my_looks() from public, anon; grant execute on function public.my_looks() to authenticated;

-- give an item (or a pack's items) to someone; wear it if that slot is empty
create or replace function public.looks_give(u uuid, p_item text, p_came text) returns int language plpgsql security definer set search_path = public as $$
declare c public.lcl_looks_catalog; i text; n int := 0;
begin
  select * into c from public.lcl_looks_catalog where item = p_item;
  insert into public.lcl_looks_worn (user_id) values (u) on conflict do nothing;
  for i in select jsonb_array_elements_text(case when c.kind = 'pack' then c.meta -> 'items' else jsonb_build_array(p_item) end) loop
    if not exists (select 1 from public.lcl_looks_owned where user_id = u and item = i) then
      insert into public.lcl_looks_owned (user_id, item, came) values (u, i, case when c.kind = 'pack' and p_came = 'bought' then 'pack' else p_came end); n := n + 1;
      execute format('update public.lcl_looks_worn set %I = coalesce(%I, $1) where user_id = $2', (select kind from public.lcl_looks_catalog where item = i), (select kind from public.lcl_looks_catalog where item = i)) using i, u;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.looks_give(uuid, text, text) from public, anon, authenticated;

create or replace function public.looks_has_all(u uuid, p_item text) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.lcl_looks_catalog c, lateral (select jsonb_array_elements_text(case when c.kind = 'pack' then c.meta -> 'items' else jsonb_build_array(c.item) end) i) z
    where c.item = p_item and not exists (select 1 from public.lcl_looks_owned o where o.user_id = u and o.item = z.i)) $$;
revoke all on function public.looks_has_all(uuid, text) from public, anon, authenticated;

create or replace function public.looks_buy(p_item text) returns numeric
language plpgsql security definer set search_path = public as $$
declare c public.lcl_looks_catalog; left_ numeric;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select * into c from public.lcl_looks_catalog where item = p_item; if c.item is null or c.hidden then raise exception 'Item not found.'; end if;
  if public.looks_has_all(auth.uid(), p_item) then raise exception 'You already have this.'; end if;
  left_ := public.coin_move(auth.uid(), -c.price, 'shop', null);
  perform public.looks_give(auth.uid(), p_item, 'bought');
  if c.kind <> 'pack' then execute format('update public.lcl_looks_worn set %I = $1 where user_id = $2', c.kind) using p_item, auth.uid(); end if;   -- wear it straight away
  return left_;
end $$;
revoke all on function public.looks_buy(text) from public, anon; grant execute on function public.looks_buy(text) to authenticated;

create or replace function public.looks_wear(p_kind text, p_item text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_kind not in ('frame', 'title', 'color', 'badge', 'banner', 'bubble') then raise exception 'Unknown kind.'; end if;
  if p_item is not null and not exists (select 1 from public.lcl_looks_owned o join public.lcl_looks_catalog c using (item) where o.user_id = auth.uid() and o.item = p_item and c.kind = p_kind) then raise exception 'You don''t have this yet.'; end if;
  insert into public.lcl_looks_worn (user_id) values (auth.uid()) on conflict do nothing;
  execute format('update public.lcl_looks_worn set %I = $1 where user_id = $2', p_kind) using p_item, auth.uid();
end $$;
revoke all on function public.looks_wear(text, text) from public, anon; grant execute on function public.looks_wear(text, text) to authenticated;

-- ───────── gifts: buy an item for a friend (up to 10 a day) ─────────
create or replace function public.looks_gift(p_item text, p_to uuid, p_note text default null) returns numeric
language plpgsql security definer set search_path = public as $$
declare c public.lcl_looks_catalog; left_ numeric;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_to is null or p_to = auth.uid() then raise exception 'Pick a friend to send it to.'; end if;
  if not exists (select 1 from public.profiles where id = p_to and not coalesce(blocked, false)) then raise exception 'Member not found.'; end if;
  select * into c from public.lcl_looks_catalog where item = p_item; if c.item is null or c.hidden then raise exception 'Item not found.'; end if;
  if public.looks_has_all(p_to, p_item) then raise exception '% already has this.', public.looks_name(p_to); end if;
  if (select count(*) from public.lcl_looks_gifts where from_uid = auth.uid() and at > now() - interval '1 day') >= 10 then raise exception 'You can send up to 10 gifts a day.'; end if;
  left_ := public.coin_move(auth.uid(), -c.price, 'shop', null);
  perform public.looks_give(p_to, p_item, 'gift');
  insert into public.lcl_looks_gifts (from_uid, to_uid, item, note) values (auth.uid(), p_to, p_item, left(nullif(trim(p_note), ''), 120));
  perform public.lcl_notify(p_to, 'website', '🎁 ' || public.looks_name(auth.uid()) || ' sent you a gift!', c.name || coalesce(' — "' || left(nullif(trim(p_note), ''), 120) || '"', '') || '. It''s in your Gold shop → My items.',
    '#/spend?tab=mine', 'gift:' || auth.uid() || ':' || p_item || ':' || extract(epoch from now())::bigint, 'normal', true, 'shop');
  return left_;
end $$;
revoke all on function public.looks_gift(text, uuid, text) from public, anon; grant execute on function public.looks_gift(text, uuid, text) to authenticated;

-- ───────── sell back: half the item's price (a pack's items are each a third of the pack) ─────────
create or replace function public.looks_value(p_item text) returns numeric language sql stable security definer set search_path = public as $$
  select round(case when c.meta ? 'pack' then (select price from public.lcl_looks_catalog where item = c.meta ->> 'pack') / 3.0 else c.price end * 0.5, 2) from public.lcl_looks_catalog c where c.item = p_item $$;
revoke all on function public.looks_value(text) from public, anon, authenticated;

create or replace function public.looks_sell(p_item text) returns numeric
language plpgsql security definer set search_path = public as $$
declare c public.lcl_looks_catalog; v numeric; left_ numeric;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select * into c from public.lcl_looks_catalog where item = p_item;
  if c.item is null or not exists (select 1 from public.lcl_looks_owned where user_id = auth.uid() and item = p_item) then raise exception 'You don''t have this.'; end if;
  if exists (select 1 from public.lcl_looks_trades where status = 'open' and ((from_uid = auth.uid() and give = p_item))) then raise exception 'This item is in an open trade offer — cancel the offer first.'; end if;
  v := public.looks_value(p_item);
  delete from public.lcl_looks_owned where user_id = auth.uid() and item = p_item;
  execute format('update public.lcl_looks_worn set %I = null where user_id = $1 and %I = $2', c.kind, c.kind) using auth.uid(), p_item;
  left_ := public.coin_move(auth.uid(), v, 'shop_sell', null);
  return left_;
end $$;
revoke all on function public.looks_sell(text) from public, anon; grant execute on function public.looks_sell(text) to authenticated;

-- ───────── trades: swap one of my items for one of theirs ─────────
create or replace function public.looks_trade_offer(p_to uuid, p_give text, p_want text, p_note text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_to is null or p_to = auth.uid() then raise exception 'Pick someone to trade with.'; end if;
  if not exists (select 1 from public.lcl_looks_owned where user_id = auth.uid() and item = p_give) then raise exception 'You don''t have the item you are offering.'; end if;
  if not exists (select 1 from public.lcl_looks_owned where user_id = p_to and item = p_want) then raise exception '% doesn''t have that item.', public.looks_name(p_to); end if;
  if exists (select 1 from public.lcl_looks_owned where user_id = auth.uid() and item = p_want) then raise exception 'You already have the item you want.'; end if;
  if exists (select 1 from public.lcl_looks_owned where user_id = p_to and item = p_give) then raise exception '% already has the item you are offering.', public.looks_name(p_to); end if;
  if (select count(*) from public.lcl_looks_trades where from_uid = auth.uid() and status = 'open') >= 5 then raise exception 'You can have up to 5 open offers.'; end if;
  insert into public.lcl_looks_trades (from_uid, to_uid, give, want, note) values (auth.uid(), p_to, p_give, p_want, left(nullif(trim(p_note), ''), 120)) returning id into v;
  perform public.lcl_notify(p_to, 'website', '🔁 Trade offer from ' || public.looks_name(auth.uid()),
    (select name from public.lcl_looks_catalog where item = p_give) || ' for your ' || (select name from public.lcl_looks_catalog where item = p_want) || '. Open the Gold shop → Trades to accept or decline.',
    '#/spend?tab=trades', 'trade:' || v, 'normal', true, 'shop');
  return v;
end $$;
revoke all on function public.looks_trade_offer(uuid, text, text, text) from public, anon; grant execute on function public.looks_trade_offer(uuid, text, text, text) to authenticated;

create or replace function public.looks_trade_answer(p_id bigint, p_accept boolean) returns text
language plpgsql security definer set search_path = public as $$
declare t public.lcl_looks_trades; kg text; kw text;
begin
  select * into t from public.lcl_looks_trades where id = p_id for update;
  if t.id is null or t.status <> 'open' then raise exception 'This offer is no longer open.'; end if;
  if auth.uid() = t.from_uid and not p_accept then update public.lcl_looks_trades set status = 'cancelled', done_at = now() where id = p_id; return 'cancelled'; end if;
  if auth.uid() <> t.to_uid then raise exception 'This offer isn''t for you.'; end if;
  if not p_accept then update public.lcl_looks_trades set status = 'declined', done_at = now() where id = p_id;
    perform public.lcl_notify(t.from_uid, 'website', '🔁 Trade declined', public.looks_name(t.to_uid) || ' declined your offer.', '#/spend?tab=trades', 'trade-done:' || p_id, 'normal', false, 'shop'); return 'declined'; end if;
  -- both must still have their item, and neither may have the other's already
  if not exists (select 1 from public.lcl_looks_owned where user_id = t.from_uid and item = t.give) or not exists (select 1 from public.lcl_looks_owned where user_id = t.to_uid and item = t.want)
     or exists (select 1 from public.lcl_looks_owned where user_id = t.from_uid and item = t.want) or exists (select 1 from public.lcl_looks_owned where user_id = t.to_uid and item = t.give) then
    update public.lcl_looks_trades set status = 'expired', done_at = now() where id = p_id; raise exception 'One of the items has changed hands — the offer has expired.'; end if;
  select kind into kg from public.lcl_looks_catalog where item = t.give; select kind into kw from public.lcl_looks_catalog where item = t.want;
  delete from public.lcl_looks_owned where (user_id = t.from_uid and item = t.give) or (user_id = t.to_uid and item = t.want);
  execute format('update public.lcl_looks_worn set %I = null where user_id = $1 and %I = $2', kg, kg) using t.from_uid, t.give;
  execute format('update public.lcl_looks_worn set %I = null where user_id = $1 and %I = $2', kw, kw) using t.to_uid, t.want;
  perform public.looks_give(t.from_uid, t.want, 'trade'); perform public.looks_give(t.to_uid, t.give, 'trade');
  update public.lcl_looks_trades set status = 'accepted', done_at = now() where id = p_id;
  update public.lcl_looks_trades set status = 'expired', done_at = now() where status = 'open' and id <> p_id and ((from_uid = t.from_uid and give = t.give) or (from_uid = t.to_uid and give = t.want));
  perform public.lcl_notify(t.from_uid, 'website', '🔁 Trade done!', public.looks_name(t.to_uid) || ' accepted: you now have ' || (select name from public.lcl_looks_catalog where item = t.want) || '.', '#/spend?tab=mine', 'trade-done:' || p_id, 'normal', true, 'shop');
  return 'accepted';
end $$;
revoke all on function public.looks_trade_answer(bigint, boolean) from public, anon; grant execute on function public.looks_trade_answer(bigint, boolean) to authenticated;

-- ───────── find a member (to gift or trade with) ─────────
create or replace function public.looks_members(p_q text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(z), '[]') from (select p.id, public.looks_name(p.id) as name, l.player_name as player
    from public.profiles p left join public.lcl_player_links l on l.user_id = p.id and l.status = 'approved'
    where auth.uid() is not null and p.id <> auth.uid() and not coalesce(p.blocked, false) and length(trim(coalesce(p_q, ''))) >= 2
      and (p.full_name ilike '%' || trim(p_q) || '%' or l.player_name ilike '%' || trim(p_q) || '%')
    order by (l.player_name is not null) desc, p.full_name limit 12) z $$;
revoke all on function public.looks_members(text) from public, anon; grant execute on function public.looks_members(text) to authenticated;

-- what a member owns (to pick an item to ask for in a trade); only if they show their collection
create or replace function public.looks_items_of(p_user uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(o.item), '[]') from public.lcl_looks_owned o where auth.uid() is not null and o.user_id = p_user
    and coalesce((select showcase from public.lcl_looks_worn where user_id = p_user), true) $$;
revoke all on function public.looks_items_of(uuid) from public, anon; grant execute on function public.looks_items_of(uuid) to authenticated;

-- ───────── showcase on a player's page (the member linked to that player) ─────────
create or replace function public.looks_showcase(p_key text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid; w public.lcl_looks_worn;
begin
  if auth.uid() is null then return null; end if;
  select user_id into u from public.lcl_player_links where player_key = lower(p_key) and status = 'approved' limit 1;
  if u is null then return null; end if;
  select * into w from public.lcl_looks_worn where user_id = u;
  return jsonb_build_object('user', u, 'name', public.looks_name(u), 'me', u = auth.uid(), 'show', coalesce(w.showcase, true),
    'worn', jsonb_build_object('frame', w.frame, 'title', w.title, 'color', w.color, 'badge', w.badge, 'banner', w.banner, 'bubble', w.bubble),
    'items', case when coalesce(w.showcase, true) or u = auth.uid() then coalesce((select jsonb_agg(o.item order by c.kind, c.sort) from public.lcl_looks_owned o join public.lcl_looks_catalog c using (item) where o.user_id = u), '[]') else '[]' end);
end $$;
revoke all on function public.looks_showcase(text) from public, anon; grant execute on function public.looks_showcase(text) to authenticated;

create or replace function public.looks_showcase_set(p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  insert into public.lcl_looks_worn (user_id, showcase) values (auth.uid(), p_on) on conflict (user_id) do update set showcase = excluded.showcase;
end $$;
revoke all on function public.looks_showcase_set(boolean) from public, anon; grant execute on function public.looks_showcase_set(boolean) to authenticated;

-- what other members wear, with badges and chat bubbles (for chat and lists)
create or replace function public.looks_of2(p_ids uuid[]) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(w.user_id, jsonb_build_object('frame', w.frame, 'title', w.title, 'color', w.color, 'badge', w.badge, 'banner', w.banner, 'bubble', w.bubble)), '{}')
  from public.lcl_looks_worn w where auth.uid() is not null and w.user_id = any (p_ids[1:200]) $$;
revoke all on function public.looks_of2(uuid[]) from public, anon; grant execute on function public.looks_of2(uuid[]) to authenticated;

select kind, count(*) filter (where not hidden) as for_sale, count(*) filter (where hidden) as in_packs from public.lcl_looks_catalog group by kind order by kind;
