# STUMPS "Match Report" PDF reader for every format: Club, T10, T20, ODI, Test (up to 4 innings) and The Hundred.
# Reads the text with pdftotext -layout. Tables that continue on the next page are read in full.
# Each match also gets a list of warnings when its numbers don't add up (used by the scorecard health check).
import re, sys, json, subprocess, datetime
sys.path.insert(0, __import__('os').path.dirname(__file__))
from s09_parse import info, kind_of, bowler_of, parse_overs, MON

PAGE = re.compile(r"Download 'STUMPS|Match report created from|^\s*STUMPS\s*$")
BATHEAD = re.compile(r'^\s*(\S.*?)\s{2,}R\s+B\s+4s\s+6s\s+SR\s*$')
BAT = re.compile(r'(.+?)\s{2,}(.+?)\s{2,}(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(?:[\d.]+|-)$')
BAT_NODIS = re.compile(r'(.+?)\s{2,}(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(?:[\d.]+|-)$')
BOWL = re.compile(r'(.+?)\s{2,}(\d+(?:\.\d)?)\s+(\d+)\s+(\d+)\s+(\d+)\s+(?:[\d.]+|-)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$')
CAPWK = re.compile(r'\s*\((c|wk|c\s*&\s*wk|vc)\)', re.I)

def map_format(f, overs):
    s = (f or '').lower()
    if 'test' in s: return 'Test'
    if 't10' in s: return 'T10'
    if 't20' in s: return 'T20'
    if '100' in s or 'hundred' in s: return '100 Ball'
    if 'club' in s: return 'Club'
    if 'odi' in s or 'one day' in s or '50' in s: return 'ODI'
    return {10: 'T10', 20: 'T20', 50: 'ODI'}.get(overs, f or 'Other')

def balls_of(o, hundred=False):
    o = str(o)
    if hundred and '.' not in o: return int(o)
    a, _, b = o.partition('.'); return int(a) * 6 + (int(b) if b else 0)
def overs_of(b): return str(b // 6) + ('.' + str(b % 6) if b % 6 else '')

def result_of(txt):
    r = re.match(r'(.+?) won by (an innings and )?(\d+) (run|wicket)s?', txt, re.I)
    if r:
        out = {'type': 'runs' if r.group(4).lower() == 'run' else 'wickets', 'winner': r.group(1).strip(), 'margin': int(r.group(3))}
        if r.group(2): out['innings'] = True
        return out
    w = re.match(r'(.+?) won', txt, re.I)
    if w and re.search(r'super ?over', txt, re.I): return {'type': 'other', 'winner': w.group(1).strip(), 'superOver': True}
    if w: return {'type': 'other', 'winner': w.group(1).strip()}
    if re.search(r'tie', txt, re.I): return {'type': 'tie'}
    if re.search(r'draw', txt, re.I): return {'type': 'draw'}
    if re.search(r'no result|abandon', txt, re.I): return {'type': 'nr'}
    return {'type': 'unknown'}

def page1_right(t):
    """Result and Player of the Match sit in the right-hand column of page 1."""
    head = t[:t.index('Tournament')] if 'Tournament' in t else t[:3000]
    right = []
    for line in head.splitlines():
        if PAGE.search(line): continue
        parts = re.split(r'\s{5,}', line.strip())
        if len(parts) >= 2: right.append(parts[-1])
        elif line.startswith(' ' * 50) and line.strip(): right.append(line.strip())
    res = pot = ''
    if 'Result' in right:
        i = right.index('Result'); j = right.index('Player Of The Match') if 'Player Of The Match' in right else len(right)
        res = ' '.join(right[i + 1:j]); pot = right[j + 1] if j + 1 < len(right) else ''
    return re.sub(r'\s+', ' ', res).strip(), CAPWK.sub('', pot).strip()

def innings_of(t, fmt):
    hundred = fmt == '100 Ball'
    body = t.split('Over Comparison')[0]
    lines = [l for l in body.splitlines() if not PAGE.search(l)]
    starts = [i for i, l in enumerate(lines) if BATHEAD.match(l)]
    inns = []
    for n, s0 in enumerate(starts):
        sec = lines[s0:starts[n + 1] if n + 1 < len(starts) else len(lines)]
        team = re.sub(r'\s*-\s*\d\w{2} Innings$', '', BATHEAD.match(sec[0]).group(1).strip(), flags=re.I)
        inn = {'team': team, 'batting': [], 'bowling': [], 'fow': [], 'extras': 0, 'extrasText': '', 'total': 0, 'wkts': 0, 'overs': '0', 'balls': 0, 'solo': False}
        mode, fowbuf = 'bat', []
        for l in sec[1:]:
            s = l.strip()
            if not s: continue
            if re.match(r'\d(st|nd|rd|th) Innings Scorecard$', s) or s == 'Match Summary': continue
            if s.startswith('Extras'):
                ex = re.match(r'Extras(.*?)(\d+)\s+(Overs|Balls)\s+([\d.]+)', s)
                if ex:
                    inn['extras'] = int(ex.group(2)); xt = ex.group(1).strip(' -'); inn['extrasText'] = ('(' + xt.strip('() ') + ')') if xt.strip('() ') else ''
                    if ex.group(3) == 'Balls': inn['balls'] = int(ex.group(4)); inn['overs'] = overs_of(inn['balls'])
                    else: inn['overs'] = ex.group(4); inn['balls'] = balls_of(ex.group(4))
                mode = 'tot'; continue
            if s.startswith('Total'):
                tt = re.match(r'Total\s+(\d+)/(\d+)', s)
                if tt: inn['total'], inn['wkts'] = int(tt.group(1)), int(tt.group(2))
                continue
            if s.startswith('Fall Of Wickets'): mode = 'fow'; continue
            if re.match(r'Bowler\s+O\s+M\s+R\s+W', s): mode = 'bowl'; continue
            if mode == 'bat':
                mm = BAT.match(s); dis = None
                if mm: nm, dis, r, b, f4, s6 = mm.group(1), mm.group(2).strip(), *map(int, mm.group(3, 4, 5, 6))
                else:
                    m2 = BAT_NODIS.match(s)
                    if not m2: continue
                    nm, r, b, f4, s6 = m2.group(1), *map(int, m2.group(2, 3, 4, 5)); dis = ''
                nm = nm.strip()
                if nm.lower().startswith('non striker'): inn['solo'] = True; continue
                k = kind_of(dis) if dis else 'unknown'
                e = {'name': CAPWK.sub('', nm).strip(), 'captain': bool(re.search(r'\((c|c\s*&\s*wk)\)', nm, re.I)), 'keeper': bool(re.search(r'\((wk|c\s*&\s*wk)\)', nm, re.I)),
                     'dis': dis, 'kind': k, 'out': k not in ('not out', 'retired', 'unknown') and not dis.lower().startswith('absent'), 'r': r, 'b': b, 'f4': f4, 's6': s6}
                bw = bowler_of(dis, k)
                if bw: e['bowler'] = bw
                e['placeholder'] = bool(re.fullmatch(r'sub', e['name'], re.I) and r == 0 and b == 0)
                inn['batting'].append(e)
            elif mode == 'fow':
                fowbuf.append(s)
            elif mode == 'bowl':
                mm = BOWL.match(s)
                if not mm: continue
                nm = mm.group(1).strip(); o = mm.group(2); b = balls_of(o, hundred)
                inn['bowling'].append({'name': CAPWK.sub('', nm).strip(), 'captain': bool(re.search(r'\(c\)', nm, re.I)), 'o': overs_of(b) if hundred else o, 'balls': b,
                    'm': int(mm.group(3)), 'r': int(mm.group(4)), 'w': int(mm.group(5)), 'dots': int(mm.group(6)), 'f4': int(mm.group(7)), 's6': int(mm.group(8)), 'wd': int(mm.group(9)), 'nb': int(mm.group(10))})
        for f in re.finditer(r'(\d+)-(\d+) \(([^,()]+?), (\d+\.\d+|\d+)\)', ' '.join(fowbuf)):
            inn['fow'].append({'score': int(f.group(1)), 'wkt': int(f.group(2)), 'name': f.group(3).strip(), 'over': f.group(4)})
        inn['num'] = n + 1
        inns.append(inn)
    return inns

def check(m):
    """Plain-language warnings when a scorecard doesn't add up."""
    w = []
    for inn in m['innings']:
        tag = f"{inn['team'].title()} innings {inn['num']}"
        bat = sum(e.get('r') or 0 for e in inn['batting'])
        if bat + inn['extras'] != inn['total']: w.append(f"{tag}: batting runs + extras = {bat + inn['extras']}, but the total is {inn['total']}")
        bb = sum(b.get('balls') or 0 for b in inn['bowling'])
        if not inn['bowling'] and inn['balls']: w.append(f"{tag}: bowling figures are missing")
        elif bb != inn['balls']: w.append(f"{tag}: bowlers' overs add up to {overs_of(bb)}, but the innings lasted {inn['overs']} overs")
        bw = sum(b.get('w') or 0 for b in inn['bowling'])
        credit = sum(1 for e in inn['batting'] if e.get('out') and e.get('kind') in ('bowled', 'caught', 'lbw', 'stumped', 'hit wicket'))
        if inn['bowling'] and bw != credit: w.append(f"{tag}: bowlers have {bw} wickets, but the scorecard shows {credit} wickets for bowlers")
        outs = sum(1 for e in inn['batting'] if e.get('out'))
        if outs != inn['wkts']: w.append(f"{tag}: {outs} batters out, but the score says {inn['wkts']} wickets")
    if not m.get('id'): w.append('No STUMPS Match ID found')
    if m['result'].get('type') == 'unknown': w.append(f"Could not read the result: \"{m.get('resultText', '')}\"")
    return w

def parse(path):
    t = subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, text=True).stdout
    if 'STUMPS' not in t or 'Match ID' not in t: raise ValueError('Not a STUMPS Match Report')
    raw = info(t, 'Match Format'); ov = info(t, 'Overs'); ovn = int(ov) if ov.isdigit() else None
    fmt = map_format(raw, ovn)
    dt = info(t, 'Date & Time'); dm = re.match(r'(\d+) (\w{3})\w* (\d{4})(?: (\d+):(\d+) ?(AM|PM)?)?', dt)
    iso = None
    if dm:
        h = int(dm.group(4) or 0)
        if dm.group(6) == 'PM' and h < 12: h += 12
        if dm.group(6) == 'AM' and h == 12: h = 0
        iso = f"{dm.group(3)}-{MON[dm.group(2)[:3].title()]:02d}-{int(dm.group(1)):02d}T{h:02d}:{int(dm.group(5) or 0):02d}"
    toss = info(t, 'Toss'); tm = re.match(r'(.+?) (?:Opted|Elected|chose) To (Bat|Bowl|Field)', toss, re.I)
    resultText, potm = page1_right(t)
    inns = innings_of(t, fmt)
    teams = []
    for i in inns:
        if i['team'] not in teams: teams.append(i['team'])
    for i in inns: i['opp'] = next((x for x in teams if x != i['team']), None)
    if fmt != 'Test':
        try:
            ovs = parse_overs(t)
            for k, inn in enumerate(inns[:2]):
                if k < len(ovs) and ovs[k]: inn['ov'] = ovs[k]
        except Exception: pass
    now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
    m = {'source': 'STUMPS', 'id': info(t, 'Match ID'), 'tournament': info(t, 'Tournament'), 'club': info(t, 'Club'), 'title': info(t, 'Match Title'),
         'formatRaw': raw, 'format': fmt, 'oversLimit': None if fmt in ('Test', '100 Ball') else (ovn or {'T10': 10, 'T20': 20, 'ODI': 50}.get(fmt)),
         'venue': info(t, 'Venue'), 'dateText': dt, 'date': iso, 'tossText': toss,
         'toss': {'team': tm.group(1).strip(), 'decision': 'bat' if tm.group(2).lower() == 'bat' else 'bowl'} if tm else None, 'scorer': info(t, 'Scorer'),
         'teams': teams, 'resultText': resultText, 'potm': potm, 'result': result_of(resultText),
         'importedAt': now, 'approvedAt': now, 'revision': '1', 'innings': inns}
    if fmt == '100 Ball': m['ballsLimit'] = 100
    m['warnings'] = check(m)
    return m

if __name__ == '__main__':
    print(json.dumps([parse(p) for p in sys.argv[1:]], indent=1, ensure_ascii=False))
