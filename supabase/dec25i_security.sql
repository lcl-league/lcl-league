-- 25 Dec (i): security tidy-up from the Supabase Security Advisor. Safe to run again; changes no data.
-- 1. Functions only for signed-in members or admins can no longer be called by visitors who aren't signed in.
--    (They already refused such calls inside; this closes the door completely.) Signed-in access stays as it was.
do $$
declare f record; n int := 0;
begin
  for f in
    select p.oid, p.oid::regprocedure as sig, has_function_privilege('authenticated', p.oid, 'execute') as auth_ok
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.prosecdef and p.prokind = 'f'
      and p.proname ~ '^(admin_|arena_|my_|notif_mark|notif_unread|notice_mark|set_|league_|looks_|join_|leave_|claim_|health_ok_|team_note_|push_(subscribe|unsubscribe|test)$|create_challenge$|delete_team$|switch_contest_team$|feedback_submit$|survey_submit$|survey_mine$|fan_award_vote$|fan_potm_vote$|gifts_seen$|support_team$|bracket_lock$|lcl_my_team$|lcl_page_views_trim$)'
      and p.proname not in ('arena_can')          -- the home page asks this one before sign-in
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    if f.auth_ok then execute format('grant execute on function %s to authenticated', f.sig); end if;
    n := n + 1;
  end loop;
  -- trigger and background-job functions: nobody calls these directly
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prosecdef and (p.proname like '%\_trg' or p.proname in ('lcl_page_views_trim')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
  raise notice 'locked % functions to signed-in members', n;
end $$;

-- 2. a fixed search path on the older helper functions (stops a known trick that redirects a function to fake tables)
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prokind = 'f'
             and p.proname in ('lcl_rank_asof','arena_opword','lcl_auction_reserve','lcl_ist_time','lcl_c4','lcl_clean_private','lcl_diff','fc_prize','fc_prize2',
                               'lcl_mined','fan_awards_close','fm_score','fc_payout','lcl_ist','lcl_clean_player_info','arena_link')
             and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') loop
    execute format('alter function %s set search_path = public, extensions', f.sig);
  end loop;
end $$;

select 'Security tidy-up done ✓' as status,
  (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')) as functions_visitors_can_still_call;
