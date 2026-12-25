exec(open('t4.py').read().split("run('solo'")[0])
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'Cons','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':True,'mode':'split','squads':P}),))
as_(B); sql("select mp_join(%s)",(m,)); sql("update mp_matches set status='done' where test and id<>%s and status not in ('done','abandoned')",(m,))
cap={'TEAM X':A,'TEAM Y':B}
def g(u): as_(u); return one("select mp_get(%s)",(m,))
shift(m); as_(A); one("select mp_auto(%s)",(m,)); s=g(A); as_(cap[s['match']['toss_caller']]); sql("select mp_toss_call(%s,'heads')",(m,))
s=g(A); as_(cap[s['match']['toss_winner']]); sql("select mp_toss_choose(%s,'bowl')",(m,))
for t,u in cap.items(): as_(u); sql("select mp_set_xi(%s,%s,%s)",(m,t,json.dumps(P[t][:6])))
s=g(A); inn=s['innings'][0]; bo=cap[inn['bowl_team']]; ba=cap[inn['bat_team']]; bw=[p['key'] for p in s['xi'] if p['team']==inn['bowl_team']]; bt=[p['key'] for p in s['xi'] if p['team']==inn['bat_team']]
as_(ba); sql("select mp_name(%s,'batter',%s)",(m,bt[0])); as_(bo); sql("select mp_name(%s,'bowler',%s)",(m,bw[0])); sql("select mp_bowl(%s,'662341')",(m,))
as_(ba); sql("select mp_bat(%s,'111111')",(m,))
s=g(bo); print('over', s['now']['over'], 'status', s['now']['status'], 'last bowler', s['now']['last_bowler'])
if s['innings'][0]['batter'] is None: as_(ba); sql("select mp_name(%s,'batter',%s)",(m,bt[1]))
as_(bo); sql("select mp_name(%s,'bowler',%s)",(m,bw[0])); print('same bowler named again: accepted ✓')
sql("select mp_bowl(%s,'123461')",(m,))          # a legal pattern, but he bowled the last over
as_(ba); print('bat:', one("select mp_bat(%s,'123461')",(m,)), '(same digits on every ball — would be 6 wickets in a normal over)')
s=g(bo); ov=s['now']['over']; print('now: over', ov, 'fh_extra', s['now']['fh_extra'], 'status', s['now']['status'])
print([b['c'] for b in s['balls'] if b['o']==2 and b['b']>0][:2])
nb=[b for b in s['balls'] if b['o']==2 and b['k']=='nbextra']; print('+1 extra records:', len(nb), nb[0]['c'] if nb else '')
inn=[i for i in s['innings'] if i['inns']==s['match']['inns']][0]
print('innings runs', inn['runs'], '= balls', sum(b['r']+b['x'] for b in s['balls'] if b['i']==inn['inns']), '| extras', inn['extras'], '| legal balls', inn['balls'])
