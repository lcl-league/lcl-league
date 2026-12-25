import json, time
from playwright.sync_api import sync_playwright
S=json.load(open('/tmp/demo/states.json'))
FR=[]; n=[0]
CSS="""[role=dialog]{display:none!important}
#dcap{position:fixed;left:0;right:0;bottom:0;z-index:99999;background:linear-gradient(180deg,rgba(6,10,24,.0),rgba(6,10,24,.96) 22%);padding:26px 16px 22px;color:#fff;font:600 15.5px/1.35 system-ui,sans-serif;text-align:center}
#dcap b{display:block;color:#f5c542;font-size:12px;letter-spacing:.12em;margin-bottom:4px}
#dcard{position:fixed;inset:0;z-index:100000;background:radial-gradient(circle at 50% 35%,#1b2a55,#060a18 70%);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-family:system-ui,sans-serif;padding:30px}
#dcard h1{font-size:30px;margin:14px 0 6px;color:#f5c542}#dcard p{font-size:15px;color:#cfd6ea;margin:4px 0}
#dnote{position:fixed;left:10px;right:10px;top:10px;z-index:99998;background:#f4f6fb;color:#111;border-radius:18px;padding:12px 14px;box-shadow:0 12px 30px rgba(0,0,0,.45);font:14px/1.35 system-ui,sans-serif}
#dnote small{color:#555;font-size:11.5px}#dnote b{font-size:14.5px}"""
with sync_playwright() as pw:
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':360,'height':640},device_scale_factor=3); p=ctx.new_page()
    def shot(d):
        n[0]+=1; f=f'/tmp/demo/f/{n[0]:05d}.jpg'; p.screenshot(path=f,type='jpeg',quality=92); FR.append((f,d))
    def hold(sec,step=None):
        if step is None: shot(sec); return
        t=0
        while t<sec-1e-6: shot(step); t+=step
    def css(): p.add_style_tag(content=CSS)
    def cap(step,text): p.evaluate("([s,t])=>{let e=document.getElementById('dcap');if(!e){e=document.createElement('div');e.id='dcap';document.body.append(e)}e.innerHTML=(s?'<b>'+s+'</b>':'')+t}",[step,text])
    def card(h,lines):
        p.evaluate("([h,l])=>{let e=document.getElementById('dcard');if(!e){e=document.createElement('div');e.id='dcard';document.body.append(e)}e.innerHTML='<div style=\"font-size:54px\">🏏</div><h1>'+h+'</h1>'+l.map(x=>'<p>'+x+'</p>').join('')}",[h,lines])
    def nocard(): p.evaluate("document.getElementById('dcard')?.remove()")
    def state(k,fresh=False,left=100,chat=None,reports=None):
        d=S[k]
        if fresh: d=json.loads(json.dumps(d)); d['match']['updated_at']=time.strftime('%Y-%m-%dT%H:%M:%S',time.gmtime(time.time()-1))+'Z'
        p.evaluate("([d,l,c,r])=>{window.__mpDemo=d;window.__mpLeft=l;if(c)window.__mpChat=c;if(r)window.__mpReports=r;window.dispatchEvent(new Event('mp-demo'))}",[d,left,chat,reports]); p.wait_for_timeout(700)
    def top(): p.evaluate("window.scrollTo(0,0)"); p.wait_for_timeout(200)
    def to(sel,off=-70): p.evaluate("([s,o])=>{const e=document.querySelector(s)||[...document.querySelectorAll('b,button,h2,div')].find(x=>x.textContent.trim().startsWith(s));if(e){window.scrollTo(0,e.getBoundingClientRect().top+scrollY+o)}}",[sel,off]); p.wait_for_timeout(250)
    def press(k): p.evaluate("k=>{const b=[...document.querySelectorAll('#mr-act .grid-cols-3 button')].find(x=>x.textContent.trim()===k);b&&b.click()}",k); p.wait_for_timeout(120)
    # ---------- 0. title ----------
    p.goto('http://127.0.0.1:8123/#/match-room'); p.wait_for_timeout(2500); css()
    card('LCL Match Room',['Play LCL 8-over matches on the website','A preview of how it will look on your phone']); hold(3.2)
    nocard()
    # ---------- 1. list ----------
    to('Start a test match',-60); cap('ADMINS','Start a test match — 4 ways to test: with the computer, admin v admin, or admin teams (2 v 2, 3 v 3)'); hold(4.0)
    # ---------- 2. toss ----------
    p.goto('http://127.0.0.1:8123/#/match-room/71'); p.wait_for_timeout(1500); css()
    state('call'); top(); to('.lcl-coin',-160); cap('1 · TOSS','The Mumbai Indians captain calls Heads or Tails'); hold(2.6,1/15)
    state('tosswon',fresh=True); to('.lcl-coin',-160)
    p.evaluate("document.getAnimations().forEach(a=>a.pause())")
    for i in range(0,82):
        p.evaluate("t=>document.getAnimations().forEach(a=>{if(a.animationName&&a.animationName.startsWith('lcl-flip'))a.currentTime=t})",i*33); 
        if i==0: cap('1 · TOSS','The coin flips on everyone\'s screen…')
        shot(1/30)
    p.evaluate("document.getAnimations().forEach(a=>a.play())"); p.wait_for_timeout(2900)
    cap('1 · TOSS','It lands — the toss winner chooses to bat or bowl'); hold(3.0)
    # ---------- 3. Playing VI ----------
    state('xi'); top(); to('Chennai Super Kings — Playing VI',-90); cap('2 · PLAYING VI','The captain picks 6 players in batting order'); hold(1.2)
    for i in range(6):
        p.evaluate("()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().startsWith('+ '));b&&b.click()}"); p.wait_for_timeout(150); shot(0.45)
    hold(1.6)
    # ---------- 4. name bowler ----------
    state('namebowler'); top(); to('#mr-act',-200); cap('3 · BOWLER','The bowling captain names the bowler for the over'); hold(3.0)
    # ---------- 5. bowl ----------
    state('bowl'); top(); to('#mr-act',-120); cap('4 · BOWL','The bowler types 6 secret digits — only he can see them'); hold(1.0)
    for k in '662341': press(k); shot(0.4)
    p.evaluate("()=>document.querySelector('button[aria-label=\"Ball 3\"]').click()"); p.wait_for_timeout(150); cap('4 · BOWL','Tap any box to change that ball before sending'); shot(0.8); press('1'); shot(0.6)
    p.evaluate("()=>document.querySelector('button[aria-label=\"Ball 3\"]').click()"); press('2'); shot(1.4)
    state('bowled'); top(); to('#mr-act',-120); cap('4 · BOWL','Sent. He can still change his digits until the batter plays'); hold(2.6)
    # ---------- 6. bat ----------
    state('bat'); top(); to('#mr-act',-120); cap('5 · BAT','The batter types his digits — 0 is a safe dot ball. Same digit as the bowler = OUT'); hold(1.0)
    for k in '126646': press(k); shot(0.4)
    hold(1.0)
    state('wicket'); top(); cap('5 · RESULT','Ball 5: both picked 4 — OUT! The over updates ball by ball'); hold(2.4)
    to('🎙️ Live',-60); cap('5 · RESULT','Live commentary for every ball'); hold(2.6)
    # ---------- 7. re-bowl ----------
    state('rebowl'); top(); to('#mr-act',-120); cap('6 · AFTER A WICKET','The bowler types again for the balls left — or keeps the same'); hold(3.2)
    # ---------- 8. no-ball + free hit ----------
    state('fhbowl'); top(); to('🎙️ Live',-60); cap('7 · NO-BALL','Same bowler two overs in a row → NO-BALL over: +1 run, the batter can\'t be out'); hold(3.6)
    to('#mr-act',-120); cap('7 · FREE HIT','Then one extra FREE HIT ball'); hold(2.4)
    state('fhbat'); top(); to('#mr-act',-120); cap('7 · FREE HIT','Free Hit ball: the batter can\'t be out'); hold(1.0); press('6'); shot(1.4)
    # ---------- 9. tabs ----------
    chat={'CHENNAI SUPER KINGS':S['_chat_csk'],'public':S['_chat_pub']}
    state('after_fh',chat=chat,reports=S['_reports']); top(); to('📲 Live score pop-up',-120); cap('8 · QUICK BUTTONS','Phone alerts, live-score pop-up, report to the umpire, captain tools — right under the game'); hold(3.4)
    p.evaluate("()=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='📋 Score').click()"); p.wait_for_timeout(500); to('📋 Score',-60); cap('9 · SCORECARD','Full scorecard, updated live'); hold(3.0)
    p.evaluate("()=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='💬 Chat').click()"); p.wait_for_timeout(500)
    p.evaluate("()=>[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Chennai Super Kings')&&x.textContent.includes('🔒'))?.click()"); p.wait_for_timeout(700); to('💬 Chat',-60); cap('10 · CHAT','Match room chat for everyone + a private chat for your own team'); hold(3.2)
    p.evaluate("()=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='🧑‍⚖️ Umpire').click()"); p.wait_for_timeout(900); to('🧑‍⚖️ Umpire',-60); p.evaluate("window.scrollBy(0,260)"); cap('11 · UMPIRE','Report a problem — the admins check it and post their decision'); hold(3.4)
    # ---------- 10. phone pop-ups (mock-up) ----------
    top(); p.evaluate("""()=>{const e=document.createElement('div');e.id='dnote';e.innerHTML='<small>🏏 LCL · now</small><br><b>🏏 Your turn: bat</b><br>Chennai Super Kings v Mumbai Indians — tap to open the match room';document.body.append(e)}""")
    cap('12 · PHONE POP-UPS','"Your turn" alert — one tap opens the match room, even when the website is closed'); hold(3.2)
    sc=S['after_fh']['innings'][0]
    p.evaluate("""s=>{document.getElementById('dnote').innerHTML='<small>🏏 LCL · live</small><br><b>🔴 LIVE · Chennai Super Kings v Mumbai Indians</b><br>'+s+'<br>End of over 2'}""",f"Chennai Super Kings {sc['runs']}/{sc['wkts']} ({sc['balls']//6}.{sc['balls']%6})")
    cap('12 · PHONE POP-UPS','Watching? The live score pop-up updates itself after every over and wicket'); hold(3.4)
    p.evaluate("document.getElementById('dnote')?.remove()")
    # ---------- 11. your-turn bar ----------
    state('bat'); top(); p.evaluate("()=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='🎙️ Live').click()"); p.wait_for_timeout(400); p.evaluate("window.scrollTo(0,document.body.scrollHeight)"); p.wait_for_timeout(1200); cap('13 · YOUR TURN','Scrolled away? The gold bar brings you back to your keypad'); hold(3.0)
    # ---------- 12. break + result ----------
    state('break'); top(); cap('14 · INNINGS BREAK','Target set — the second innings starts automatically'); hold(2.6)
    state('done'); top(); cap('15 · RESULT','Result, full scorecards and commentary for everyone'); hold(2.6)
    p.evaluate("()=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='📋 Score').click()"); p.wait_for_timeout(500); to('📋 Score',-60); hold(2.6)
    # ---------- end ----------
    card('Ready for testing',['Admins can try it now: ☰ → Match Room (testing)','Tell us what to change before everyone sees it']); hold(3.4)
    b.close()
with open('/tmp/demo/list.txt','w') as f:
    for fn,d in FR: f.write(f"file '{fn}'\nduration {d:.4f}\n")
    f.write(f"file '{FR[-1][0]}'\n")
print(len(FR),'frames', round(sum(d for _,d in FR),1),'s')
