-- every member-facing function checks the gate first
do $$
declare f text; src text;
begin
  foreach f in array array['mp_toss_choose(bigint,text)', 'mp_set_xi(bigint,text,jsonb)', 'mp_name(bigint,text,text)', 'mp_bowl(bigint,text)', 'mp_bat(bigint,text)',
                           'mp_rename(bigint,text,text)', 'mp_change(bigint,text,text,text,text,text)', 'mp_hold(bigint,text)', 'mp_chat_send(bigint,text,text)', 'mp_chat_get(bigint,text,bigint)', 'mp_chat_state(bigint)', 'mp_get(bigint)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
