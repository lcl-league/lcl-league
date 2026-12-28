-- 50 — when a player asks to leave, his captain and vice-captain get a notification (real windows; trials never notify)
create or replace function public.trade_list(p_win bigint, p_k text, p_as text default null) returns text
language plpgsql security definer set search_path = public as $$
declare w public.lcl_trade_windows := public.lcl_trade_win(p_win); me text := public.lcl_trade_who(w, p_as); pl public.lcl_trade_players; kd text;
begin
  if w.status <> 'open' then raise exception 'The trade window is not open.'; end if;
  select * into pl from public.lcl_trade_players where win = w.id and k = p_k;
  if pl.k is null then raise exception 'This player is not in the trade list.'; end if;
  if p_k = me then kd := 'self';
  elsif public.lcl_trade_cap(w, me, pl.team) then kd := 'release';
  else raise exception 'Only the player himself or his captain / vice-captain can do this.'; end if;
  if kd = 'release' and exists (select 1 from public.lcl_trade_teams where win = w.id and team = pl.team and p_k in (captain, vc)) then
    raise exception 'The captain and vice-captain cannot be released.'; end if;
  if exists (select 1 from public.lcl_trade_listings where win = w.id and k = p_k and status in ('pending','listed')) then
    raise exception 'He is already on the trade list (or waiting for admin approval).'; end if;
  if exists (select 1 from public.lcl_trade_listings where win = w.id and k = p_k and status = 'sold') then
    raise exception 'He has already moved team in this window.'; end if;
  insert into public.lcl_trade_listings (win, k, from_team, kind, price, by_key, by_user) values (w.id, p_k, pl.team, kd, pl.price, me, auth.uid());
  if kd = 'self' then   -- his captain and vice-captain hear about it too
    perform public.lcl_trade_note(w, t.captain, '🙋 ' || pl.name || ' asked to leave', pl.name || ' wants to be traded. Admins decide; ' || pl.team || ' is paid ' || pl.price || ' Cr if he is sold.') from public.lcl_trade_teams t where t.win = w.id and t.team = pl.team and t.captain is not null;
    perform public.lcl_trade_note(w, t.vc, '🙋 ' || pl.name || ' asked to leave', pl.name || ' wants to be traded. Admins decide.') from public.lcl_trade_teams t where t.win = w.id and t.team = pl.team and t.vc is not null;
  end if;
  perform public.lcl_trade_note(w, '@admins', '🔁 Trade: approval needed', pl.name || case when kd = 'self' then ' wants to go on the trade list.' else ' released by ' || pl.team || '.' end);
  return case when kd = 'self' then 'Sent to admins. Once approved you are on the trade list.' else 'Sent to admins. Once approved, ' || pl.price || ' Cr goes to your team wallet.' end;
end $$;
select 'Captain alerts ready ✓';
