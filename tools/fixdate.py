"""A scorecard saved after midnight (e.g. 07:30 next morning) gets the date of its scheduled fixture.
If a LCL S09 fixture between the same two teams started up to 20 hours before the STUMPS time, the match takes
the fixture's date and start time (India time), so the site shows it on the day it was played."""
import json, os, datetime as dt

ALIAS = {'LUCKNOW SUPER GIANTS': 'LUCKNOW SUPER GAINTS'}
def _n(t): t = (t or '').upper().strip(); return ALIAS.get(t, t)

def snap_to_fixture(m, root='.'):
    if 'S09' not in (m.get('tournament') or '') or not m.get('date'): return False
    try: fx = json.load(open(os.path.join(root, 'data', 's09.json')))['fixtures']
    except Exception: return False
    when = dt.datetime.fromisoformat(m['date'][:16]); teams = {_n(t) for t in m.get('teams', [])}
    for f in fx:
        if {_n(f.get('a')), _n(f.get('b'))} != teams or not f.get('start'): continue
        st = dt.datetime.fromisoformat(f['start']).replace(tzinfo=None)   # India time
        if dt.timedelta(0) < when - st <= dt.timedelta(hours=20) and when.date() != st.date():
            m['stumpsDate'] = m['date']; m['date'] = st.strftime('%Y-%m-%dT%H:%M'); return True
    return False
