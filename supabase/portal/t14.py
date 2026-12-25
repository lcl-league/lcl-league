exec(open('t4.py').read().split("run('solo'")[0])
sql("update mp_matches set status='done' where status not in ('done','abandoned')")
F='00000000-0000-0000-0000-00000000000c'      # a follower
as_(A); m=one("select mp_create(%s)",(json.dumps({'title':'Live','team_a':'TEAM X','team_b':'TEAM Y','start_at':'2020-01-01T00:00:00Z','test':True,'mode':'team','squads':P}),))
as_(F); print('follow:', one("select mp_follow_set(%s,true)",(m,)), '| role says following', one("select mp_get(%s)",(m,))['role']['following'])
for step in range(400):
    if one("select status from mp_matches where id=%s",(m,)) in ('done','abandoned'): break
    if not human(m,A): shift(m); as_(A); one("select mp_auto(%s)",(m,))
rows=one("select json_agg(json_build_object('t',title,'b',body) order by id) from notifications where user_id=%s and category='mplive' and url=%s",(F,'#/match-room/'+str(m)))
print('live alerts kept for this match:', len(rows)); print('  ', rows[-1]['t'], '|', rows[-1]['b'].replace('\n',' | '))
# reports to the umpire
as_(A); rid=one("select mp_report(%s,'Bowler TX2 lost network at over 3, please check')",(m,))
print('admins alerted:', one("select count(*) from notifications where dedupe=%s",('mprep:'+str(rid),)))
as_(B); print('other admin sees report:', len(one("select mp_reports_get(%s)",(m,))))
as_(F)
try: sql("select mp_decide(%s,'ok')",(rid,)); print('BAD non-admin decided')
except Exception as e: print('non-admin decide refused ✓')
as_(B); sql("select mp_decide(%s,'Checked: network issue confirmed, over 3 stands as bowled.')",(rid,))
as_(A); r=one("select mp_reports_get(%s)",(m,))[0]; print('report:', r['status'], '|', r['decision'])
print('commentary:', [b['c'] for b in one("select mp_get(%s)",(m,))['balls']][-1]); print('reporter told:', one("select count(*) from notifications where dedupe=%s",('mpdec:'+str(rid),)))
