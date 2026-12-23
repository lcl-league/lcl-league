import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Crown, Minus } from 'lucide-react';
import { LCL, useData, type Model } from '../lib/data';
import { dfmt } from '../lib/format';
import { Avatar, Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';
import { MatchCard } from '../components/cards';

// Weekly roundup: everything that happened Monday to Sunday, worked out from the uploaded scorecards.
const add = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const short = (d: string) => dfmt(d, false);

export function weekData(M: Model, from: string) {
  const W = LCL.weekAwards(M, from), to = W.to;
  const ms: any[] = W.matches.slice().sort((a: any, b: any) => a.date.localeCompare(b.date));
  let runs = 0, wkts = 0, s6 = 0, f4 = 0;
  const bats: any[] = [], bowls: any[] = [];
  M.players.forEach((p: any) => p.matches.forEach((x: any) => { if (!ms.includes(x.m)) return;
    x.bat.forEach(({ e }: any) => { runs += e.r || 0; s6 += e.s6 || 0; f4 += e.f4 || 0; bats.push({ p, team: x.team, m: x.m, r: e.r || 0, b: e.b || 0, out: e.out, s6: e.s6 || 0 }); });
    x.bowl.forEach(({ e }: any) => { wkts += e.w || 0; bowls.push({ p, team: x.team, m: x.m, w: e.w || 0, r: e.r || 0, balls: e.balls || 0 }); }); }));
  const topBat = bats.sort((a, b) => b.r - a.r || a.b - b.b).slice(0, 3);
  const topBowl = bowls.filter(o => o.w).sort((a, b) => b.w - a.w || a.r - b.r).slice(0, 3);
  const sixer = bats.slice().sort((a, b) => b.s6 - a.s6)[0];
  // table movement in each tournament played this week (league games only)
  const tours = [...new Set(ms.map(m => m._tour))].filter(Boolean);
  const moves = tours.map((t: any) => {
    const before = LCL.pointsTable(M, { ...t, matches: t.matches.filter((m: any) => m.date && m.date.slice(0, 10) < from) }) as any[];
    const after = LCL.pointsTable(M, { ...t, matches: t.matches.filter((m: any) => m.date && m.date.slice(0, 10) <= to) }) as any[];
    const pos = new Map(before.map((r, i) => [r.t.code, i + 1]));
    const wk = new Map<string, { w: number; l: number }>();
    ms.filter(m => m._tour === t && !m._ko).forEach(m => m._teams.forEach((tt: any) => { const o = wk.get(tt.code) || { w: 0, l: 0 }; if (m._winner === tt) o.w++; else if (m._winner) o.l++; wk.set(tt.code, o); }));
    return { tour: t, rows: after.map((r, i) => ({ r, now: i + 1, was: pos.get(r.t.code) ?? null, wk: wk.get(r.t.code) })) };
  }).filter(x => x.rows.length);
  const miles = (LCL.milestoneLog(M) as any[]).filter(x => x.date >= from && x.date <= to && ['r', 'w', 'm', 's6'].includes(x.stat)).slice(0, 8);
  return { ...W, ms, runs, wkts, s6, f4, topBat, topBowl, sixer, moves, miles };
}

const STAT: Record<string, string> = { r: 'career runs', w: 'career wickets', m: 'matches', s6: 'career sixes' };

export default function Week() {
  const { M } = useData();
  const [sp, setSp] = useSearchParams();
  const weeks = useMemo(() => M ? LCL.weekList(M) as { from: string; to: string; n: number }[] : [], [M]);
  const from = sp.get('w') || (M ? (LCL.featuredWeek(M) as any)?.from : null);
  const D = useMemo(() => M && from ? weekData(M, from) : null, [M, from]);
  if (!M) return <Loading />;
  if (!D || !from) return <Empty title="No weekly roundup yet">It appears once scorecards are uploaded.</Empty>;
  const i = weeks.findIndex(w => w.from === from), older = weeks[i + 1], newer = i > 0 ? weeks[i - 1] : null;
  const go = (w?: { from: string } | null) => w && setSp({ w: w.from }, { replace: true });
  const P = D.player;
  return <div className="space-y-5">
    <PageHead eyebrow="Weekly roundup" title={`Week of ${short(from)}`} sub={`${dfmt(from)} – ${dfmt(D.to)} · ${D.ms.length} match${D.ms.length === 1 ? '' : 'es'}. Built automatically from the uploaded scorecards.`}>
      <div className="mt-3 flex items-center gap-2">
        <button className="btn-ghost btn-sm" disabled={!older} onClick={() => go(older)}><ChevronLeft size={15} /> Earlier</button>
        <select className="select h-9 min-w-0 flex-1" value={from} onChange={e => setSp({ w: e.target.value }, { replace: true })}>{weeks.map(w => <option key={w.from} value={w.from}>{short(w.from)} – {dfmt(w.to)} ({w.n})</option>)}</select>
        <button className="btn-ghost btn-sm" disabled={!newer} onClick={() => go(newer)}>Later <ChevronRight size={15} /></button>
      </div>
    </PageHead>

    <div className="grid grid-cols-4 gap-2">{[['Matches', D.ms.length], ['Runs', D.runs], ['Wickets', D.wkts], ['Sixes', D.s6]].map(([k, v]) => <div key={k} className="card p-3 text-center"><div className="font-display text-[26px] leading-none text-gold">{v}</div><div className="mt-1 text-[11px] uppercase tracking-wide text-mute">{k}</div></div>)}</div>

    {P && <Link to={`/players/${P.p.slug}`} className="card relative flex items-center gap-4 overflow-hidden border-gold/50 bg-gradient-to-br from-gold/20 to-transparent p-4">
      <Avatar p={P.p} size={78} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[.14em] text-gold"><Crown size={14} /> Player of the Week</div>
        <div className="font-display text-[28px] leading-tight">{P.p.name}</div>
        <div className="text-[13px] text-sub">{P.team?.name}{P.team ? ' · ' : ''}{[P.b || P.r ? `${P.r} runs${P.b ? ` (${P.b})` : ''}` : '', P.balls ? `${P.w}/${P.rc}` : ''].filter(Boolean).join(' · ')}{P.potm ? ` · POTM ×${P.potm}` : ''}</div>
        <div className="mt-0.5 text-[12px] text-mute">{P.pts} MVP points in {P.m} match{P.m > 1 ? 'es' : ''}</div>
      </div>
    </Link>}

    <div className="grid gap-4 md:grid-cols-2">
      <Section title="Best batting"><div className="card divide-y divide-line/60">{D.topBat.map((o: any, k: number) => <Line key={k} M={M} o={o} big={`${o.r}${o.out ? '' : '*'}`} sub={`${o.b} balls${o.s6 ? ` · ${o.s6} sixes` : ''}`} />)}</div></Section>
      <Section title="Best bowling"><div className="card divide-y divide-line/60">{D.topBowl.map((o: any, k: number) => <Line key={k} M={M} o={o} big={`${o.w}/${o.r}`} sub={`${Math.floor(o.balls / 6)}.${o.balls % 6} overs`} />)}</div></Section>
    </div>

    {D.xi.length > 0 && <Section title="Team of the Week" eyebrow="Best XI from this week's games"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{D.xi.map((x: any, k: number) => <Link key={k} to={`/players/${x.p.slug}`} className="card flex items-center gap-2.5 p-2.5 hover:border-gold/50"><Avatar p={x.p} size={36} /><div className="min-w-0"><div className="truncate text-[13.5px] font-semibold">{x.p.name}{x.captain && <span className="ml-1 text-gold">(c)</span>}</div><div className="truncate text-[11px] text-mute">{x.role} · {x.r}r {x.w}w</div></div></Link>)}</div></Section>}

    {D.moves.map(({ tour, rows }: any) => <Section key={tour.key} title="How the table moved" eyebrow={tour.name}>
      <div className="card divide-y divide-line/60">{rows.map(({ r, now, was, wk }: any) => { const mv = was == null ? 0 : was - now;
        return <Link key={r.t.code} to={`/teams/${r.t.id}`} className={`flex items-center gap-2.5 px-3 py-2 ${now <= 4 ? 'bg-gold/[.06]' : ''}`}>
          <span className="w-5 text-center font-display text-[17px] text-sub">{now}</span>
          <span className={`flex w-8 items-center text-[11.5px] font-bold ${mv > 0 ? 'text-win' : mv < 0 ? 'text-loss' : 'text-mute'}`}>{mv > 0 ? <><ArrowUp size={13} />{mv}</> : mv < 0 ? <><ArrowDown size={13} />{-mv}</> : <Minus size={13} />}</span>
          <TeamBadge t={r.t} size={26} />
          <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{r.t.name}</span>
          {wk && <span className="text-[11.5px] text-mute">{wk.w}W {wk.l}L</span>}
          <span className="w-8 text-right font-display text-[18px] text-gold">{r.pts}</span>
        </Link>; })}</div>
    </Section>)}

    {D.miles.length > 0 && <Section title="Milestones this week"><div className="card divide-y divide-line/60">{D.miles.map((x: any, k: number) => <Link key={k} to={`/players/${x.p.slug}`} className="flex items-center gap-3 px-3 py-2.5"><Avatar p={x.p} size={32} /><div className="min-w-0 flex-1 text-[13.5px]"><b>{x.p.name}</b> reached <b className="text-gold">{x.value}</b> {STAT[x.stat]}</div><span className="text-[11.5px] text-mute">{short(x.date)}</span></Link>)}</div></Section>}

    <Section title="All results"><div className="grid gap-3 md:grid-cols-2">{D.ms.slice().reverse().map((m: any) => <MatchCard key={m.id} m={m} compact />)}</div></Section>
  </div>;
}

function Line({ M, o, big, sub }: { M: Model; o: any; big: string; sub: string }) {
  const opp = o.m._teams.find((t: any) => t !== o.team);
  void M;
  return <Link to={`/matches/${encodeURIComponent(o.m.id)}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-card2">
    <Avatar p={o.p} size={38} />
    <div className="min-w-0 flex-1"><div className="truncate text-[14px] font-semibold">{o.p.name}</div><div className="truncate text-[11.5px] text-mute">{o.team?.code} v {opp?.code} · {short(o.m.date.slice(0, 10))} · {sub}</div></div>
    <span className="font-display text-[24px] text-gold">{big}</span>
  </Link>;
}
export { add };
