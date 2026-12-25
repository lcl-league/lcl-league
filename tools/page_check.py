# Opens every page of a test build of the website (signed in as a test admin, no real accounts) and
# fails if any page shows the "This page didn't load" screen or throws an error.
#   python3 tools/page_check.py <folder with the test build> [port]
import sys, subprocess, time, os
from playwright.sync_api import sync_playwright
root = sys.argv[1]; port = int(sys.argv[2]) if len(sys.argv) > 2 else 8833
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port)], cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
B = f'http://localhost:{port}/'
ROUTES = ['/', '/today', '/matches', '/matches?view=upcoming', '/calendar', '/tournaments', '/finale', '/week', '/news', '/my-team', '/teams', '/players', '/compare',
          '/rankings', '/rankings/how', '/captains', '/season-guide', '/trophy-cabinets', '/whats-new', '/admin-guide', '/umpires', '/milestone-watch', '/playoff-picks', '/stats', '/records', '/streaks', '/grounds', '/hall-of-fame', '/trophies', '/awards', '/wrapped', '/ducks', '/arena', '/arena?tab=chat', '/arena?tab=create', '/arena?tab=board', '/arena?tab=rivals', '/arena?tab=mine', '/arena?tab=rules', '/arena/c/3',
          '/fantasy', '/fantasy?tab=gold', '/play', '/play?tab=board', '/leagues', '/top4', '/quiz', '/spend', '/auction-center', '/auction', '/family', '/rules',
          '/search', '/notifications', '/profile', '/settings', '/feedback', '/admin', '/manage', '/studio']
bad = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844})
        pg.add_init_script("try{localStorage.setItem('lcl.linknudge.no.t','1');sessionStorage.setItem('lcl.welcome','1')}catch(e){}")
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto(B + '#/'); pg.wait_for_timeout(9000)
        for r in ROUTES:
            errs.clear(); pg.goto(B + '#' + r); pg.wait_for_timeout(2200)
            t = pg.inner_text('body')
            if 'didn’t load' in t or "didn't load" in t or errs: bad.append((r, errs[:2] or ['error screen']))
        pg.goto(B + '#/players'); pg.wait_for_timeout(1500)
        for sel in ['a[href*="#/players/"]', 'a[href*="#/matches/"]']:
            if sel.endswith('matches/"]'): pg.goto(B + '#/matches'); pg.wait_for_timeout(1500)
            loc = pg.locator(sel).first
            if loc.count():
                errs.clear(); href = loc.get_attribute('href') or ''; pg.goto(B + href[href.index('#'):] if '#' in href else B + href); pg.wait_for_timeout(2500)
                if "didn’t load" in pg.inner_text('body') or errs: bad.append((sel, errs[:2] or ['error screen']))
        b.close()
finally:
    srv.terminate()
print(f'{len(ROUTES) + 2} pages checked, {len(bad)} with problems')
for r, e in bad: print('PROBLEM', r, e)
sys.exit(1 if bad else 0)
