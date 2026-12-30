import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LCL, useData, type Model } from '../lib/data';
import { dfmt } from '../lib/format';
import { useMilestones } from './Week';
import { ideasFor, useArenaCan } from '../lib/arena';
import { Avatar, Empty, Loading, PageHead, PlayerLink, Section, Seg, TeamBadge } from './ui';

// Features computed by the stats engine: match preview, record watch, streaks, ducks, series trophies,
// the top-4 race, profile badges, rank history and the "how rankings work" page.

const plink = (p: any, name?: string) => p ? <PlayerLink p={p} /> : <span>{name}</span>;

// ---------------- 1. match preview ----------------
export function MatchPreview({ a, b, compact = false }: { a: string; b: string; compact?: boolean }) {
  const { M, s09 } = useData(); const [open, setOpen] = useState(!compact);
  const SQ = useSquads(a, b);
  const P = useMemo(() => M && open ? LCL.matchPreview(M, a, b, undefined, SQ || undefined) : null, [M, a, b, open, SQ]);
  if (!M) return null;
  if (!open) return <button className="btn-ghost btn-sm w-full" onClick={() => setOpen(true)}>📋 Match preview</button>;
  if (!P) return null;
  if (!P.played) return <div className="rounded-xl bg-card2 p-3 text-[12.5px] text-mute">First meeting between these teams in LCL scorecards.</div>;
  const [A, B] = [P.A, P.B];
  const side = (n: string) => <div className="min-w-0 flex-1">
    <div className="text-[10.5px] font-bold uppercase tracking-wider text-mute">Top batters v them</div>
    {(P.bat[n] || []).slice(0, 3).map((x: any, i: number) => <div key={i} className="flex justify-between gap-2 text-[12.5px]"><span className="truncate">{plink(x.p, x.name)}</span><span className="shrink-0 text-sub">{x.r}</span></div>)}
    <div className="mt-1.5 text-[10.5px] font-bold uppercase tracking-wider text-mute">Top bowlers v them</div>
    {(P.bowl[n] || []).slice(0, 3).map((x: any, i: number) => <div key={i} className="flex justify-between gap-2 text-[12.5px]"><span className="truncate">{plink(x.p, x.name)}</span><span className="shrink-0 text-sub">{x.w} wkts</span></div>)}
  </div>;
  return <div className="space-y-2 rounded-xl bg-card2 p-3">
    <div className="flex items-center justify-between text-[12.5px]"><b>Head to head</b><span className="text-sub">{A} <b className="text-ink">{P.winsA}</b> – <b className="text-ink">{P.winsB}</b> {B}{P.other ? ` · ${P.other} other` : ''}</span></div>
    {P.streak && P.streak.n >= 2 && <div className="text-[12px] text-gold">🔥 {P.streak.team} have won the last {P.streak.n} meetings</div>}
    {P.full > 0 && <div className="flex gap-3">{side(A)}{side(B)}</div>}
    {P.duels.length > 0 && <div><div className="text-[10.5px] font-bold uppercase tracking-wider text-mute">Key battles</div>{P.duels.slice(0, 3).map((d: any, i: number) => <div key={i} className="text-[12.5px]">{plink(d.bp, d.bowler)} has dismissed {plink(d.p, d.batter)} <b>{d.n}×</b></div>)}</div>}
    <PreviewMilestones a={a} b={b} />
    <ArenaIdeas a={a} b={b} />
    {(P as any).squads && <div className="text-[11px] text-mute">Players: this season's squads only — each one's record against the other team in any match, whichever team he played for then.</div>}
    {P.last.length > 0 && <div className="text-[11.5px] text-mute">Last meeting: {P.last[0].text} ({dfmt(P.last[0].date)})</div>}
  </div>;
}

// the two teams' current squads (from the season file) as sets of player keys, keyed by the engine's team names
export function useSquads(a: string, b: string) {
  const { M, s09 } = useData();
  return useMemo(() => {
    if (!M || !s09?.teams) return null;
    const up = (s: any) => String(s || '').toUpperCase().replace(/GAINTS/g, 'GIANTS').trim();
    const out: Record<string, Set<string>> = {};
    for (const raw of [a, b]) {
      const ft = s09.teams.find((t: any) => up(t.name) === up(raw) || up(t.code) === up(raw)); if (!ft) return null;
      const name = LCL.teamInfo(raw, M.cfg).name, set = new Set<string>();
      (ft.players || []).forEach((sp: any) => (sp.keys || [sp.id]).forEach((k: string) => { const p = M.players.get(M.canonKey(k)); if (p) set.add(p.key); }));
      out[name] = set;
    }
    return out;
  }, [M, s09, a, b]);
}
// players in either squad close to a milestone (LCL marks and career totals)
// 🔥 challenge ideas for this match (only when the Challenge Arena is open for this member)
function ArenaIdeas({ a, b }: { a: string; b: string }) {
  const { s09 } = useData(); const can = useArenaCan();
  const ideas = useMemo(() => can ? ideasFor(s09, a, b).slice(0, 5) : [], [can, s09, a, b]);
  if (!can || !ideas.length) return null;
  const href = (f: Record<string, string>) => '/arena?' + new URLSearchParams({ tab: 'create', a, b, ...f }).toString();
  return <div><div className="text-[10.5px] font-bold uppercase tracking-wider text-mute">🔥 Challenge on this match</div>
    <div className="mt-1 flex flex-wrap gap-1.5">{ideas.map((i, n) => <Link key={n} to={href(i.fill)} className="rounded-full border border-line bg-card px-2.5 py-1 text-[12px] hover:border-gold">{i.label}</Link>)}</div></div>;
}

function PreviewMilestones({ a, b }: { a: string; b: string }) {
  const { M } = useData(); const RW = useRecordWatch(80); const near = useMilestones(); const SQ = useSquads(a, b);
  const up = (s: any) => String(s || '').toUpperCase().replace(/GAINTS/g, 'GIANTS');
  const teamOf = (p: any) => up(p.matches[p.matches.length - 1]?.team?.name);
  const side = new Set([up(a), up(b)]);
  const inSide = (p: any) => SQ ? Object.values(SQ).some(s => s.has(p.key)) : side.has(teamOf(p));
  if (!M) return null;
  const L = [...RW.filter((r: any) => r.kind === 'mark' && inSide(r.p)).map((r: any) => ({ p: r.p, t: `needs ${r.need} for ${r.target.toLocaleString('en-IN')} ${r.l}` })),
    ...near.filter(n => inSide(n.p)).map(n => ({ p: n.p, t: `needs ${n.need} for ${n.target.toLocaleString('en-IN')} career ${n.what}` }))].slice(0, 4);
  if (!L.length) return null;
  return <div><div className="text-[10.5px] font-bold uppercase tracking-wider text-mute">Milestones in reach</div>{L.map((x, i) => <div key={i} className="text-[12.5px]">🎯 {plink(x.p)} <span className="text-sub">{x.t}</span></div>)}</div>;
}

// ---------------- 2. record watch ----------------
export function useRecordWatch(n = 12) { const { M } = useData(); return useMemo(() => M ? LCL.recordWatch(M, n) : [], [M, n]); }
const watchText = (r: any) => r.kind === 'mark' ? `needs ${r.need} for ${r.target.toLocaleString('en-IN')} ${r.l}` : `is ${r.need} ${r.l} from the all-time lead (${r.leader.name})`;
export function RecordWatch({ max = 6 }: { max?: number }) {
  const W = useRecordWatch(max); if (!W.length) return null;
  return <Section title="🎯 Record watch" eyebrow="Milestones within reach">
    <div className="card divide-y divide-line/70">{W.map((r: any, i: number) => <Link key={i} to={`/players/${r.p.slug}`} className="flex items-center gap-3 px-3 py-2 hover:bg-card2"><Avatar p={r.p} size={34} /><span className="min-w-0 flex-1 text-[13.5px]"><b>{r.p.name}</b> {watchText(r)}</span></Link>)}</div>
  </Section>;
}
export function PlayerWatch({ p }: { p: any }) {
  const W = useRecordWatch(60).filter((r: any) => r.p === p); if (!W.length) return null;
  return <div className="card border-gold/40 bg-gold/10 p-3 text-[13px]">🎯 {W.map((r: any, i: number) => <span key={i} className="mr-3">{p.name} {watchText(r)}</span>)}</div>;
}

// ---------------- 3. hot streaks ----------------
const KEYS = ['b30', 'b50', 'w1', 'w2', 'win'];
export function useStreaks() {
  const { M } = useData();
  return useMemo(() => { if (!M) return null; const S = LCL.playerStreaks(M), T = LCL.teamStreaks(M, 'all');
    const defs = S.defs as any[]; const hot = KEYS.flatMap(k => (S.board(k, 'active') as any[]).slice(0, 4).map(r => ({ ...r, def: defs.find(d => d.k === k) }))).sort((a, b) => b.len - a.len);
    const teams = (T.rows as any[]).filter(r => r.win.cur && r.win.cur.len >= 2).sort((a, b) => b.win.cur.len - a.win.cur.len);
    return { S, defs, hot, teams }; }, [M]);
}
export function HotStreaks({ max = 6 }: { max?: number }) {
  const H = useStreaks(); if (!H || (!H.hot.length && !H.teams.length)) return null;
  return <Section title="🔥 On fire" eyebrow="Streaks still running" action={<Link to="/streaks" className="text-[12.5px] font-semibold text-gold">All streaks ›</Link>}>
    <div className="grid gap-2 sm:grid-cols-2">
      {H.hot.slice(0, max).map((r: any, i: number) => <Link key={i} to={`/players/${r.p.slug}`} className="card flex items-center gap-3 p-3 hover:border-gold/50"><Avatar p={r.p} size={36} /><span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{r.p.name}</b><span className="text-[12px] text-sub">{r.def.label}: {r.len} {r.def.unit} in a row</span></span><span className="score text-[22px] text-gold">{r.len}</span></Link>)}
      {H.teams.slice(0, 2).map((r: any) => <Link key={r.t.code} to={`/teams/${r.t.id}`} className="card flex items-center gap-3 p-3 hover:border-gold/50"><TeamBadge t={r.t} size={36} /><span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{r.t.name}</b><span className="text-[12px] text-sub">{r.win.cur.len} wins in a row</span></span><span className="score text-[22px] text-gold">{r.win.cur.len}</span></Link>)}
    </div>
  </Section>;
}
export function StreaksPage() {
  const { M } = useData();
  const [grp, setGrp] = useState<'Batting' | 'Bowling' | 'Achievement' | 'Unwanted' | 'Teams'>('Batting');
  const [fmt, setFmt] = useState('all'), [k, setK] = useState('b30'), [mode, setMode] = useState<'active' | 'best' | 'broken'>('active');
  const [scope, setScope] = useState('all'), [more, setMore] = useState(false);
  const S = useMemo(() => M ? LCL.playerStreaks(M, fmt === 'all' ? null : fmt) : null, [M, fmt]);
  const T = useMemo(() => M ? LCL.teamStreaks(M, scope) : null, [M, scope]);
  if (!M || !S || !T) return <Loading />;
  const defs = (S.defs as any[]).filter(d => d.group === grp), def = defs.find(d => d.k === k) || defs[0];
  const rows = grp === 'Teams' || !def ? [] : (S.board(def.k, mode) as any[]);
  const shown = more ? rows.slice(0, 100) : rows.slice(0, 25);
  const vs = (r: any) => r.t ? r.m._teams.find((x: any) => x !== r.t)?.code : '';
  const why = (it: any, d: any) => { if (!it) return ''; const opp = vs(it) ? ` v ${vs(it)}` : '';
    if (d.k.startsWith('b') || d.k === 'duck' || d.k === 'gduck' || d.k === 'single') return `${it.v}${it.out === false ? '*' : ''}${opp}`;
    if (d.k.startsWith('w')) return `${it.v} wkt${it.v === 1 ? '' : 's'}${opp}`;
    if (d.k === 'win' || d.k === 'final') return `lost${opp}`; return `not POTM${opp}`; };
  const pickGrp = (g: typeof grp) => { setGrp(g); setMore(false); if (g !== 'Teams') { const d = (S.defs as any[]).find(x => x.group === g); if (d) setK(d.k); } };
  const lastT = (T.rows as any[]).reduce((d: string, r: any) => { const x = r.seq[r.seq.length - 1]; return x && String(x.m.date) > d ? String(x.m.date) : d; }, '');
  const fresh = (run: any) => !!run && String(run.to.date) >= new Date(Date.parse(lastT.slice(0, 10)) - 180 * 864e5).toISOString().slice(0, 10);   // teams that still play
  const tRows = (T.rows as any[]).map(r => ({ ...r, win: { ...r.win, cur: fresh(r.win.cur) ? r.win.cur : null }, unb: { ...r.unb, cur: fresh(r.unb.cur) ? r.unb.cur : null }, lose: r.lose && { ...r.lose, cur: fresh(r.lose.cur) ? r.lose.cur : null } }));
  const team = (r: any, len: number, from: any, to: any, note?: string) => <Link key={r.t.code + (from?.id || '')} to={`/teams/${r.t.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-card2"><TeamBadge t={r.t} size={30} />
    <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{r.t.name}</b><span className="text-[11.5px] text-mute">{dfmt(from?.date)} – {to ? dfmt(to.date) : 'now'}{note ? ` · ${note}` : ''}</span></span><span className="score text-[20px] text-gold">{len}</span></Link>;
  const tList = (title: string, eyebrow: string, list: any[], empty: string) => <Section title={title} eyebrow={eyebrow}>{list.length ? <div className="card divide-y divide-line/70">{list}</div> : <div className="card card-pad text-[13px] text-mute">{empty}</div>}</Section>;
  const brokenWins = tRows.flatMap(r => (r.winRuns || []).filter((x: any) => !x.open && x.len >= 3 && x.brokenBy).map((x: any) => ({ r, x }))).sort((a, b) => String(b.x.brokenBy.date).localeCompare(String(a.x.brokenBy.date))).slice(0, 12);
  return <div className="space-y-5">
    <PageHead eyebrow="Statistics" title="Streaks" sub="Runs of matches or innings in a row — the ones you want (50s, wickets, wins) and the ones you don't (ducks, wicketless spells, defeats). Still going, best ever, and recently broken." />
    <Seg label="Streak group" value={grp} onChange={pickGrp} options={[['Batting', '🏏 Batting'], ['Bowling', '🎯 Bowling'], ['Achievement', '🏆 Achievements'], ['Unwanted', '😬 Unwanted'], ['Teams', '🛡️ Teams']]} />
    {grp !== 'Teams' ? <>
      <div className="flex flex-wrap items-center gap-2">
        <select className="select h-10 w-auto" value={fmt} onChange={e => setFmt(e.target.value)} aria-label="Format">{[['all', 'All cricket'], ['Club', 'LCL (Club)'], ['T10', 'T10'], ['T20', 'T20I'], ['ODI', 'ODI'], ['Test', 'Test'], ['100 Ball', 'The Hundred']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <div className="seg"><button aria-pressed={mode === 'active'} onClick={() => setMode('active')}>Still going</button><button aria-pressed={mode === 'best'} onClick={() => setMode('best')}>{grp === 'Unwanted' ? 'Longest ever' : 'Best ever'}</button><button aria-pressed={mode === 'broken'} onClick={() => setMode('broken')}>Recently broken</button></div>
      </div>
      <div className="flex flex-wrap gap-1.5">{defs.map(d => <button key={d.k} onClick={() => { setK(d.k); setMore(false); }} className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${def?.k === d.k ? 'border-gold bg-gold/15 text-gold' : 'border-line text-mute'}`}>{d.label}</button>)}</div>
      <p className="text-[12.5px] text-mute">{def?.label} in a row ({def?.unit}){mode === 'broken' ? ' — streaks of 2 or more that ended, newest first, with what ended them' : mode === 'active' ? ' — streaks still running' : ''}. {grp === 'Bowling' || def?.k === 'w0' ? 'Only matches where he bowled count.' : grp === 'Batting' || grp === 'Unwanted' ? 'Only innings where he batted count.' : ''}</p>
      {!shown.length ? <Empty title="No streaks here" icon="🔥" /> : <div className="card divide-y divide-line/70">{shown.map((r: any, i: number) => <Link key={i} to={`/players/${r.p.slug}`} className="flex items-center gap-3 px-3 py-2 hover:bg-card2">
        <span className="w-5 text-center text-[13px] font-bold text-mute">{i + 1}</span><Avatar p={r.p} size={34} />
        <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{r.p.name}</b><span className="block text-[11.5px] text-mute">{dfmt(r.from.date)} – {mode === 'active' ? 'now' : dfmt(r.to.date)}</span>
          {mode === 'broken' && r.brokenBy && <span className="block text-[11.5px] text-red">Ended {dfmt(r.brokenBy.date)} — {why(r.brokenItem, def)}</span>}</span>
        <span className={`score text-[20px] ${grp === 'Unwanted' ? 'text-red' : 'text-gold'}`}>{r.len}</span><span className="w-14 text-[11px] text-mute">{def?.unit}</span></Link>)}</div>}
      {rows.length > 25 && <button className="btn-ghost w-full" onClick={() => setMore(!more)}>{more ? 'Show top 25' : `Show more (${Math.min(100, rows.length)})`}</button>}
    </> : <>
      <select className="select h-10 w-auto" value={scope} onChange={e => setScope(e.target.value)} aria-label="Scope">{(T.scopes as any[]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      <div className="grid gap-4 lg:grid-cols-2">
        {tList('Winning runs', '🔥 Still going', tRows.filter(r => r.win.cur?.len >= 2).sort((a, b) => b.win.cur.len - a.win.cur.len).map(r => team(r, r.win.cur.len, r.win.cur.from, null)), 'No team is on a winning run of 2 or more.')}
        {tList('Longest winning runs', '🏆 Best ever', tRows.filter(r => r.win.best).sort((a, b) => b.win.best.len - a.win.best.len).slice(0, 10).map(r => team(r, r.win.best.len, r.win.best.from, r.win.best.open ? null : r.win.best.to)), '—')}
        {tList('Unbeaten runs', '🛡️ Still going (wins, ties, no results)', tRows.filter(r => r.unb.cur?.len >= 2 && r.unb.cur.len !== r.win.cur?.len).sort((a, b) => b.unb.cur.len - a.unb.cur.len).map(r => team(r, r.unb.cur.len, r.unb.cur.from, null)), 'No unbeaten runs beyond the winning runs.')}
        {tList('Losing runs', '😬 Still going (unwanted)', tRows.filter(r => r.lose?.cur?.len >= 2).sort((a, b) => b.lose.cur.len - a.lose.cur.len).map(r => team(r, r.lose.cur.len, r.lose.cur.from, null)), 'No team is on a losing run of 2 or more.')}
        {tList('Longest losing runs', '😬 Worst ever', tRows.filter(r => r.lose?.best).sort((a, b) => b.lose.best.len - a.lose.best.len).slice(0, 10).map(r => team(r, r.lose.best.len, r.lose.best.from, r.lose.best.open ? null : r.lose.best.to)), '—')}
        {tList('Winning runs recently broken', '💥 Who ended them', brokenWins.map(({ r, x }) => team(r, x.len, x.from, x.to, `ended ${dfmt(x.brokenBy.date)} by ${x.brokenBy._winner ? x.brokenBy._winner.code : 'a tie / no result'}`)), 'No winning run of 3+ has ended yet.')}
      </div>
    </>}
  </div>;
}

// ---------------- 4. duck club ----------------
// Duck = out for 0 (0 not out and did-not-bat are not ducks). Golden duck = out for 0 off the first ball.
// Pair = out for 0 in both innings of the same Test. Filters: year and format.
const DFMT: [string, string][] = [['all', 'All formats'], ['Club', 'LCL (Club)'], ['T10', 'T10'], ['T20', 'T20'], ['ODI', 'ODI'], ['Test', 'Test'], ['100 Ball', 'The Hundred']];
export function DucksPage() {
  const { M } = useData(); const D = useMemo(() => M ? LCL.ducks(M) : null, [M]);
  const [tab, setTab] = useState<'d' | 'g' | 'p' | 's'>('d'); const [yr, setYr] = useState('all'); const [fm, setFm] = useState('all'); const [more, setMore] = useState(false); const [all, setAll] = useState(false);
  const years = useMemo(() => D ? [...new Set<string>(D.all.map((o: any) => (o.m.date || '').slice(0, 4)).filter(Boolean))].sort().reverse() : [], [D]);
  const ok = (m: any) => (yr === 'all' || (m.date || '').startsWith(yr)) && (fm === 'all' || m.format === fm);
  const V = useMemo(() => {
    if (!D) return null;
    const agg = new Map<string, any>();
    D.all.forEach((o: any) => { if (!ok(o.m)) return; let a = agg.get(o.ref.key); if (!a) agg.set(o.ref.key, a = { ref: o.ref, inns: 0, d: 0, g: 0, p: 0, s: 0 }); a.inns++; a.d += o.d; a.g += o.g; a.s += o.s1 || 0; });
    const single = D.all.filter((o: any) => o.s1 && ok(o.m));
    const ducks = D.list.filter((o: any) => ok(o.m));
    const byMatch = new Map<string, any[]>();
    ducks.forEach((o: any) => { if (o.m.format !== 'Test') return; const k = o.ref.key + '|' + o.m.id; byMatch.set(k, [...(byMatch.get(k) || []), o]); });
    const pairs = [...byMatch.values()].filter(x => x.length >= 2).map(x => ({ ref: x[0].ref, m: x[0].m, opp: x[0].opp, bowlers: x.map((o: any) => o.bowler).filter(Boolean), golden: x.filter((o: any) => o.golden).length }));
    pairs.forEach(pr => { const a = agg.get(pr.ref.key); if (a) a.p++; });
    const rows = [...agg.values()];
    const by = (f: string) => rows.filter(r => r[f]).sort((a, b) => b[f] - a[f] || a.inns - b.inns);
    return { ducks, golden: ducks.filter((o: any) => o.golden), pairs: pairs.sort((a, b) => (a.m.date < b.m.date ? 1 : -1)), most: by('d'), mostG: by('g'), mostP: by('p'), mostS: by('s'), single, inns: rows.reduce((t, r) => t + r.inns, 0) };
  }, [D, yr, fm]);
  if (!M || !D || !V) return <Loading />;
  const who = (o: any) => o.ref.p ? <PlayerLink p={o.ref.p} /> : o.ref.name;
  const board = tab === 'd' ? V.most : tab === 'g' ? V.mostG : tab === 's' ? V.mostS : V.mostP, f = tab;
  const latest: any[] = tab === 'd' ? V.ducks.slice().reverse() : tab === 'g' ? V.golden.slice().reverse() : tab === 's' ? V.single.slice().reverse() : V.pairs;
  const shown = more ? latest.slice(0, 60) : latest.slice(0, 12);
  const unit = tab === 'd' ? '🦆' : tab === 'g' ? '🥇🦆' : tab === 's' ? '' : '🦆🦆';
  const total = tab === 'd' ? V.ducks.length : tab === 'g' ? V.golden.length : tab === 's' ? V.single.length : V.pairs.length;
  const scope = [yr === 'all' ? 'all years' : yr, fm === 'all' ? 'all formats' : DFMT.find(x => x[0] === fm)?.[1]].join(' · ');
  return <div className="space-y-5">
    <PageHead eyebrow="Just for fun" title="🦆 Duck club" sub="A duck is out for 0. A golden duck is out first ball. A pair is a duck in both innings of the same Test. Single-digit outs = out for 1 to 9. 0 not out and did not bat are not ducks." />
    <div className="flex flex-wrap items-center gap-2">
      <select className="select w-auto" value={yr} onChange={e => setYr(e.target.value)} aria-label="Year"><option value="all">All years</option>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
      <select className="select w-auto" value={fm} onChange={e => { setFm(e.target.value); if (e.target.value !== 'all' && e.target.value !== 'Test' && tab === 'p') setTab('d'); }} aria-label="Format">{DFMT.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
    </div>
    <Seg label="Show" value={tab} onChange={v => { setTab(v); setMore(false); setAll(false); }} options={[['d', `Ducks ${V.ducks.length}`], ['g', `Golden ducks ${V.golden.length}`], ['s', `Out for 1–9: ${V.single.length}`], ...((fm === 'all' || fm === 'Test') ? [['p', `Pairs ${V.pairs.length}`]] : []) as any]} />
    <p className="text-[12.5px] text-mute">{total} {tab === 'd' ? 'ducks' : tab === 'g' ? 'golden ducks' : tab === 's' ? 'single-digit dismissals (out for 1–9)' : 'pairs (Tests only)'} in {V.inns.toLocaleString()} innings · {scope}</p>
    <div className="grid gap-4 md:grid-cols-2">
      <Section title={tab === 'd' ? 'Most ducks' : tab === 'g' ? 'Most golden ducks' : tab === 's' ? 'Most single-digit outs' : 'Most pairs'}>{board.length ? <div className="card divide-y divide-line/70">{(all ? board : board.slice(0, 15)).map((o: any, i: number) => <div key={i} className="flex items-center gap-3 px-3 py-2 text-[13.5px]"><span className="w-5 text-center font-bold text-mute">{i + 1}</span><span className="min-w-0 flex-1 truncate">{who(o)}</span><span className="text-right text-sub">{o[f]} {unit}{tab === 's' ? 'outs' : ''}{tab === 'd' || tab === 's' ? <span className="block text-[11.5px] text-mute">{tab === 'd' ? `1–9 outs ${o.s} · ` : `ducks ${o.d} · `}{o.inns} inns</span> : null}</span></div>)}</div> : <div className="card card-pad text-[13px] text-mute">None for {scope}.</div>}
        {board.length > 15 && <button className="btn-ghost mt-2 w-full" onClick={() => setAll(!all)}>{all ? 'Show top 15' : `Show all ${board.length} players`}</button>}</Section>
      <Section title={tab === 'p' ? 'Every pair' : 'Latest'}>{shown.length ? <div className="card divide-y divide-line/70">{shown.map((o: any, i: number) => <Link key={i} to={`/matches/${encodeURIComponent(o.m.id)}`} className="flex items-center gap-3 px-3 py-2 text-[13px] hover:bg-card2"><span className="w-8 text-center font-bold">{tab === 's' ? `${o.r} (${o.b})` : tab === 'p' ? '🦆🦆' : o.golden ? '🥇🦆' : '🦆'}</span><span className="min-w-0 flex-1 truncate"><b>{o.ref.name}</b> v {o.opp?.name}{tab === 'p' ? (o.bowlers.length ? ` · b ${o.bowlers.join(', b ')}` : '') : o.bowler ? ` · b ${o.bowler}` : ''}{tab !== 'p' && fm === 'all' ? <span className="text-mute"> · {o.m.format === 'Club' ? 'LCL' : o.m.format}</span> : null}</span><span className="shrink-0 text-mute">{dfmt(o.m.date)}</span></Link>)}</div> : <div className="card card-pad text-[13px] text-mute">None for {scope}.</div>}
        {latest.length > 12 && <button className="btn-ghost mt-2 w-full" onClick={() => setMore(!more)}>{more ? 'Show less' : `Show more (${Math.min(60, latest.length)})`}</button>}</Section>
    </div>
  </div>;
}

// ---------------- 5. series trophies ----------------
export function TrophiesPage() {
  const { M } = useData(); const T = useMemo(() => M ? LCL.seriesTrophies(M) : null, [M]);
  if (!M || !T) return <Loading />;
  const fmtN = (f: string) => ({ T20: 'T20I', Club: 'LCL' } as any)[f] || f;
  return <div className="space-y-5">
    <PageHead eyebrow="History" title="Series trophies" sub="Every bilateral series trophy: how many series each side has won, and who holds it now in each format." />
    {!T.list.length ? <Empty title="No series trophies yet" icon="🏆" /> : <div className="grid gap-3 md:grid-cols-2">{T.list.map((x: any) => <div key={x.key} className="card p-3">
      <div className="flex items-center gap-2"><TeamBadge t={x.a} size={32} /><b className="min-w-0 flex-1 text-center text-[14px] leading-tight">{x.name}</b><TeamBadge t={x.b} size={32} /></div>
      <div className="mt-2 text-center text-[11.5px] text-mute">{x.editions.length} edition{x.editions.length === 1 ? '' : 's'}{x.editions.some((e: any) => e.live) ? ' · one in progress' : ''}</div>
      <div className="mt-2 divide-y divide-line/60">{Object.values(x.tally).map((o: any) => <div key={o.f} className="flex items-center gap-2 py-1.5 text-[12.5px]"><span className="w-12 font-bold text-mute">{fmtN(o.f)}</span><span className="flex-1 text-center">{x.a.code} <b>{o.a.w}</b> – <b>{o.b.w}</b> {x.b.code}{o.a.d ? ` · ${o.a.d} drawn` : ''}</span><span className="w-28 truncate text-right text-gold">{x.holder[o.f] ? `🏆 ${x.holder[o.f].name}` : '—'}</span></div>)}</div>
    </div>)}</div>}
  </div>;
}

// ---------------- 6. what each team needs (top 4) ----------------
// For each team: the fewest wins it needs, and which other results must go its way. Works on points (ties and no-results
// are not modelled); teams level on points are split by net run rate. Each scenario is checked with a small max-flow:
// every remaining match gives a win to one of its two teams, and the teams that must stay below have a cap on wins.
type G = { a: any; b: any; d?: string; waiting?: boolean };
function flowOk(games: G[], cap: Map<any, number>) {
  // each game gives its win to one team; capped teams can take at most cap wins (augmenting paths, Kuhn style)
  const owner: any[] = new Array(games.length).fill(null), cnt = new Map<any, number>();
  const tryG = (gi: number, seen: Set<any>): boolean => {
    for (const t of [games[gi].a, games[gi].b]) {
      if (!cap.has(t)) { owner[gi] = t; return true; }
      if (seen.has(t)) continue; seen.add(t);
      if ((cnt.get(t) || 0) < cap.get(t)!) { cnt.set(t, (cnt.get(t) || 0) + 1); owner[gi] = t; return true; }
      for (let gj = 0; gj < games.length; gj++) if (gj !== gi && owner[gj] === t && tryG(gj, seen)) { owner[gi] = t; return true; }
    }
    return false;
  };
  for (let gi = 0; gi < games.length; gi++) if (!tryG(gi, new Set())) return null;
  return owner;
}
const combos = <T,>(xs: T[], k: number): T[][] => k === 0 ? [[]] : xs.length < k ? [] : [...combos(xs.slice(1), k - 1).map(c => [xs[0], ...c]), ...combos(xs.slice(1), k)];
type Plan = { k: number; mine: G[]; caps: { t: any; cap: number; left: G[]; loses: G[] }[] };
// best scenario (fewest results needed from others) in which X wins exactly k of its remaining matches
function planK(X: any, rows: any[], left: G[], win: number, strict: boolean, k: number): Plan | null {
  const myG = left.filter(g => g.a === X || g.b === X), other = left.filter(g => g.a !== X && g.b !== X);
  const pts = new Map(rows.map(r => [r.t, r.pts])), rivals = rows.map(r => r.t).filter(t => t !== X);
  let best: Plan | null = null, bestCost = Infinity;
  for (const winSet of combos(myG, k)) {
    const lost = myG.filter(g => !winSet.includes(g)), P = pts.get(X) + k * win;
    const forced = new Map<any, number>(); lost.forEach(g => { const o = g.a === X ? g.b : g.a; forced.set(o, (forced.get(o) || 0) + 1); });
    for (const S of combos(rivals, Math.min(3, rivals.length))) {
      const cap = new Map<any, number>(); let ok = true, cost = 0;
      for (const t of rivals) { if (S.includes(t)) continue;
        const c = Math.floor(((strict ? P - 1 : P) - pts.get(t) - (forced.get(t) || 0) * win) / win); if (c < 0) { ok = false; break; }
        const n = other.filter(g => g.a === t || g.b === t).length; cap.set(t, Math.min(c, n)); cost += Math.max(0, n - c); }
      if (!ok || cost >= bestCost) continue;
      const asg = flowOk(other, cap); if (!asg) continue;
      bestCost = cost;
      best = { k, mine: winSet, caps: [...cap.entries()].map(([t, c]) => { const L = other.filter(g => g.a === t || g.b === t); return { t, cap: c, left: L, loses: L.filter(g => asg[other.indexOf(g)] !== t) }; }).filter(x => x.left.length > x.cap) };
      if (cost === 0) return best;
    }
  }
  return best;
}
const sd = (iso?: string) => { if (!iso) return ''; const x = new Date(iso + 'T00:00:00Z'); return ` (${x.getUTCDate()} ${x.toLocaleString('en', { month: 'short', timeZone: 'UTC' })})`; };
function RaceHow({ r, rows, left, win }: { r: any; rows: any[]; left: G[]; win: number }) {
  const S = useMemo(() => {
    // the fewest wins that make it certain on their own, then up to two scenarios with fewer wins that need other results
    let k = r.g, sure: { k: number; p: Plan; strict: boolean } | null = null;
    for (; k >= 0; k--) { const a = planK(r.t, rows, left, win, true, k); if (a && !a.caps.length) sure = { k, p: a, strict: true }; else break; }
    const out: { k: number; p: Plan; strict: boolean }[] = sure ? [sure] : [];
    for (; k >= 0 && out.length < 3; k--) { const a = planK(r.t, rows, left, win, true, k); if (a) { out.push({ k, p: a, strict: true }); continue; }
      const b = planK(r.t, rows, left, win, false, k); if (b) out.push({ k, p: b, strict: false }); else break; }
    return out; }, [r, rows, left, win]);
  const nm = (t: any) => t?.code || t?.name, vs = (t: any, g: G) => `${nm(g.a === t ? g.b : g.a)}${sd(g.d)}`;
  if (!S.length) return <p className="mt-1 text-[12.5px] text-mute">No set of results takes them into the top 4.</p>;
  return <div className="space-y-1.5">{S.map(({ k, p, strict }) => <div key={k + String(strict)} className="mt-1.5 rounded-xl bg-card2/60 p-2.5 text-[12.5px] leading-relaxed">
    <b className="text-ink">{k === r.g ? (r.g ? `If ${nm(r.t)} win all ${r.g}` : 'With no matches left') : k === 0 ? `Even if ${nm(r.t)} lose all ${r.g}` : `If ${nm(r.t)} win ${k} of ${r.g}`}</b>
    {k > 0 && k < r.g && <span className="text-mute"> (e.g. beat {p.mine.map(g => vs(r.t, g)).join(', ')})</span>}
    {k === r.g && r.g > 0 && <span className="text-mute"> — v {p.mine.map(g => vs(r.t, g)).join(', v ')}</span>}
    {!p.caps.length ? <div className="text-pitch">→ {strict ? 'they are in the top 4 for sure' : 'they finish level on points at worst; net run rate decides'}</div>
      : <><div className="text-sub">→ they are in{strict ? '' : ' (level on points, then net run rate decides)'} if also:</div>
        <ul className="list-disc pl-4 text-sub">{p.caps.map(c => { const oth = left.some(g => (g.a === c.t && g.b === r.t) || (g.b === c.t && g.a === r.t)) ? 'other ' : '', need = c.left.length - c.cap;
          return <li key={nm(c.t)}>{c.cap === 0 ? <><b>{nm(c.t)}</b> lose {c.left.length === 1 ? `their ${oth}match` : c.left.length === 2 ? `both their ${oth}matches` : `all ${c.left.length} ${oth}matches`}: v {c.left.map(g => vs(c.t, g)).join(', v ')}</>
            : <><b>{nm(c.t)}</b> lose at least {need} of their {c.left.length} {oth}matches — e.g. v {c.loses.slice(0, need).map(g => vs(c.t, g)).join(', v ')}</>}</li>; })}</ul></>}
  </div>)}</div>;
}
export function TopFourRace({ table, left, win }: { table: any[]; left: G[]; win: number }) {
  const rows = useMemo(() => table.map(r => ({ ...r, g: left.filter(g => g.a === r.t || g.b === r.t).length })).map(r => ({ ...r, max: r.pts + r.g * win })), [table, left, win]);
  const ok = table.length > 4 && !left.some(g => !g.a || !g.b) && left.length <= 40;
  // quick status from the "win all" scenario only (the detailed scenarios are worked out when "How?" is tapped)
  const top = useMemo(() => { const m = new Map<any, { sure: Plan | null; nrr: Plan | null }>(); if (ok) rows.forEach(r => m.set(r.t, { sure: planK(r.t, rows, left, win, true, r.g), nrr: planK(r.t, rows, left, win, false, r.g) })); return m; }, [rows, left, win, ok]);
  const [open, setOpen] = useState<string | null>(null);
  if (!table.length || table.length <= 4) return null;
  const status = (r: any) => {
    const others = rows.filter(o => o !== r), P = top.get(r.t);
    if (others.filter(o => o.pts > r.max).length >= 4 || (P && !P.nrr)) return { k: 'out', t: 'Out of the top 4' };
    if (others.filter(o => o.max >= r.pts).length <= 3) return { k: 'in', t: 'Top 4 certain' };
    for (let k = 1; k <= r.g; k++) { const p = r.pts + k * win; if (others.filter(o => o.max >= p).length <= 3) return { k: 'race', t: `${k} more win${k > 1 ? 's' : ''} make${k > 1 ? '' : 's'} it certain` }; }
    if (P?.sure) return { k: 'race', t: r.g ? `Needs to win and other results — tap How?` : 'Waiting on other results' };
    return { k: 'race', t: 'Only level on points — net run rate would decide' };
  };
  const tone: Record<string, string> = { in: 'text-pitch', out: 'text-red', race: 'text-gold' };
  return <Section title="What each team needs" eyebrow={`${left.length} league match${left.length === 1 ? '' : 'es'} left · ${win} points a win`}>
    <div className="card divide-y divide-line/60">{rows.map((r, i) => { const s = status(r), more = ok && s.k === 'race'; return <div key={r.t.code} className="px-3 py-2">
      <div className="flex items-center gap-2.5"><span className="w-5 text-center text-[13px] font-bold text-mute">{i + 1}</span><TeamBadge t={r.t} size={30} />
        <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{r.t.name}</b><span className="text-[11.5px] text-mute">{r.pts} pts · {r.g} to play · can reach {r.max}</span>
          <span className={`block text-[12.5px] font-semibold ${tone[s.k]}`}>{s.t}</span></span>
        {more && <button className="btn-ghost btn-sm shrink-0" onClick={() => setOpen(open === r.t.code ? null : r.t.code)}>{open === r.t.code ? 'Hide' : 'How?'}</button>}</div>
      {more && open === r.t.code && <div className="pl-7"><RaceHow r={r} rows={rows} left={left} win={win} /></div>}
    </div>; })}</div>
    <p className="mt-1 text-[11.5px] text-mute">"How?" shows the results each team needs: first if it wins all its matches, then with fewer wins. "e.g." is one way it can happen — other combinations can work too. Worked out on points ({win} a win); ties and no-results are not counted, and teams level on points are split by net run rate. Matches still waiting for a scorecard count as not decided yet.</p>
  </Section>;
}

// ---------------- 16. badges ----------------
const BADGES: [string, string, (e: any) => boolean][] = [['debut', '🌱 Debut', e => e.k === 'debut'], ['win', '✅ First win', e => e.k === 'win'], ['f50', '5️⃣0️⃣ First fifty', e => e.k === 'f50'], ['f100', '💯 First hundred', e => e.k === 'f100'],
  ['w1', '🎯 First wicket', e => e.k === 'w1'], ['w5', '🖐️ Five-for', e => e.k === 'w5'], ['potm', '⭐ Player of the Match', e => e.k === 'potm'], ['capt', '©️ Captain', e => e.k === 'capt'], ['final', '🏟️ Played a final', e => e.k === 'final'], ['title', '🏆 Champion', e => e.k === 'title']];
export function BadgeShelf({ p }: { p: any }) {
  const { M } = useData();
  const B = useMemo(() => { if (!M) return []; const ev = LCL.timeline(M, p) as any[];
    const out: { t: string; d: string; n?: number }[] = [];
    BADGES.forEach(([, t, f]) => { const hits = ev.filter(f); if (hits.length) out.push({ t, d: hits[0].d, n: hits.length > 1 ? hits.length : undefined }); });
    ev.filter(e => e.k === 'mr' || e.k === 'mw' || e.k === 'mm').forEach(e => out.push({ t: `${e.k === 'mr' ? '🏏' : e.k === 'mw' ? '🎳' : '📅'} ${e.t}`, d: e.d }));
    return out; }, [M, p]);
  if (!B.length) return null;
  return <Section title="Badges" eyebrow={`${B.length} earned`}><div className="flex flex-wrap gap-2">{B.map((b, i) => <span key={i} title={`Earned ${dfmt(b.d)}`} className="rounded-xl border border-gold/30 bg-gold/10 px-2.5 py-1.5 text-[12.5px]"><b>{b.t}</b>{b.n ? ` ×${b.n}` : ''}<span className="block text-[10.5px] text-mute">{dfmt(b.d)}</span></span>)}</div></Section>;
}

// ---------------- 14. rank history ----------------
// from the weekly published ranking tables (kept since Nov 2026; one more point every week)
export function RankHistory({ p }: { p: any }) {
  const { M } = useData();
  const H = useMemo(() => { if (!M) return null; const bat = LCL.tableHistory(M, 'all|bat', p) as any[], bowl = LCL.tableHistory(M, 'all|bowl', p) as any[];
    const days = [...new Set([...bat, ...bowl].map(x => x.d))].sort();
    return days.map(d => ({ d, bat: bat.find(x => x.d === d)?.rank ?? null, bowl: bowl.find(x => x.d === d)?.rank ?? null })); }, [M, p]);
  if (!H || !H.some(x => x.bat != null || x.bowl != null)) return null;
  const all = H.flatMap(x => [x.bat, x.bowl]).filter((v): v is number => v != null);
  if (H.length < 2) return null;
  const W = 600, Hh = 190, pad = 34, max = Math.max(2, ...all), min = 1, n = H.length;
  const X = (i: number) => pad + i * (W - pad * 2) / (n - 1), Y = (v: number) => pad / 2 + (v - min) / (max - min) * (Hh - pad * 1.5);
  const line = (k: 'bat' | 'bowl') => H.map((x, i) => x[k] != null ? `${X(i)},${Y(x[k]!)}` : null).filter(Boolean).join(' ');
  const lab = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString([], { day: 'numeric', month: 'short' });
  const step = Math.max(1, Math.ceil(n / 6));
  return <div className="card card-pad">
    <div className="mb-1 flex items-center justify-between text-[12.5px]"><b>Overall rank, week by week</b><span className="flex gap-3"><span className="text-gold">● Batting</span><span className="text-[#5cc8ff]">● Bowling</span></span></div>
    <svg viewBox={`0 0 ${W} ${Hh}`} className="w-full" role="img" aria-label="Overall batting and bowling rank by week; number 1 at the top">
      {[min, max].map(v => <g key={v}><line x1={pad} x2={W - pad} y1={Y(v)} y2={Y(v)} stroke="currentColor" strokeOpacity=".1" /><text x={2} y={Y(v) + 4} fontSize="11" fill="currentColor" opacity=".5">#{v}</text></g>)}
      {(['bat', 'bowl'] as const).map(k => <polyline key={k} points={line(k)} fill="none" stroke={k === 'bat' ? '#f5b942' : '#5cc8ff'} strokeWidth="2.5" strokeLinejoin="round" />)}
      {(['bat', 'bowl'] as const).map(k => H.map((x, i) => x[k] != null && <circle key={k + i} cx={X(i)} cy={Y(x[k]!)} r="4" fill={k === 'bat' ? '#f5b942' : '#5cc8ff'}><title>{`${lab(x.d)}: #${x[k]}`}</title></circle>))}
      {H.map((x, i) => (i % step === 0 || i === n - 1) && <text key={i} x={X(i)} y={Hh - 4} fontSize="11" textAnchor="middle" fill="currentColor" opacity=".55">{lab(x.d)}</text>)}
    </svg>
    <p className="text-[11px] text-mute">From the weekly published rankings · #1 at the top · one new point every Tuesday.</p>
  </div>;
}

// ---------------- 13. how rankings work ----------------
export function RankingsHow() {
  return <div className="space-y-5">
    <PageHead eyebrow="Rankings" title="How rankings work" sub="Every LCL batter and bowler gets a rating out of 1,000 from his scorecards. Here is exactly how." />
    <Section title="1. Every innings gets a score out of 1,000">
      <div className="card card-pad space-y-2 text-[13.5px] leading-relaxed">
        <p><b>Batting:</b> runs, adjusted for strike rate. In LCL and T20 matches a strike rate of 130 is par; scoring faster raises the value, slower lowers it. The result is turned into a score out of 1,000 on a curve, so big innings still count but can't run away.</p>
        <p className="rounded-xl bg-card2 p-2.5">Example: <b>30 off 15 balls</b> (strike rate 200) = about <b>738</b> points.</p>
        <p><b>Bowling:</b> 25 for each wicket, plus credit for economy: every run conceded below 8 an over adds to the score, every run above takes away. Same curve, out of 1,000.</p>
        <p className="rounded-xl bg-card2 p-2.5">Example: <b>2 overs, 2 wickets for 12</b> = about <b>636</b> points.</p>
        <p>Finals count 5% more, knockout matches 3% more.</p>
      </div>
    </Section>
    <Section title="2. Your rating is the average, with recent games counting most">
      <div className="card card-pad space-y-2 text-[13.5px] leading-relaxed">
        <p>Matches in the <b>last 12 months count in full</b>, 12–24 months count half, older ones a quarter.</p>
        <p>New players start lower: with fewer than 10 matches the rating is scaled from 50% upward (55% after 1 match, 95% after 9).</p>
        <p><b>Missed matches:</b> missing a few of your team's matches is free (about what regular players miss, at least 1). In leagues only the current season counts; in internationals the last 12 months. Beyond that, every 10% of your team's matches you miss takes 5% off, up to 30%.</p>
      </div>
    </Section>
    <Section title="3. Who gets ranked">
      <div className="card card-pad space-y-2 text-[13.5px] leading-relaxed">
        <p>At least <b>5 innings</b> (batting) or 5 bowling innings, and a match within the last 2 years.</p>
        <p><b>All-rounders:</b> players rated 200+ in both batting and bowling. All-rounder rating = batting × bowling ÷ 1,000.</p>
        <p>Batter, Bowler and All-rounder labels on player cards come from these ratings — nobody is labelled by hand.</p>
      </div>
    </Section>
    <Section title="4. When rankings update">
      <div className="card card-pad text-[13.5px] leading-relaxed"><p>A ranking week runs Sunday to Saturday. The new table is published every <b>Tuesday at 10 PM India time</b>, so all scorecards of the week are in. Admins get an alert when a new No. 1 appears.</p></div>
    </Section>
    <Link to="/rankings" className="btn-gold">See the rankings</Link>
  </div>;
}
