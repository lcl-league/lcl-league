import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Flame, Target, Zap, Shield, Sparkles, Star, Gauge, TrendingUp, Award as AwardIcon, Trophy } from 'lucide-react';
import { LCL, useData, type Model } from '../lib/data';
import { currentTour } from '../lib/hooks';
import { dfmt, fx } from '../lib/format';
import { Avatar, Empty, Loading, PageHead, TeamBadge } from '../components/ui';

// Season awards race: who leads each award in a tournament, and how close the chasers are.
type Row = { p: any; team: any; v: number; show: string; sub?: string };
type Race = { id: string; name: string; what: string; Icon: any; tint: string; rows: Row[]; unit?: string; lowerBetter?: boolean; note?: string };

function teamIn(p: any, tour: any) { let t = null; p.matches.forEach((x: any) => { if (x.m._tour === tour && x.team) t = x.team; }); return t; }

export function races(M: Model, tour: any): { list: Race[]; n: number; last?: string } {
  const ms = tour.matches.filter((m: any) => !m.lite);
  if (!ms.length) return { list: [], n: 0 };
  const agg = LCL.aggregate(M, { tour: tour.key });
  const T = (p: any) => teamIn(p, tour);
  const mvp = new Map<any, number>();
  M.players.forEach((p: any) => p.matches.forEach((x: any) => { if (x.m._tour === tour) mvp.set(p, (mvp.get(p) || 0) + LCL.mvpPoints(x)); }));
  const top = (rows: Row[], n = 5) => rows.slice(0, n);
  // fielding in this tournament only
  const fld = new Map<string, { c: number; st: number; ro: number }>();
  ms.forEach((m: any) => m.innings.forEach((inn: any) => (inn.batting || []).forEach((e: any) => {
    const d = String(e.dis || ''); let mm: RegExpExecArray | null; const add = (n: string, k: 'c' | 'st' | 'ro') => { const key = M.canonKey(n.trim(), m.date); const o = fld.get(key) || { c: 0, st: 0, ro: 0 }; o[k]++; fld.set(key, o); };
    if ((mm = /^c\s*&\s*b\s+(.+)$/i.exec(d))) add(mm[1], 'c');
    else if ((mm = /^c\s+(.+?)\s+b\s+.+$/i.exec(d))) add(mm[1], 'c');
    else if ((mm = /^st\s+(.+?)\s+b\s+.+$/i.exec(d))) add(mm[1], 'st');
    else if ((mm = /^run out\s*\((.+?)\)/i.exec(d))) mm[1].split('/').forEach(n => add(n, 'ro'));
  })));
  const list: Race[] = [];
  list.push({ id: 'mvp', name: 'Most Valuable Player', what: 'MVP points from runs, wickets, boundaries and dot balls', Icon: Crown, tint: '#f5c842',
    rows: top([...mvp.entries()].sort((a, b) => b[1] - a[1]).map(([p, v]) => ({ p, team: T(p), v, show: `${v}`, sub: 'pts' }))) });
  list.push({ id: 'orange', name: 'Orange Cap', what: 'Most runs', Icon: Flame, tint: '#ff8a1f',
    rows: top(agg.filter((r: any) => r.bat.r > 0).sort((a: any, b: any) => b.bat.r - a.bat.r || (b.bat.sr || 0) - (a.bat.sr || 0)).map((r: any) => ({ p: r.p, team: T(r.p), v: r.bat.r, show: `${r.bat.r}`, sub: `runs · ${r.bat.inn} inns · SR ${fx(r.bat.sr, 0)}` }))) });
  list.push({ id: 'purple', name: 'Purple Cap', what: 'Most wickets', Icon: Target, tint: '#a855f7',
    rows: top(agg.filter((r: any) => r.bowl.w > 0).sort((a: any, b: any) => b.bowl.w - a.bowl.w || (a.bowl.econ || 99) - (b.bowl.econ || 99)).map((r: any) => ({ p: r.p, team: T(r.p), v: r.bowl.w, show: `${r.bowl.w}`, sub: `wkts · best ${r.bowl.bw}/${r.bowl.br} · econ ${fx(r.bowl.econ, 2)}` }))) });
  const ar = agg.filter((r: any) => r.bat.r >= 20 && r.bowl.w >= 2).map((r: any) => {
    let bp = 0, wp = 0; r.p.matches.forEach((x: any) => { if (x.m._tour !== tour) return; x.bat.forEach(({ e }: any) => bp += e.r + e.f4 + 2 * e.s6); x.bowl.forEach(({ e }: any) => wp += 25 * e.w + e.dots); });
    return { r, score: Math.round(Math.sqrt(bp * wp)) };
  }).sort((a: any, b: any) => b.score - a.score);
  list.push({ id: 'allround', name: 'Best All-rounder', what: 'Batting and bowling impact together', Icon: Star, tint: '#38bdf8',
    rows: top(ar.map((o: any) => ({ p: o.r.p, team: T(o.r.p), v: o.score, show: `${o.r.bat.r}r · ${o.r.bowl.w}w`, sub: `impact ${o.score}` }))) });
  list.push({ id: 'sixes', name: 'Most Sixes', what: 'Maximum hitting', Icon: Zap, tint: '#facc15',
    rows: top(agg.filter((r: any) => r.bat.s6 > 0).sort((a: any, b: any) => b.bat.s6 - a.bat.s6 || b.bat.r - a.bat.r).map((r: any) => ({ p: r.p, team: T(r.p), v: r.bat.s6, show: `${r.bat.s6}`, sub: 'sixes' }))) });
  list.push({ id: 'field', name: 'Best Fielder', what: 'Catches, stumpings and run-outs', Icon: Shield, tint: '#22c55e',
    rows: top([...fld.entries()].map(([k, o]) => ({ p: M.players.get(k), o, v: o.c + o.st + o.ro })).filter(x => x.p).sort((a, b) => b.v - a.v || b.o.c - a.o.c)
      .map(x => ({ p: x.p, team: T(x.p), v: x.v, show: `${x.v}`, sub: [x.o.c && `${x.o.c} ct`, x.o.st && `${x.o.st} st`, x.o.ro && `${x.o.ro} ro`].filter(Boolean).join(' · ') }))) });
  list.push({ id: 'sr', name: 'Best Strike Rate', what: 'At least 30 balls faced', Icon: TrendingUp, tint: '#f472b6',
    rows: top(agg.filter((r: any) => r.bat.b >= 30).sort((a: any, b: any) => (b.bat.sr || 0) - (a.bat.sr || 0)).map((r: any) => ({ p: r.p, team: T(r.p), v: r.bat.sr, show: fx(r.bat.sr, 1), sub: `${r.bat.r} off ${r.bat.b}` }))) });
  list.push({ id: 'econ', name: 'Best Economy', what: 'At least 6 overs bowled', Icon: Gauge, tint: '#2dd4bf', lowerBetter: true,
    rows: top(agg.filter((r: any) => r.bowl.balls >= 36).sort((a: any, b: any) => (a.bowl.econ || 99) - (b.bowl.econ || 99)).map((r: any) => ({ p: r.p, team: T(r.p), v: r.bowl.econ, show: fx(r.bowl.econ, 2), sub: `${r.bowl.w} wkts · ${Math.floor(r.bowl.balls / 6)}.${r.bowl.balls % 6} ov` }))) });
  list.push({ id: 'potm', name: 'Most Player of the Match', what: 'Match awards won', Icon: AwardIcon, tint: '#fb923c',
    rows: top(agg.filter((r: any) => r.potm > 0).sort((a: any, b: any) => b.potm - a.potm || (mvp.get(b.p) || 0) - (mvp.get(a.p) || 0)).map((r: any) => ({ p: r.p, team: T(r.p), v: r.potm, show: `${r.potm}`, sub: r.potm === 1 ? 'award' : 'awards' }))) });
  // emerging: players whose first recorded match is in this tournament
  const emerging = [...mvp.entries()].filter(([p]) => p.matches[0]?.m?._tour === tour).sort((a, b) => b[1] - a[1]);
  list.push({ id: 'emerging', name: 'Emerging Player', what: 'Best newcomer: first season in our records', Icon: Sparkles, tint: '#a3e635',
    rows: top(emerging.map(([p, v]) => ({ p, team: T(p), v, show: `${v}`, sub: 'MVP pts' }))) });
  return { list: list.filter(r => r.rows.length), n: ms.length, last: ms[ms.length - 1]?.date };
}

export default function Awards() {
  const { M, fixtures } = useData();
  const tours = useMemo(() => M ? [...M.tours.values()].filter((t: any) => t.matches.some((m: any) => !m.lite)).sort((a: any, b: any) => (b.matches.at(-1)?.date || '').localeCompare(a.matches.at(-1)?.date || '')).slice(0, 20) : [], [M]);
  const cur = useMemo(() => M ? currentTour(M, fixtures) : null, [M, fixtures]);
  const [key, setKey] = useState('');
  const tour: any = M ? (M.tours.get(key) || (cur && cur.matches.some((m: any) => !m.lite) ? cur : tours[0])) : null;
  const data = useMemo(() => M && tour ? races(M, tour) : null, [M, tour]);
  if (!M) return <Loading />;
  if (!tour || !data) return <Empty title="No scorecards yet" icon="🏆" />;
  return <div className="space-y-5">
    <PageHead eyebrow={tour._champ ? 'Final standings' : 'Live race'} title="Season Awards Race" sub={`${tour.name} · after ${data.n} scorecard${data.n === 1 ? '' : 's'}${data.last ? ` · last match ${dfmt(data.last)}` : ''}. Updates automatically with every uploaded scorecard.`} />
    <select className="select h-11 w-full max-w-md" value={tour.key} onChange={e => setKey(e.target.value)}>{tours.map((t: any) => <option key={t.key} value={t.key}>{t.name}</option>)}</select>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.list.map(r => { const L = r.rows[0]; return <section key={r.id} className="card overflow-hidden">
      <div className="relative p-4" style={{ background: `linear-gradient(135deg, ${r.tint}33, transparent 70%)` }}>
        <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: r.tint + '33', color: r.tint }}><r.Icon size={17} /></span><div><div className="font-disp text-[20px] font-bold uppercase leading-none">{r.name}</div><div className="text-[11.5px] text-mute">{r.what}</div></div></div>
        <Link to={`/players/${L.p.slug}`} className="mt-3 flex items-center gap-3">
          <div className="relative"><Avatar p={L.p} size={64} className="ring-2" /><Trophy size={18} className="absolute -bottom-1 -right-1 rounded-full bg-card p-0.5" style={{ color: r.tint }} /></div>
          <div className="min-w-0 flex-1"><div className="truncate text-[17px] font-bold">{L.p.name}</div><div className="flex items-center gap-1.5 truncate text-[12px] text-mute">{L.team && <TeamBadge t={L.team} size={16} />}{L.team?.name}</div></div>
          <div className="text-right"><div className="score text-[34px] leading-none" style={{ color: r.tint }}>{L.show}</div><div className="max-w-[130px] truncate text-[11px] text-mute">{L.sub}</div></div>
        </Link>
      </div>
      <ol className="divide-y divide-line/60 border-t border-line">{r.rows.slice(1).map((x, i) => { const gap = r.lowerBetter ? x.v - L.v : L.v - x.v; return <li key={x.p.key}><Link to={`/players/${x.p.slug}`} className="flex items-center gap-3 px-4 py-2 hover:bg-card2">
        <span className="w-4 text-[12px] font-bold text-mute">{i + 2}</span><Avatar p={x.p} size={30} />
        <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{x.p.name}</span><span className="block truncate text-[11px] text-mute">{x.team?.code} · {x.sub}</span></span>
        <span className="text-right"><b className="text-[15px] tabular-nums">{x.show}</b>{gap > 0 && <span className="block text-[10.5px] text-mute">{r.lowerBetter ? '+' : '−'}{Number.isInteger(gap) ? gap : gap.toFixed(r.id === 'econ' ? 2 : 1)}</span>}</span>
      </Link></li>; })}</ol>
    </section>; })}</div>
    <p className="text-[12px] text-mute">Strike rate needs 30+ balls faced and economy 6+ overs bowled. The emerging player is someone whose first match in our records is in this tournament.</p>
  </div>;
}
