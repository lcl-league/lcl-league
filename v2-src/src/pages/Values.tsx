import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Info, Minus } from 'lucide-react';
import { LCL, useData, type Model } from '../lib/data';
import { currentTour } from '../lib/hooks';
import { Avatar, Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';

// Season 10 player values: a suggested auction category and price for every player, from Season 9 output, career rating,
// form, awards and availability — priced against what Season 9's auction actually paid. Suggestions only.
const CATS = ['Marque', 'Diamond', 'Gold', 'Silver'] as const;
type Cat = typeof CATS[number];
const CAT_COL: Record<Cat, string> = { Marque: 'bg-gold text-[#14100a]', Diamond: 'bg-blue text-white', Gold: 'bg-gold/25 text-gold', Silver: 'bg-card2 text-sub' };
const q = (a: number[], f: number) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * f, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
const r50 = (n: number) => Math.max(25, Math.round(n / 50) * 50);

export function useValues(M: Model | null, s09: any, tour: any) {
  return useMemo(() => {
    if (!M || !s09 || !tour) return null;
    const cards = LCL.playerCards(M), card = new Map(cards.rows.map((r: any) => [r.p, r]));
    // Season 9 squads with auction category and price
    const sq = new Map<any, { cat: Cat | null; price: number; team: any }>();
    s09.teams.forEach((t: any) => { const T = [...M.teams.values()].find((x: any) => x.code === t.code || x.name.toUpperCase().replace(/GAINTS/, 'GIANTS') === t.name.toUpperCase().replace(/GAINTS/, 'GIANTS'));
      t.players.forEach((pl: any) => { const p = M.players.get(M.canonKey((pl.keys || [pl.name])[0])); if (p) sq.set(p, { cat: pl.cat || null, price: +pl.price || 0, team: T }); }); });
    // Season 9 output
    const s9 = new Map<any, { m: number; mvp: number; potm: number }>();
    M.players.forEach((p: any) => p.matches.forEach((x: any) => { if (x.m._tour !== tour) return; const o = s9.get(p) || { m: 0, mvp: 0, potm: 0 }; o.m++; o.mvp += LCL.mvpPoints(x); if (x.potm) o.potm++; s9.set(p, o); }));
    const teamGames = Math.max(1, ...[...M.teams.values()].map((t: any) => t.matches.filter((m: any) => m._tour === tour).length));
    const pool = [...new Set([...sq.keys(), ...s9.keys()])];
    const perM = pool.map(p => { const o = s9.get(p); return o && o.m ? o.mvp / o.m : 0; }), pct = (arr: number[], v: number) => arr.filter(x => x < v).length / Math.max(1, arr.length - 1);
    const rows = pool.map(p => {
      const c: any = card.get(p), o = s9.get(p) || { m: 0, mvp: 0, potm: 0 }, mm = o.m ? o.mvp / o.m : 0;
      const sPerf = pct(perM, mm), sOvr = (c?.ovr || 40) / 100, sForm = c?.form?.ratio != null ? Math.max(0, Math.min(1, (c.form.ratio - 0.6) / 0.8)) : 0.4, sAvail = Math.min(1, o.m / teamGames), sPotm = Math.min(1, o.potm / 3);
      const value = Math.round((0.40 * sPerf + 0.30 * sOvr + 0.10 * sForm + 0.10 * sAvail + 0.10 * sPotm) * 100);
      return { p, c, o, mm, value, s9: sq.get(p) || null, role: c?.role || '—' };
    }).filter(r => r.o.m > 0 || r.c).sort((a, b) => b.value - a.value);
    // categories in the same sizes as Season 9's auction
    const sizes: Record<Cat, number> = { Marque: 0, Diamond: 0, Gold: 0, Silver: 0 }; [...sq.values()].forEach(v => { if (v.cat && v.cat in sizes) sizes[v.cat as Cat]++; });
    let k = 0; const cutoff = CATS.map(c => (k += sizes[c] || 0));
    const paid: Record<Cat, number[]> = { Marque: [], Diamond: [], Gold: [], Silver: [] }; [...sq.values()].forEach(v => { if (v.cat && v.price && v.cat in paid) paid[v.cat as Cat].push(v.price); });
    const out = rows.map((r, i) => { const ci = cutoff.findIndex(c => i < c), cat: Cat = CATS[ci < 0 ? 3 : ci]; const start = ci <= 0 ? 0 : cutoff[ci - 1], end = ci < 0 ? rows.length : cutoff[ci], pos = 1 - (i - start) / Math.max(1, end - start - 1);
      const lo = q(paid[cat], 0.25), hi = q(paid[cat], 0.75), est = r50(lo + (hi - lo) * pos);
      return { ...r, rank: i + 1, cat, est, range: [r50(est * 0.8), r50(est * 1.2)] as [number, number] }; });
    // Season 9 best buys: most MVP points per 100 spent (8+ matches)
    const buys = out.filter(r => r.s9?.price && r.o.m >= 5).map(r => ({ ...r, perCost: r.o.mvp / (r.s9!.price / 100) })).sort((a, b) => b.perCost - a.perCost).slice(0, 5);
    return { rows: out, buys, sizes, paid };
  }, [M, s09, tour]);
}

export default function Values() {
  const { M, s09, fixtures } = useData();
  const tour = useMemo(() => M ? currentTour(M, fixtures) : null, [M, fixtures]);
  const V = useValues(M, s09, tour);
  const [cat, setCat] = useState<'all' | Cat>('all'), [qq, setQ] = useState(''), [n, setN] = useState(40);
  if (!M || !s09) return <Loading />;
  if (!V) return <Empty title="Values appear once the season has scorecards" />;
  const s = qq.trim().toLowerCase(), list = V.rows.filter(r => (cat === 'all' || r.cat === cat) && (!s || r.p.name.toLowerCase().includes(s)));
  const money = (v: number) => `${(v / 100).toFixed(v % 100 ? 1 : 0)} Cr`;
  return <div className="space-y-5">
    <PageHead eyebrow="Season 10 · auction guide" title="Player Values" sub="A suggested auction category and price for every player, worked out from Season 9 performance, career rating, form, awards and matches played — priced against what Season 9’s auction actually paid." />
    <div className="card flex gap-2.5 p-3 text-[12px] text-sub"><Info size={16} className="mt-0.5 shrink-0 text-gold" /><span>Value score (0–100) = Season 9 MVP points per match 40% · career rating 30% · current form 10% · matches played 10% · Player of the Match awards 10%. Categories keep Season 9’s sizes (Marque {V.sizes.Marque}, Diamond {V.sizes.Diamond}, Gold {V.sizes.Gold}, Silver {V.sizes.Silver}). These are suggestions to start the auction conversation, not fixed prices.</span></div>
    {V.buys.length > 0 && <Section title="Season 9 best buys" eyebrow="Most MVP points for the money"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{V.buys.map(r => <Link key={r.p.key} to={`/players/${r.p.slug}`} className="card flex flex-col items-center p-3 text-center hover:border-gold/50"><Avatar p={r.p} size={52} /><b className="mt-1.5 w-full truncate text-[13.5px]">{r.p.name}</b><span className="text-[11px] text-mute">bought for {money(r.s9!.price)}</span><span className="score mt-1 text-[20px] text-gold">{Math.round(r.perCost)}</span><span className="text-[10px] uppercase text-mute">MVP pts per 1 Cr</span></Link>)}</div></Section>}
    <div className="flex flex-wrap gap-2"><div className="flex gap-1.5 overflow-x-auto no-scrollbar">{(['all', ...CATS] as const).map(c => <button key={c} onClick={() => { setCat(c); setN(40); }} className={`shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${cat === c ? 'border-gold bg-gold text-[#14100a]' : 'border-line bg-card2 text-sub'}`}>{c === 'all' ? 'All players' : c}</button>)}</div>
      <input className="input h-10 min-w-0 flex-1" placeholder="Search a player" value={qq} onChange={e => setQ(e.target.value)} /></div>
    <div className="card divide-y divide-line/60">{list.slice(0, n).map(r => { const was = r.s9?.cat as Cat | null, up = was ? CATS.indexOf(r.cat) < CATS.indexOf(was) : false, down = was ? CATS.indexOf(r.cat) > CATS.indexOf(was) : false;
      return <Link key={r.p.key} to={`/players/${r.p.slug}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-card2">
        <span className="w-7 text-center text-[13px] font-bold text-mute">{r.rank}</span><Avatar p={r.p} size={40} />
        <span className="min-w-0 flex-1"><b className="flex items-center gap-1.5 truncate text-[14px]">{r.p.name}{r.s9?.team && <TeamBadge t={r.s9.team} size={18} />}</b>
          <span className="block truncate text-[11.5px] text-mute">{r.role} · S9: {r.o.m} m, {Math.round(r.mm)} MVP/m{r.o.potm ? `, ${r.o.potm} POTM` : ''}{r.s9?.price ? ` · paid ${money(r.s9.price)}` : ''}</span></span>
        <span className="flex shrink-0 flex-col items-end gap-1"><span className={`rounded px-1.5 text-[10.5px] font-bold ${CAT_COL[r.cat]}`}>{up ? <ArrowUp size={10} className="inline" /> : down ? <ArrowDown size={10} className="inline" /> : was ? <Minus size={10} className="inline opacity-50" /> : null} {r.cat}</span>
          <span className="text-[12px] font-semibold text-gold">{money(r.range[0])}–{money(r.range[1])}</span></span>
        <span className="score w-10 text-right text-[22px] text-gold">{r.value}</span>
      </Link>; })}{!list.length && <p className="p-3 text-[13px] text-mute">No players match.</p>}</div>
    {list.length > n && <button className="btn-ghost w-full" onClick={() => setN(n + 60)}>Show more ({list.length - n})</button>}
    <p className="text-center text-[11px] text-mute">↑ / ↓ = moved up or down a category from Season 9. Price ranges use the middle half of what Season 9 paid in each category.</p>
  </div>;
}
