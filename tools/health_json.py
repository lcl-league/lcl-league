"""Scorecard health check: lists every scorecard whose numbers don't add up -> data/health.json (admin card)."""
import json, os, re, sys, datetime
sys.path.insert(0, os.path.dirname(__file__))
from stumps_parse import check
ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def kind(w):
    if 'bowling figures are missing' in w: return 'missing'
    if "bowlers' overs" in w: return 'overs'
    if 'bowlers have' in w: return 'wickets'
    if 'batters out' in w: return 'outs'
    if 'batting runs' in w: return 'runs'
    return 'other'

def main():
    d = json.load(open(os.path.join(ROOT, 'data', 'league.json')))
    acc = set(((d.get('config') or {}).get('acceptedCards') or {}).get('ids') or [])   # owner accepted as STUMPS originals
    out = []; accepted = 0
    for m in d['matches']:
        for i, inn in enumerate(m.get('innings') or []): inn.setdefault('num', i + 1)
        ws = check(m)
        if not ws: continue
        if m['id'] in acc: accepted += 1; continue
        out.append({'id': m['id'], 'date': (m.get('date') or '')[:10], 'tournament': m.get('tournament'), 'format': m.get('format'),
                    'teams': m.get('teams'), 'issues': [{'kind': kind(w), 'text': w} for w in ws]})
    out.sort(key=lambda x: x['date'], reverse=True)
    rank = {'missing': 0, 'overs': 1, 'wickets': 2, 'outs': 3, 'runs': 4, 'other': 5}
    for x in out: x['issues'].sort(key=lambda i: rank[i['kind']])
    json.dump({'checked': len(d['matches']), 'accepted': accepted, 'at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'cards': out},
              open(os.path.join(ROOT, 'data', 'health.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print('health:', len(out), 'scorecards with issues')

if __name__ == '__main__': main()
