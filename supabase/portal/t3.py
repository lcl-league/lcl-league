import psycopg2, json, uuid
c=psycopg2.connect(host='localhost',port=5499,dbname='tx',user='postgres',password='pw'); c.autocommit=True; import keep; q=keep.install(c)
def one(s,a=()): q.execute(s,a); r=q.fetchone(); return r[0] if r else None
def as_(u): q.execute("update t set uid=%s",(u,))
def tryit(label, s, a, expect_ok):
    try: q.execute(s,a); print(('✓ ' if expect_ok else '✗ BAD (allowed) ')+label)
    except Exception as e: print(('✓ ' if not expect_ok else '✗ BAD (refused) ')+label+' — '+str(e).split('\n')[0])
U=lambda k: str(uuid.uuid5(uuid.NAMESPACE_DNS,k)); ADMIN='00000000-0000-0000-0000-00000000000a'
as_(ADMIN); m=one("select mp_create(%s)",('{"title":"T3","team_a":"TEAM X","team_b":"TEAM Y","start_at":"2020-01-01T00:00:00Z","test":false}',)); one("select mp_tick()")
tw=one("select toss_winner from mp_matches where id=%s",(m,)); as_(U('tx1' if tw=='TEAM X' else 'ty1')); q.execute("select mp_toss_choose(%s,'bat')",(m,))
as_(U('tx1')); tryit('XI of 7 refused', "select mp_set_xi(%s,'TEAM X',%s)", (m, json.dumps([{'key':f'tx{i}','name':f'TX{i}'} for i in range(1,8)])), False)
for tm,cd in [('TEAM X','tx'),('TEAM Y','ty')]: as_(U(cd+'1')); q.execute("select mp_set_xi(%s,%s,%s)",(m,tm,json.dumps([{'key':f'{cd}{i}','name':f'{cd.upper()}{i}'} for i in range(1,7)])))
g=one("select mp_get(%s)",(m,)); bt='tx' if g['innings'][0]['bat_team']=='TEAM X' else 'ty'; bo='ty' if bt=='tx' else 'tx'; BT='TEAM X' if bt=='tx' else 'TEAM Y'; BO='TEAM Y' if bt=='tx' else 'TEAM X'
# before the first ball: a change doesn't count
as_(U(bo+'1')); tryit('change before start (not counted)', "select mp_change(%s,%s,'sub',%s,%s,%s)", (m,BO,bo+'6',bo+'7',bo.upper()+'7'), True)
print('   subs left', one("select mp_get(%s)->'left'->%s->>'sub'",(m,BO)))
# bowler mention changes
as_(U(bt+'1')); q.execute("select mp_name(%s,'batter',%s)",(m,bt+'1')); as_(U(bo+'1'))
q.execute("select mp_name(%s,'bowler',%s)",(m,bo+'2'))
tryit('bowler change 1', "select mp_rename(%s,'bowler',%s)",(m,bo+'3'), True)
tryit('bowler change 2', "select mp_rename(%s,'bowler',%s)",(m,bo+'4'), True)
tryit('3rd bowler change refused', "select mp_rename(%s,'bowler',%s)",(m,bo+'5'), False)
as_(U(bt+'1'))
tryit('batter change 1', "select mp_rename(%s,'batter',%s)",(m,bt+'2'), True)
tryit('changed batter cannot come back this wicket', "select mp_rename(%s,'batter',%s)",(m,bt+'1'), False)
tryit('batter change 2', "select mp_rename(%s,'batter',%s)",(m,bt+'3'), True)
tryit('3rd batter change refused', "select mp_rename(%s,'batter',%s)",(m,bt+'4'), False)
as_(U(bo+'4')); q.execute("select mp_bowl(%s,'662341')",(m,))
as_(U(bt+'3')); q.execute("select mp_bat(%s,'111111')",(m,))   # plays; 662341 vs 111111 -> ball 5 is 4? no; 1 at pos 6 -> out on ball 6
# after start: changes count
as_(U(bo+'1'))
tryit('sub for a player who bowled refused', "select mp_change(%s,%s,'sub',%s,%s,%s)", (m,BO,bo+'4',bo+'8',bo.upper()+'8'), False)
tryit('impact for a player who bowled', "select mp_change(%s,%s,'impact',%s,%s,%s)", (m,BO,bo+'4',bo+'8',bo.upper()+'8'), True)
tryit('2nd impact refused', "select mp_change(%s,%s,'impact',%s,%s,%s)", (m,BO,bo+'5',bo+'9',bo.upper()+'9'), False)
tryit('removed player cannot return', "select mp_change(%s,%s,'sub',%s,%s,%s)", (m,BO,bo+'5',bo+'4',bo.upper()+'4'), False)
tryit('sub 1', "select mp_change(%s,%s,'sub',%s,%s,%s)", (m,BO,bo+'5',bo+'10',bo.upper()+'10'), True)
tryit('sub 2', "select mp_change(%s,%s,'sub',%s,%s,%s)", (m,BO,bo+'3',bo+'11',bo.upper()+'11'), True)
tryit('3rd sub refused', "select mp_change(%s,%s,'sub',%s,%s,%s)", (m,BO,bo+'2',bo+'12',bo.upper()+'12'), False)
print('   left', one("select mp_get(%s)->'left'->%s",(m,BO)))
as_(U(bt+'1')); tryit('other captain cannot change my team', "select mp_change(%s,%s,'sub',%s,%s,%s)", (m,BO,bo+'2',bo+'13','x'), False)
print('   lim', one("select mp_limit(%s)",(m,)))
