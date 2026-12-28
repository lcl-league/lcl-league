-- 55 — fix: new members lost the 10 Gold welcome since 27 Dec (the +1 daily login bonus made their wallet first,
-- so the welcome check thought they were old members). Now the welcome is given once to anyone who never got it,
-- and everyone who missed it gets it now.
create or replace function public.my_wallet()
returns table (coins numeric, next_bonus_at timestamptz, welcome boolean, bonus numeric, diamonds int, mine_rate numeric, mine_cap numeric, mine_from timestamptz)
language plpgsql security definer set search_path = public as $$
declare is_new boolean := false;
begin
  if auth.uid() is null or not public.is_active() then return; end if;
  perform pg_advisory_xact_lock(hashtext('wallet:' || auth.uid()));
  perform public.lcl_touch();
  insert into public.lcl_wallets (user_id, coins, last_bonus_at, mine_from) values (auth.uid(), 0, now(), now()) on conflict (user_id) do nothing;
  if not exists (select 1 from public.lcl_coin_log where user_id = auth.uid() and reason = 'welcome') then
    perform public.coin_move(auth.uid(), 10, 'welcome', null); is_new := true;
  end if;
  return query select x.coins,
      case when public.lcl_mined(x.mine_from) >= 10 then null
           else coalesce(x.mine_from, now()) + (floor(extract(epoch from now() - coalesce(x.mine_from, now())) / 3600) + 1) * interval '1 hour' end,
      is_new, public.lcl_mined(x.mine_from), x.diamonds, 0.2083::numeric, 10.0::numeric, x.mine_from
    from public.lcl_wallets x where x.user_id = auth.uid();
end $$;

-- give the missed welcome now (only members whose wallet started on or after 27 Dec and never got it)
do $$ declare u uuid; n int := 0; begin
  for u in select l.user_id from public.lcl_coin_log l group by l.user_id
           having min(l.created_at) >= '2026-12-27' and not bool_or(l.reason = 'welcome') loop
    perform public.coin_move(u, 10, 'welcome', null);
    perform public.lcl_notify(u, 'website', '🎁 +10 Gold welcome bonus', 'Sorry for the delay — your 10 Gold welcome bonus is in your wallet now.', '/spend', null);
    n := n + 1;
  end loop;
  raise notice 'Welcome bonus given to % members', n;
end $$;
select 'Welcome bonus fixed ✓ — given now to ' || (select count(*) from public.lcl_coin_log where reason = 'welcome' and created_at > now() - interval '2 minutes') || ' member(s) who missed it' as result;
