import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Loader2, Share2, X } from 'lucide-react';
import { LCL, photoOf, useData, type Model } from '../lib/data';
import { toursByDate } from '../lib/hooks';
import { dfmt } from '../lib/format';
import { R } from '../lib/root';
import { posterBase, posterBlob, posterCenter, posterFit, posterImg, POSTER_W as W, sharePng } from '../lib/quizposter';
import { Avatar, Empty, Loading, PageHead, Section, TeamBadge } from './ui';

// ---------------- Hall of Fame ----------------
// Hall of Fame levels come from each player's all-time rating (impact, peak, awards, longevity) — 50+ matches needed.
const TIER_STYLE: Record<string, string> = { immortal: 'from-[#f5d77a] to-[#b98a1e] text-[#1a1200]', superlegend: 'from-[#e9e2ff] to-[#9a8cd6] text-[#140f2b]', legend: 'from-[#c9e7ff] to-[#6aa6d8] text-[#06172a]', hof: 'from-[#f1e2c8] to-[#b8925c] text-[#221405]' };
export function useHof() {
  const { M } = useData();
  return useMemo(() => {
    if (!M) return null;
    const rows = LCL.goat(M).map((r: any) => ({ ...r, tier: LCL.hofTier(r.score, r.n) }));
    return { rows, by: new Map<any, any>(rows.map((r: any) => [r.p, r])) };
  }, [M]);
}
export function HofBadge({ p }: { p: any }) {
  const H = useHof(); const r = H?.by.get(p); if (!r?.tier) return null;
  return <Link to="/hall-of-fame" className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${TIER_STYLE[r.tier.k]}`}>🏛️ {r.tier.t}</Link>;
}

export default function HallOfFame() {
  const { M } = useData(); const H = useHof();
  const L = useMemo(() => M ? LCL.legacy(M) : null, [M]);
  if (!M || !H || !L) return <Loading />;
  const tiers = LCL.HOF_TIERS as { k: string; t: string; min: number }[];
  const inducted = H.rows.filter((r: any) => r.tier);
  const ms = (x: any) => <Link to={`/matches/${encodeURIComponent(x.m.id)}`} className="text-[11.5px] text-mute hover:text-gold">{x.m._teams.map((t: any) => t.code).join(' v ')} · {dfmt(x.m.date)}</Link>;
  return <div className="space-y-6">
    <PageHead eyebrow="LCL history" title="Hall of Fame" sub={`The greatest players, captains, rivalries and moments in LCL history. A player enters the Hall of Fame after ${LCL.HOF_MIN_MATCHES} matches with an all-time rating of ${tiers[tiers.length - 1].min} or more.`} />
    {!inducted.length ? <Empty title="No Hall of Famers yet" icon="🏛️" /> : tiers.map(t => { const L2 = inducted.filter((r: any) => r.tier.k === t.k); if (!L2.length) return null;
      return <Section key={t.k} title={`${t.t}${L2.length > 1 ? 's' : ''}`} eyebrow={`Rating ${t.min}+ · ${L2.length} player${L2.length === 1 ? '' : 's'}`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{L2.map((r: any) => <Link key={r.p.key} to={`/players/${r.p.slug}`} className="card flex flex-col items-center p-3 text-center hover:border-gold/50">
          <Avatar p={r.p} size={72} className="ring-2 ring-gold/50" />
          <b className="mt-2 line-clamp-1 text-[14px]">{r.p.name}</b>
          <span className={`mt-1 rounded-full bg-gradient-to-r px-2 py-0.5 text-[10px] font-extrabold uppercase ${TIER_STYLE[t.k]}`}>{t.t}</span>
          <span className="mt-1 text-[11.5px] text-mute">All-time #{r.rank} · rating {Math.round(r.score)} · {r.n} matches</span>
        </Link>)}</div>
      </Section>; })}
    <Section title="Next in line" eyebrow="Highest-rated players not in yet">
      <div className="card divide-y divide-line/70">{H.rows.filter((r: any) => !r.tier).slice(0, 8).map((r: any) => <Link key={r.p.key} to={`/players/${r.p.slug}`} className="flex items-center gap-3 px-3 py-2 hover:bg-card2"><Avatar p={r.p} size={34} /><span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{r.p.name}</b><span className="text-[11.5px] text-mute">{r.n < LCL.HOF_MIN_MATCHES ? `${LCL.HOF_MIN_MATCHES - r.n} more matches needed` : `Rating ${Math.round(r.score)} · needs ${tiers[tiers.length - 1].min}`}</span></span><span className="text-[12px] text-sub">#{r.rank}</span></Link>)}</div>
    </Section>
    {L.captains.length > 0 && <Section title="Greatest captains" eyebrow="Wins, titles and finals as captain">
      <div className="card divide-y divide-line/70">{L.captains.slice(0, 8).map((c: any, i: number) => <Link key={c.p.key} to={`/players/${c.p.slug}`} className="flex items-center gap-3 px-3 py-2 hover:bg-card2"><span className="w-5 text-center text-[13px] font-bold text-mute">{i + 1}</span><Avatar p={c.p} size={34} /><span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{c.p.name}</b><span className="text-[11.5px] text-mute">{c.n} matches · {c.w} won · {c.l} lost{c.titles.length ? ` · ${c.titles.length} title${c.titles.length > 1 ? 's' : ''}` : ''}</span></span><span className="score text-[18px] text-gold">{c.pct != null ? Math.round(c.pct * 100) + '%' : '–'}</span></Link>)}</div>
    </Section>}
    {L.dynasties.length > 0 && <Section title="Dynasties" eyebrow="Best three-season runs">
      <div className="grid gap-2 sm:grid-cols-2">{L.dynasties.slice(0, 6).map((d: any, i: number) => <div key={i} className="card flex items-center gap-3 p-3"><TeamBadge t={d.t} size={40} /><span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{d.t.name}</b><span className="text-[11.5px] text-mute">{d.from.t.name}{d.to !== d.from ? ` – ${d.to.t.name}` : ''} · {d.titles} title{d.titles > 1 ? 's' : ''} · {d.finals} final{d.finals === 1 ? '' : 's'} · {Math.round(d.pct * 100)}% wins</span></span></div>)}</div>
    </Section>}
    {L.rivalries.length > 0 && <Section title="Greatest rivalries" eyebrow="Most meetings, finals and close games">
      <div className="grid gap-2 sm:grid-cols-2">{L.rivalries.slice(0, 6).map((r: any, i: number) => <div key={i} className="card flex items-center gap-2 p-3"><TeamBadge t={r.a} size={34} /><span className="score w-8 text-center text-[18px]">{r.aw}</span><span className="min-w-0 flex-1 text-center text-[11.5px] text-mute">{r.n} meetings{r.finals ? ` · ${r.finals} final${r.finals > 1 ? 's' : ''}` : ''}{r.close ? ` · ${r.close} close` : ''}</span><span className="score w-8 text-center text-[18px]">{r.bw}</span><TeamBadge t={r.b} size={34} /></div>)}</div>
    </Section>}
    <Section title="Iconic moments">
      <div className="grid gap-3 md:grid-cols-2">
        {L.moments.chases.length > 0 && <div className="card p-3"><b className="text-[13px] uppercase tracking-wider text-gold">Biggest chases</b>{L.moments.chases.slice(0, 5).map((x: any, i: number) => <div key={i} className="mt-1.5 flex items-center justify-between gap-2"><span className="truncate text-[13.5px]">{x.inn._team.name} chased <b>{x.total}</b></span>{ms(x)}</div>)}</div>}
        {L.moments.defences.length > 0 && <div className="card p-3"><b className="text-[13px] uppercase tracking-wider text-gold">Lowest totals defended</b>{L.moments.defences.slice(0, 5).map((x: any, i: number) => <div key={i} className="mt-1.5 flex items-center justify-between gap-2"><span className="truncate text-[13.5px]">{x.inn._team.name} defended <b>{x.total}</b></span>{ms(x)}</div>)}</div>}
        {L.moments.tons.length > 0 && <div className="card p-3"><b className="text-[13px] uppercase tracking-wider text-gold">Highest hundreds</b>{L.moments.tons.slice(0, 5).map((x: any, i: number) => <div key={i} className="mt-1.5 flex items-center justify-between gap-2"><span className="truncate text-[13.5px]">{x.b.name} <b>{x.b.r}{x.b.out ? '' : '*'}</b></span>{ms(x)}</div>)}</div>}
        {L.moments.fivers.length > 0 && <div className="card p-3"><b className="text-[13px] uppercase tracking-wider text-gold">Best five-wicket hauls</b>{L.moments.fivers.slice(0, 5).map((x: any, i: number) => <div key={i} className="mt-1.5 flex items-center justify-between gap-2"><span className="truncate text-[13.5px]">{x.w.name} <b>{x.w.w}/{x.w.r}</b></span>{ms(x)}</div>)}</div>}
        {L.moments.lastOver.length > 0 && <div className="card p-3"><b className="text-[13px] uppercase tracking-wider text-gold">Last-over finishes</b>{L.moments.lastOver.slice(0, 5).map((x: any, i: number) => <div key={i} className="mt-1.5 flex items-center justify-between gap-2"><span className="truncate text-[13.5px]">{x.inn._team.name} won in the last over</span>{ms(x)}</div>)}</div>}
        {L.moments.superOver.length > 0 && <div className="card p-3"><b className="text-[13px] uppercase tracking-wider text-gold">Super Overs</b>{L.moments.superOver.slice(0, 5).map((x: any, i: number) => <div key={i} className="mt-1.5 flex items-center justify-between gap-2"><span className="truncate text-[13.5px]">{x.m._winner.name} won</span>{ms(x)}</div>)}</div>}
      </div>
    </Section>
  </div>;
}

// ---------------- career story (profile tab) ----------------
const ICON: Record<string, string> = { debut: '🌱', win: '✅', f50: '5️⃣', f100: '💯', mr: '🏏', w1: '🎯', w5: '🖐️', mw: '🎳', mm: '📅', potm: '⭐', capt: '©️', final: '🏟️', title: '🏆', last: '👋' };
export function CareerStory({ p }: { p: any }) {
  const { M } = useData();
  const ev = useMemo(() => M ? LCL.timeline(M, p) : [], [M, p]);
  if (!ev.length) return <Empty title="No scorecards for this player yet" icon="📖" />;
  return <ol className="relative ml-3 space-y-3 border-l-2 border-gold/30 pl-5">{ev.map((e: any, i: number) => <li key={i} className="relative">
    <span className="absolute -left-[33px] grid h-7 w-7 place-items-center rounded-full border-2 border-gold/40 bg-card text-[14px]">{ICON[e.k] || '•'}</span>
    <div className="text-[11px] font-semibold uppercase tracking-wider text-mute">{dfmt(e.d)}</div>
    <div className="text-[14.5px] font-semibold">{e.t}</div>
    <Link to={`/matches/${encodeURIComponent(e.m.id)}`} className="text-[12px] text-sub hover:text-gold">{e.m._teams.map((t: any) => t.name).join(' v ')} · {e.m._tour?.name}</Link>
  </li>)}</ol>;
}

// ---------------- data check (admins) ----------------
export function DataChecks() {
  const { M } = useData(); const [open, setOpen] = useState(false);
  const D = useMemo(() => open && M ? LCL.dataChecks(M) : null, [M, open]);
  const blocks: [string, any[], (x: any) => any][] = D ? [
    ['Possible duplicate scorecards (same teams and scores within 5 days)', D.dups, (x: any) => <>{x.a.id} and {x.b.id} · {dfmt(x.a.date)}</>],
    ['Innings totals that don’t add up', D.sums, (x: any) => <><Link className="text-gold" to={`/matches/${encodeURIComponent(x.m.id)}`}>{x.m.id}</Link> · {x.t}</>],
    ['Results that could not be read', D.noResult, (x: any) => <><Link className="text-gold" to={`/matches/${encodeURIComponent(x.m.id)}`}>{x.m.id}</Link> · {x.t}</>],
    ['Players who may be the same person', (D.pdfOnly || []).filter((x: any) => x.guess), (x: any) => <>{x.p.name} ({x.n} matches) — maybe {x.guess.name}</>],
    ['Past fixtures with no scorecard', D.stale || [], (x: any) => <>{x.t || `${x.f?.a} v ${x.f?.b} · ${x.f?.date}`}</>],
    ['Tournaments with result-only matches', D.missing, (x: any) => <>{x.t.name}: {x.lite} of {x.total} matches have only a result</>],
  ] : [];
  return <Section title="🧹 Data check" eyebrow="Admins · finds problems in the records" action={<button className="btn-ghost btn-sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Run check'}</button>}>
    {!open ? <div className="card card-pad text-[13px] text-mute">Looks for duplicate scorecards, totals that don’t add up, unread results and players who may be listed twice. Nothing is changed.</div>
      : !D ? <div className="card card-pad"><Loader2 className="animate-spin" /></div>
      : <div className="card divide-y divide-line/70">{blocks.map(([t, L, f]) => <details key={t} className="p-3"><summary className="flex cursor-pointer items-center justify-between gap-2 text-[13.5px] font-semibold"><span>{t}</span><span className={`rounded-full px-2 text-[12px] ${L.length ? 'bg-gold/15 text-gold' : 'bg-pitch/15 text-pitch'}`}>{L.length || '✓'}</span></summary>
          {L.length > 0 && <ul className="mt-2 space-y-1 text-[12.5px] text-sub">{L.slice(0, 40).map((x: any, i: number) => <li key={i}>{f(x)}</li>)}{L.length > 40 && <li className="text-mute">…and {L.length - 40} more</li>}</ul>}</details>)}</div>}
  </Section>;
}

// ---------------- Season Wrapped ----------------
export function seasonOf(M: Model, p: any) {
  const t = toursByDate(M).find((x: any) => /lcl|legendary/i.test(x.name) && x.tier === 1 && x.category === 'Domestic' && p.matches.some((y: any) => y.m._tour === x)); if (!t) return null;
  const xs = p.matches.filter((y: any) => y.m._tour === t && !y.m.lite); if (!xs.length) return null;
  const agg = LCL.aggregate(M, { tour: t.key }), me = agg.find((r: any) => r.p === p); if (!me) return null;
  const mvp = (r: any) => r.bat.r + 20 * r.bowl.w + 15 * r.potm; const rank = agg.slice().sort((a: any, b: any) => mvp(b) - mvp(a)).findIndex((r: any) => r.p === p) + 1;
  const runRank = me.bat.r > 0 ? agg.filter((r: any) => r.bat.r > me.bat.r).length + 1 : null, wkRank = me.bowl.w > 0 ? agg.filter((r: any) => r.bowl.w > me.bowl.w).length + 1 : null;
  const best = xs.map((x: any) => ({ x, v: x.bat.reduce((a: number, { e }: any) => a + (e.r || 0), 0) + 20 * x.bowl.reduce((a: number, { e }: any) => a + (e.w || 0), 0) + (x.potm ? 15 : 0) })).sort((a: any, b: any) => b.v - a.v)[0]?.x;
  const team = xs[xs.length - 1].team, wins = xs.filter((x: any) => x.m._winner && x.m._winner === x.team).length;
  return { t, me, rank, of: agg.length, runRank, wkRank, best, team, wins, n: xs.length, champ: t._champ && t._champ === team };
}
async function wrappedPng(M: Model, p: any, s: any) {
  const [c, x] = await posterBase();
  x.fillStyle = '#f5b942'; x.font = '700 38px Inter, sans-serif'; posterCenter(x, `${s.t.name.toUpperCase()} · WRAPPED`, 300);
  const ph = photoOf(M, p); const im = ph ? await posterImg(ph.startsWith('http') || ph.startsWith('data:') ? ph : R + ph) : null;
  if (im) { x.save(); x.beginPath(); x.arc(W / 2, 450, 120, 0, Math.PI * 2); x.clip(); x.drawImage(im, W / 2 - 120, 330, 240, 240); x.restore(); x.strokeStyle = '#f5b942'; x.lineWidth = 8; x.beginPath(); x.arc(W / 2, 450, 124, 0, Math.PI * 2); x.stroke(); }
  x.fillStyle = '#fff'; posterFit(x, p.name.toUpperCase(), W - 160, 104); posterCenter(x, p.name.toUpperCase(), 680);
  x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '600 34px Inter, sans-serif'; posterCenter(x, `${s.team ? s.team.name : ''} · ${s.n} matches · ${s.wins} won${s.champ ? ' · 🏆 CHAMPIONS' : ''}`, 740);
  const box = (bx: number, by: number, big: string, small: string) => { x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect?.(bx, by, 290, 170, 28); x.fill(); x.fillStyle = '#f5b942'; x.font = '800 78px "Barlow Condensed", Inter, sans-serif'; x.textAlign = 'center'; x.fillText(big, bx + 145, by + 92); x.fillStyle = 'rgba(255,255,255,.75)'; x.font = '600 26px Inter, sans-serif'; x.fillText(small, bx + 145, by + 140); x.textAlign = 'left'; };
  const m = s.me;
  box(90, 800, String(m.bat.r), `RUNS${s.runRank ? ` · #${s.runRank}` : ''}`); box(395, 800, String(m.bowl.w), `WICKETS${s.wkRank ? ` · #${s.wkRank}` : ''}`); box(700, 800, String(m.potm), 'PLAYER OF THE MATCH');
  box(90, 1000, m.bat.hs >= 0 ? `${m.bat.hs}${m.bat.hsNo ? '*' : ''}` : '–', 'HIGHEST SCORE'); box(395, 1000, m.bowl.bw > 0 ? `${m.bowl.bw}/${m.bowl.br}` : '–', 'BEST BOWLING'); box(700, 1000, m.bat.s6 ? String(m.bat.s6) : '0', 'SIXES');
  x.fillStyle = '#fff'; x.font = '700 40px Inter, sans-serif'; posterCenter(x, `Season MVP rank #${s.rank} of ${s.of}`, 1240);
  return posterBlob(c);
}
export function SeasonWrapped({ p }: { p: any }) {
  const { M } = useData(); const [open, setOpen] = useState(false), [url, setUrl] = useState(''), [busy, setBusy] = useState(false);
  const s = useMemo(() => M ? seasonOf(M, p) : null, [M, p]);
  if (!M || !s) return null;
  const show = async () => { setOpen(true); if (url) return; setBusy(true); try { const b = await wrappedPng(M, p, s); setUrl(URL.createObjectURL(b)); } catch { /* */ } setBusy(false); };
  return <>
    <button className="btn-gold btn-sm" onClick={show}>🎁 {s.t.name.replace(/legendary cricket league/i, 'LCL')} Wrapped</button>
    {open && createPortal(<div className="fixed inset-0 z-[95] grid place-items-center bg-black/80 p-4" onClick={() => setOpen(false)}>
      <div className="w-full max-w-sm" onClick={e => e.stopPropagation()}>
        <div className="mb-2 flex justify-end"><button className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white" aria-label="Close" onClick={() => setOpen(false)}><X size={20} /></button></div>
        {busy || !url ? <div className="grid aspect-[4/5] place-items-center rounded-2xl bg-card"><Loader2 className="animate-spin" /></div> : <img src={url} alt={`${p.name} season wrapped`} className="w-full rounded-2xl shadow-glass" />}
        <button className="btn-gold mt-3 w-full" disabled={!url} onClick={async () => { const b = await (await fetch(url)).blob(); sharePng(b, `${p.name} ${s.t.name} Wrapped.png`, `🏏 My ${s.t.name} in numbers`); }}><Share2 size={16} />Share</button>
      </div>
    </div>, document.body)}
  </>;
}
