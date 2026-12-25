exec(open('t4.py').read().split("run('solo'")[0])
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'T','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':True,'mode':'team','squads':P}),))
sql("update mp_matches set status='done' where test and id<>%s and status not in ('done','abandoned')",(m,))
for i in range(60):
    as_(A); s=one("select mp_get(%s)",(m,))
    if s['now'] and ((s['now']['status']=='bowl' and s['now']['bowler'] in s['role']['controls']) or (s['now']['status']=='bat' and s['innings'][-1]['batter'] in s['role']['controls'])): break
    if not human(m,A): shift(m); as_(A); one("select mp_auto(%s)",(m,))
print('waiting on admin:', s['now']['status'])
sql("update mp_overs set called_at=now()-interval '4 min' where match_id=%s",(m,)); print('tick:',one("select mp_tick()"))
as_(A); print([b['c'] for b in one("select mp_get(%s)",(m,))['balls']][-1])
