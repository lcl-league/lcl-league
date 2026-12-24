import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { LCL, useData, resultText } from '../lib/data';
import { dfmt, dday, tfmt } from '../lib/format';
import { useQuickResults } from '../lib/more';
import { latestTeamOfWeek } from '../lib/more3';
import { useMyPlayer } from './MyPlayer';
import { useAuth } from '../lib/auth';
import { useTr } from '../lib/lang';
import { useMatchDay } from '../pages/Today';
import { isOpen, seasonTotals, tcode } from '../lib/games';
import { Avatar, PlayerLink, Section, TeamBadge, More } from './ui';

// ---------- shortcuts: 8 big tiles + a scrolling row of everything else ----------
const TILES: [string, string, string][] = [['/today', '🏏', 'Match Day'], ['/play', '🎯', 'Predict'], ['/fantasy', '⭐', 'Fantasy'], ['/playoff-picks', '🏆', 'Playoff picks'],
  ['/rankings', '📈', 'Rankings'], ['/calendar', '📅', 'Calendar'], ['/season-guide', '📖', 'Season guide'], ['/quiz', '🧠', 'Quiz']];
const CHIPS: [string, string][] = [['/my-team', '🙋 My Team'], ['/finale', '🏟️ Road to the Final'], ['/fantasy?tab=gold', '🪙 Gold'], ['/spend', '🛍️ Gold shop'], ['/leagues', '👥 Mini-leagues'],
  ['/play?tab=board', '🏅 Leaderboard'], ['/top4', '4️⃣ Top 4 Pick'], ['/compare', '⚔️ Head to Head'], ['/milestone-watch', '🎯 Milestone watch'], ['/streaks', '🔥 Streaks'],
  ['/captains', '👑 Captains'], ['/trophy-cabinets', '🏆 Trophy cabinets'], ['/hall-of-fame', '🏛️ Hall of Fame'], ['/records', '📜 Records'], ['/umpires', '🧑‍⚖️ Umpire duties'],
  ['/awards', '🎖️ Awards race'], ['/auction-center', '🔨 Auction'], ['/rules', '📘 Rule Book'], ['/whats-new', '✨ What\'s new']];
export function Shortcuts({ pickClose }: { pickClose?: string | null }) {
  const t = useTr();
  return <div className="space-y-2">
    <div className="grid grid-cols-4 gap-2">{TILES.map(([to, i, l], k) => <Link key={to} to={to} className={`card relative flex flex-col items-center gap-0.5 py-2.5 text-center transition hover:border-gold/60 ${k === 0 ? 'border-gold/50 bg-gold/10' : ''}`}>
      <span className="text-[22px] leading-none">{i}</span><b className="text-[11.5px] leading-tight">{t(l)}</b>
      {to === '/playoff-picks' && pickClose && <span className="absolute -top-1.5 right-1 rounded-full bg-gold px-1.5 text-[9.5px] font-extrabold text-[#1a1203]">{pickClose}</span>}</Link>)}</div>
    <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 no-scrollbar sm:mx-0 sm:flex-wrap sm:px-0">{CHIPS.map(([to, l]) => <Link key={to} to={to} className="chip shrink-0 !h-8 !text-[12.5px] hover:border-gold/60">{l}</Link>)}</div>
  </div>;
}

// ---------- for you: the linked player's own corner ----------
function PlayerCorner({ tour, table }: { tour: any; table: any[] }) {
  const t = useTr();
  const { M, fixtures } = useData(); const { p } = useMyPlayer();
  const D = useMemo(() => {
    if (!M || !p) return null;
    const lastLcl = [...p.matches].reverse().find((x: any) => x.m._tour?.league === 'LCL' && x.team);
    const team = lastLcl?.team || null;
    const next = team ? fixtures.find((f: any) => f.status === 'upcoming' && (f.A === team || f.B === team)) : null;
    const pos = team ? table.findIndex((r: any) => r.t === team) : -1;
    const xs = tour ? p.matches.filter((x: any) => x.m._tour === tour && !x.m.lite) : [];
    const runs = xs.reduce((a: number, x: any) => a + x.bat.reduce((b: number, { e }: any) => b + (e.r || 0), 0), 0), wk = xs.reduce((a: number, x: any) => a + x.bowl.reduce((b: number, { e }: any) => b + (e.w || 0), 0), 0);
    const W = LCL.rankWeek(), rk = (k: 'bat' | 'bowl' | 'ar') => { const now = LCL.formRank(M, 'L:LCL', W.asOf)[k] as any[], was = LCL.formRank(M, 'L:LCL', W.prev)[k] as any[];
      const i = now.findIndex(r => r.p === p), j = was.findIndex(r => r.p === p); return i < 0 ? null : { rank: i + 1, d: j < 0 ? null : j - i }; };
    return { team, next, pos, n: xs.length, runs, wk, bat: rk('bat'), bowl: rk('bowl') };
  }, [M, p, fixtures, tour, table]);
  if (!p || !D) return null;
  const mv = (d: number | null) => d == null ? <span className="text-sky-400">new</span> : d > 0 ? <span className="text-pitch">▲{d}</span> : d < 0 ? <span className="text-red">▼{-d}</span> : <span className="text-mute">–</span>;
  return <Link to={`/players/${p.slug}`} className="block rounded-xl hover:bg-card2/40">
    <div className="flex items-center gap-3"><Avatar p={p} size={46} /><div className="min-w-0 flex-1"><div className="text-[10.5px] font-bold uppercase tracking-wider text-gold">{t('For you')}</div>
      <b className="block truncate text-[15px]">{p.name}{D.team ? <span className="font-normal text-mute"> · {D.team.code}{D.pos >= 0 ? ` (#${D.pos + 1} in the table)` : ''}</span> : null}</b></div><span className="text-gold">›</span></div>
    <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
      {[['Matches', String(D.n)], ['Runs', String(D.runs)], ['Wickets', String(D.wk)]].map(([l, v]) => <div key={l} className="rounded-lg bg-card2/60 py-1.5"><div className="score text-[20px] text-ink">{v}</div><div className="text-[10px] text-mute">{l} this season</div></div>)}
      <div className="rounded-lg bg-card2/60 py-1.5 text-[11.5px] leading-snug"><div>Bat {D.bat ? <b>#{D.bat.rank}</b> : '–'} {D.bat && mv(D.bat.d)}</div><div>Bowl {D.bowl ? <b>#{D.bowl.rank}</b> : '–'} {D.bowl && mv(D.bowl.d)}</div><div className="text-[10px] text-mute">LCL rank</div></div>
    </div>
    {D.next && <div className="mt-2 flex items-center gap-2 rounded-lg bg-gold/10 px-2.5 py-1.5 text-[12.5px]"><span>🗓️ Your next match:</span><b className="min-w-0 flex-1 truncate">v {(D.next.A === D.team ? D.next.B : D.next.A).name}</b><span className="shrink-0 text-mute">{dday(D.next.date)} {D.next.start ? tfmt(D.next.start) : ""}</span></div>}
    {D.next?.umpire && D.team && String(D.next.umpire).toUpperCase().includes(D.team.code) && <div className="mt-1 text-[11.5px] text-gold">Your team is on umpire duty for a match too — see Umpire duties.</div>}
  </Link>;
}

// ---------- this week: ranking #1s with moves + Team of the Week ----------
export function ThisWeek() {
  const { M } = useData();
  const D = useMemo(() => {
    if (!M) return null; const W = LCL.rankWeek();
    const one = (k: 'bat' | 'bowl' | 'ar') => { const now = LCL.formRank(M, 'L:LCL', W.asOf)[k] as any[], was = LCL.formRank(M, 'L:LCL', W.prev)[k] as any[]; const r = now[0]; if (!r) return null; const j = was.findIndex(x => x.p === r.p); return { r, d: j < 0 ? null : j }; };
    const climb = (() => { const now = LCL.formRank(M, 'L:LCL', W.asOf).bat as any[], was = LCL.formRank(M, 'L:LCL', W.prev).bat as any[]; const pm = new Map(was.map((x, i) => [x.p, i]));
      return now.map((x, i) => ({ x, i, d: pm.has(x.p) ? pm.get(x.p)! - i : null })).filter(o => o.d != null && o.d > 0).sort((a, b) => b.d! - a.d!)[0] || null; })();
    return { W, bat: one('bat'), bowl: one('bowl'), ar: one('ar'), climb, xi: latestTeamOfWeek(M, W) };
  }, [M]);
  if (!D) return null;
  const was = (d: number | null) => d == null ? 'new' : d === 0 ? 'stays #1' : `was #${d + 1}`;
  return <Section title="This week" eyebrow={`Rankings to ${dfmt(D.W.asOf)} · next update ${dfmt(D.W.next)}, 10 PM`} action={<More to="/rankings">Rankings</More>}>
    <div className="grid gap-3 md:grid-cols-2">
      <div className="card divide-y divide-line/60">{([['🏏 No. 1 batter', D.bat], ['🎯 No. 1 bowler', D.bowl], ['⚡ No. 1 all-rounder', D.ar]] as const).filter(([, o]) => o).map(([l, o]: any) => <Link key={l} to={`/players/${o.r.p.slug}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-card2">
        <Avatar p={o.r.p} size={36} /><span className="min-w-0 flex-1"><span className="block text-[11px] text-mute">{l}</span><b className="block truncate">{o.r.p.name}</b></span>
        <span className="text-right"><b className="score text-[20px] text-gold">{o.r.rating}</b><span className="block text-[10.5px] text-mute">{was(o.d)}</span></span></Link>)}
        {D.climb && <Link to={`/players/${D.climb.x.p.slug}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-card2"><Avatar p={D.climb.x.p} size={36} /><span className="min-w-0 flex-1"><span className="block text-[11px] text-mute">📈 Biggest climber (batting)</span><b className="block truncate">{D.climb.x.p.name}</b></span><span className="text-right"><b className="text-pitch">▲{D.climb.d}</b><span className="block text-[10.5px] text-mute">now #{D.climb.i + 1}</span></span></Link>}
      </div>
      {D.xi && <Link to="/rankings" className="card block p-3 hover:border-gold/50"><div className="flex items-center justify-between"><b className="text-[13px]">🧢 Team of the Week</b><span className="text-[11px] text-mute">{dfmt(D.xi.from)} – {dfmt(D.xi.to)}</span></div>
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">{D.xi.xi.map(o => <div key={o.p.key} className="flex min-w-0 items-center gap-1.5 text-[12.5px]"><Avatar p={o.p} size={22} /><span className="truncate">{o.p.name}{o.captain ? ' (c)' : ''}</span><span className="ml-auto shrink-0 text-[11px] text-mute">{o.r || o.b ? `${o.r}` : ''}{o.w || o.balls ? `${o.r || o.b ? ' · ' : ''}${o.w}w` : ''}</span></div>)}</div></Link>}
    </div>
  </Section>;
}

// ---------- compact match lists ----------
export function MiniFixtures({ list }: { list: any[] }) {
  const { Q } = useQuickResults();
  return <div className="card divide-y divide-line/60">{list.map((f: any) => { const q = f.status === 'awaiting' ? Q[f.id] : null; return <div key={f.id} className="flex items-center gap-2.5 px-3 py-2.5">
    <TeamBadge t={f.A} size={28} /><span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{f.A.code || f.A.name} v {f.B.code || f.B.name}</b>
      <span className="block truncate text-[11.5px] text-mute">{f.status === 'awaiting' ? (q ? `🏁 ${q.text}` : 'Played · scorecard coming') : `${dday(f.date)} ${dfmt(f.date, false)}${f.start ? " · " + tfmt(f.start) : ""}`}{f.umpire && f.status !== 'awaiting' ? ` · Umpire: ${f.umpire}` : ''}</span></span>
    <TeamBadge t={f.B} size={28} /></div>; })}</div>;
}
export function MiniResults({ list }: { list: any[] }) {
  return <div className="card divide-y divide-line/60">{list.map((m: any) => { const [a, b] = m._teams; const sc = (t: any) => m.innings.filter((i: any) => i._team === t).map((i: any) => `${i.total}/${i.wkts}`).join(' & ') || '–';
    return <Link key={m.id} to={`/matches/${encodeURIComponent(m.id)}`} className="block px-3 py-2.5 hover:bg-card2">
      <div className="flex items-center gap-2 text-[13px]"><TeamBadge t={a} size={22} /><span className={`min-w-0 flex-1 truncate ${m._winner === a ? 'font-bold' : 'text-sub'}`}>{a?.name}</span><span className={`score text-[16px] ${m._winner === a ? 'text-ink' : 'text-mute'}`}>{sc(a)}</span></div>
      <div className="mt-1 flex items-center gap-2 text-[13px]"><TeamBadge t={b} size={22} /><span className={`min-w-0 flex-1 truncate ${m._winner === b ? 'font-bold' : 'text-sub'}`}>{b?.name}</span><span className={`score text-[16px] ${m._winner === b ? 'text-ink' : 'text-mute'}`}>{sc(b)}</span></div>
      <div className="mt-1 flex items-center justify-between gap-2 text-[11.5px]"><span className="truncate font-semibold text-gold">{resultText(m)}</span><span className="shrink-0 text-mute">{dfmt(m.date)}{m.potm ? ` · ⭐ ${m.potm}` : ''}</span></div>
    </Link>; })}</div>;
}
export { PlayerLink };

// ---------- your games: picks for the next match day and leaderboard positions (every signed-in member) ----------
function GamesCorner() {
  const { G, day, status } = useMatchDay();
  const B = useMemo(() => {
    if (!G) return null;
    const { pred, fan } = seasonTotals(G.ix, G.gp, G.gf);
    const by = new Map<string, { me: boolean; pts: number }>();
    [pred, fan].forEach(L => L.forEach((r, i) => { const o = by.get(r.who) || { me: !!r.me, pts: 0 }; o.pts += Math.round(100 * (L.length - i) / L.length); by.set(r.who, o); }));
    const fos = [...by.values()].sort((a, b) => b.pts - a.pts);
    const at = (L: any[]) => { const i = L.findIndex(r => r.me); return i < 0 ? null : { r: i + 1, n: L.length }; };
    return { p: at(pred), f: at(fan), s: at(fos) };
  }, [G]);
  if (!G || !day) return null;
  const ms = day.ms.filter(isOpen);
  return <div className="space-y-2">
    {ms.length > 0 && <Link to="/today" className="block rounded-xl bg-card2/60 p-2.5 hover:bg-card2">
      <div className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-mute"><span>{day.today ? '🏏 Today\'s picks' : `🗓️ Next match day · ${dfmt(day.d, false)}`}</span><span className="text-gold">Open ›</span></div>
      {ms.map(m => { const st = status(m); return <div key={m.match_id} className="flex items-center gap-2 py-0.5 text-[12.5px]">
        <span className="min-w-0 flex-1 truncate font-semibold">{tcode(G.ix, m.team_a)} v {tcode(G.ix, m.team_b)}</span>
        <span className={st.pick ? 'text-pitch' : 'text-red'}>{st.pick ? '✅' : '❌'} Prediction</span>
        <span className={st.teams ? 'text-pitch' : 'text-red'}>{st.teams ? '✅' : '❌'} Fantasy</span></div>; })}
      {ms.some(m => !status(m).ready) && <div className="mt-1 text-[11.5px] font-semibold text-gold">Tap to finish before the lock (30 min before the start)</div>}
    </Link>}
    {B && (B.p || B.f || B.s) && <Link to="/play?tab=board" className="grid grid-cols-3 gap-1.5 text-center">
      {([['🎯 Predictions', B.p], ['⭐ Fantasy', B.f], ['🏅 Fan of Season', B.s]] as const).map(([l, x]) => <div key={l} className="rounded-xl bg-card2/60 py-1.5 hover:bg-card2"><div className="score text-[20px] text-gold">{x ? `#${x.r}` : '–'}</div><div className="text-[10px] leading-tight text-mute">{l}{x ? ` · of ${x.n}` : ''}</div></div>)}
    </Link>}
  </div>;
}
export function ForYou({ tour, table }: { tour: any; table: any[] }) {
  const { p } = useMyPlayer(); const { session } = useAuth();
  if (!session) return null;
  return <div className="card space-y-2.5 p-3.5">
    {p ? <PlayerCorner tour={tour} table={table} /> : <div className="text-[10.5px] font-bold uppercase tracking-wider text-gold">For you · your games</div>}
    <GamesCorner />
  </div>;
}
