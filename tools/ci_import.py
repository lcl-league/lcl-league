# Website update job: publishes scorecard PDFs that admins uploaded on the account page.
# Runs on GitHub every few minutes (.github/workflows/scorecards.yml).
#   python3 tools/ci_import.py --check   -> prints work=1 when there is something to do
#   python3 tools/ci_import.py           -> downloads, reads, merges, rebuilds results; prints CHANGED when files changed
import json, os, sys, urllib.request, urllib.error, tempfile, datetime, subprocess
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
SB = 'https://irowyqudtcthbgjciguy.supabase.co'; KEY = 'sb_publishable_hy_BLGeyceUp1kid2i-sJA_kuqEPirp'
STATE = os.path.join(ROOT, 'data', 'uploads.json'); LEAGUE = os.path.join(ROOT, 'data', 'league.json')
ARCH = os.path.join(ROOT, 'data', 'archive')   # permanent copies of locked seasons

def queue():
    rq = urllib.request.Request(SB + '/rest/v1/rpc/scorecard_queue', data=b'{}', method='POST', headers={'apikey': KEY, 'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(rq, timeout=30))
def season_locks():
    rq = urllib.request.Request(SB + '/rest/v1/rpc/season_locks', data=b'{}', method='POST', headers={'apikey': KEY, 'Content-Type': 'application/json'})
    try: return json.load(urllib.request.urlopen(rq, timeout=30))
    except urllib.error.HTTPError as e:
        if e.code == 404: return []   # season lock not installed yet
        raise
def merges():
    """Approved "is this also you?" answers: {same: [{from, to, name}], different: [{a, b}]} (None before dec24c.sql is installed)."""
    rq = urllib.request.Request(SB + '/rest/v1/rpc/same_player_merges', data=b'{}', method='POST', headers={'apikey': KEY, 'Content-Type': 'application/json'})
    try: return json.load(urllib.request.urlopen(rq, timeout=30))
    except urllib.error.HTTPError as e:
        if e.code == 404: return None
        raise
def portal_queue():
    """Match Room scorecards an admin approved for the stats (never test matches). [] before the portal SQL is installed."""
    rq = urllib.request.Request(SB + '/rest/v1/rpc/mp_stats_queue', data=b'{}', method='POST', headers={'apikey': KEY, 'Content-Type': 'application/json'})
    try: return json.load(urllib.request.urlopen(rq, timeout=30)) or []
    except urllib.error.HTTPError as e:
        if e.code == 404: return []
        raise
def portal_work(pq, st):
    """(new or changed approvals, matches to take back out)"""
    add = [q for q in pq if (st.get('portal:' + str(q['id'])) or {}).get('src') != q.get('stats_at')]
    ids = {'portal:' + str(q['id']) for q in pq}
    gone = [k for k, v in st.items() if k.startswith('portal:') and v.get('status') == 'published' and k not in ids]
    return add, gone
def kk(n): return ' '.join(str(n or '').lower().split())
def apply_merges(d, mg):
    """Write approved merges into config.aliases (duplicate name -> the linked player's name) and config.notSame. True if changed."""
    if not mg: return False
    cfg = d.setdefault('config', {}); al = dict(cfg.get('aliases') or {}); before = json.dumps([cfg.get('aliases') or {}, cfg.get('notSame') or []], sort_keys=True)
    for x in mg.get('same') or []:
        src, to = kk(x.get('from')), kk(x.get('to'))
        if not src or not to or src == to: continue
        name = x.get('name') if kk(x.get('name')) == to else to
        name = al.get(to, name)                      # the linked player may itself be an alias of a longer name
        al[src] = name
        for k, v in list(al.items()):                # anything that pointed at the old name follows it
            if kk(v) == src: al[k] = name
    cfg['aliases'] = al
    cfg['notSame'] = sorted({'|'.join(sorted([kk(x.get('a')), kk(x.get('b'))])) for x in mg.get('different') or [] if x.get('a') and x.get('b')})
    return json.dumps([cfg['aliases'], cfg['notSame']], sort_keys=True) != before

def arch_file(k): return os.path.join(ARCH, ''.join(c if c.isalnum() or c in '-_' else '-' for c in k) + '.json')
def missing_archives(lk): return [l for l in lk if not os.path.exists(arch_file(l['tour_key']))]
def enforce_locks(d, lk):
    """Locked seasons: keep their matches exactly as archived (first lock = copy of the current matches)."""
    for l in lk:
        raws = set(l['raws']); f = arch_file(l['tour_key'])
        if not os.path.exists(f):
            os.makedirs(ARCH, exist_ok=True)
            json.dump({'tour_key': l['tour_key'], 'name': l['name'], 'raws': l['raws'], 'locked_at': l['locked_at'],
                       'matches': [m for m in d['matches'] if m.get('tournament') in raws]}, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
            print('archived', l['name'])
        kept = json.load(open(f))['matches']
        d['matches'] = sorted([m for m in d['matches'] if m.get('tournament') not in raws] + kept, key=lambda x: x.get('date') or '')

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
    q = queue(); st = load_state(); work = todo(q, st); lk = season_locks(); mg = merges()
    pq = portal_queue(); padd, pgone = portal_work(pq, st)
    d = json.load(open(LEAGUE)); now = datetime.datetime.now(datetime.timezone.utc)
    merged = apply_merges(d, mg)
    if '--check' in sys.argv:
        print('work=' + ('1' if work or missing_archives(lk) or merged or padd or pgone else '0')); return
    if not work and not merged and not padd and not pgone:
        if missing_archives(lk):
            enforce_locks(d, lk); print('CHANGED'); return   # only new season copies; league.json is unchanged
        print('nothing to do'); return
    if merged: print('player merges updated:', len((mg or {}).get('same') or []), 'same,', len((mg or {}).get('different') or []), 'different')
    from stumps_parse import parse   # every format (Club, T10, T20, ODI, Test, The Hundred)
    locked = {r: l['name'] for l in lk for r in l['raws']}
    enforce_locks(d, lk)   # archive newly locked seasons before anything changes
    for u in work:
        k = str(u['id']); s = st.get(k) or {}
        if u['removed']:
            mid = s.get('match')
            gone = [x for x in d['matches'] if x.get('id') == mid]
            if gone and gone[0].get('tournament') in locked:
                st[k] = dict(s, status='error', error=locked[gone[0]['tournament']] + ' is locked, so its scorecards cannot be removed.', at=now.isoformat()); continue
            if mid and s.get('status') == 'published' and not any(v.get('match') == mid and v.get('status') == 'published' and kk != k for kk, v in st.items()):
                d['matches'] = [m for m in d['matches'] if m.get('id') != mid]
            st[k] = dict(s, status='removed', at=now.isoformat()); continue
        try:
            tmp = tempfile.mkdtemp(); f = os.path.join(tmp, 'card.pdf')
            urllib.request.urlretrieve(SB + '/storage/v1/object/public/scorecards/' + u['path'], f)
            try: m = parse(f)
            except Exception as e: raise ValueError('This file could not be read as a STUMPS Match Report PDF.') from e
            if not m.get('id') or len(m.get('innings', [])) < 2: raise ValueError('Not a complete STUMPS match report (needs both innings).')
            if m.get('tournament') in locked: raise ValueError(locked[m['tournament']] + ' is locked, so its scorecards cannot change.')
            from fixdate import snap_to_fixture; snap_to_fixture(m)   # scored after midnight → the fixture's own date
            old = [x for x in d['matches'] if x.get('id') == m['id']]
            if old: m['revision'] = str(int(old[0].get('revision') or '1') + 1)
            d['matches'] = sorted([x for x in d['matches'] if x.get('id') != m['id']] + [m], key=lambda x: x.get('date') or '')
            st[k] = {'status': 'published', 'match': m['id'], 'teams': m['teams'], 'date': m['date'], 'text': m['resultText'], 'potm': m['potm'],
                     'replaced': bool(old), 'file': u.get('file_name'), 'at': now.isoformat()}
            print('published', m['id'], m['teams'], m['resultText'])
        except Exception as e:
            st[k] = {'status': 'error', 'error': str(e)[:300], 'file': u.get('file_name'), 'at': now.isoformat()}
            print('error', k, e)
    # Match Room scorecards (admin-approved, real matches only)
    from portal_stats import to_match
    for k in pgone:
        mid = st[k].get('match'); d['matches'] = [m for m in d['matches'] if m.get('id') != mid]
        st[k] = dict(st[k], status='removed', at=now.isoformat()); print('portal: removed', mid)
    for qq in padd:
        k = 'portal:' + str(qq['id'])
        try:
            m = to_match(qq)
            if m.get('tournament') in locked: raise ValueError(locked[m['tournament']] + ' is locked, so its scorecards cannot change.')
            if len(m['innings']) < 2: raise ValueError('The match room scorecard needs both innings.')
            old = [x for x in d['matches'] if x.get('id') == m['id']]
            if old: m['revision'] = str(int(old[0].get('revision') or '1') + 1)
            d['matches'] = sorted([x for x in d['matches'] if x.get('id') != m['id']] + [m], key=lambda x: x.get('date') or '')
            st[k] = {'status': 'published', 'match': m['id'], 'teams': m['teams'], 'date': m['date'], 'text': m['resultText'], 'potm': m['potm'],
                     'replaced': bool(old), 'file': 'Match Room', 'src': qq.get('stats_at'), 'at': now.isoformat()}
            print('portal: published', m['id'], m['teams'], m['resultText'])
        except Exception as e:
            st[k] = {'status': 'error', 'error': str(e)[:300], 'file': 'Match Room', 'src': qq.get('stats_at'), 'at': now.isoformat()}; print('portal: error', k, e)
    enforce_locks(d, lk)   # nothing above may change a locked season
    d['updated'] = now.strftime('%Y-%m-%dT%H:%M:%S.000Z'); d['version'] = str(int(now.timestamp() * 1000))
    json.dump(d, open(LEAGUE, 'w'), ensure_ascii=False, separators=(',', ':'))
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 's09_results.py'), ROOT], check=True)
    subprocess.run(['node', os.path.join(ROOT, 'tools', 's09_playoffs.mjs')], check=False)   # fill in playoff teams once certain
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'status_json.py')], check=True)
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'health_json.py'), ROOT], check=False)   # scorecards that don't add up
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'players_json.mjs')], check=False)   # player list for profile links
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'milestones_json.mjs')], check=False)  # admin milestones + alerts
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'trade_prices.mjs')], check=False)  # international trade prices
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'legacy_json.mjs')], check=False)  # Legacy Hub: speed rankings, records, history
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'rankings_top.mjs')], check=False)     # ranking #1s + admin alerts
    json.dump(st, open(STATE, 'w'), indent=1, ensure_ascii=False)
    print('CHANGED')

if __name__ == '__main__': main()
