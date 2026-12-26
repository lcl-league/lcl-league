import psycopg2, json, sys
sys.path.insert(0,'/home/claude/lcl-league/tools')
c=psycopg2.connect(host='localhost',port=5499,dbname='tx',user='postgres',password='pw'); c.autocommit=True; q=c.cursor()
def sql(s,a=()): q.execute(s,a)
def one(s,a=()): q.execute(s,a); return q.fetchone()[0]
A='00000000-0000-0000-0000-00000000000a'; sql("update t set uid=%s",(A,))
m=one("select max(id) from mp_matches where not test and status='done'"); t=one("select max(id) from mp_matches where test and status='done'")
try: sql("select mp_to_stats(%s,true)",(t,)); print('BAD test match approved')
except Exception as e: print('test match refused ✓:', str(e).split('\n')[0])
sql("select mp_to_stats(%s,true)",(m,))
sql("update t set uid=null"); Q=one("select mp_stats_queue()"); print('queue (as a visitor):', [x['id'] for x in Q], '| has user ids?', 'user_id' in json.dumps(Q))
from portal_stats import to_match
x=to_match([z for z in Q if z['id']==m][0])
print(x['teams'], '|', x['resultText'], '| potm', x['potm'] or '-', '| toss', x['tossText'])
for i in x['innings']:
    bat=sum(b['r'] for b in i['batting']); bowlr=sum(b['r'] for b in i['bowling']); bb=sum(b['balls'] for b in i['bowling']); outs=sum(b['out'] for b in i['batting'])
    print(f"  {i['team']}: total {i['total']}/{i['wkts']} ({i['overs']}) | batters {bat} + extras {i['extras']} = {bat+i['extras']} {'✓' if bat+i['extras']==i['total'] else '✗'} | outs {outs} {'✓' if outs==i['wkts'] else '✗'} | bowler balls {bb} {'✓' if bb==i['balls'] else '✗ (penalty overs)'} | bowlers conceded {bowlr}")
    print('   ', i['batting'][0]['name'], i['batting'][0]['r'], '(', i['batting'][0]['b'], ')', i['batting'][0]['dis'], '| over 1:', i['ov'][0]['b'], i['ov'][0].get('fig'))
json.dump(x,open('/tmp/portal_match.json','w'))
