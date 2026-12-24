"""Fill in missing bowling figures in data/league.json from STUMPS Match Report PDFs.

Usage: python3 tools/fix_bowling.py card1.pdf card2.pdf ...
Only innings whose bowling table is missing or short are changed; everything else stays as it is.
"""
import json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEAGUE = os.path.join(ROOT, 'data', 'league.json')
BOWL = re.compile(r'(.+?)\s{2,}([\d.]+)\s+(\d+)\s+(\d+)\s+(\d+)\s+[\d.]+\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$')
HEAD = re.compile(r"Download 'STUMPS|Match report created from|^\s*STUMPS\s*$")

def balls_of(o, hundred=False):
    if hundred and '.' not in o: return int(o)
    a, _, b = o.partition('.'); return int(a) * 6 + int(b or 0)

def bowling_tables(path, hundred=False):
    """One list of bowlers per innings, in order, read across page breaks."""
    t = subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, text=True).stdout
    mid = re.search(r'Match ID\s+(\S+)', t).group(1)
    # each innings starts with its batting header ("TEAM R B 4s 6s SR" or "TEAM - 1st Innings R B 4s 6s SR")
    secs = re.split(r'(?m)^.*\sR\s+B\s+4s\s+6s\s+SR\s*$', t.split('Over Comparison')[0])[1:]
    out = []
    for sec in secs:
        rows, on = [], False
        for l in sec.splitlines():
            if HEAD.search(l): continue
            s = l.strip()
            if s.startswith('Bowler'): on = True; continue
            if not on: continue
            m = BOWL.match(s)
            if not m: continue
            nm = m.group(1).strip(); cap = '(C)' in nm; nm = re.sub(r'\s*\((C|WK)\)', '', nm, flags=re.I).strip()
            o = m.group(2); b = balls_of(o, hundred)
            if hundred and '.' not in o: o = f"{b // 6}" + (f".{b % 6}" if b % 6 else '')
            rows.append({'name': nm, 'captain': cap, 'o': o, 'balls': b, 'm': int(m.group(3)), 'r': int(m.group(4)), 'w': int(m.group(5)),
                         'dots': int(m.group(6)), 'f4': int(m.group(7)), 's6': int(m.group(8)), 'wd': int(m.group(9)), 'nb': int(m.group(10))})
        out.append(rows)
    return mid, out

def main(paths):
    d = json.load(open(LEAGUE)); byid = {m['id']: m for m in d['matches']}; changed = 0
    for p in paths:
        mid = re.search(r'Match ID\s+(\S+)', subprocess.run(['pdftotext', p, '-'], capture_output=True, text=True).stdout)
        m = byid.get(mid.group(1)) if mid else None
        if not m: print('not on the site:', p, mid and mid.group(1)); continue
        _, tabs = bowling_tables(p, m.get('format') == '100 Ball')
        for k, inn in enumerate(m['innings']):
            have = sum(b.get('balls') or 0 for b in inn.get('bowling') or [])
            if not inn.get('balls') or have >= inn['balls'] or k >= len(tabs): continue
            new = tabs[k]; nb = sum(b['balls'] for b in new)
            if nb < inn['balls']: print('  still short in the PDF:', m['id'], inn['team'], nb, 'of', inn['balls']); continue
            inn['bowling'] = new; changed += 1
            print('fixed', m['id'], m['date'][:10], inn['team'], ', '.join(f"{b['name']} {b['o']}-{b['r']}-{b['w']}" for b in new))
    if changed:
        json.dump(d, open(LEAGUE, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(changed, 'innings fixed')

if __name__ == '__main__': main(sys.argv[1:])
