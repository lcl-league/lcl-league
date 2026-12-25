import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Share2 } from 'lucide-react';
import { useData } from '../lib/data';
import { Section } from './ui';
import { yearPoster } from '../lib/rankposter';
import { sharePng } from '../lib/quizposter';

// "Your year in LCL": one player's year from the official scorecards, with a share poster
export type YearStats = { year: string; name: string; matches: number; wins: number; inns: number; runs: number; outs: number; hs: number; hsNo: boolean; fifties: number; hundreds: number;
  sixes: number; fours: number; wkts: number; bb: [number, number] | null; potm: number; teams: string[] };

export function yearStats(p: any, year: string, canon: (n: string, d?: string) => string): YearStats {
  const s: YearStats = { year, name: p.name, matches: 0, wins: 0, inns: 0, runs: 0, outs: 0, hs: 0, hsNo: false, fifties: 0, hundreds: 0, sixes: 0, fours: 0, wkts: 0, bb: null, potm: 0, teams: [] };
  (p.matches || []).forEach((x: any) => { const m = x.m; if (!String(m.date || '').startsWith(year)) return;
    s.matches++; const tn = x.team?.name || ''; if (tn && !s.teams.includes(tn)) s.teams.push(tn);
    if (m._winner && m._winner === x.team) s.wins++;
    if (x.potm || (m.potm && canon(m.potm, m.date) === p.key)) s.potm++;
    (x.bat || []).forEach((b: any) => { const e = b.e; if (!((e.b || 0) > 0 || e.out)) return; s.inns++; s.runs += e.r || 0; if (e.out) s.outs++;
      s.sixes += e.s6 || 0; s.fours += e.f4 || 0; if ((e.r || 0) >= 100) s.hundreds++; else if ((e.r || 0) >= 50) s.fifties++;
      if ((e.r || 0) > s.hs || ((e.r || 0) === s.hs && !e.out)) { s.hs = e.r || 0; s.hsNo = !e.out; } });
    (x.bowl || []).forEach((b: any) => { const e = b.e; s.wkts += e.w || 0; if ((e.balls || 0) > 0 && (!s.bb || e.w > s.bb[0] || (e.w === s.bb[0] && e.r < s.bb[1]))) s.bb = [e.w || 0, e.r || 0]; }); });
  return s;
}

export default function YearReview({ p }: { p: any }) {
  const { M } = useData(); const now = String(new Date().getFullYear());
  const years = useMemo(() => [...new Set<string>((p.matches || []).map((x: any) => String(x.m.date || '').slice(0, 4)).filter(Boolean))].sort().reverse(), [p]);
  const [yr, setYr] = useState(years.includes(now) ? now : years[0]); const [busy, setBusy] = useState(false);
  const s = useMemo(() => M && yr ? yearStats(p, yr, (n, d) => M.canonKey(n, d)) : null, [p, yr, M]);
  if (!s || !s.matches) return null;
  const avg = s.outs ? (s.runs / s.outs).toFixed(1) : s.runs ? `${s.runs}*` : '–';
  const cell = (l: string, v: any) => <div className="rounded-xl bg-card2 p-2 text-center"><div className="score text-[20px]">{v}</div><div className="text-[10.5px] font-bold uppercase tracking-wide text-mute">{l}</div></div>;
  const share = async () => { setBusy(true); try { await sharePng(await yearPoster(s), `lcl-${yr}-${p.key.replace(/\s+/g, '-')}.png`, `${p.name} — ${yr} in LCL`); } finally { setBusy(false); } };
  return <Section title={`🎉 ${yr} in LCL`} eyebrow="Year in review" action={years.length > 1 ? <select className="select w-auto py-1 text-[12.5px]" value={yr} onChange={e => setYr(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select> : undefined}>
    <div className="card card-pad space-y-3">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{cell('Matches', s.matches)}{cell('Won', s.wins)}{cell('Runs', s.runs)}{cell('Average', avg)}{cell('Wickets', s.wkts)}{cell('POTM', s.potm)}</div>
      <div className="text-[12.5px] text-sub">Best score <b>{s.hs}{s.hsNo ? '*' : ''}</b>{s.bb ? <> · best bowling <b>{s.bb[0]}/{s.bb[1]}</b></> : null} · {s.fifties} fifties · {s.hundreds} hundreds · {s.sixes} sixes · {s.fours} fours</div>
      <button className="btn-gold w-full" disabled={busy} onClick={share}><Share2 size={15} /> Share my {yr} poster</button>
      <Link to="/wrapped" className="block text-center text-[12.5px] text-gold">🎉 See the whole league's {yr} — LCL Wrapped ›</Link>
    </div>
  </Section>;
}
