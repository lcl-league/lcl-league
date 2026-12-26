exec(open('t4.py').read().split("def run(")[0])
def tryit(l,s,a,ok):
    try: sql(s,a); print(('✓ ' if ok else '✗ BAD ')+l)
    except Exception as e: print(('✓ ' if not ok else '✗ BAD ')+l+' — '+str(e).split('\n')[0])
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'Net','team_a':'TEAM X','team_b':'TEAM Y','start_at':__import__('datetime').datetime.utcnow().isoformat()+'Z','test':True,'mode':'split','squads':P}),))
as_(B); sql("select mp_join(%s)",(m,))
for i in range(300):
    sql("select mp_tick()")
    s=(as_(A),one("select mp_get(%s)",(m,)))[1]
    if s['match']['status']=='live' and s['now'] and s['now']['status']=='bowl' and not s['now']['bowled']: break
    for u in (A,B): human(m,u)
    shift(m)
now=s['now']; turn=one("select mp_turn_team(%s)",(m,)); print('turn team', turn, 'status', now['status'])
cap_u = A if turn=='TEAM X' else B; other = B if cap_u==A else A
d0=one("select called_at from mp_overs where match_id=%s and status='bowl'",(m,))
as_(other); tryit('batting captain may also claim while his batter has not typed', "select mp_net(%s)",(m,),True)
as_(cap_u); tryit('turn team captain claims net issue', "select mp_net(%s)",(m,),True)
d1=one("select called_at from mp_overs where match_id=%s and status='bowl'",(m,)); print('deadline moved by', (d1-d0).total_seconds(),'s')
tryit('second claim same turn refused', "select mp_net(%s)",(m,),False)
print('net state', one("select mp_extra(%s)->'net'",(m,)))
print('comm', one("select comm from mp_balls where match_id=%s order by id desc limit 1",(m,)))
# call alerts
sql("update mp_overs set called_at=now()-interval '70 s' where match_id=%s and status='bowl'",(m,))
n0=one("select count(*) from notifications where dedupe like %s",(f'mpcall:{m}:%',))
print(one("select mp_call_tick()")); print(one("select mp_call_tick()"))
print('2nd call alerts', one("select count(*) from notifications where dedupe like %s",(f'mpcall:{m}:%',))-n0, one("select title from notifications where dedupe like %s order by id desc limit 1",(f'mpcall:{m}:%',)))
sql("update mp_overs set called_at=now()-interval '130 s' where match_id=%s and status='bowl'",(m,)); print(one("select mp_call_tick()"))
print('live now', [ (z['team_a'],z['status']) for z in one("select mp_live_now()")][:3])
as_(A); print('board nets', [z['nets'] for z in one("select mp_umpire_board()") if z['id']==m])
sql("select admin_fixture_umps_set('s9-x','KKR','[{\"key\":\"a\",\"name\":\"Gokul\"}]')"); print(one("select admin_fixture_umps(array['s9-x','nope'])"))
print('real players alerted', notif_real())
