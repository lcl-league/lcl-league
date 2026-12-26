exec(open('t18.py').read().split("for i in range(300):")[0])
for i in range(300):
    sql("select mp_tick()"); s=(as_(A),one("select mp_get(%s)",(m,)))[1]
    if s['match']['status']=='live' and s['now'] and s['now']['status']=='name_bowler': break
    for u in (A,B): human(m,u)
    shift(m)
X=lambda q,a=(): one(q,a)
as_(A); print('status', s['now']['status'], '| nudge before 45 s →', X("select mp_nudge(%s)",(m,)))
sql("update mp_overs set called_at=now()-interval '46 s' where match_id=%s and status='name_bowler'",(m,))
print('nudge after 45 s →', X("select mp_nudge(%s)",(m,)), '|', X("select comm from mp_balls where match_id=%s and kind='note' order by id desc limit 1",(m,)))
as_('00000000-0000-0000-0000-0000000000ee'); print('non-admin (gate) →', X("select mp_nudge(%s)",(m,)))
