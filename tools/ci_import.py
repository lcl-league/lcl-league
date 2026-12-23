# Website update job: publishes scorecard PDFs that admins uploaded on the account page.
# Runs on GitHub every few minutes (.github/workflows/scorecards.yml).
#   python3 tools/ci_import.py --check   -> prints work=1 when there is something to do
#   python3 tools/ci_import.py           -> downloads, reads, merges, rebuilds results; prints CHANGED when files changed
import json, os, sys, urllib.request, tempfile, datetime, subprocess
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
SB = 'https://irowyqudtcthbgjciguy.supabase.co'; KEY = 'sb_publishable_hy_BLGeyceUp1kid2i-sJA_kuqEPirp'
STATE = os.path.join(ROOT, 'data', 'uploads.json'); LEAGUE = os.path.join(ROOT, 'data', 'league.json')

def queue():
    rq = urllib.request.Request(SB + '/rest/v1/rpc/scorecard_queue', data=b'{}', method='POST', headers={'apikey': KEY, 'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(rq, timeout=30))
def load_state():
    try: return json.load(open(STATE))
    except Exception: return {}
def todo(q, st):
    out = []
    for u in q:
        s = st.get(str(u['id']))
        if u['removed']:
            if not s or s.get('status') not in ('removed',): out.append(u)
        elif not s: out.append(u)
    return out

def main():
    q = queue(); st = load_state(); work = todo(q, st)
    if '--check' in sys.argv:
        print('work=' + ('1' if work else '0')); return
    if not work: print('nothing to do'); return
    from s09_parse import parse
    d = json.load(open(LEAGUE)); now = datetime.datetime.now(datetime.timezone.utc)
    for u in work:
        k = str(u['id']); s = st.get(k) or {}
        if u['removed']:
            mid = s.get('match')
            if mid and s.get('status') == 'published' and not any(v.get('match') == mid and v.get('status') == 'published' and kk != k for kk, v in st.items()):
                d['matches'] = [m for m in d['matches'] if m.get('id') != mid]
            st[k] = dict(s, status='removed', at=now.isoformat()); continue
        try:
            tmp = tempfile.mkdtemp(); f = os.path.join(tmp, 'card.pdf')
            urllib.request.urlretrieve(SB + '/storage/v1/object/public/scorecards/' + u['path'], f)
            try: m = parse(f)
            except Exception as e: raise ValueError('This file could not be read as a STUMPS Match Report PDF.') from e
            if not m.get('id') or len(m.get('innings', [])) < 2: raise ValueError('Not a complete STUMPS match report (needs both innings).')
            old = [x for x in d['matches'] if x.get('id') == m['id']]
            if old: m['revision'] = str(int(old[0].get('revision') or '1') + 1)
            d['matches'] = sorted([x for x in d['matches'] if x.get('id') != m['id']] + [m], key=lambda x: x.get('date') or '')
            st[k] = {'status': 'published', 'match': m['id'], 'teams': m['teams'], 'date': m['date'], 'text': m['resultText'], 'potm': m['potm'],
                     'replaced': bool(old), 'file': u.get('file_name'), 'at': now.isoformat()}
            print('published', m['id'], m['teams'], m['resultText'])
        except Exception as e:
            st[k] = {'status': 'error', 'error': str(e)[:300], 'file': u.get('file_name'), 'at': now.isoformat()}
            print('error', k, e)
    d['updated'] = now.strftime('%Y-%m-%dT%H:%M:%S.000Z'); d['version'] = str(int(now.timestamp() * 1000))
    json.dump(d, open(LEAGUE, 'w'), ensure_ascii=False, separators=(',', ':'))
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 's09_results.py'), ROOT], check=True)
    subprocess.run(['node', os.path.join(ROOT, 'tools', 's09_playoffs.mjs')], check=False)   # fill in playoff teams once certain
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'status_json.py')], check=True)
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'players_json.mjs')], check=False)   # player list for profile links
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'milestones_json.mjs')], check=False)  # admin milestones + alerts
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'rankings_top.mjs')], check=False)     # ranking #1s + admin alerts
    json.dump(st, open(STATE, 'w'), indent=1, ensure_ascii=False)
    print('CHANGED')

if __name__ == '__main__': main()
