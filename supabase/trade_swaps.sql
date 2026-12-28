-- 52 — swap deals: a captain offers 1–2 of his players for 1–2 players of another team. The other captain accepts,
-- every player involved accepts (automatic in a trial), then admins approve (head admin only in a trial).
-- Only the price difference moves between the wallets (held while waiting). Players given away count as releases.

-- PART 1 — tables
alter table public.lcl_trade_listings drop constraint if exists lcl_trade_listings_kind_check;
alter table public.lcl_trade_listings add constraint lcl_trade_listings_kind_check check (kind in ('release','self','swap'));
create table if not exists public.lcl_trade_swaps (id bigint generated always as identity primary key,
  win bigint references public.lcl_trade_windows(id) on delete cascade, from_team text not null, to_team text not null,
  give text[] not null, gets text[] not null, diff numeric not null,          -- diff > 0: from_team pays to_team; < 0: to_team pays
  status text not null default 'captain' check (status in ('captain','players','admin','approved','declined','cancelled','expired','rejected')),
  by_key text, by_user uuid, created_at timestamptz not null default now(), expires_at timestamptz not null, decided_by uuid);
create table if not exists public.lcl_trade_swap_ok (swap bigint references public.lcl_trade_swaps(id) on delete cascade, k text, yes boolean, at timestamptz default now(), primary key (swap, k));
alter table public.lcl_trade_swaps enable row level security; alter table public.lcl_trade_swap_ok enable row level security;
drop trigger if exists lcl_trade_headonly_s on public.lcl_trade_swaps;
create trigger lcl_trade_headonly_s before update on public.lcl_trade_swaps for each row execute function public.lcl_trade_headonly();

-- PART 2 — wallets hold swap differences; windows expire swaps too
create or replace function public.lcl_trade_wallet(p_win bigint, t text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select sum(amount) from public.lcl_trade_ledger where win = p_win and team = t), 0)
       - coalesce((select sum(price) from public.lcl_trade_offers where win = p_win and to_team = t and status in ('player','admin')), 0)
       - coalesce((select sum(case when from_team = t then greatest(diff, 0) else greatest(-diff, 0) end) from public.lcl_trade_swaps
                   where win = p_win and t in (from_team, to_team) and status in ('captain','players','admin')), 0) $$;
create or replace function public.lcl_trade_win(p_win bigint) returns public.lcl_trade_windows
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows;
begin
  update public.lcl_trade_windows set status = 'closed' where id = p_win and status = 'open' and closes_at is not null and closes_at < now();
  select * into w from public.lcl_trade_windows where id = p_win;
  if w.id is null then raise exception 'Trade window not found.'; end if;
  if (w.trial or w.status = 'setup') and not public.is_admin() then raise exception 'Trade window not found.'; end if;
  update public.lcl_trade_offers set status = 'expired' where win = w.id and status in ('player','admin') and expires_at < now();
  update public.lcl_trade_swaps set status = 'expired' where win = w.id and status in ('captain','players','admin') and expires_at < now();
  if w.status = 'closed' then
    update public.lcl_trade_offers set status = 'cancelled' where win = w.id and status in ('player','admin');
    update public.lcl_trade_swaps set status = 'cancelled' where win = w.id and status in ('captain','players','admin');
  end if;
  return w;
end $$;

-- PART 3 — propose, answer, cancel
create or replace function public.trade_swap_propose(p_win bigint, p_give text[], p_get text[], p_as text default null) returns text
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows := public.lcl_trade_win(p_win); me text := public.lcl_trade_who(w, p_as); a text; b text; d numeric; x text; n int;
begin
  if w.status <> 'open' then raise exception 'The trade window is not open.'; end if;
  select team into a from public.lcl_trade_teams where win = w.id and me in (captain, vc) limit 1;
  if a is null then raise exception 'Only a captain or vice-captain can offer a swap.'; end if;
  if coalesce(array_length(p_give, 1), 0) not between 1 and 2 or coalesce(array_length(p_get, 1), 0) not between 1 and 2 then raise exception 'A swap is 1 or 2 players for 1 or 2 players.'; end if;
  select count(*), min(team), max(team) into n, b, x from public.lcl_trade_players where win = w.id and k = any(p_get);
  if n <> array_length(p_get, 1) or b <> x then raise exception 'The players you want must all be from one team.'; end if;
  if b = a then raise exception 'Pick players from another team.'; end if;
  select count(*) into n from public.lcl_trade_players where win = w.id and k = any(p_give) and team = a;
  if n <> array_length(p_give, 1) then raise exception 'You can only give players from your own team.'; end if;
  if exists (select 1 from public.lcl_trade_teams where win = w.id and team in (a, b) and (captain = any(p_give || p_get) or vc = any(p_give || p_get))) then
    raise exception 'Captains and vice-captains cannot be swapped.'; end if;
  if exists (select 1 from public.lcl_trade_listings where win = w.id and k = any(p_give || p_get) and status = 'sold') then raise exception 'One of these players has already moved team in this window.'; end if;
  if exists (select 1 from public.lcl_trade_listings where win = w.id and k = any(p_get) and from_team = a and status = 'sold') then raise exception 'You cannot take back a player you gave away.'; end if;
  if exists (select 1 from public.lcl_trade_swaps where win = w.id and status in ('captain','players','admin') and (give && (p_give || p_get) or gets && (p_give || p_get))) then
    raise exception 'One of these players is already in another swap offer.'; end if;
  d := (select sum(price) from public.lcl_trade_players where win = w.id and k = any(p_get)) - (select sum(price) from public.lcl_trade_players where win = w.id and k = any(p_give));
  if d > 0 and public.lcl_trade_wallet(w.id, a) < d then raise exception 'Not enough in your wallet for the difference (% Cr needed).', d; end if;
  if d < 0 and public.lcl_trade_wallet(w.id, b) < -d then raise exception '% cannot cover the difference (% Cr) from their wallet.', b, -d; end if;
  insert into public.lcl_trade_swaps (win, from_team, to_team, give, gets, diff, by_key, by_user, expires_at) values (w.id, a, b, p_give, p_get, d, me, auth.uid(), now() + interval '48 hours');
  perform public.lcl_trade_note(w, t.captain, '🔄 Swap offer from ' || a, a || ' offers a swap. Open the Trade page to accept or decline (48 hours).') from public.lcl_trade_teams t where t.win = w.id and t.team = b and t.captain is not null;
  return 'Swap offer sent to ' || b || '. ' || case when d > 0 then d || ' Cr is held from your wallet.' when d < 0 then b || ' will pay you ' || (-d) || ' Cr.' else 'Same value — no money moves.' end;
end $$;

-- the other team's captain (or vice-captain) answers
create or replace function public.trade_swap_captain(p_swap bigint, p_yes boolean, p_as text default null) returns void
language plpgsql security definer set search_path = public as $$
declare s public.lcl_trade_swaps; w public.lcl_trade_windows; me text; x text;
begin
  select * into s from public.lcl_trade_swaps where id = p_swap for update; w := public.lcl_trade_win(s.win); me := public.lcl_trade_who(w, p_as);
  if s.status <> 'captain' then raise exception 'This swap is no longer waiting for the captain.'; end if;
  if not public.lcl_trade_cap(w, me, s.to_team) then raise exception 'Only the % captain or vice-captain can answer.', s.to_team; end if;
  if not p_yes then
    update public.lcl_trade_swaps set status = 'declined' where id = s.id;
    perform public.lcl_trade_note(w, coalesce(s.by_key, ''), '👎 Swap declined', s.to_team || ' said no to your swap. Any money held is back.'); return;
  end if;
  update public.lcl_trade_swaps set status = case when w.trial then 'admin' else 'players' end, expires_at = now() + interval '48 hours' where id = s.id;
  if w.trial then
    insert into public.lcl_trade_swap_ok (swap, k, yes) select s.id, unnest(s.give || s.gets), true on conflict do nothing;
    perform public.lcl_trade_note(w, '@admins', '🔄 Swap: approval needed', s.from_team || ' ↔ ' || s.to_team || ' swap agreed.');
  else
    foreach x in array s.give || s.gets loop
      perform public.lcl_trade_note(w, x, '🔄 You are in a swap', s.from_team || ' and ' || s.to_team || ' agreed a swap that moves you. Open the Trade page to accept or decline.');
    end loop;
  end if;
  perform public.lcl_trade_note(w, coalesce(s.by_key, ''), '👍 Swap accepted by ' || s.to_team, case when w.trial then 'Now waiting for admin approval.' else 'Now each player must agree.' end);
end $$;

-- each player answers (an admin may answer for a player who has not linked his account)
create or replace function public.trade_swap_player(p_swap bigint, p_yes boolean, p_k text default null, p_as text default null) returns void
language plpgsql security definer set search_path = public as $$
declare s public.lcl_trade_swaps; w public.lcl_trade_windows; me text; pk text; nm text;
begin
  select * into s from public.lcl_trade_swaps where id = p_swap for update; w := public.lcl_trade_win(s.win);
  begin me := public.lcl_trade_who(w, p_as); exception when others then me := null; end;
  if s.status <> 'players' then raise exception 'This swap is not waiting for the players.'; end if;
  pk := case when p_k is not null and public.is_admin() then p_k else me end;
  if pk is null or not (pk = any(s.give || s.gets)) then raise exception 'Only a player in this swap can answer.'; end if;
  select name into nm from public.lcl_trade_players where win = w.id and lcl_trade_players.k = pk;
  insert into public.lcl_trade_swap_ok (swap, k, yes) values (s.id, pk, p_yes) on conflict (swap, k) do update set yes = excluded.yes, at = now();
  if not p_yes then
    update public.lcl_trade_swaps set status = 'declined' where id = s.id;
    perform public.lcl_trade_note(w, coalesce(s.by_key, ''), '👎 ' || nm || ' said no to the swap', 'The swap is off. Any money held is back.');
  elsif (select count(*) from public.lcl_trade_swap_ok where swap = s.id and yes) = array_length(s.give || s.gets, 1) then
    update public.lcl_trade_swaps set status = 'admin', expires_at = now() + interval '48 hours' where id = s.id;
    perform public.lcl_trade_note(w, '@admins', '🔄 Swap: approval needed', s.from_team || ' ↔ ' || s.to_team || ': all players agreed.');
  end if;
end $$;

create or replace function public.trade_swap_cancel(p_swap bigint, p_as text default null) returns void
language plpgsql security definer set search_path = public as $$
declare s public.lcl_trade_swaps; w public.lcl_trade_windows; me text;
begin
  select * into s from public.lcl_trade_swaps where id = p_swap; w := public.lcl_trade_win(s.win); me := public.lcl_trade_who(w, p_as);
  if s.status not in ('captain','players') or not public.lcl_trade_cap(w, me, s.from_team) then raise exception 'Only the team that offered can cancel, before admins decide.'; end if;
  update public.lcl_trade_swaps set status = 'cancelled' where id = s.id;
end $$;

-- PART 4 — admins approve; the list for the page
create or replace function public.admin_trade_swap(p_swap bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare s public.lcl_trade_swaps; w public.lcl_trade_windows; x text; names_a text; names_b text;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into s from public.lcl_trade_swaps where id = p_swap for update; w := public.lcl_trade_win(s.win);
  if s.status <> 'admin' then raise exception 'This swap is not waiting for admins.'; end if;
  if not p_ok then
    update public.lcl_trade_swaps set status = 'rejected', decided_by = auth.uid() where id = s.id;
    perform public.lcl_trade_note(w, coalesce(s.by_key, ''), '❌ Swap not approved', 'Admins did not approve the swap with ' || s.to_team || '.'); return;
  end if;
  if exists (select 1 from public.lcl_trade_listings where win = w.id and k = any(s.give || s.gets) and status = 'sold') then raise exception 'One of these players has already moved team.'; end if;
  update public.lcl_trade_swaps set status = 'approved', decided_by = auth.uid() where id = s.id;
  -- players move; each counts as a release for the team he leaves; any other request for them stops
  update public.lcl_trade_listings set status = 'withdrawn' where win = w.id and k = any(s.give || s.gets) and status in ('pending','listed');
  update public.lcl_trade_offers set status = 'cancelled' where win = w.id and k = any(s.give || s.gets) and status in ('player','admin');
  update public.lcl_trade_swaps set status = 'cancelled' where win = w.id and id <> s.id and status in ('captain','players','admin') and (give && (s.give || s.gets) or gets && (s.give || s.gets));
  insert into public.lcl_trade_listings (win, k, from_team, kind, status, price, by_key, decided_by, decided_at)
    select w.id, p.k, p.team, 'swap', 'sold', p.price, s.by_key, auth.uid(), now() from public.lcl_trade_players p where p.win = w.id and p.k = any(s.give || s.gets);
  update public.lcl_trade_players set team = s.to_team where win = w.id and k = any(s.give);
  update public.lcl_trade_players set team = s.from_team where win = w.id and k = any(s.gets);
  if s.diff <> 0 then
    insert into public.lcl_trade_ledger (win, team, amount, reason) values (w.id, s.from_team, -s.diff, 'Swap with ' || s.to_team), (w.id, s.to_team, s.diff, 'Swap with ' || s.from_team);
  end if;
  select string_agg(name, ' + ') into names_a from public.lcl_trade_players where win = w.id and k = any(s.give);
  select string_agg(name, ' + ') into names_b from public.lcl_trade_players where win = w.id and k = any(s.gets);
  insert into public.lcl_trade_events (win, kind, from_team, to_team, price, text) values (w.id, 'swap', s.from_team, s.to_team, s.diff,
    '🔄 Swap: ' || names_a || ' (' || s.from_team || ' → ' || s.to_team || ') for ' || names_b || ' (' || s.to_team || ' → ' || s.from_team || ')'
    || case when s.diff > 0 then ' · ' || s.from_team || ' paid ' || s.diff || ' Cr' when s.diff < 0 then ' · ' || s.to_team || ' paid ' || (-s.diff) || ' Cr' else ' · no money moved' end);
  foreach x in array s.give || s.gets loop perform public.lcl_trade_note(w, x, '🔄 Swap approved', 'Your move is done: ' || names_a || ' ↔ ' || names_b || '.'); end loop;
  perform public.lcl_trade_note(w, coalesce(s.by_key, ''), '✅ Swap approved', names_a || ' ↔ ' || names_b || '.');
end $$;
create or replace function public.trade_swaps(p_win bigint, p_as text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows := public.lcl_trade_win(p_win); me text; adm boolean := public.is_admin();
begin
  begin me := public.lcl_trade_who(w, p_as); exception when others then me := null; end;
  return (select coalesce(jsonb_agg(to_jsonb(s) - 'by_user' - 'decided_by' || jsonb_build_object('ok', (select coalesce(jsonb_object_agg(k, yes), '{}') from public.lcl_trade_swap_ok where swap = s.id)) order by s.created_at desc), '[]')
    from public.lcl_trade_swaps s where s.win = w.id and (adm or s.status = 'approved' or me = any(s.give || s.gets)
      or public.lcl_trade_cap(w, me, s.from_team) or public.lcl_trade_cap(w, me, s.to_team)));
end $$;
grant execute on function public.trade_swap_propose(bigint, text[], text[], text), public.trade_swap_captain(bigint, boolean, text),
  public.trade_swap_player(bigint, boolean, text, text), public.trade_swap_cancel(bigint, text), public.admin_trade_swap(bigint, boolean),
  public.trade_swaps(bigint, text) to authenticated;
select 'Swaps ready ✓';
