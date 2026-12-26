import psycopg2
c=psycopg2.connect(host='localhost',port=5499,dbname='tx',user='postgres',password='pw'); c.autocommit=True; q=c.cursor()
def one(s,a=()): q.execute(s,a); r=q.fetchone(); return r[0] if r else None
def as_(u): q.execute("update t set uid=%s",(u,))
U=['00000000-0000-0000-0000-00000000000'+x for x in 'abcd']; A,B,Cc,D=U
def tryit(l,s,a,ok):
    try: r=one(s,a); print(('✓ ' if ok else '✗ BAD ')+l, '' if r is None else f'→ {r}')
    except Exception as e: print(('✓ ' if not ok else '✗ BAD ')+l+' — '+str(e).split('\n')[0])
it='badge_lion'
q.execute("delete from lcl_looks_owned where item=%s",(it,)); q.execute("delete from lcl_looks_requests"); q.execute("delete from lcl_looks_auctions")
q.execute("update lcl_looks_catalog set stock=2, sold=0 where item=%s",(it,)); q.execute("update lcl_shop_settings set requests_needed=3, copies=2, hours=48")
for u in U: q.execute("select coin_move(%s, 100::numeric - coalesce((select coins from lcl_wallets where user_id=%s),0), 'gift', null)",(u,u))
W=lambda u: float(one("select coins from lcl_wallets where user_id=%s",(u,)))
as_(A); tryit('A buys (1 of 2 left)', "select looks_buy(%s)",(it,),True)
as_(B); tryit('B buys the last one', "select looks_buy(%s)",(it,),True)
as_(Cc); tryit('C: sold out', "select looks_buy(%s)",(it,),False)
tryit('A cannot request (has it) / C requests', "select looks_request(%s)",(it,),True)
as_(A); tryit('A (owns it) cannot request', "select looks_request(%s)",(it,),False)
as_(B); tryit('B sells his back → 1 in stock again', "select looks_sell(%s)",(it,),True)
print('   left now', one("select looks_left(%s)",(it,)))
as_(D); tryit('D: still in stock, cannot request', "select looks_request(%s)",(it,),False)
tryit('D buys it', "select looks_buy(%s)",(it,),True)
as_(B); tryit('B requests', "select looks_request(%s)",(it,),True)
print('   auctions so far', one("select count(*) from lcl_looks_auctions"))
q.execute("insert into lcl_looks_requests (item,user_id) values (%s,%s) on conflict do nothing",(it,'00000000-0000-0000-0000-0000000000e0')) if one("select count(*) from profiles where id='00000000-0000-0000-0000-0000000000e0'") else None
# third requester: make a profile E
E='00000000-0000-0000-0000-0000000000ee'
q.execute("insert into profiles (id, full_name) values (%s,'Member E') on conflict do nothing",(E,)); q.execute("select coin_move(%s, 100::numeric - coalesce((select coins from lcl_wallets where user_id=%s),0), 'gift', null)",(E,E))
as_(E); tryit('E requests (3rd) → auction starts', "select looks_request(%s)",(it,),True)
aid=one("select max(id) from lcl_looks_auctions"); print('   auction', aid, one("select row_to_json(a)::text from lcl_looks_auctions a where id=%s",(aid,)), '| requesters notified', one("select count(*) from notifications where dedupe=%s",(f'auction:{aid}',)))
as_(Cc); tryit('C bids below the shop price', "select looks_bid(%s,5)",(aid,),False)
tryit('C bids 12', "select looks_bid(%s,12)",(aid,),True)
as_(B); tryit('B bids 15', "select looks_bid(%s,15)",(aid,),True)
as_(E); tryit('E bids 12 (copies full, needs > 12)', "select looks_bid(%s,12)",(aid,),False)
tryit('E bids 20', "select looks_bid(%s,20)",(aid,),True)
as_(Cc); tryit('C raises to 25 (pays only 13 more)', "select looks_bid(%s,25)",(aid,),True)
as_(A); tryit('A owns it: cannot bid', "select looks_bid(%s,30)",(aid,),False)
print('   wallets C,B,E', W(Cc), W(B), W(E))
q.execute("update lcl_looks_auctions set ends=now()-interval '1 s' where id=%s",(aid,)); print(one("select looks_auction_tick()"))
print('   winners', one("select array_agg(right(user_id::text,2)||':'||amount||':'||won order by amount desc) from lcl_looks_bids where auction_id=%s",(aid,)))
print('   C owns', one("select count(*) from lcl_looks_owned where user_id=%s and item=%s",(Cc,it)), '| E owns', one("select count(*) from lcl_looks_owned where user_id=%s and item=%s",(E,it)), '| B owns', one("select count(*) from lcl_looks_owned where user_id=%s and item=%s",(B,it)))
print('   wallets C,B,E', W(Cc), W(B), W(E), '(B refunded 15)')
print('   stock/sold', one("select stock||'/'||sold from lcl_looks_catalog where item=%s",(it,)))
as_(B); m=one("select my_looks()"); print('   my_looks auctions', [(x['status'], x['bids'], x['mine'], x['my_won']) for x in m['auctions']], '| catalog left', [x['left'] for x in m['catalog'] if x['item']==it])
