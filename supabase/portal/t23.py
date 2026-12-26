exec(open('t18.py').read().split("for i in range(300):")[0])
X=lambda q,a=(): one(q,a)
def step(n, until):
    for i in range(n):
        sql("select mp_tick()"); st=X("select status from mp_matches where id=%s",(m,)); inns=X("select inns from mp_matches where id=%s",(m,))
        if until(st, inns): return st, inns
        for u in (A,B):
            try: human(m,u)
            except Exception as e: pass
        shift(m); sql("update mp_matches set updated_at=updated_at-interval '3 minutes' where id=%s and status='break'",(m,))
    return st, inns
print('to innings 2:', step(400, lambda st,i: st=='live' and i==2))
# force a tie at the end of innings 2
r1=X("select runs from mp_innings where match_id=%s and inns=1",(m,))
sql("update mp_innings set runs=%s, over_no=9 where match_id=%s and inns=2",(r1,m)); sql("select mp_check_end(%s)",(m,))
print('after the tie:', X("select status from mp_matches where id=%s",(m,)), '| target', X("select target from mp_matches where id=%s",(m,)), '|', X("select comm from mp_balls where match_id=%s and kind='note' order by id desc limit 1",(m,)))
print('super over 1st innings:', step(200, lambda st,i: st=='live' and i==3))
i2bat=X("select bat_team from mp_innings where match_id=%s and inns=2",(m,)); i3bat=X("select bat_team from mp_innings where match_id=%s and inns=3",(m,))
print('   team that batted 2nd bats first in the super over:', i2bat==i3bat, i3bat)
g=(as_(A),X("select mp_get(%s)",(m,)))[1]; print('   powerplay rule in the super over:', g['now']['powerplay'])
st=step(300, lambda st,i: st=='done' or (st=='break' and i>=4))
print('end:', st, '| super over innings:', X("select array_agg(inns||':'||bat_team||' '||runs||'/'||wkts||' ('||balls||' balls)' order by inns) from mp_innings where match_id=%s and inns>2",(m,)))
print('result:', X("select result->>'text' from mp_matches where id=%s",(m,)))
print('max wickets in a super over innings:', X("select max(wkts) from mp_innings where match_id=%s and inns>2",(m,)), '| max balls:', X("select max(balls) from mp_innings where match_id=%s and inns>2",(m,)))
