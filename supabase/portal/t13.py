exec(open('t4.py').read().split("run('solo'")[0])
C='00000000-0000-0000-0000-00000000000c'; D='00000000-0000-0000-0000-00000000000d'
sql("update mp_matches set status='done' where status not in ('done','abandoned')")
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'2v2','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2099-01-01T00:00:00Z','test':True,'mode':'squad','size':2,'squads':P}),))
as_(B); sql("select mp_join_side(%s,'TEAM Y')",(m,)); as_(C); sql("select mp_join_side(%s,'TEAM X')",(m,)); as_(D); sql("select mp_join_side(%s,'TEAM Y')",(m,))
try: as_('00000000-0000-0000-0000-00000000000e'); sql("select mp_join_side(%s,'TEAM X')",(m,)); print('BAD non-admin joined')
except Exception as e: print('non-admin refused ✓')
sql("insert into profiles (id, role) values ('00000000-0000-0000-0000-00000000000e','admin') on conflict (id) do update set role='admin'")
try: as_('00000000-0000-0000-0000-00000000000e'); sql("select mp_join_side(%s,'TEAM X')",(m,)); print('BAD joined a full side')
except Exception as e: print('full side refused ✓:', str(e).split('\n')[0])
as_(A); print('sides:', {k:[(p['name'][:8],p['captain']) for p in v['people']] for k,v in one("select mp_sides(%s)",(m,)).items()})
sql("update mp_matches set start_at=now()-interval '1 s' where id=%s",(m,))
humans=[A,B,C,D]; acts={}
for step in range(1500):
    st=one("select status from mp_matches where id=%s",(m,))
    if st in ('done','abandoned'): break
    did=None
    for u in humans:
        did=human(m,u)
        if did: acts[did]=acts.get(did,0)+1; break
    if not did: shift(m); as_(A); one("select mp_auto(%s)",(m,))
as_(A); s=one("select mp_get(%s)",(m,))
print('result:', s['match']['result'] and s['match']['result']['text'], '| steps', step, '| actions', acts)
print('who played:', {k:[(p['name'][:8],len(p['players'])) for p in v['people']] for k,v in one("select mp_sides(%s)",(m,)).items()})
ok=all(i['runs']==sum(b['r']+b['x'] for b in s['balls'] if b['i']==i['inns']) for i in s['innings']); print('totals ok', ok)
