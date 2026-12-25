exec(open('t4.py').read().split("run('solo'")[0])
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'RB','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':True,'mode':'split','squads':P}),))
as_(B); sql("select mp_join(%s)",(m,))
def g(u): as_(u); return one("select mp_get(%s)",(m,))
sql("update mp_matches set status='done' where test and id<>%s and status not in ('done','abandoned')",(m,))
shift(m); as_(A); one("select mp_auto(%s)",(m,))   # toss
s=g(A); as_({'TEAM X':A,'TEAM Y':B}[s['match']['toss_caller']]); sql("select mp_toss_call(%s,'tails')",(m,))
s=g(A); tw=s['match']['toss_winner']; cap={'TEAM X':A,'TEAM Y':B}
as_(cap[tw]); sql("select mp_toss_choose(%s,'bowl')",(m,))
for t,u in cap.items(): as_(u); sql("select mp_set_xi(%s,%s,%s)",(m,t,json.dumps(P[t][:6])))
s=g(A); inn=s['innings'][0]; bowlU=cap[inn['bowl_team']]; batU=cap[inn['bat_team']]
bt=[p['key'] for p in s['xi'] if p['team']==inn['bat_team']]; bw=[p['key'] for p in s['xi'] if p['team']==inn['bowl_team']]
as_(batU); sql("select mp_name(%s,'batter',%s)",(m,bt[0])); as_(bowlU); sql("select mp_name(%s,'bowler',%s)",(m,bw[0]))
as_(bowlU); sql("select mp_bowl(%s,'123461')",(m,))
as_(batU); print('bat:', one("select mp_bat(%s,'666466')",(m,)))
s=g(batU); print('after wicket → status', s['now']['status'], '| ball_next', s['now']['ball_next'])
as_(batU); sql("select mp_name(%s,'batter',%s)",(m,bt[1])); s=g(bowlU)
print('after naming → status', s['now']['status'], 'rebowl', s['now']['rebowl'], s['now']['rebowl_why'], '| bowler sees', s['now']['my_over'])
as_(batU)
try: sql("select mp_bat(%s,'12')",(m,)); print('batter could bat early!')
except Exception as e: print('batter must wait:', str(e).split('\n')[0])
as_(bowlU); sql("select mp_bowl(%s,'62')",(m,)); s=g(bowlU); print('re-typed → my_over', s['now']['my_over'], 'status', s['now']['status'], 'noball', s['now'].get('fh_extra'))
as_(batU); print('bat 2:', one("select mp_bat(%s,'12')",(m,)))
print([b['c'] for b in g(A)['balls'] if b['k']!='note'][-3:])
# over 2: batter change after the bowler typed
s=g(A); 
as_(bowlU); sql("select mp_name(%s,'bowler',%s)",(m,bw[1])); sql("select mp_bowl(%s,'216434')",(m,))
s=g(A); print('over 2 status', s['now']['status'], 'batter', s['innings'][0]['batter'])
as_(batU); (g(batU)['innings'][0]['batter'] is None) and sql("select mp_name(%s,'batter',%s)",(m,bt[2])); s=g(batU); print('named →', s['now']['status']); sql("select mp_rename(%s,'batter',%s)",(m,bt[3])); s=g(bowlU); print('after batter change → status', s['now']['status'], 'rebowl', s['now']['rebowl'], s['now']['rebowl_why'], 'my_over', s['now']['my_over'])
# timeout keeps digits
sql("update mp_overs set called_at=now()-interval '4 min' where match_id=%s",(m,)); one("select mp_tick()")
s=g(bowlU); print('after timeout → status', s['now']['status'], 'my_over', s['now']['my_over'], '|', [b['c'] for b in s['balls']][-1])
# bowler change before the first ball resets the digits
as_(bowlU); 
try: sql("select mp_rename(%s,'bowler',%s)",(m,bw[2])); s=g(bowlU); print('bowler changed → status', s['now']['status'], 'digits', s['now']['my_over'], 'bowler', s['now']['bowler'])
except Exception as e: print('rename err', e)
