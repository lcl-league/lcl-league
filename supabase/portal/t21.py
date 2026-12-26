exec(open('t18.py').read().split("now=s['now']")[0])
X=lambda q,a=(): one(q,a)
inns=X("select inns from mp_matches where id=%s",(m,)); bt=X("select bat_team from mp_innings where match_id=%s and inns=%s",(m,inns)); bw=X("select bowl_team from mp_innings where match_id=%s and inns=%s",(m,inns))
L=[r for r in (lambda: (q.execute("select slot, player_key from mp_xi where match_id=%s and team=%s and active order by slot",(m,bw)), q.fetchall())[1])()]
print('bowling line-up', [k for _,k in L])
capbowl = A if bw=='TEAM X' else B; capbat = B if capbowl==A else A
# user's example: overs 1-5 bowled by line-up 1..5, over 6 the captain is silent for 45 s
sql("delete from mp_balls where match_id=%s",(m,)); sql("delete from mp_overs where match_id=%s",(m,))
for o in range(1,6): sql("insert into mp_overs (match_id,inns,over_no,status,bowler,ball_next) values (%s,%s,%s,'done',%s,7)",(m,inns,o,L[o-1][1]))
sql("update mp_innings set over_no=6 where match_id=%s and inns=%s",(m,inns))
sql("insert into mp_overs (match_id,inns,over_no,status,called_at) values (%s,%s,6,'name_bowler',now()-interval '50 s')",(m,inns))
as_(capbowl)
try: sql("select mp_name(%s,'bowler',%s)",(m,L[5][1])); print('✗ BAD 6th bowler accepted')
except Exception as e: print('✓ 6th bowler refused —', str(e).split('\n')[0])
sql("update mp_overs set called_at=now()-interval '50 s' where match_id=%s and over_no=6",(m,))
sql("select mp_tick()")
print('auto bowler for over 6 →', X("select bowler from mp_overs where match_id=%s and inns=%s and over_no=6",(m,inns)), '(expected', L[0][1],')', '|', X("select comm from mp_balls where match_id=%s and kind='note' order by id desc limit 1",(m,)))
# if line-up 1 has bowled 2 overs → line-up 2
sql("update mp_overs set bowler=%s where match_id=%s and inns=%s and over_no=2",(L[0][1],m,inns)); 
print('next if #1 has 2 overs (prev=#5):', X("select mp_next_bowler(%s,%s,6)",(m,inns)), '(expected', L[2][1],': #2 has no over now and 5 bowlers are used)')
sql("update mp_overs set bowler=%s where match_id=%s and inns=%s and over_no=2",(L[1][1],m,inns))
# batter: after the dismissed player in the line-up, wrapping
B_=[k for _,k in (lambda: (q.execute("select slot, player_key from mp_xi where match_id=%s and team=%s and active order by slot",(m,bt)), q.fetchall())[1])()]
sql("update mp_innings set batter=null, bat_blocked='{}' where match_id=%s and inns=%s",(m,inns))
sql("insert into mp_balls (match_id,inns,over_no,ball,batter,bowler,kind,wicket,runs,extras) values (%s,%s,5,6,%s,%s,'wicket',true,0,0)",(m,inns,B_[2],L[4][1]))
print('next batter after #3 out →', X("select mp_next_batter(%s,%s)",(m,inns)), '(expected', B_[3],')')
for k in B_[3:]: sql("insert into mp_balls (match_id,inns,over_no,ball,batter,bowler,kind,wicket,runs,extras) values (%s,%s,5,6,%s,%s,'wicket',true,0,0)",(m,inns,k,L[4][1]))
print('after the last one out (wrap) →', X("select mp_next_batter(%s,%s)",(m,inns)), '(expected', B_[0],')')
# changes only before the final call
sql("delete from mp_balls where match_id=%s and wicket and batter=any(%s)",(m,B_[3:]))
sql("update mp_innings set batter=%s, batter_from=(select count(*) from mp_balls where match_id=%s and ball>0 and kind<>'note') where match_id=%s and inns=%s",(B_[3],m,m,inns))
sql("update mp_overs set status='bowl', bowl_digits=null, called_at=now()-interval '130 s' where match_id=%s and over_no=6",(m,))
def tryit(l,s,a,ok):
    try: sql(s,a); print(('✓ ' if ok else '✗ BAD ')+l)
    except Exception as e: print(('✓ ' if not ok else '✗ BAD ')+l+' — '+str(e).split('\n')[0])
as_(capbat); tryit('batter change after the final call refused', "select mp_rename(%s,'batter',%s)",(m,B_[4]),False)
sql("update mp_overs set called_at=now()-interval '70 s' where match_id=%s and over_no=6",(m,))
bench=[p for p in P[bt] if p['key'] not in B_][0]
tryit('substitute in place of the batter at the crease (2nd call)', "select mp_change(%s,%s,'sub',%s,%s,%s)",(m,bt,B_[3],bench['key'],bench['name']),True)
print('batter now', X("select batter from mp_innings where match_id=%s and inns=%s",(m,inns)), '| clock restarted', X("select now()-called_at < interval '5 s' from mp_overs where match_id=%s and over_no=6",(m,)))
