import psycopg2, json, uuid
c=psycopg2.connect(host='localhost',port=5499,dbname='tx',user='postgres',password='pw'); c.autocommit=True; import keep; q=keep.install(c)
def one(s,a=()): q.execute(s,a); r=q.fetchone(); return r[0] if r else None
def as_(u): q.execute("update t set uid=%s",(u,))
U=lambda k: str(uuid.uuid5(uuid.NAMESPACE_DNS,k)); ADMIN='00000000-0000-0000-0000-00000000000a'
as_(ADMIN); m=one("select mp_create(%s)",('{"title":"T2","team_a":"TEAM X","team_b":"TEAM Y","start_at":"2020-01-01T00:00:00Z","test":false}',)); one("select mp_tick()")
tw=one("select toss_winner from mp_matches where id=%s",(m,)); as_(U('tx1' if tw=='TEAM X' else 'ty1')); q.execute("select mp_toss_choose(%s,'bat')",(m,))
for tm,cd in [('TEAM X','tx'),('TEAM Y','ty')]: as_(U(cd+'1')); q.execute("select mp_set_xi(%s,%s,%s)",(m,tm,json.dumps([{'key':f'{cd}{i}','name':f'{cd.upper()}{i}'} for i in range(1,7)])))
g=one("select mp_get(%s)",(m,)); inn=g['innings'][0]; bt='tx' if inn['bat_team']=='TEAM X' else 'ty'; bo='ty' if bt=='tx' else 'tx'
# 1) captains silent 45 s → next bowler / batter from the line-up; then the bowler silent for 3 min → penalty 36 + Free Hit
q.execute("update mp_overs set called_at=now()-interval '50 seconds' where match_id=%s",(m,)); one("select mp_tick()")
print('no bowler named:', one("select comm from mp_balls where match_id=%s order by id desc limit 1",(m,)))
q.execute("update mp_overs set called_at=now()-interval '50 seconds' where match_id=%s",(m,)); one("select mp_tick()")
print('no batter named:', one("select comm from mp_balls where match_id=%s order by id desc limit 1",(m,)), '| status', one("select status from mp_overs where match_id=%s order by over_no desc limit 1",(m,)))
q.execute("update mp_overs set called_at=now()-interval '5 minutes' where match_id=%s",(m,)); one("select mp_tick()")
g=one("select mp_get(%s)",(m,)); print('after bowler timeout:', g['innings'][0]['runs'], 'free_hit', g['now']['free_hit'], g['balls'][-1]['c'])
# 2) over 2: the batter is in; name the bowler, he bowls, the batter times out -> hit wicket
as_(U(bo+'1')); q.execute("select mp_name(%s,'bowler',%s)",(m,bo+'2')); as_(U(bo+'2')); q.execute("select mp_bowl(%s,'662341')",(m,))
q.execute("update mp_overs set called_at=now()-interval '5 minutes' where match_id=%s and status='bat'",(m,)); one("select mp_tick()")
g=one("select mp_get(%s)",(m,)); print('after batter timeout:', g['balls'][-1]['c'], '| wkts', g['innings'][0]['wkts'], '| status', g['now']['status'])
# 3) hold by captain, admin resume
as_(U(bo+'1')); q.execute("select mp_hold(%s,'Network issue for our bowler')",(m,)); print('hold:', one("select status from mp_matches where id=%s",(m,)))
as_(U('ty3'))
try: q.execute("select mp_admin(%s,'resume')",(m,)); print('BAD: member resumed')
except Exception as e: print('member resume refused ✓')
as_(ADMIN); q.execute("select mp_admin(%s,'resume')",(m,)); print('resumed:', one("select status from mp_matches where id=%s",(m,)))
# 4) free hit check on the next ball after a penalty: batter matching digit -> not out, 0
q.execute("update mp_innings set free_hit=true where match_id=%s",(m,))
g=one("select mp_get(%s)",(m,)); ov=g['now']['over']
as_(U(bt+'1')); q.execute("select mp_name(%s,'batter',%s)",(m,bt+'2')); q.execute("update mp_innings set free_hit=true where match_id=%s",(m,))
as_(U(bo+'1')); q.execute("select mp_name(%s,'bowler',%s)",(m,bo+'5')); as_(U(bo+'5')); q.execute("select mp_bowl(%s,'121346')",(m,))
as_(U(bt+'2')); q.execute("select mp_bat(%s,%s)",(m,'1'+'66666')); g=one("select mp_get(%s)",(m,)); fb=[b for b in g['balls'] if b['o']==ov and b['b']==1][0]
print('free hit ball:', fb['c'], '| wicket', fb['w'], 'runs', fb['r'])
# 5) secrecy: bowler's digits of the current over not visible to others
if one("select batter from mp_innings where match_id=%s and inns=1",(m,)) is None: as_(U(bt+'1')); q.execute("select mp_name(%s,'batter',%s)",(m,bt+'4'))
as_(U(bo+'1')); q.execute("select mp_name(%s,'bowler',%s)",(m,bo+'3')); as_(U(bo+'3')); q.execute("select mp_bowl(%s,'121346')",(m,))
as_(U('ty5')); g=one("select mp_get(%s)",(m,)); s=json.dumps(g); print('secret hidden:', '121346' not in s and g['now']['bowled'])
as_(U(bt+'2'))
try: q.execute("select mp_bowl(%s,'121346')",(m,)); print('BAD')
except Exception as e: print('batter cannot bowl ✓')
as_(U(bt+'3'))
try: q.execute("select mp_bat(%s,'111111')",(m,)); print('BAD other player batted')
except Exception as e: print('only the named batter can bat ✓:', str(e).split('\n')[0])
# chat rules
as_(U('ty5')); 
try: q.execute("select mp_chat_send(%s,'public','hello')",(m,)); print('public chat open during over ✓')
except Exception as e: print('public chat during over:', str(e).split('\n')[0])
q.execute("select mp_chat_send(%s,'TEAM Y','team only')",(m,)); print('team chat ok ✓')
as_(U('tx5'))
try: q.execute("select mp_chat_get(%s,'TEAM Y',0)",(m,)); print('BAD other team read')
except Exception as e: print('other team cannot read ✓')
g=one("select mp_get(%s)",(m,)); print([ (b['o'],b['b'],b['k'],b['r'],b['w'],b['c']) for b in g['balls'] if b['o']==2 and b['b']>0][:3])
