-- LCL · 24 Dec 2026 (fifth): no prediction or fantasy reminders for members who have already done it.
-- Every alert goes through lcl_notify; reminders for a match carry the match in their key (popen:/pclose: for predictions,
-- fsoon: for fantasy). Before sending, this checks whether the member already predicted / made a team for that match.
-- Run once in Supabase → SQL editor (after dec24.sql). Safe to run again.

create or replace function public.lcl_notify(u uuid, cat text, t text, b text, link text default null, key text default null,
  prio text default 'normal', push boolean default true, src text default 'auto') returns bigint
language plpgsql security definer set search_path = public as $$
declare k bigint; mid text;
begin
  if u is null or not exists (select 1 from public.profiles where id = u and not coalesce(blocked, false)) then return null; end if;
  -- reminders to make a prediction or a fantasy team: skip members who have already done it for that match
  if key ~ '^(popen|pclose):' then
    mid := substring(key from position(':' in key) + 1);
    if exists (select 1 from public.predictions x where x.user_id = u and x.match_id = mid) then return null; end if;
  elsif key ~ '^(fsoon|fopen|fclose):' then
    mid := substring(key from position(':' in key) + 1);
    if exists (select 1 from public.fantasy_match_teams x where x.user_id = u and x.match_id = mid) then return null; end if;
  end if;
  if not public.lcl_pref_ok(u, cat) then return null; end if;
  if push and public.lcl_hush(u) then push := false; end if;
  insert into public.notifications (user_id, category, title, body, url, dedupe, priority, push_state, source)
  values (u, cat, left(t, 120), left(b, 600), link, key, coalesce(prio, 'normal'), case when push then 'pending' else 'skipped' end, coalesce(src, 'auto'))
  on conflict (user_id, dedupe) do nothing returning id into k;
  return k;
end $$;

select 'LCL 24 Dec (5) installed ✓' as result;
