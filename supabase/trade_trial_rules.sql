-- 49 — trade trial rules: players accept automatically, only the head admin approves, and some players ask to leave
-- PART A — buying in a trial skips the player step (goes straight to the head admin)
create or replace function public.lcl_trade_autoaccept() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'player' and (select trial from public.lcl_trade_windows where id = new.win) then
    new.status := 'admin'; new.answered_at := now(); new.expires_at := now() + interval '48 hours';
  end if;
  return new;
end $$;
drop trigger if exists lcl_trade_autoaccept on public.lcl_trade_offers;
create trigger lcl_trade_autoaccept before insert on public.lcl_trade_offers for each row execute function public.lcl_trade_autoaccept();

-- PART B — in a trial only the head admin approves releases, "leave" requests and transfers
create or replace function public.lcl_trade_headonly() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select trial from public.lcl_trade_windows where id = new.win) and new.status is distinct from old.status
     and new.status in ('listed', 'rejected', 'approved', 'sold') and not public.is_head_admin() and auth.uid() is not null then
    raise exception 'In this trial only the head admin approves.';
  end if;
  return new;
end $$;
drop trigger if exists lcl_trade_headonly_l on public.lcl_trade_listings;
create trigger lcl_trade_headonly_l before update on public.lcl_trade_listings for each row execute function public.lcl_trade_headonly();
drop trigger if exists lcl_trade_headonly_o on public.lcl_trade_offers;
create trigger lcl_trade_headonly_o before update on public.lcl_trade_offers for each row execute function public.lcl_trade_headonly();

-- PART C — some players ask to leave on their own (trial only): n per team, never the captain or vice-captain
create or replace function public.admin_trade_trial_leavers(p_win bigint, p_n int default 2) returns int
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows := public.lcl_trade_win(p_win); c int;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if not w.trial then raise exception 'Only in a trial window.'; end if;
  insert into public.lcl_trade_listings (win, k, from_team, kind, price, by_key)
  select w.id, k, team, 'self', price, k from (
    select p.*, row_number() over (partition by p.team order by random()) rn from public.lcl_trade_players p
    join public.lcl_trade_teams t on t.win = p.win and t.team = p.team
    where p.win = w.id and p.k not in (coalesce(t.captain, ''), coalesce(t.vc, ''))
      and not exists (select 1 from public.lcl_trade_listings l where l.win = w.id and l.k = p.k)) x where rn <= p_n;
  get diagnostics c = row_count;
  return c;
end $$;
grant execute on function public.admin_trade_trial_leavers(bigint, int) to authenticated;

-- PART D — a window closes by itself at its closing time
create or replace function public.lcl_trade_win(p_win bigint) returns public.lcl_trade_windows
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows;
begin
  update public.lcl_trade_windows set status = 'closed' where id = p_win and status = 'open' and closes_at is not null and closes_at < now();
  select * into w from public.lcl_trade_windows where id = p_win;
  if w.id is null then raise exception 'Trade window not found.'; end if;
  if w.trial and not public.is_admin() then raise exception 'Trade window not found.'; end if;
  update public.lcl_trade_offers set status = 'expired' where win = w.id and status in ('player','admin') and expires_at < now();
  if w.status = 'closed' then update public.lcl_trade_offers set status = 'cancelled' where win = w.id and status in ('player','admin'); end if;
  return w;
end $$;
select 'Trade trial rules ready ✓';
