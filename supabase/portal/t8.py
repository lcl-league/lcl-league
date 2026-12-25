exec(open('t4.py').read().split("run('solo'")[0])
def setup():
    as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'FH','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':True,'mode':'team','squads':P}),))
    for i in range(200):
        as_(A); s=one("select mp_get(%s)",(m,))
        if s['now'] and s['now']['status']=='bowl' and s['now']['bowler'] in s['role']['controls']: return m,s
        if not human(m,A): shift(m); as_(A); one("select mp_auto(%s)",(m,))
def step(m,k=1):
    for _ in range(k): shift(m); as_(A); one("select mp_auto(%s)",(m,))
    return one("select mp_get(%s)",(m,))
m,s=setup(); ov=s['now']['over']; i0=s['match']['inns']; b0=[x for x in s['innings'] if x['inns']==i0][0]['balls']
sql("select mp_bowl(%s,'111111')",(m,))
for _ in range(6):
    s=step(m)
    if s['now']['fh_extra']: break
print('after no-ball over → status', s['now']['status'], 'fh_extra', s['now']['fh_extra'], 'over still', s['now']['over']==ov, 'balls', [x for x in s['innings'] if x['inns']==i0][0]['balls']-b0)
try: sql("select mp_bowl(%s,'12')",(m,))
except Exception as e: print('2 digits refused:',str(e).split('\n')[0])
sql("select mp_bowl(%s,'4')",(m,)); sql("select mp_bowl(%s,'3')",(m,)); print('my fh ball:',one("select mp_get(%s)",(m,))['now']['my_over'])
s=step(m,2)
print('next over', s['now']['over'], 'balls counted', [x for x in s['innings'] if x['inns']==i0][0]['balls']-b0, 'free_hit flag', s['now']['free_hit'])
print([b['c'] for b in s['balls'] if b['o']==ov and b['i']==i0][-2:])
# timeout on the FH ball (bowler)
m,s=setup(); ov=s['now']['over']; sql("select mp_bowl(%s,'666666')",(m,))
for _ in range(6):
    s=step(m)
    if s['now']['fh_extra']: break
sql("update mp_overs set called_at=now()-interval '4 min' where match_id=%s",(m,)); sql("update mp_matches set status='done' where test and id<>%s and status not in ('done','abandoned')",(m,)); one("select mp_tick()")
as_(A); s=one("select mp_get(%s)",(m,)); print('timeout:', [b['c'] for b in s['balls'] if b['o']==ov][-1], '| next over', s['now']['over'])
