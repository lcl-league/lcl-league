import psycopg2, json
c=psycopg2.connect(host='localhost',port=5499,dbname='tx',user='postgres',password='pw'); c.autocommit=True; q=c.cursor()
def sql(s,a=()): q.execute(s,a)
def one(s,a=()): q.execute(s,a); return q.fetchone()[0]
def as_(u): sql("update t set uid=%s",(u,))
U=lambda k: one("select user_id::text from lcl_player_links where player_key=%s",(k,))
A='00000000-0000-0000-0000-00000000000a'
sql("update mp_settings set audience='linked'"); sql("update mp_matches set status='done' where status not in ('done','abandoned')")
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'Real','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':False}),))
one("select mp_tick()")
as_(U('ty3')); s=one("select mp_get(%s)",(m,)); print('status', s['match']['status'], '| caller', s['match']['toss_caller'], '| winner', s['match']['toss_winner'], '| ty3 can take now?', s['role']['can_take'])
try: sql("select mp_take_cap(%s,'TEAM Y')",(m,)); print('took too early!')
except Exception as e: print('too early refused:', str(e).split('\n')[0])
try: sql("select mp_toss_call(%s,'heads')",(m,)); print('ty3 called without being captain!')
except Exception as e: print('non-captain call refused:', str(e).split('\n')[0])
as_(U('tx3')); 
try: sql("select mp_take_cap(%s,'TEAM Y')",(m,)); print('other team took!')
except Exception as e: print('other team refused:', str(e).split('\n')[0])
sql("update mp_matches set updated_at=now()-interval '70 s' where id=%s",(m,))
as_(U('ty3')); print('after 1 min, ty3 can take?', one("select mp_get(%s)",(m,))['role']['can_take'])
sql("select mp_take_cap(%s,'TEAM Y')",(m,)); s=one("select mp_get(%s)",(m,)); print('ty3 role → captain_of', s['role']['captain_of'], 'acting', s['role']['acting'])
sql("select mp_toss_call(%s,'heads')",(m,)); s=one("select mp_get(%s)",(m,)); x=s['match']; print('toss:', x['toss_call'], '→', x['toss_coin'], '| winner', x['toss_winner'], '|', [b['c'] for b in s['balls']][-1])
print('captain alerted:', one("select count(*) from notifications where user_id=%s and dedupe like 'mp-acting:%%'",(U('ty1'),)))
as_(U('ty1')); print('captain can take back?', one("select mp_get(%s)",(m,))['role']['can_take']); sql("select mp_take_cap(%s,'TEAM Y')",(m,)); 
s=one("select mp_get(%s)",(m,)); print('captain back → acting', s['match']['acting'], '|', [b['c'] for b in s['balls']][-1])
# silent caller: website calls after 1 minute
as_(A); m2=one("select mp_create(%s)",(json.dumps({'title':'R2','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':False}),))
one("select mp_tick()"); sql("update mp_matches set updated_at=now()-interval '70 s' where id=%s",(m2,)); one("select mp_tick()")
as_(A); x=one("select mp_get(%s)",(m2,))['match']; print('silent caller → call', x['toss_call'], 'coin', x['toss_coin'], 'winner', x['toss_winner'])
sql("update mp_settings set audience='admins'")
