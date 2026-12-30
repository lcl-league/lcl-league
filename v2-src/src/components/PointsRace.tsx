import { useMemo, useState } from 'react';
import { brandOf, useData } from '../lib/data';
import { TeamBadge } from './ui';

// Points progression: each team's points after every league match it played (knockouts not counted).
// Tap a team to follow its line; tap again to see all.
const lum = (c: string) => { const m = c.match(/^#?([0-9a-f]{6})$/i); if (!m) return .5; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };
export default function PointsRace({ tour }: { tour: any }) {
  const { M } = useData();
  const [pick, setPick] = useState<string | null>(null), [hover, setHover] = useState<{ x: number; code: string } | null>(null);
  const data = useMemo(() => {
    const lines = new Map<string, { t: any; pts: number[]; res: string[]; opp: string[] }>();
    const ms = tour.matches.filter((m: any) => !m._ko && m._teams?.length === 2).slice().sort((a: any, b: any) => String(a.date).localeCompare(String(b.date)));
    for (const m of ms) for (const t of m._teams) {
      let L = lines.get(t.code); if (!L) lines.set(t.code, L = { t, pts: [0], res: [], opp: [] });
      const ty = m.result?.type, last = L.pts[L.pts.length - 1];
      const r = ty === 'tie' || ty === 'draw' || ty === 'nr' ? 'D' : m._winner === t ? 'W' : 'L';
      L.pts.push(last + (r === 'W' ? tour.pointsWin : r === 'D' ? tour.pointsTie : 0)); L.res.push(r); L.opp.push(m._teams.find((x: any) => x !== t)?.code || '');
    }
    const rows = [...lines.values()].sort((a, b) => b.pts[b.pts.length - 1] - a.pts[a.pts.length - 1] || b.pts.length - a.pts.length);
    const maxM = Math.max(1, ...rows.map(r => r.pts.length - 1)), maxP = Math.max(2, ...rows.map(r => r.pts[r.pts.length - 1]));
    return { rows, maxM, maxP };
  }, [tour]);
  if (!M || data.rows.length < 2 || data.maxM < 2) return null;
  const W = 420, H = 280, pl = 26, pr = 30, pt = 10, pb = 24;
  const X = (i: number) => pl + i / data.maxM * (W - pl - pr), Y = (v: number) => pt + (1 - v / data.maxP) * (H - pt - pb);
  const col = (t: any) => { const b = brandOf(M, t); return lum(b.c1) < .18 ? b.c2 : b.c1; };
  const step = Math.max(1, Math.ceil(data.maxP / 6 / tour.pointsWin) * tour.pointsWin);
  const focus = pick || hover?.code || null;
  return <div className="card p-3">
    <div className="mb-1 flex items-center justify-between px-1"><b className="text-[14px]">📈 Points race</b><span className="text-[11.5px] text-mute">points after each match · tap a team</span></div>
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Points after each league match, per team" onMouseLeave={() => setHover(null)}>
      {Array.from({ length: Math.floor(data.maxP / step) + 1 }, (_, i) => i * step).map(v => <g key={v}><line x1={pl} x2={W - pr} y1={Y(v)} y2={Y(v)} stroke="currentColor" strokeOpacity=".08" /><text x={pl - 6} y={Y(v) + 4} textAnchor="end" fontSize="11" fill="currentColor" opacity=".5">{v}</text></g>)}
      {Array.from({ length: data.maxM + 1 }, (_, i) => i).filter(i => i % Math.ceil(data.maxM / 10) === 0 || i === data.maxM).map(i => <text key={i} x={X(i)} y={H - 10} textAnchor="middle" fontSize="11" fill="currentColor" opacity=".5">{i}</text>)}
      {data.rows.map(r => { const on = !focus || focus === r.t.code; const c = col(r.t);
        return <g key={r.t.code} opacity={on ? 1 : .15} style={{ transition: 'opacity .2s' }}>
          <polyline fill="none" stroke={c} strokeWidth={focus === r.t.code ? 3.5 : 2} strokeLinejoin="round" strokeLinecap="round" points={r.pts.map((v, i) => `${X(i)},${Y(v)}`).join(' ')} />
          {r.pts.slice(1).map((v, i) => <circle key={i} cx={X(i + 1)} cy={Y(v)} r={focus === r.t.code ? 4 : 2.5} fill={r.res[i] === 'L' ? 'var(--color-bg, #0b1120)' : c} stroke={c} strokeWidth="1.5"
            onMouseEnter={() => setHover({ x: i + 1, code: r.t.code })} onClick={() => setPick(pick === r.t.code ? null : r.t.code)} style={{ cursor: 'pointer' }}><title>{`${r.t.code} · match ${i + 1} v ${r.opp[i]}: ${r.res[i] === 'W' ? 'won' : r.res[i] === 'L' ? 'lost' : 'no result / tie'} · ${v} pts`}</title></circle>)}
          <text x={X(r.pts.length - 1) + 5} y={Y(r.pts[r.pts.length - 1]) + 4} fontSize="10" fontWeight="700" fill={c} opacity={on ? 1 : 0}>{r.t.code}</text>
        </g>; })}
    </svg>
    <div className="mt-1 flex flex-wrap gap-1.5">{data.rows.map(r => <button key={r.t.code} onClick={() => setPick(pick === r.t.code ? null : r.t.code)}
      className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-[12px] font-semibold ${pick === r.t.code ? 'border-gold bg-gold/15' : 'border-line'} ${pick && pick !== r.t.code ? 'opacity-50' : ''}`}>
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: col(r.t) }} /><TeamBadge t={r.t} size={16} />{r.t.code} <span className="text-mute">{r.pts[r.pts.length - 1]}</span></button>)}</div>
    <p className="mt-1.5 px-1 text-[11px] text-mute">Across: matches played · up: points. Filled dot = win, hollow dot = loss. League matches only.</p>
  </div>;
}
