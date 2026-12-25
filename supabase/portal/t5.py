exec(open('t4.py').read().split("run('solo'")[0])
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'H','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':True,'mode':'team','squads':P}),))
for i in range(30):
    if one("select status from mp_matches where id=%s",(m,))=='live': break
    if not human(m,A): shift(m); as_(A); one("select mp_auto(%s)",(m,))
as_(A); sql("select mp_hold(%s,'testing hold')",(m,)); print('held:',one("select status from mp_matches where id=%s",(m,)))
print('auto before 30s:',one("select mp_auto(%s)",(m,)))
sql("update mp_matches set hold=jsonb_set(hold,'{at}',to_jsonb(now()-interval '40 s')) where id=%s",(m,)); print('auto after 30s:',one("select mp_auto(%s)",(m,)), one("select status from mp_matches where id=%s",(m,)))
# timeout via the clock: admin's bowler doesn't bowl → penalty
for i in range(10):
    s=(as_(A),one("select mp_get(%s)",(m,)))[1]
    if s['now']['status']=='bowl' and s['now']['bowler'] in s['role']['controls']: break
    if not human(m,A): shift(m); as_(A); one("select mp_auto(%s)",(m,))
    else:
        s=one("select mp_get(%s)",(m,))
        if s['now']['status']=='bowl' and s['now']['bowler'] in s['role']['controls']: break
sql("update mp_overs set called_at=now()-interval '4 min' where match_id=%s",(m,)); print('tick:',one("select mp_tick()"))
as_(A); print([b['c'] for b in one("select mp_get(%s)",(m,))['balls'] if b['k'] in ('penalty','note')][-3:])
as_('00000000-0000-0000-0000-00000000000b'); 
try: sql("select mp_bowl(%s,'123461')",(m,)); print('B could act!')
except Exception as e: print('other admin refused:',str(e).split('\n')[0])
