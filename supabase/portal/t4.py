import psycopg2, random, json, sys
random.seed(int(sys.argv[1]) if len(sys.argv)>1 else 3)
c=psycopg2.connect(host='localhost',port=5499,dbname='tx',user='postgres',password='pw'); c.autocommit=True; q=c.cursor()
def sql(s,a=()): q.execute(s,a)
def one(s,a=()): q.execute(s,a); return q.fetchone()[0]
def as_(u): sql("update t set uid=%s",(u,))
A='00000000-0000-0000-0000-00000000000a'; B='00000000-0000-0000-0000-00000000000b'
P={}
for tm,code in [('TEAM X','tx'),('TEAM Y','ty')]:
    P[tm]=[{'key':f'{code}{i}','name':f'{code.upper()}{i}'} for i in range(1,10)]
real_users=[r for r in (one("select array_agg(user_id::text) from lcl_player_links where player_key ~ '^t[xy][0-9]'") or [])]
def notif_real(): return one("select count(*) from notifications where user_id::text = any(%s)",(real_users,))
def shift(m): sql("update mp_matches set updated_at=updated_at-interval '10 s', start_at=start_at-interval '10 s' where id=%s",(m,)); sql("update mp_overs set called_at=called_at-interval '10 s' where match_id=%s",(m,))
def bowl(pp):
    if pp: a=[1,2,3,4,6]+[random.choice([1,2,3,4,6])]
    else: a=random.sample([1,1,2,2,3,3,4,4,6,6],6)
    random.shuffle(a); return ''.join(map(str,a))
def human(m,u):
    as_(u); s=one("select mp_get(%s)",(m,)); x=s['match']; role=s['role']; cap=role['captain_of']; ctl=role['controls']; now=s['now']
    inn=[i for i in s['innings'] if i['inns']==x['inns']]; inn=inn[0] if inn else None
    if x['status']=='toss' and not x['toss_winner'] and cap and cap==x['toss_caller']: sql("select mp_toss_call(%s,%s)",(m,random.choice(['heads','tails']))); return 'call'
    if x['status']=='toss' and cap and cap==x['toss_winner']: sql("select mp_toss_choose(%s,%s)",(m,random.choice(['bat','bowl']))); return 'toss'
    if x['status']=='xi' and cap and not any(p['team']==cap for p in s['xi']): sql("select mp_set_xi(%s,%s,%s)",(m,cap,json.dumps(P[cap][:6]))); return 'xi'
    if x['status']!='live' or not now: return None
    if inn['batter'] is None and cap==inn['bat_team'] and now['status'] in ('name_bowler','bowl','name_batter'):
        out=set(s['out']); k=[p['key'] for p in s['xi'] if p['team']==cap and p['active'] and p['key'] not in out and p['key'] not in now['bat_blocked']][0]
        sql("select mp_name(%s,'batter',%s)",(m,k)); return 'batter'
    if now['status']=='name_bowler' and cap==inn['bowl_team']:
        bo=s['bowler_overs']; k=[p['key'] for p in s['xi'] if p['team']==cap and p['active'] and bo.get(p['key'],0)<2]
        prev=[b for b in s['balls'] if b['i']==x['inns'] and b['o']==now['over']-1 and b['bowl']]
        k=[z for z in k if not prev or z!=prev[-1]['bowl']] or k
        random.shuffle(k); sql("select mp_name(%s,'bowler',%s)",(m,k[0])); return 'bowler'
    if now['status']=='bowl' and now['bowler'] in ctl and now.get('fh_extra'): sql("select mp_bowl(%s,%s)",(m,random.choice('12346'))); return 'fh bowl'
    if now['status']=='bowl' and now['bowler'] in ctl and now.get('rebowl'): sql("select mp_bowl(%s,%s)",(m,now['my_over'][now['ball_next']-1:])); return 'rebowl'
    if now['status']=='bowl' and now['bowler'] in ctl: sql("select mp_bowl(%s,%s)",(m,bowl(now['powerplay']))); return 'bowl'
    if now['status']=='bat' and inn['batter'] in ctl: sql("select mp_bat(%s,%s)",(m,''.join(random.choice('12346') for _ in range(1 if now.get('fh_extra') else 7-now['ball_next'])))); return 'bat'
def run(mode, humans, me=None):
    n0=notif_real(); as_(A)
    p={'title':'Test '+mode,'team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':True,'mode':mode,'squads':P}
    if me: p['me']=me
    m=one("select mp_create(%s)",(json.dumps(p),))
    if mode=='split':
        as_(B); sql("select mp_join(%s)",(m,))
    acts={}
    for step in range(900):
        st=one("select status from mp_matches where id=%s",(m,))
        if st in ('done','abandoned'): break
        did=None
        for u in humans:
            try: did=human(m,u) or did
            except Exception as e: print('human err',e); raise
            if did: acts[did]=acts.get(did,0)+1; break
        if not did:
            shift(m); as_(A); r=one("select mp_auto(%s)",(m,)); acts['auto:'+r.split(' ')[0]]=acts.get('auto:'+r.split(' ')[0],0)+1
    s=(as_(A), one("select mp_get(%s)",(m,)))[1]
    ok=all(i['runs']==sum(b['r']+b['x'] for b in s['balls'] if b['i']==i['inns']) and i['wkts']==sum(1 for b in s['balls'] if b['i']==i['inns'] and b['w']) for i in s['innings'])
    print(mode, s['match']['status'], s['match']['result'] and s['match']['result']['text'], '| totals ok', ok, '| real players alerted', notif_real()-n0, '| steps', step)
    print('   ', {k:v for k,v in sorted(acts.items())})
    ctl=s['xi']; print('    controls:', sorted(set((p['team'],p['linked']) for p in ctl)))
    return m,s
run('solo',[A],me='tx3')
run('team',[A])
run('split',[A,B])
