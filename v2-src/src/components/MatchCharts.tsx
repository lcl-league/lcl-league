import { useState } from 'react';
import { hasBalls, oversOf } from '../lib/balls';

// Worm (running score), Manhattan (runs per over, wickets marked) and the key overs of a match.
const COL = ['rgb(var(--gold))', 'rgb(var(--blue))'];

export function hasCharts(m: any) { return !m.lite && (m.innings || []).some(hasBalls); }

export default function MatchCharts({ m }: { m: any }) {
  const inns = (m.innings || []).filter(hasBalls).slice(0, 2), ov = inns.map(oversOf);
  const [hov, setHov] = useState<{ i: number; n: number } | null>(null);
  if (!inns.length) return null;
  const maxO = Math.max(m.oversLimit || 0, ...ov.map((o: any[]) => o.length)), maxS = Math.max(10, ...ov.flatMap((o: any[]) => o.map(x => x.score)));
  const maxR = Math.max(6, ...ov.flatMap((o: any[]) => o.map(x => x.runs)));
  const W = 340, H = 190, P = { l: 30, r: 10, t: 12, b: 24 }, iw = W - P.l - P.r, ih = H - P.t - P.b;
  const xs = (o: number) => P.l + (o / maxO) * iw, ys = (s: number) => P.t + ih - (s / maxS) * ih, yr = (r: number) => P.t + ih - (r / maxR) * ih;
  const ticks = (max: number, n = 4) => { const st = Math.max(1, Math.ceil(max / n / 5) * 5); return Array.from({ length: Math.floor(max / st) + 1 }, (_, i) => i * st); };
  const label = (i: number) => `${inns[i]._team?.code || inns[i].team}`;
  const key: { t: string; v: string; c: number }[] = [];
  ov.forEach((o: any[], i: number) => { const big = o.slice().sort((a, b) => b.runs - a.runs)[0], tight = o.filter(x => x.n <= Math.floor(inns[i].balls / 6) || x.n === 1).slice().sort((a, b) => a.runs - b.runs || b.wk - a.wk)[0], wk = o.slice().sort((a, b) => b.wk - a.wk || a.runs - b.runs)[0];
    if (big) key.push({ t: `Biggest over · ${label(i)}`, v: `Over ${big.n}: ${big.runs} runs${big.bowler ? ` off ${big.bowler}` : ''}`, c: i });
    if (wk && wk.wk >= 2) key.push({ t: `Wicket over · ${label(i)} batting`, v: `Over ${wk.n}: ${wk.wk} wickets for ${wk.runs}${wk.bowler ? ` — ${wk.bowler}` : ''}`, c: i });
    else if (tight && tight !== big) key.push({ t: `Tightest over · ${label(i)} batting`, v: `Over ${tight.n}: ${tight.runs} run${tight.runs === 1 ? '' : 's'}${tight.bowler ? ` — ${tight.bowler}` : ''}`, c: i }); });
  const Legend = () => <div className="flex flex-wrap gap-3 text-[12px]">{inns.map((x: any, i: number) => <span key={i} className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COL[i] }} />{x._team?.name || x.team} · {x.total}/{x.wkts}</span>)}</div>;
  const tip = hov && ov[hov.i]?.[hov.n - 1];
  return <div className="space-y-4">
    <div className="card card-pad"><div className="mb-1 flex items-center justify-between"><b className="text-[14px]">Worm — score over by over</b></div><Legend />
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label="Running score of each innings by over">
        {ticks(maxS).map(v => <g key={v}><line x1={P.l} x2={W - P.r} y1={ys(v)} y2={ys(v)} stroke="currentColor" className="text-line" strokeWidth={0.6} /><text x={P.l - 4} y={ys(v) + 3} textAnchor="end" className="fill-current text-mute" fontSize={9}>{v}</text></g>)}
        {Array.from({ length: maxO + 1 }, (_, o) => <text key={o} x={xs(o)} y={H - 8} textAnchor="middle" className="fill-current text-mute" fontSize={9}>{o}</text>)}
        {ov.map((o: any[], i: number) => <g key={i}>
          <polyline fill="none" stroke={COL[i]} strokeWidth={2} strokeLinejoin="round" points={[`${xs(0)},${ys(0)}`, ...o.map(x => `${xs(x.n === o.length && inns[i].balls % 6 ? (x.n - 1) + (inns[i].balls % 6) / 6 : x.n)},${ys(x.score)}`)].join(' ')} />
          {o.filter(x => x.wk).map(x => <circle key={x.n} cx={xs(x.n === o.length && inns[i].balls % 6 ? (x.n - 1) + (inns[i].balls % 6) / 6 : x.n)} cy={ys(x.score)} r={3.5 + Math.min(3, x.wk - 1)} fill="rgb(var(--red))" stroke="rgb(var(--card))" strokeWidth={1.5}><title>{`Over ${x.n}: ${x.wk} wicket${x.wk > 1 ? 's' : ''} · ${x.score}/${x.wkts}`}</title></circle>)}
        </g>)}
      </svg><p className="text-[11px] text-mute">Red dots mark the overs where wickets fell.</p></div>

    <div className="card card-pad"><b className="text-[14px]">Manhattan — runs in each over</b><div className="mt-1"><Legend /></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label="Runs scored in each over" onMouseLeave={() => setHov(null)}>
        {ticks(maxR, 3).map(v => <g key={v}><line x1={P.l} x2={W - P.r} y1={yr(v)} y2={yr(v)} stroke="currentColor" className="text-line" strokeWidth={0.6} /><text x={P.l - 4} y={yr(v) + 3} textAnchor="end" className="fill-current text-mute" fontSize={9}>{v}</text></g>)}
        {Array.from({ length: maxO }, (_, o) => { const gw = iw / maxO, bw = Math.max(3, (gw - 6) / inns.length - 2);
          return <g key={o}>{ov.map((oo: any[], i: number) => { const x = oo[o]; if (!x) return null; const bx = P.l + o * gw + 3 + i * (bw + 2), by = yr(x.runs);
            return <g key={i} onMouseEnter={() => setHov({ i, n: x.n })} onClick={() => setHov({ i, n: x.n })}>
              <rect x={bx} y={by} width={bw} height={Math.max(1, P.t + ih - by)} rx={Math.min(3, bw / 2)} fill={COL[i]} opacity={hov && (hov.i !== i || hov.n !== x.n) ? 0.45 : 1} />
              <rect x={bx - 1} y={P.t} width={bw + 2} height={ih} fill="transparent" />
              {x.wk > 0 && Array.from({ length: x.wk }, (_, w) => <circle key={w} cx={bx + bw / 2} cy={by - 5 - w * 7} r={2.8} fill="rgb(var(--red))" />)}
            </g>; })}
            <text x={P.l + o * gw + gw / 2} y={H - 8} textAnchor="middle" className="fill-current text-mute" fontSize={9}>{o + 1}</text></g>; })}
      </svg>
      <p className="min-h-[18px] text-[12px] text-sub">{tip ? <><b style={{ color: COL[hov!.i] }}>{label(hov!.i)}</b> · over {tip.n}: <b>{tip.runs} run{tip.runs === 1 ? '' : 's'}</b>{tip.wk ? `, ${tip.wk} wicket${tip.wk > 1 ? 's' : ''}` : ''} · {tip.score}/{tip.wkts}{tip.bowler ? ` · bowler ${tip.bowler}` : ''}</> : <span className="text-mute">Tap a bar for that over. Red dots = wickets.</span>}</p></div>

    {key.length > 0 && <div className="grid gap-2 sm:grid-cols-2">{key.map((k, i) => <div key={i} className="card p-3"><div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: COL[k.c] }}>{k.t}</div><div className="mt-0.5 text-[13.5px] font-semibold">{k.v}</div></div>)}</div>}
  </div>;
}
