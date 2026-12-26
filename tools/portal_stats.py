# Match Room → website stats: turns a finished match-room scorecard (approved by an admin) into the same
# match record a STUMPS Match Report PDF gives, so the table, player stats, fantasy and predictions update.
# Used by tools/ci_import.py. Test matches are never sent (the database refuses them).
import datetime, json, os, re
from stumps_parse import result_of, overs_of

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
NOT_BAT = {'penalty', 'nbextra', 'note', 'award'}          # deliveries that are not the batter's

def _fixture(fid):
    try:
        for f in json.load(open(os.path.join(ROOT, 'data', 's09.json'))).get('fixtures', []):
            if f.get('id') == fid: return f
    except Exception: pass
    return None

def to_match(q):
    names = {p['key']: p['name'] for p in q.get('xi') or []}
    nm = lambda k: names.get(k) or (k or '').title()
    caps = q.get('captains') or {}
    fx = _fixture(q.get('fixture_id')) or {}
    start = datetime.datetime.fromisoformat(q['start_at'].replace('Z', '+00:00')).astimezone(IST)
    res_text = (q.get('result') or {}).get('text') or ''
    m = {'source': 'PORTAL', 'id': 'lcl-portal-' + str(q['id']), 'tournament': 'LCL S09', 'club': 'Legendary Cricket League',
         'title': fx.get('title') or q.get('title') or 'LCL match', 'formatRaw': 'Club Cricket', 'format': 'Club', 'oversLimit': 8, 'venue': 'LCL Match Room',
         'dateText': start.strftime('%d %b %Y %I:%M %p'), 'date': start.strftime('%Y-%m-%dT%H:%M'),
         'tossText': (q.get('toss_winner') or '') + ' Opted To ' + ('Bat' if q.get('toss_choice') == 'bat' else 'Bowl'),
         'toss': {'team': q.get('toss_winner'), 'decision': q.get('toss_choice')}, 'scorer': 'LCL Match Room',
         'teams': [i['bat_team'] for i in q.get('innings') or [] if i['inns'] <= 2] or [q['team_a'], q['team_b']],
         'resultText': res_text, 'potm': q.get('potm') or '', 'result': result_of(res_text),
         'importedAt': q.get('stats_at'), 'approvedAt': q.get('stats_at'), 'revision': '1', 'innings': []}
    balls = q.get('balls') or []
    for inn in [i for i in (q.get('innings') or []) if i['inns'] <= 2]:   # a Super Over decides the result but doesn't count in the stats
        B = [b for b in balls if b['i'] == inn['inns']]
        team, cap = inn['bat_team'], caps.get(inn['bat_team'])
        order, bat = [], {}
        bowl_order, bowl = [], {}
        fow, ov, score, wk = [], [], 0, 0
        cur = None
        for b in B:
            score += (b['r'] or 0) + (b['x'] or 0)
            k = b.get('bat')
            if k and b['k'] not in NOT_BAT:
                if k not in bat: order.append(k); bat[k] = {'r': 0, 'b': 0, 'f4': 0, 's6': 0, 'out': None}
                s = bat[k]; s['r'] += b['r'] or 0; s['b'] += 1; s['f4'] += b['r'] == 4; s['s6'] += b['r'] == 6
            w = b.get('bowl')
            if w and b['k'] != 'penalty':
                if w not in bowl: bowl_order.append(w); bowl[w] = {'balls': 0, 'r': 0, 'w': 0, 'dots': 0, 'f4': 0, 's6': 0, 'nb': 0}
                s = bowl[w]; legal = 1 <= b['b'] <= 6 and b['k'] != 'nbextra'
                s['balls'] += legal; s['r'] += (b['r'] or 0) + (b['x'] or 0); s['nb'] += b['k'] == 'nbextra'
                s['dots'] += legal and not b['r'] and not b['x'] and not b['w']; s['f4'] += b['r'] == 4; s['s6'] += b['r'] == 6
                if b['w'] and b['k'] != 'hitwicket': s['w'] += 1
            if b['w'] and k:
                wk += 1; bat[k]['out'] = ('hitwicket', 'hit wicket', None) if b['k'] == 'hitwicket' else ('bowled', 'b ' + nm(w), nm(w))
                fow.append({'score': score, 'wkt': wk, 'name': nm(k), 'over': f"{b['o'] - 1}.{min(b['b'], 6)}"})
            # over-by-over strip
            if cur is None or cur['_o'] != b['o']:
                cur = {'_o': b['o'], 'b': [], 'bt': [], 'bw': nm(w) if w else '', 'r': 0}; ov.append(cur)
            if b['k'] != 'nbextra': cur['b'].append('W' if b['w'] else str((b['r'] or 0) + (b['x'] or 0)) + ('nb' if b['k'] == 'noball' else ''))
            cur['r'] += (b['r'] or 0) + (b['x'] or 0); cur['s'] = score; cur['w'] = wk
            if w and not cur['bw']: cur['bw'] = nm(w)
            if k and k in bat: cur['bt'] = [[nm(k), bat[k]['r'], bat[k]['b']]]
        for c in ov:
            s = bowl.get(next((kk for kk, v in names.items() if v == c['bw']), ''), None)
            c['o'] = str(c.pop('_o'))
            if s: c['fig'] = f"{overs_of(s['balls'])}-0-{s['r']}-{s['w']}"
        batting = [{'name': nm(k), 'captain': k == cap, 'keeper': False,
                    'dis': (bat[k]['out'] or (None, 'not out'))[1], 'kind': (bat[k]['out'] or ('notout',))[0], 'out': bool(bat[k]['out']),
                    'r': bat[k]['r'], 'b': bat[k]['b'], 'f4': bat[k]['f4'], 's6': bat[k]['s6'],
                    'bowler': (bat[k]['out'] or (None, None, None))[2], 'placeholder': False} for k in order]
        bowling = [{'name': nm(k), 'captain': k == caps.get(inn['bowl_team']), 'o': overs_of(v['balls']), 'balls': v['balls'], 'm': 0,
                    'r': v['r'], 'w': v['w'], 'dots': v['dots'], 'f4': v['f4'], 's6': v['s6'], 'wd': 0, 'nb': v['nb']} for k, v in ((k, bowl[k]) for k in bowl_order)]
        m['innings'].append({'team': team, 'extras': inn['extras'], 'extrasText': (f"nb {sum(v['nb'] for v in bowl.values())}" if any(v['nb'] for v in bowl.values()) else ''),
                             'total': inn['runs'], 'wkts': inn['wkts'], 'overs': overs_of(inn['balls']), 'balls': inn['balls'], 'solo': True,
                             'num': inn['inns'], 'opp': inn['bowl_team'], 'ov': ov, 'batting': batting, 'bowling': bowling, 'fow': fow})
    return m
