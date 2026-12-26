exec(open('t18.py').read().split("now=s['now']")[0])
X=lambda q,a=(): one(q,a)
inns=X("select inns from mp_matches where id=%s",(m,)); ov=X("select over_no from mp_innings where match_id=%s and inns=%s",(m,inns))
bt=X("select bat_team from mp_innings where match_id=%s and inns=%s",(m,inns)); bw=X("select bowl_team from mp_innings where match_id=%s and inns=%s",(m,inns))
capbat = A if bt=='TEAM X' else B; capbowl = B if capbat==A else A
print('teams bat',bt,'bowl',bw)
# 1) the batter types first; his digits are hidden from the bowler; the bowler types → the balls are played
as_(capbat); r=X("select mp_bat(%s,'666666')",(m,)); print('batter first →', r)
as_(capbowl); g=X("select mp_get(%s)",(m,)); print('bowler sees bat_in', g['now']['bat_in'], '| bowler sees batter digits?', g['now'].get('my_bat'))
as_(capbat); g=X("select mp_get(%s)",(m,)); print('batter sees his own', g['now'].get('my_bat'))
c0=X("select called_at from mp_overs where match_id=%s and inns=%s and over_no=%s",(m,inns,ov)); n0=X("select count(*) from mp_balls where match_id=%s and ball>0",(m,))
as_(capbowl); sql("select mp_bowl(%s,%s)",(m,'123462' if ov in (1,2) else '112233'))
print('after the bowler: balls played', X("select count(*) from mp_balls where match_id=%s and ball>0",(m,))-n0, '| status', X("select status from mp_overs where match_id=%s and inns=%s and over_no=%s",(m,inns,ov)))
# 2) the bowler first, then the batter: same clock (called_at not reset)
for i in range(60):
    st=X("select status from mp_overs where match_id=%s and inns=%s and over_no=(select over_no from mp_innings where match_id=%s and inns=%s)",(m,inns,m,inns))
    if st=='bowl': break
    for u in (A,B): human(m,u)
ov=X("select over_no from mp_innings where match_id=%s and inns=%s",(m,inns)); c0=X("select called_at from mp_overs where match_id=%s and inns=%s and over_no=%s",(m,inns,ov))
nb=X("select ball_next from mp_overs where match_id=%s and inns=%s and over_no=%s",(m,inns,ov))
as_(capbowl); g=X("select mp_get(%s)",(m,)); d='123462' if g['now']['powerplay'] else '112233'
if g['now'].get('rebowl'): d=d[:7-nb]
sql("select mp_bowl(%s,%s)",(m,d)); c1=X("select called_at from mp_overs where match_id=%s and inns=%s and over_no=%s",(m,inns,ov))
print('same clock after bowler typed:', c0==c1)
# 3) who sees which call: batting side doesn't see whether the bowler has typed; bowling side doesn't see the batter's
for i in range(80):
    st=X("select status from mp_overs where match_id=%s and inns=(select inns from mp_matches where id=%s) and over_no=(select over_no from mp_innings where match_id=%s and inns=(select inns from mp_matches where id=%s))",(m,m,m,m))
    if st=='bowl': break
    for u in (A,B): human(m,u)
inns=X("select inns from mp_matches where id=%s",(m,)); bt=X("select bat_team from mp_innings where match_id=%s and inns=%s",(m,inns))
capbat = A if bt=='TEAM X' else B; capbowl = B if capbat==A else A
as_(capbat); g=X("select mp_get(%s)",(m,)); print('batting side sees bowled:', g['now']['bowled'], 'bat_in:', g['now']['bat_in'])
as_(capbowl); g=X("select mp_get(%s)",(m,)); print('bowling side sees bowled:', g['now']['bowled'], 'bat_in:', g['now']['bat_in'])
as_('00000000-0000-0000-0000-00000000000c'); g=X("select mp_get(%s)",(m,)); print('admin not playing sees bowled:', g['now']['bowled'], 'bat_in:', g['now']['bat_in'])
