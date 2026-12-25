import psycopg2, json, random
random.seed(7)
c=psycopg2.connect(host='localhost',port=5499,dbname='tx',user='postgres',password='pw'); c.autocommit=True; q=c.cursor()
def sql(s,a=()): q.execute(s,a)
def one(s,a=()): q.execute(s,a); return q.fetchone()[0]
def as_(u): sql("update t set uid=%s",(u,))
A='00000000-0000-0000-0000-00000000000a'; B='00000000-0000-0000-0000-00000000000b'
d=json.load(open('/home/claude/lcl-league/data/s09.json'))
sq={t['name']:[{'key':str(p['id']),'name':p['name']} for p in t['players']] for t in d['teams']}
CSK,MI='CHENNAI SUPER KINGS','MUMBAI INDIANS'
sql("update mp_matches set status='done' where status not in ('done','abandoned')")
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'Test match','team_a':CSK,'team_b':MI,'start_at':'2020-01-01T00:00:00Z','test':True,'mode':'split','squads':{CSK:sq[CSK],MI:sq[MI]}}),))
as_(B); sql("select mp_join(%s)",(m,))
cap={CSK:A,MI:B}; S={}
def snap(name,u): as_(u); S[name]=one("select mp_get(%s)",(m,)); 
def shift(): sql("update mp_matches set updated_at=updated_at-interval '10 s', start_at=start_at-interval '10 s' where id=%s",(m,)); sql("update mp_overs set called_at=called_at-interval '10 s' where match_id=%s",(m,))
shift(); as_(A); one("select mp_auto(%s)",(m,))           # toss time: MI calls
snap('call',B)
as_(B); sql("select mp_toss_call(%s,'heads')",(m,)); w=one("select toss_winner from mp_matches where id=%s",(m,))
snap('tosswon',cap[w])
as_(cap[w]); sql("select mp_toss_choose(%s,%s)",(m,'bat' if w==CSK else 'bowl'))
snap('xi',A)
for t,u in cap.items(): as_(u); sql("select mp_set_xi(%s,%s,%s)",(m,t,json.dumps(sq[t][:6])))
bt=[p['key'] for p in sq[CSK][:6]]; bw=[p['key'] for p in sq[MI][:6]]
as_(A); sql("select mp_name(%s,'batter',%s)",(m,bt[0]))
snap('namebowler',B)
as_(B); sql("select mp_name(%s,'bowler',%s)",(m,bw[1]))
snap('bowl',B)
as_(B); sql("select mp_bowl(%s,'662341')",(m,))
snap('bowled',B); snap('bat',A)
as_(A); sql("select mp_bat(%s,'126646')",(m,))                 # 1,2,6,6 then OUT on ball 5 (4 v 4)
snap('wicket',A)
as_(A); sql("select mp_name(%s,'batter',%s)",(m,bt[1]))
snap('rebowl',B)
as_(B); sql("select mp_bowl(%s,'2')",(m,)); as_(A); sql("select mp_bat(%s,'6')",(m,))
# over 2: the captain names the same bowler again -> no-ball over
as_(B); sql("select mp_name(%s,'bowler',%s)",(m,bw[1])); sql("select mp_bowl(%s,'213464')",(m,))
as_(A); sql("select mp_bat(%s,'413466')",(m,))
snap('fhbowl',B)
as_(B); sql("select mp_bowl(%s,'3')",(m,))
snap('fhbat',A)
as_(A); sql("select mp_bat(%s,'6')",(m,))
snap('after_fh',A)
# chat + a report to the umpire
as_(A); sql("select mp_chat_send(%s,%s,%s)",(m,CSK,'Next over: keep 2 and 6 away from their opener 👀')); sql("select mp_chat_send(%s,'public','What a free hit! 🔥')",(m,))
as_(B); sql("select mp_chat_send(%s,'public','Wait till our powerplay ends 😄')",(m,))
as_(A); rid=one("select mp_report(%s,'My batter Ajmal Khan lost network for a minute in over 2')",(m,))
as_(B); sql("select mp_decide(%s,'Checked: the balls were entered in time, over 2 stands. Play on.')",(rid,))
as_(A); S['_chat_csk']=one("select mp_chat_get(%s,%s,0)",(m,CSK)); S['_chat_pub']=one("select mp_chat_get(%s,'public',0)",(m,)); S['_reports']=one("select mp_reports_get(%s)",(m,))
# play the rest quickly (same helper players as the tests)
exec(open('/tmp/mpt/t4.py').read().split("def run(")[0].split("real_users=")[0])
def human(u):
    as_(u); s=one("select mp_get(%s)",(m,)); x=s['match']; role=s['role']; capx=role['captain_of']; ctl=role['controls']; now=s['now']
    inn=[i for i in s['innings'] if i['inns']==x['inns']]; inn=inn[0] if inn else None
    if x['status']!='live' or not now: return None
    if inn['batter'] is None and capx==inn['bat_team'] and now['status'] in ('name_bowler','bowl','name_batter'):
        k=[p['key'] for p in s['xi'] if p['team']==capx and p['active'] and p['key'] not in set(s['out'])]; sql("select mp_name(%s,'batter',%s)",(m,k[0])); return 1
    if now['status']=='name_bowler' and capx==inn['bowl_team']:
        bo=s['bowler_overs']; k=[p['key'] for p in s['xi'] if p['team']==capx and p['active'] and bo.get(p['key'],0)<2 and p['key']!=now.get('last_bowler')]; random.shuffle(k); sql("select mp_name(%s,'bowler',%s)",(m,k[0])); return 1
    if now['status']=='bowl' and now['bowler'] in ctl:
        n=1 if now.get('fh_extra') else 7-now['ball_next']
        dg=''.join(random.sample('12346',5)); v=(dg[:n-1]+dg[0]) if (now['powerplay'] and n>=3) else ''.join(random.sample('1122334466',n))
        sql("select mp_bowl(%s,%s)",(m,v)); return 1
    if now['status']=='bat' and inn['batter'] in ctl: sql("select mp_bat(%s,%s)",(m,''.join(random.choice('012346') for _ in range(1 if now.get('fh_extra') else 7-now['ball_next'])))); return 1
for i in range(400):
    st=one("select status from mp_matches where id=%s",(m,))
    if st=='break' and 'break' not in S: snap('break',A); sql("update mp_matches set updated_at=updated_at-interval '1 hour' where id=%s",(m,)); as_(A); one("select mp_auto(%s)",(m,))
    if st in ('done','abandoned'): break
    if st=='live' and one("select inns from mp_matches where id=%s",(m,))==2 and 'inns2' not in S:
        s2=(as_(B), one("select mp_get(%s)",(m,)))[1]
        if s2['now'] and s2['now']['status']=='bowl' and s2['now']['bowler'] in s2['role']['controls'] and s2['now']['over']>=3: S['inns2']=s2
    if not (human(A) or human(B)): shift(); as_(A); one("select mp_auto(%s)",(m,))
snap('done',A)
json.dump(S,open('/tmp/demo/states.json','w'))
print({k:(v['match']['status'] if isinstance(v,dict) and 'match' in v else len(v)) for k,v in S.items()})
print('result:', S['done']['match']['result'])
