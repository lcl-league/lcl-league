import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { R } from '../lib/root';
import { Section, Seg } from './ui';

// Scorecard health check: scorecards whose numbers don't add up (built by tools/health_json.py after every upload).
type Issue = { kind: string; text: string };
type Card = { id: string; date: string; tournament: string; format: string; teams: string[]; issues: Issue[] };
const KIND: Record<string, [string, string]> = {
  missing: ['Bowling missing', 'The bowling table was not read. Send the STUMPS PDF again to fill it in.'],
  overs: ["Overs don't add up", "The bowlers' overs are less or more than the innings. Usually a short bowling table in the PDF."],
  wickets: ["Wickets don't add up", 'The bowlers have more or fewer wickets than the dismissals show.'],
  outs: ["Outs don't add up", 'The number of batters out is different from the wickets in the score.'],
  runs: ["Runs don't add up", 'Batting runs plus extras differ from the total. This is in the STUMPS report itself (often penalty runs).'],
  other: ['Other', '']
};
const nice = (s: string) => (s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/\b(Englandd|Indiaa|Irelandd|Newzealandd|Afghanistann|Lankaa|Australiaa|Africaa)\b/g, w => w.slice(0, -1)).replace(/Newzealand/g, 'New Zealand').replace(/ Lcl\b/g, '');
const dt = (s: string) => { try { return new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); } catch { return s; } };

export function ScorecardHealth() {
  const [d, setD] = useState<{ checked: number; cards: Card[] } | null>(null);
  const [k, setK] = useState<string>('all'); const [open, setOpen] = useState(false);
  useEffect(() => { fetch(R + 'data/health.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(setD).catch(() => setD(null)); }, []);
  const counts = useMemo(() => { const c: Record<string, number> = {}; (d?.cards || []).forEach(x => new Set(x.issues.map(i => i.kind)).forEach(i => c[i] = (c[i] || 0) + 1)); return c; }, [d]);
  if (!d) return null;
  const list = d.cards.filter(x => k === 'all' || x.issues.some(i => i.kind === k));
  const shown = open ? list : list.slice(0, 8);
  const opts: [string, string][] = [['all', `All ${d.cards.length}`], ...Object.keys(KIND).filter(x => counts[x]).map(x => [x, `${KIND[x][0]} ${counts[x]}`] as [string, string])];
  return (
    <Section title="🩺 Scorecard health check">
      <div className="card card-pad space-y-3">
        <p className="text-[13px] text-sub">{d.cards.length ? <>Checked all {d.checked} scorecards. <b>{d.cards.length}</b> have numbers that don't add up. {counts.missing ? <>Most important: <b>{counts.missing}</b> with missing bowling — send their STUMPS PDF to fill them in.</> : null}</> : <>All {d.checked} scorecards add up. ✅</>}</p>
        {d.cards.length > 0 && <Seg label="Filter" value={k} onChange={setK} options={opts} />}
        {k !== 'all' && KIND[k]?.[1] && <p className="text-[12.5px] text-mute">{KIND[k][1]}</p>}
        <div className="divide-y divide-line rounded-xl border border-line">
          {shown.map(x => (
            <Link key={x.id} to={`/matches/${encodeURIComponent(x.id)}`} className="block px-3 py-2.5 hover:bg-card2">
              <div className="flex items-baseline justify-between gap-2"><b className="text-[13.5px]">{(x.teams || []).map(nice).join(' v ')}</b><span className="shrink-0 text-[12px] text-mute">{dt(x.date)} · {x.format}</span></div>
              <div className="text-[12px] text-mute">{nice(x.tournament + ' ').replace(/^Lcl /, 'LCL ').replace(/ Lcl /g, ' LCL ').trim() || ''}</div>
              <ul className="mt-1 space-y-0.5">{x.issues.filter(i => k === 'all' || i.kind === k).map((i, n) => <li key={n} className={`text-[12.5px] ${i.kind === 'missing' ? 'text-gold' : 'text-sub'}`}>• {i.text.replace(/^(.+?) innings/, (_, t) => nice(t) + ' innings')}</li>)}</ul>
            </Link>))}
        </div>
        {list.length > 8 && <button className="btn-ghost w-full" onClick={() => setOpen(!open)}>{open ? 'Show less' : `Show all ${list.length}`}</button>}
      </div>
    </Section>
  );
}
