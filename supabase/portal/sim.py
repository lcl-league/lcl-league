import psycopg2, random, uuid, sys
random.seed(int(sys.argv[1]) if len(sys.argv)>1 else 1)
c=psycopg2.connect(host='localhost',port=5499,dbname='tx',user='postgres',password='pw'); c.autocommit=True; import keep; q=keep.install(c)
def sql(s,a=()): q.execute(s,a); 
def one(s,a=()): q.execute(s,a); return q.fetchone()[0]
def as_(u): sql("update t set uid=%s",(u,))
ADMIN='00000000-0000-0000-0000-00000000000a'
# two test teams with 7 linked players each
P={}
for tm,code in [('TEAM X','TX'),('TEAM Y','TY')]:
    for i in range(1,8):
        k=f'{code.lower()}{i}'; u=str(uuid.uuid5(uuid.NAMESPACE_DNS,k)); P[k]=u
        sql("insert into auth.users(id) values (%s) on conflict do nothing",(u,))
        sql("insert into profiles(id,full_name,role) values (%s,%s,'member') on conflict do nothing",(u,k))
        sql("insert into lcl_player_links(user_id,player_key,player_name,team,status) values (%s,%s,%s,%s,'approved') on conflict (user_id) do update set player_key=excluded.player_key,team=excluded.team,status='approved'",(u,k,k.upper(),tm))
    sql("insert into lcl_teams(code,name,captain_key,captain_name) values (%s,%s,%s,%s) on conflict (code) do update set name=excluded.name,captain_key=excluded.captain_key",(code,tm,code.lower()+'1',code+'1'))
cap={'TEAM X':P['tx1'],'TEAM Y':P['ty1']}
as_(ADMIN)
m=one("select mp_create(%s)",('{"title":"Test","team_a":"TEAM X","team_b":"TEAM Y","start_at":"2020-01-01T00:00:00Z","test":false}',))
one("select mp_tick()")
tw=one("select toss_winner from mp_matches where id=%s",(m,)); as_(cap[tw]); sql("select mp_toss_choose(%s,%s)",(m,random.choice(['bat','bowl'])))
import json
for tm,code in [('TEAM X','tx'),('TEAM Y','ty')]:
    as_(cap[tm]); sql("select mp_set_xi(%s,%s,%s)",(m,tm,json.dumps([{'key':f'{code}{i}','name':f'{code.upper()}{i}'} for i in range(1,7)])))
def bowl_pattern(ov):
    d=[1,2,3,4,6]
    if ov<=2: x=d[:]; x.append(random.choice(d)); random.shuffle(x); return ''.join(map(str,x))
    while True:
        x=[random.choice(d) for _ in range(6)]
        if max(x.count(v) for v in d)<=2: return ''.join(map(str,x))
steps=0; errs=[]
while steps<400:
    steps+=1
    st=one("select status from mp_matches where id=%s",(m,))
    if st in ('done','abandoned'): break
    if st=='break': sql("update mp_matches set updated_at=now()-interval '6 minutes' where id=%s",(m,)); one("select mp_tick()"); continue
    g=one("select mp_get(%s)",(m,)); now=g['now']; inn=[i for i in g['innings'] if i['inns']==g['match']['inns']][0]
    bt,bo=inn['bat_team'],inn['bowl_team']; tbat='tx' if bt=='TEAM X' else 'ty'; tbowl='tx' if bo=='TEAM X' else 'ty'
    if inn['batter'] is None and now['status'] in ('name_bowler','bowl','name_batter'):
        out=set(g['out']); nxt=[f'{tbat}{i}' for i in range(1,7) if f'{tbat}{i}' not in out][0]
        as_(cap[bt]); sql("select mp_name(%s,'batter',%s)",(m,nxt)); continue
    if now['status']=='name_bowler':
        used=g['bowler_overs']; cands=[f'{tbowl}{i}' for i in range(1,7) if used.get(f'{tbowl}{i}',0)<2]
        as_(cap[bo]); sql("select mp_name(%s,'bowler',%s)",(m,random.choice(cands))); continue
    if now['status']=='bowl':
        as_(P[now['bowler']])
        try: sql("select mp_bowl(%s,%s)",(m,'123456'))   # invalid (5) must be refused
        except Exception as e: errs.append('ok-refused')
        sql("select mp_bowl(%s,%s)",(m,'4' if now.get('fh_extra') else (one("select substr(bowl_digits, ball_next) from mp_overs where match_id=%s and inns=(select inns from mp_matches where id=%s) and over_no=%s",(m,m,now['over'])) if now.get('rebowl') else bowl_pattern(now['over'])))); continue
    if now['status']=='bat':
        n=1 if now.get('fh_extra') else 7-now['ball_next']; as_(P[inn['batter']])
        try: sql("select mp_bat(%s,%s)",(m,'5'*n)); errs.append('BAD: 5 accepted')
        except Exception: pass
        sql("select mp_bat(%s,%s)",(m,''.join(random.choice('12346') for _ in range(n)))); continue
    print('stuck', now); break
g=one("select mp_get(%s)",(m,))
for i in g['innings']:
    b=[x for x in g['balls'] if x['i']==i['inns']]
    s=sum(x['r']+x['x'] for x in b); w=sum(1 for x in b if x['w'])
    print('inns',i['inns'],i['bat_team'],f"{i['runs']}/{i['wkts']}", 'balls',i['balls'],'check runs',s==i['runs'],'wkts',w==i['wkts'])
print('result',g['match']['result'], 'steps',steps, set(errs))
print('\n'.join(x['c'] for x in g['balls'][:8]))
