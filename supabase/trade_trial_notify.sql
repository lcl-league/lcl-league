-- 51 — trade notifications in a trial: approval alerts go to the head admin, and every alert meant for a captain or
-- player goes to the admin running that team, so the trial shows every notification. Fans are never notified.
create or replace function public.lcl_trade_note(w public.lcl_trade_windows, k text, t text, b text) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if k = '@admins' then
    for u in select id from public.profiles where role::text = 'admin' and (not w.trial or head_admin) loop
      perform public.lcl_notify(u, 'website', case when w.trial then '🧪 ' else '' end || t, b, '/trade?tab=admin', null);
    end loop;
  elsif w.trial then
    select tt.admin_user into u from public.lcl_trade_players p join public.lcl_trade_teams tt on tt.win = p.win and tt.team = p.team
    where p.win = w.id and p.k = $2 and tt.admin_user is not null limit 1;
    if u is not null then perform public.lcl_notify(u, 'website', '🧪 ' || t, b, '/trade', null); end if;
  else
    select user_id into u from public.lcl_player_links where player_key = k and status = 'approved' limit 1;
    if u is not null then perform public.lcl_notify(u, 'website', t, b, '/trade', null); end if;
  end if;
end $$;
revoke all on function public.lcl_trade_note(public.lcl_trade_windows, text, text, text) from public, anon, authenticated;
select 'Trial alerts ready ✓';
