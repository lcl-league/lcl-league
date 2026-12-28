-- LCL weekly backup: every Sunday ~2:53 AM IST a full copy of every website table is kept inside Supabase
-- (schema lcl_backup, never reachable by fans). The latest 5 copies are kept. Head admin can back up now or download.
create schema if not exists lcl_backup;
revoke all on schema lcl_backup from public, anon, authenticated;
create table if not exists lcl_backup.runs (tag text primary key, taken_at timestamptz not null default now(), tables int, rows bigint);

create or replace function public.lcl_backup_take() returns text
language plpgsql security definer set search_path = public as $$
declare t record; tg text := to_char(now() at time zone 'Asia/Kolkata', 'YYYYMMDD_HH24MI'); n int := 0; r bigint := 0; c bigint;
begin
  if exists (select 1 from lcl_backup.runs where tag = tg) then return 'already done this minute'; end if;
  for t in select tablename from pg_tables where schemaname = 'public'
    and tablename not in ('lcl_page_views', 'notification_delivery_logs', 'lcl_logins', 'lcl_auction_presence') loop
    execute format('create table lcl_backup.%I as table public.%I', t.tablename || '__' || tg, t.tablename);
    get diagnostics c = row_count; n := n + 1; r := r + c;
  end loop;
  insert into lcl_backup.runs (tag, tables, rows) values (tg, n, r);
  for t in select tag from lcl_backup.runs order by taken_at desc offset 5 loop
    execute (select coalesce(string_agg(format('drop table if exists lcl_backup.%I;', tablename), ' '), 'select 1')
             from pg_tables where schemaname = 'lcl_backup' and tablename like '%\_\_' || t.tag);
    delete from lcl_backup.runs where tag = t.tag;
  end loop;
  return n || ' tables, ' || r || ' rows saved (' || tg || ')';
end $$;
revoke all on function public.lcl_backup_take() from public, anon, authenticated;

create or replace function public.admin_backup_status() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role::text = 'admin') then raise exception 'Admins only.'; end if;
  return jsonb_build_object('head', public.is_head_admin(), 'runs',
    (select coalesce(jsonb_agg(to_jsonb(x) order by x.taken_at desc), '[]'::jsonb) from lcl_backup.runs x));
end $$;

create or replace function public.admin_backup_now() returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_head_admin() then raise exception 'Only the head admin can do this.'; end if;
  return public.lcl_backup_take();
end $$;

create or replace function public.admin_backup_download(p_tag text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t record; o jsonb := '{}'::jsonb; v jsonb;
begin
  if not public.is_head_admin() then raise exception 'Only the head admin can download backups.'; end if;
  for t in select tablename from pg_tables where schemaname = 'lcl_backup' and tablename like '%\_\_' || p_tag loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from lcl_backup.%I x', t.tablename) into v;
    o := o || jsonb_build_object(split_part(t.tablename, '__', 1), v);
  end loop;
  return jsonb_build_object('tag', p_tag, 'tables', o);
end $$;
grant execute on function public.admin_backup_status(), public.admin_backup_now(), public.admin_backup_download(text) to authenticated;

select cron.unschedule('lcl-backup-weekly') where exists (select 1 from cron.job where jobname = 'lcl-backup-weekly');
select cron.schedule('lcl-backup-weekly', '23 21 * * 6', 'select public.lcl_backup_take()');
select public.lcl_backup_take() as first_backup;
