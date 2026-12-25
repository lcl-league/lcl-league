exec(open('t4.py').read().split("run('solo'")[0])
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'NB','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':True,'mode':'team','squads':P}),))
for i in range(200):
    as_(A); s=one("select mp_get(%s)",(m,))
    if s['now'] and s['now']['status']=='bowl' and s['now']['bowler'] in s['role']['controls']: break
    if not human(m,A): shift(m); as_(A); one("select mp_auto(%s)",(m,))
ov=s['now']['over']; print('admin bowls over',ov,'powerplay',s['now']['powerplay'])
sql("select mp_bowl(%s,'111111')",(m,)); s=one("select mp_get(%s)",(m,)); print('accepted, my_over:',s['now']['my_over'],'status',s['now']['status'])
sql("select mp_bowl(%s,'121212')",(m,)); s=one("select mp_get(%s)",(m,)); print('changed, my_over:',s['now']['my_over'])
as_(B); print('other admin sees digits?', one("select mp_get(%s)",(m,))['now'].get('my_over'))
as_(A)
for i in range(10):
    shift(m); as_(A); one("select mp_auto(%s)",(m,))
    s=one("select mp_get(%s)",(m,))
    if s['now']['over']!=ov or s['innings'][-1]['inns']!=s['match']['inns']: break
bl=[b for b in s['balls'] if b['o']==ov and b['i']==s['match']['inns'] and b['b']>0]
print('balls:',[(b['k'],b['r'],b['w']) for b in bl]); print(bl[0]['c']); print('free hit now:',s['innings'][-1]['free_hit'], s['now'] and s['now']['free_hit'])
try: sql("select mp_bowl(%s,'12345a')",(m,))
except Exception as e: print('bad input refused:',str(e).split('\n')[0])
