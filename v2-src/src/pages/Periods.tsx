import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Medal, Users } from 'lucide-react';
import { LCL, useData } from '../lib/data';
import { Avatar, Empty, Loading, PageHead, Section, Seg } from '../components/ui';

// Admin only: monthly and yearly leaderboards, Player of the Month/Year and Team of the Month/Year,
// for each international format (T10, T20, ODI, Test) and for domestic cricket.
type Scope = 'T10' | 'T20' | 'ODI' | 'Test' | 'Intl' | 'Domestic' | 'All';
const SCOPES: [Scope, string][] = [['T10', 'T10'], ['T20', 'T20I'], ['ODI', 'ODI'], ['Test', 'Test'], ['Intl', 'International'], ['Domestic', 'Domestic'], ['All', 'All cricket']];
// does a match (category + format) belong to the chosen scope? International = all four formats; All = domestic + international
const inScope = (scope: Scope, cat: string, fmt: string) => scope === 'All' ? true : scope === 'Intl' ? cat === 'International' : scope === 'Domestic' ? cat === 'Domestic' : cat === 'International' && fmt === scope;
// team size: T10 = playing X + 3 subs; T20, ODI, Test = playing XI + 5 subs;
// domestic = as many players as those matches were played with (LCL: 6 a side, 8 overs), + 2 subs
const SIZE: Record<Scope, [number, number]> = { T10: [10, 3], Domestic: [6, 2], T20: [11, 5], ODI: [11, 5], Test: [11, 5], Intl: [11, 5], All: [11, 5] };
const subsFor = (n: number): number => n >= 11 ? 5 : n >= 10 ? 3 : 2;
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Row = { p: any; m: number; r: number; b: number; w: number; balls: number; rc: number; potm: number; s6: number; f4: number; f30: number; f50: number; f100: number; w3: number; w5: number; hs: number; bb: [number, number]; bat: number; bowl: number; pts: number };
const BOARDS: [keyof Row, string, (r: Row) => string][] = [
  ['r', 'Most runs', r => `${r.r} runs · ${r.m} m`], ['w', 'Most wickets', r => `${r.w} wkts · ${r.m} m`], ['potm', 'Most Player of the Match (Man of the Match)', r => `${r.potm} × POTM`],
  ['s6', 'Most sixes', r => `${r.s6} sixes`], ['f4', 'Most fours', r => `${r.f4} fours`], ['f50', 'Most 50s', r => `${r.f50} × 50+`], ['f100', 'Most 100s', r => `${r.f100} × 100`],
  ['f30', 'Most 30s', r => `${r.f30} × 30–49`], ['w3', 'Most 3-wicket hauls', r => `${r.w3} × 3+ wkts`], ['w5', 'Most 5-wicket hauls', r => `${r.w5} × 5+ wkts`],
];

function collect(M: any, scope: Scope, inPeriod: (d: string) => boolean): Row[] {
  const out: Row[] = [];
  M.players.forEach((p: any) => {
    const o: Row = { p, m: 0, r: 0, b: 0, w: 0, balls: 0, rc: 0, potm: 0, s6: 0, f4: 0, f30: 0, f50: 0, f100: 0, w3: 0, w5: 0, hs: -1, bb: [0, 0], bat: 0, bowl: 0, pts: 0 };
    p.matches.forEach((x: any) => {
      const m = x.m; if (m.lite || !m.date || !inPeriod(m.date)) return;
      if (!inScope(scope, m._cat, m.format)) return;
      o.m++; if (x.potm) { o.potm++; o.pts += 10; }
      x.bat.forEach(({ e }: any) => { o.r += e.r || 0; o.b += e.b || 0; o.s6 += e.s6 || 0; o.f4 += e.f4 || 0; if (e.r >= 100) o.f100++; else if (e.r >= 50) o.f50++; else if (e.r >= 30) o.f30++; if (e.r > o.hs) o.hs = e.r;
        const bp = (e.r || 0) + (e.f4 || 0) + 2 * (e.s6 || 0); o.bat += bp; o.pts += bp; });
      x.bowl.forEach(({ e }: any) => { o.w += e.w || 0; o.balls += e.balls || 0; o.rc += e.r || 0; if (e.w >= 5) o.w5++; if (e.w >= 3) o.w3++; if (e.w > o.bb[0] || (e.w === o.bb[0] && e.r < o.bb[1])) o.bb = [e.w, e.r];
        const wp = 25 * (e.w || 0) + (e.dots || 0); o.bowl += wp; o.pts += wp; });
    });
    if (o.m) out.push(o);
  });
  return out;
}

// Team of the period: the best bowlers and batters by their points in the period, balanced, then subs by overall points
function team(rows: Row[], [xi, subs]: [number, number]) {
  const nBowl = Math.round(xi * 0.4), nBat = Math.round(xi * 0.4);
  const used = new Set<any>(), pick = (list: Row[], n: number) => { const got: Row[] = []; for (const r of list) { if (got.length >= n) break; if (!used.has(r.p)) { used.add(r.p); got.push(r); } } return got; };
  const bowlers = pick(rows.filter(r => r.w > 0).sort((a, b) => b.bowl - a.bowl || b.pts - a.pts), nBowl);
  const batters = pick(rows.filter(r => r.r > 0).sort((a, b) => b.bat - a.bat || b.pts - a.pts), nBat);
  const rest = pick(rows.slice().sort((a, b) => b.pts - a.pts), xi - bowlers.length - batters.length);
  const playing = [...batters, ...rest.sort((a, b) => b.bat - a.bat), ...bowlers];
  const bench = pick(rows.slice().sort((a, b) => b.pts - a.pts), subs);
  return { playing, bench };
}
const roleOf = (r: Row) => r.bat >= r.bowl * 2.5 ? 'Batter' : r.bowl >= r.bat * 2.5 ? 'Bowler' : 'All-rounder';
const line = (r: Row) => [r.r ? `${r.r} r` : '', r.w ? `${r.w} w` : '', r.potm ? `${r.potm} POTM` : ''].filter(Boolean).join(' · ') || `${r.m} m`;

export default function Periods() {
  const { M } = useData();
  const [mode, setMode] = useState<'month' | 'year'>('month'), [scope, setScope] = useState<Scope>('T10');
  const periods = useMemo(() => {
    if (!M) return { months: [] as string[], years: [] as string[] };
    const ms = new Set<string>(), ys = new Set<string>();
    M.matches.forEach((m: any) => { if (!m.lite && m.date) { ms.add(m.date.slice(0, 7)); ys.add(m.date.slice(0, 4)); } });
    return { months: [...ms].sort().reverse(), years: [...ys].sort().reverse() };
  }, [M]);
  const [pm, setPm] = useState(''), [py, setPy] = useState('');
  const key = mode === 'month' ? (pm || periods.months[0] || '') : (py || periods.years[0] || '');
  const rows = useMemo(() => M && key ? collect(M, scope, d => d.startsWith(key)) : [], [M, scope, key]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {}; if (!M || !key) return c;
    M.matches.forEach((m: any) => { if (m.lite || !m.date?.startsWith(key)) return; const k = m._cat === 'Domestic' ? 'Domestic' : m.format; c[k] = (c[k] || 0) + 1; c.All = (c.All || 0) + 1; if (m._cat === 'International') c.Intl = (c.Intl || 0) + 1; });
    return c;
  }, [M, key]);
  // domestic team size: the usual players-per-side in this period's domestic matches (from the scorecards)
  const domSize = useMemo<[number, number]>(() => {
    const c: Record<number, number> = {}; if (!M || !key) return SIZE.Domestic;
    M.matches.forEach((m: any) => { if (m.lite || m._cat !== 'Domestic' || !m.date?.startsWith(key)) return; const n = Math.max(0, ...m.innings.map((i: any) => Math.max(i.batting.length, i.wkts + 1 > 11 ? 0 : i.wkts))); if (n >= 4 && n <= 11) c[n] = (c[n] || 0) + 1; });
    const best = Object.entries(c).sort((a, b) => b[1] - a[1] || +b[0] - +a[0])[0]; const n = best ? +best[0] : 6;
    return [n, subsFor(n)];
  }, [M, key]);
  const size = (s: Scope): [number, number] => s === 'Domestic' ? domSize : SIZE[s];
  // open a format that actually has matches in the chosen period
  useEffect(() => { if (key && !counts[scope]) { const f = SCOPES.find(([k]) => counts[k]); if (f) setScope(f[0]); } }, [key, counts]);
  // yearly: Player of the Tournament awards for tournaments that finished in that year (finished tournaments only)
  const pots = useMemo(() => {
    if (!M || mode !== 'year' || !key) return [];
    const by = new Map<any, { p: any; n: number; tours: string[] }>();
    M.tours.forEach((t: any) => {
      const ms = (t.matches || []).filter((m: any) => m.date); if (!ms.length) return;
      const last = ms.reduce((a: string, m: any) => m.date > a ? m.date : a, '');
      if (!last.startsWith(key)) return;
      const cat = t.category || ms[0]._cat;
      const fm: Record<string, number> = {}; ms.forEach((m: any) => { fm[m.format] = (fm[m.format] || 0) + 1; });
      const main = Object.entries(fm).sort((a, b) => b[1] - a[1])[0][0];
      if (!inScope(scope, cat, main)) return;
      let a: any = null; try { a = LCL.awards(M, t).list.find((x: any) => x.id === 'pot' && !/so far/i.test(x.name)); } catch { /* */ }
      if (!a?.p) return;
      const o = by.get(a.p) || { p: a.p, n: 0, tours: [] }; o.n++; o.tours.push(t.name); by.set(a.p, o);
    });
    return [...by.values()].sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name));
  }, [M, mode, key, scope]);
  if (!M) return <Loading />;
  const label = mode === 'month' ? (key ? `${MON[+key.slice(5, 7) - 1]} ${key.slice(0, 4)}` : '') : key;
  const pop = rows.slice().sort((a, b) => b.pts - a.pts || b.potm - a.potm)[0];
  const T = rows.length ? team(rows, size(scope)) : null;
  const word = mode === 'month' ? 'Month' : 'Year', sn = SCOPES.find(s => s[0] === scope)![1];
  return <div className="space-y-5">
    <PageHead eyebrow="Admins only" title={`${word}ly stats & awards`} sub="Leaderboards, Player of the Month/Year and Team of the Month/Year for each format and for domestic cricket, from uploaded scorecards." />
    <div className="flex flex-wrap items-center gap-2">
      <Seg label="Period" value={mode} onChange={v => setMode(v as any)} options={[['month', 'Monthly'], ['year', 'Yearly']]} />
      {mode === 'month' ? <select aria-label="Month" className="select" value={key} onChange={e => setPm(e.target.value)}>{periods.months.map(k => <option key={k} value={k}>{MON[+k.slice(5, 7) - 1]} {k.slice(0, 4)}</option>)}</select>
        : <select aria-label="Year" className="select" value={key} onChange={e => setPy(e.target.value)}>{periods.years.map(k => <option key={k}>{k}</option>)}</select>}
    </div>
    <div className="seg !flex overflow-x-auto no-scrollbar">{SCOPES.map(([k, l]) => <button key={k} aria-pressed={scope === k} className="!flex-1 shrink-0 whitespace-nowrap" onClick={() => setScope(k)}>{l}<small className="ml-1 opacity-60">{counts[k] || 0}</small></button>)}</div>
    {!rows.length ? <Empty title={`No ${sn} matches in ${label}`} icon="📅">Pick another {mode} or format — the small number on each tab is how many matches were played.</Empty> : <>
      {pop && <Section title={`${sn} Player of the ${word}`} eyebrow={label}>
        <Link to={`/players/${pop.p.slug}`} className="card relative flex items-center gap-4 overflow-hidden p-5 hover:border-gold/50">
          <div className="pointer-events-none absolute -right-3 -top-4 text-[110px] leading-none opacity-[.07]">🏆</div>
          <Avatar p={pop.p} size={86} className="ring-4 ring-gold/50" />
          <div className="min-w-0"><div className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-gold"><Crown size={14} /> Player of the {word}</div>
            <div className="font-disp text-[30px] font-extrabold uppercase leading-tight">{pop.p.name}</div>
            <div className="text-[13px] text-sub">{pop.m} matches · {pop.r} runs{pop.hs >= 0 ? ` (best ${pop.hs})` : ''} · {pop.w} wickets{pop.w ? ` (best ${pop.bb[0]}/${pop.bb[1]})` : ''}{pop.potm ? ` · ${pop.potm}× POTM` : ''}</div>
            <div className="mt-1 text-[12px] text-mute">{pop.pts} MVP points</div></div>
        </Link></Section>}
      {T && <Section title={`${sn} Team of the ${word}`} eyebrow={`Playing ${size(scope)[0] === 11 ? 'XI' : size(scope)[0] === 10 ? 'X' : size(scope)[0]} + ${size(scope)[1]} subs · ${label}`}>
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="card divide-y divide-line/60">{T.playing.map((r, i) => <Link key={r.p.key} to={`/players/${r.p.slug}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-card2">
            <span className="w-5 text-center text-[13px] font-bold text-mute">{i + 1}</span><Avatar p={r.p} size={38} />
            <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{r.p.name}{r === pop ? <span className="ml-1.5 rounded bg-gold px-1 text-[10px] text-[#14100a]">C</span> : null}</b><span className="text-[11.5px] text-mute">{roleOf(r)} · {r.m} m</span></span>
            <span className="shrink-0 text-right text-[12px] text-sub">{line(r)}<span className="block text-[11px] text-gold">{r.pts} pts</span></span></Link>)}</div>
          <div className="card self-start"><div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5 text-[12px] font-bold uppercase tracking-wider text-mute"><Users size={14} /> Subs</div>
            <div className="divide-y divide-line/60">{T.bench.map(r => <Link key={r.p.key} to={`/players/${r.p.slug}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-card2"><Avatar p={r.p} size={32} /><span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{r.p.name}</span><span className="text-[11.5px] text-sub">{line(r)}</span></Link>)}
              {!T.bench.length && <p className="p-4 text-[12.5px] text-mute">Not enough players this {mode}.</p>}</div></div>
        </div>
        <p className="text-[11.5px] text-mute">Chosen by MVP points in the {mode} (runs + fours + 2× sixes, 25 per wicket + dot balls, 10 per Player of the Match): the best batters and bowlers for balance, then the best all-round performers. C = Player of the {word}.</p>
      </Section>}
      <Section title="Leaderboards" eyebrow={`${sn} · ${label}`}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{BOARDS.map(([k, t, f]) => {
          const list = rows.filter(r => (r[k] as number) > 0).sort((a, b) => (b[k] as number) - (a[k] as number) || b.pts - a.pts).slice(0, 5);
          return <div key={k} className="card">
            <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5 text-[12.5px] font-bold uppercase tracking-wider text-gold"><Medal size={14} />{t}</div>
            {list.length ? <div className="divide-y divide-line/60">{list.map((r, i) => <Link key={r.p.key} to={`/players/${r.p.slug}`} className="flex items-center gap-2.5 px-4 py-2 hover:bg-card2">
              <span className="w-4 text-[12px] font-bold text-mute">{i + 1}</span><Avatar p={r.p} size={28} /><span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{r.p.name}</span><span className="shrink-0 text-[12px] text-sub">{f(r)}</span></Link>)}</div>
              : <p className="px-4 py-3 text-[12.5px] text-mute">None this {mode}.</p>}
          </div>; })}
          {mode === 'year' && <div className="card sm:col-span-2 xl:col-span-3">
            <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5 text-[12.5px] font-bold uppercase tracking-wider text-gold"><Crown size={14} />Most Player of the Tournament</div>
            {pots.length ? <div className="divide-y divide-line/60">{pots.slice(0, 8).map((o, i) => <Link key={o.p.key} to={`/players/${o.p.slug}`} className="flex items-center gap-2.5 px-4 py-2 hover:bg-card2">
              <span className="w-4 text-[12px] font-bold text-mute">{i + 1}</span><Avatar p={o.p} size={28} /><span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{o.p.name}</b><span className="block truncate text-[11.5px] text-mute">{o.tours.join(' · ')}</span></span><span className="shrink-0 text-[12px] text-sub">{o.n} × POT</span></Link>)}</div>
              : <p className="px-4 py-3 text-[12.5px] text-mute">No {sn} tournament finished in {key} with a Player of the Tournament.</p>}
          </div>}</div>
      </Section>
    </>}
  </div>;
}
