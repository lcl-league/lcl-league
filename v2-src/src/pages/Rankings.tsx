import { inPeriod } from '../components/PeriodPick';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { LCL, useData } from '../lib/data';
import { useAuth } from '../lib/auth';
import { ShareTop10 } from '../components/Week';
import { dfmt, fx, n0 } from '../lib/format';
import { fmtName } from '../lib/hooks';
import { Avatar, DataTable, Empty, Loading, PageHead, PlayerLink, Section, Seg, TeamBadge, TeamLink } from '../components/ui';
import { Filters, ALL } from './Matches';
import { RecordGrid } from './Tournaments';

// movement against last week's published table: places climbed, rating change, last week's rank
const Move = ({ d }: { d: number | null }) => d == null ? <span className="rounded bg-sky-500/15 px-1.5 text-[10.5px] font-bold text-sky-400">NEW</span>
  : d > 0 ? <span className="text-[12px] font-bold text-pitch" aria-label={`up ${d}`}>▲{d}</span> : d < 0 ? <span className="text-[12px] font-bold text-red" aria-label={`down ${-d}`}>▼{-d}</span> : <span className="text-[12px] text-mute">–</span>;
function Spark({ h }: { h: { d: string; rating: number }[] }) {
  if (h.length < 2) return <span className="text-[11px] text-mute">–</span>;
  const vs = h.map(x => x.rating), lo = Math.min(...vs), hi = Math.max(...vs), W = 56, H = 18;
  const pts = vs.map((v, i) => `${(i / (vs.length - 1) * W).toFixed(1)},${(H - 2 - (hi === lo ? (H - 4) / 2 : (v - lo) / (hi - lo) * (H - 4))).toFixed(1)}`).join(' ');
  return <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-label={`Rating trend: ${vs.join(', ')}`}><title>{h.map(x => `${dfmt(x.d)}: ${x.rating}`).join(' · ')}</title><polyline points={pts} fill="none" stroke="#f5b942" strokeWidth="1.6" /></svg>;
}

export default function Rankings() {
  const { M } = useData(); const { isAdmin } = useAuth();
  const [kind, setKind] = useState<'bat' | 'bowl' | 'ar' | 'team'>('bat');
  const tabs = useMemo(() => M ? LCL.formTables(M) : [], [M]);
  const [tk, setTk] = useState('L:LCL');
  const [q, setQ] = useState(''), [live, setLive] = useState(false);
  const T = tabs.find((x: any) => x.key === tk) || tabs[0];
  const W = useMemo(() => LCL.rankWeek(), []);
  // admins can preview the live table (every match uploaded so far); everyone else sees the published weekly table
  const cur = live && isAdmin ? '' : W.asOf, was = live && isAdmin ? W.asOf : W.prev;
  const rows = useMemo(() => M && T && kind !== 'team' ? LCL.formRank(M, T.key, cur)[kind] : [], [M, T, kind, cur]);
  const prev = useMemo(() => { if (!M || !T || kind === 'team') return new Map(); const L = LCL.formRank(M, T.key, was)[kind] as any[]; return new Map(L.map((r: any, i: number) => [r.p.key, { rank: i + 1, rating: r.rating }])); }, [M, T, kind, was]);
  const hist = useMemo(() => { const m = new Map<string, any[]>(); if (M && T && kind !== 'team') rows.forEach((r: any) => m.set(r.p.key, LCL.tableHistory(M, `${T.key}|${kind}`, r.p))); return m; }, [M, T, kind, rows]);
  const teamR = useMemo(() => M ? LCL.teamRankings(M) : {}, [M]);
  const [tf, setTf] = useState('T20');
  if (!M) return <Loading />;
  const dom = T?.cat === 'League';
  const mv = (r: any) => { const p = prev.get(r.p.key); return p ? p.rank - r.rank : null; };
  const dr = (r: any) => { const p = prev.get(r.p.key); return p ? r.rating - p.rating : null; };
  const shown = rows.filter((r: any) => !q || r.p.name.toLowerCase().includes(q.toLowerCase()));
  const top3 = shown.slice(0, 3);
  const movers = rows.filter((r: any) => (mv(r) ?? 0) !== 0);
  const up = movers.filter((r: any) => mv(r)! > 0).sort((a: any, b: any) => mv(b)! - mv(a)! || a.rank - b.rank).slice(0, 5);
  const down = movers.filter((r: any) => mv(r)! < 0).sort((a: any, b: any) => mv(a)! - mv(b)! || a.rank - b.rank).slice(0, 5);
  const fresh = rows.filter((r: any) => mv(r) == null).slice(0, 5);
  const what = kind === 'ar' ? 'all-rounders' : kind === 'bat' ? 'batters' : 'bowlers';
  return (
    <div className="space-y-5">
      <PageHead eyebrow={<Link to="/rankings/how" className="hover:underline">Player ratings, 0 to 1,000 · How rankings work ›</Link> as any} title="Rankings" sub="Who is in form now, for each international format and each domestic league. Recent matches count most.">
        <Seg label="Ranking type" value={kind} onChange={setKind} options={[['bat', 'Batting'], ['bowl', 'Bowling'], ['ar', 'All-rounder'], ['team', 'Teams']]} />
      </PageHead>
      {kind !== 'team' ? <>
        <div className="flex flex-wrap items-center gap-2">
          <Seg label="Format or league" value={T?.key || ''} onChange={setTk} options={tabs.map((x: any) => [x.key, x.label])} />
          <label className="relative ml-auto"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" /><input className="input h-10 w-56 pl-9" placeholder="Find a player" value={q} onChange={e => setQ(e.target.value)} /></label>
        </div>
        <div className={`card p-3 text-[12.5px] leading-relaxed ${live && isAdmin ? 'border-gold/60' : ''}`}>
          {live && isAdmin ? <><b className="text-gold">Admin preview:</b> live table with every match uploaded so far. Arrows compare with the published table (matches to {dfmt(W.asOf)}). Fans see the published table.</>
            : <>📅 Updated every <b>Tuesday at 10 PM</b> (India time) with matches up to the Saturday before. This table: matches to <b>{dfmt(W.asOf)}</b>, published {dfmt(W.published)}. <b className="text-pitch">▲</b>/<b className="text-red">▼</b> show places moved since the week before (to {dfmt(W.prev)}). Next update: <b>{dfmt(W.next)}</b>.</>}
          {isAdmin && <button className="btn-ghost btn-sm ml-2 !h-7" onClick={() => setLive(!live)}>{live ? 'Show published' : 'Preview live table'}</button>}
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-mute"><span>{T?.label} {dom ? 'league' : 'internationals'} · {rows.length} ranked {what}</span><ShareTop10 table={`${T?.label} ${kind === 'ar' ? 'all-rounders' : kind === 'bat' ? 'batting' : 'bowling'}`} rows={rows} move={mv} /></div>
        </div>
        {!q && top3.length === 3 && <div className="grid grid-cols-3 items-end gap-3">{[top3[1], top3[0], top3[2]].map((r: any, i: number) => <Link key={r.p.key} to={`/players/${r.p.slug}`} className={`card group flex flex-col items-center p-4 text-center transition hover:-translate-y-1 ${i === 1 ? 'border-gold/60 shadow-glow sm:p-6' : ''}`}>
          <span className={`mb-2 font-disp text-[15px] font-extrabold ${i === 1 ? 'text-gold' : 'text-mute'}`}>#{r.rank} <Move d={mv(r)} /></span>
          <Avatar p={r.p} size={i === 1 ? 84 : 62} className={i === 1 ? 'ring-4 ring-gold' : ''} />
          <div className="mt-2 w-full truncate font-semibold group-hover:text-gold">{r.p.name}</div>
          <div className="score text-[26px] text-gold">{r.rating}</div>{r.team && <div className="text-[11.5px] text-mute">{r.team.code}</div>}
        </Link>)}</div>}
        {!q && (up.length > 0 || down.length > 0 || fresh.length > 0) && <div className="grid gap-3 md:grid-cols-3">
          {[['📈 Biggest climbers', up, 'text-pitch'], ['📉 Biggest drops', down, 'text-red'], ['🆕 New in the table', fresh, 'text-sky-400']].map(([t, L, c]: any) => L.length > 0 && <div key={t} className="card p-3">
            <b className="text-[13px]">{t}</b>
            {L.map((r: any) => { const d = mv(r), x = dr(r); return <Link key={r.p.key} to={`/players/${r.p.slug}`} className="mt-1.5 flex items-center gap-2 text-[13px] hover:text-gold"><Avatar p={r.p} size={26} /><span className="min-w-0 flex-1 truncate">{r.p.name}</span>
              <span className="text-[11.5px] text-mute">#{r.rank}{d != null ? ` (was #${prev.get(r.p.key).rank})` : ''}</span>{d != null ? <b className={`w-10 text-right ${c}`}>{d > 0 ? '▲' : '▼'}{Math.abs(d)}</b> : <b className={`w-10 text-right ${c}`}>{r.rating}</b>}{x != null && <span className={`hidden w-12 text-right text-[11.5px] sm:block ${x > 0 ? 'text-pitch' : x < 0 ? 'text-red' : 'text-mute'}`}>{x > 0 ? '+' : x < 0 ? '−' : ''}{Math.abs(x)}</span>}</Link>; })}
          </div>)}
        </div>}
        <DataTable rowKey={(r: any) => r.p.key} rows={shown} limit={50} empty={kind === 'ar' ? 'All-rounder ratings need both a batting and a bowling rating of at least 200.' : 'No ranked players yet.'} cols={[
          { k: 'rk', h: '#', l: true, f: (r: any) => <span className="flex flex-col items-start leading-tight"><b className={r.rank <= 3 ? 'text-gold' : 'text-mute'}>{r.rank}</b><Move d={mv(r)} /></span>, v: (r: any) => -r.rank },
          { k: 'p', h: 'Player', l: true, f: (r: any) => <span className="flex items-center gap-2.5"><Avatar p={r.p} size={32} /><span className="min-w-0"><PlayerLink p={r.p} />{r.provisional && <span className="ml-1 text-[10.5px] text-mute">provisional</span>}{r.team && <span className="block text-[11px] text-mute sm:hidden">{r.team.code}</span>}</span></span> },
          { k: 't', h: 'Team', l: true, f: (r: any) => r.team ? <span className="flex items-center gap-1.5"><TeamBadge t={r.team} size={22} />{r.team.code}</span> : '–', hideSm: true },
          { k: 'rt', h: 'Rating', f: (r: any) => <span className="flex items-center justify-end gap-2"><span className="hidden h-1.5 w-20 rounded-full bg-card2 sm:block"><span className="block h-1.5 rounded-full bg-gold" style={{ width: `${r.rating / 10}%` }} /></span><b className="text-ink">{r.rating}</b></span>, v: (r: any) => r.rating },
          { k: 'dr', h: '±', f: (r: any) => { const x = dr(r); return x == null ? '–' : <span className={x > 0 ? 'text-pitch' : x < 0 ? 'text-red' : 'text-mute'}>{x > 0 ? '+' : x < 0 ? '−' : ''}{Math.abs(x)}</span>; }, v: (r: any) => dr(r) ?? -1e9 },
          { k: 'pw', h: 'Last wk', f: (r: any) => { const p = prev.get(r.p.key); return p ? `#${p.rank}` : '–'; }, v: (r: any) => -(prev.get(r.p.key)?.rank ?? 1e9), hideSm: true },
          ...(kind === 'ar' ? [{ k: 'b', h: 'Bat', f: (r: any) => r.bat, v: (r: any) => r.bat }, { k: 'w', h: 'Bowl', f: (r: any) => r.bowl, v: (r: any) => r.bowl }]
            : [{ k: 'i', h: 'Inns', f: (r: any) => r.inns, v: (r: any) => r.inns, hideSm: true }, { k: 'best', h: 'Best', f: (r: any) => <span title={`Last played ${dfmt(String(r.last).slice(0, 10))}`}>{r.best}</span>, v: (r: any) => r.best, hideSm: true },
              { k: 'ms', h: 'Missed', f: (r: any) => { const when = dom ? 'this season' : 'in the last 12 months';
                return !r.missed ? '–' : r.cut ? <span title={`${r.team ? r.team.name : 'His team'} played ${r.missed} of ${r.tg} matches without him ${when}. ${r.allowed} are free, so the rating is reduced by ${Math.round(r.cut * 100)}%`} className="text-red">{r.missed}/{r.tg} <span className="text-[10.5px]">(−{Math.round(r.cut * 100)}%)</span></span>
                : <span title={`Missed ${r.missed} of ${r.tg} ${when}: within the ${r.allowed} free, no reduction`} className="text-mute">{r.missed}/{r.tg}</span>; }, v: (r: any) => r.cut || 0, hideSm: true },
            ]),
          { k: 'tr', h: 'Trend', f: (r: any) => <Spark h={[...(hist.get(r.p.key) || []).filter((x: any) => x.d < W.asOf), { d: W.asOf, rating: r.rating }]} />, hideSm: true }
        ]} />
        {!q && T?.key === 'L:LCL' && <Link to="/week" className="card flex items-center justify-between p-3 text-[13px] hover:text-gold"><b>⭐ Team of the Week</b><span className="text-mute">Open →</span></Link>}
        <p className="text-[12px] text-mute">Every innings earns match points from its scorecard (runs adjusted for strike rate; wickets plus economy). Bigger matches count a little more, recent ones most. Fewer than 10 innings (batting) or 10 spells (bowling) scales that rating down; missing a few of his team's matches is normal. Leagues count only his team's current season (internationals: the last 12 months); the free share is what this table's regular players miss (always at least 1 match). Beyond that, every 10% of his team's matches missed takes 5% off, up to 30%. Ratings only change when his team plays. ± is the rating change since last week; Trend is the rating in each weekly table. <Link to="/rankings/how" className="text-gold">Full explanation ›</Link></p>
      </> : <>
        <Seg label="Format" value={tf} onChange={setTf} options={Object.keys(teamR).map(k => [k, fmtName(k)])} />
        {(teamR as any)[tf]?.length ? <DataTable rowKey={(r: any) => r.t.code} rows={(teamR as any)[tf]} cols={[
          { k: 'rk', h: '#', l: true, f: (r: any) => <b className={r.rank <= 3 ? 'text-gold' : 'text-mute'}>{r.rank}</b> },
          { k: 't', h: 'Team', l: true, f: (r: any) => <span className="flex items-center gap-2.5"><TeamBadge t={r.t} size={30} /><TeamLink t={r.t} className="font-semibold" />{r.inactive && <span className="text-[10.5px] text-mute">inactive</span>}</span> },
          { k: 'm', h: 'Matches', f: (r: any) => r.m.length ?? r.m }, { k: 'w', h: 'W', f: (r: any) => r.w }, { k: 'l', h: 'L', f: (r: any) => r.l },
          { k: 'pts', h: 'Points', f: (r: any) => n0(r.pts), hideSm: true }, { k: 'rt', h: 'Rating', f: (r: any) => <b className="text-ink">{(Math.round(r.rating * 100) / 100).toFixed(2)}</b>, v: (r: any) => r.rating }
        ]} /> : <Empty title="No team rankings for this format" />}
        <p className="text-[12px] text-mute">International team ratings from results over the ranking period, weighted towards recent matches. League teams are ranked by their tournament points tables.</p>
      </>}
    </div>
  );
}

// ---------------- statistics ----------------
const BOARDS: [string, string][] = [['runs', 'Most runs'], ['wkts', 'Most wickets'], ['hs', 'Highest scores'], ['bb', 'Best bowling figures'], ['six', 'Most sixes'], ['four', 'Most fours'], ['sr', 'Best strike rates'], ['avg', 'Best batting averages'], ['econ', 'Best economy'], ['career', 'Career records']];
export function Stats() {
  const { M } = useData();
  const [f, setF] = useState(ALL);
  const [b, setB] = useState('runs');
  const [q, setQ] = useState('');
  const agg = useMemo(() => M ? LCL.aggregate(M, { ...f, scorecards: true }) : [], [M, f]);
  const rec = useMemo(() => M && (b === 'hs' || b === 'bb') ? (() => {
    const ms = M.matches.filter((m: any) => (f.cat === 'all' || m._cat === f.cat) && (f.fmt === 'all' || m.format === f.fmt) && (f.tour === 'all' || m._tour.key === f.tour) && inPeriod(m.date, f.year || 'all', f.month || 'all'));
    const out: any[] = [];
    ms.forEach((m: any) => m.innings.forEach((inn: any) => {
      if (b === 'hs' && (f.team === 'all' || inn._team?.code === f.team)) inn.batting.forEach((e: any) => { if (!e.placeholder && e.r > 0) out.push({ e, inn, m }); });
      if (b === 'bb' && (f.team === 'all' || inn._opp?.code === f.team)) inn.bowling.forEach((e: any) => { if (e.w > 0) out.push({ e, inn, m }); });
    }));
    return b === 'hs' ? out.sort((x, y) => y.e.r - x.e.r || x.e.b - y.e.b) : out.sort((x, y) => y.e.w - x.e.w || x.e.r - y.e.r);
  })() : [], [M, f, b]);
  const career = useMemo(() => M && b === 'career' ? LCL.careerAgg(M, {}) : [], [M, b]);
  if (!M) return <Loading />;
  const ql = q.toLowerCase();
  const fp = (r: any) => !ql || r.p?.name.toLowerCase().includes(ql) || r.e?.name.toLowerCase().includes(ql);
  const pcol = { k: 'p', h: 'Player', l: true, f: (r: any) => <span className="flex items-center gap-2.5"><Avatar p={r.p} size={30} /><PlayerLink p={r.p} /></span> };
  // one tournament (or one team) has far fewer balls than a whole career: lower the qualifying minimums
  const MIN = f.tour !== 'all' || f.team !== 'all' ? { sr: 30, avg: 3, econ: 24 } : { sr: 100, avg: 10, econ: 60 };
  const board = (() => {
    const A = agg.filter(fp);
    switch (b) {
      case 'runs': return <DataTable rank rowKey={(r: any) => r.p.key} rows={A.filter((r: any) => r.bat.r > 0)} initial="r" cols={[pcol, { k: 'm', h: 'M', f: (r: any) => r.m, v: (r: any) => r.m }, { k: 'i', h: 'Inns', f: (r: any) => r.bat.inn }, { k: 'r', h: 'Runs', f: (r: any) => <b>{n0(r.bat.r)}</b>, v: (r: any) => r.bat.r }, { k: 'hs', h: 'HS', f: (r: any) => `${r.bat.hs}${r.bat.hsNo ? '*' : ''}`, v: (r: any) => r.bat.hs }, { k: 'a', h: 'Avg', f: (r: any) => fx(r.bat.avg, 1), v: (r: any) => r.bat.avg ?? -1 }, { k: 'sr', h: 'SR', f: (r: any) => fx(r.bat.sr, 1), v: (r: any) => r.bat.sr ?? -1 }, { k: '50', h: '50s', f: (r: any) => r.bat.f50, hideSm: true }, { k: '100', h: '100s', f: (r: any) => r.bat.f100, hideSm: true }]} />;
      case 'wkts': return <DataTable rank rowKey={(r: any) => r.p.key} rows={A.filter((r: any) => r.bowl.w > 0)} initial="w" cols={[pcol, { k: 'm', h: 'M', f: (r: any) => r.m }, { k: 'i', h: 'Inns', f: (r: any) => r.bowl.inn }, { k: 'w', h: 'Wkts', f: (r: any) => <b>{r.bowl.w}</b>, v: (r: any) => r.bowl.w }, { k: 'bb', h: 'Best', f: (r: any) => `${r.bowl.bw}/${r.bowl.br}` }, { k: 'a', h: 'Avg', f: (r: any) => fx(r.bowl.avg, 1), v: (r: any) => -(r.bowl.avg ?? 999) }, { k: 'e', h: 'Econ', f: (r: any) => fx(r.bowl.econ), v: (r: any) => -(r.bowl.econ ?? 99) }, { k: '5', h: '5w', f: (r: any) => r.bowl.w5, hideSm: true }]} />;
      case 'six': return <DataTable rank rowKey={(r: any) => r.p.key} rows={A.filter((r: any) => r.bat.s6 > 0)} initial="s" cols={[pcol, { k: 'i', h: 'Inns', f: (r: any) => r.bat.inn }, { k: 's', h: '6s', f: (r: any) => <b>{r.bat.s6}</b>, v: (r: any) => r.bat.s6 }, { k: 'r', h: 'Runs', f: (r: any) => n0(r.bat.r) }]} />;
      case 'four': return <DataTable rank rowKey={(r: any) => r.p.key} rows={A.filter((r: any) => r.bat.f4 > 0)} initial="s" cols={[pcol, { k: 'i', h: 'Inns', f: (r: any) => r.bat.inn }, { k: 's', h: '4s', f: (r: any) => <b>{r.bat.f4}</b>, v: (r: any) => r.bat.f4 }, { k: 'r', h: 'Runs', f: (r: any) => n0(r.bat.r) }]} />;
      case 'sr': return <><p className="text-[12.5px] text-mute">Minimum {MIN.sr} balls faced.</p><DataTable rank rowKey={(r: any) => r.p.key} rows={A.filter((r: any) => r.bat.b >= MIN.sr)} initial="sr" cols={[pcol, { k: 'r', h: 'Runs', f: (r: any) => n0(r.bat.r) }, { k: 'b', h: 'Balls', f: (r: any) => n0(r.bat.b) }, { k: 'sr', h: 'SR', f: (r: any) => <b>{fx(r.bat.sr, 1)}</b>, v: (r: any) => r.bat.sr }]} /></>;
      case 'avg': return <><p className="text-[12.5px] text-mute">Minimum {MIN.avg} innings.</p><DataTable rank rowKey={(r: any) => r.p.key} rows={A.filter((r: any) => r.bat.inn >= MIN.avg && r.bat.avg != null)} initial="a" cols={[pcol, { k: 'i', h: 'Inns', f: (r: any) => r.bat.inn }, { k: 'r', h: 'Runs', f: (r: any) => n0(r.bat.r) }, { k: 'a', h: 'Avg', f: (r: any) => <b>{fx(r.bat.avg, 2)}</b>, v: (r: any) => r.bat.avg }]} /></>;
      case 'econ': return <><p className="text-[12.5px] text-mute">Minimum {MIN.econ} balls bowled.</p><DataTable rank rowKey={(r: any) => r.p.key} rows={A.filter((r: any) => r.bowl.balls >= MIN.econ)} initial="e" cols={[pcol, { k: 'o', h: 'Overs', f: (r: any) => Math.floor(r.bowl.balls / 6) }, { k: 'w', h: 'Wkts', f: (r: any) => r.bowl.w }, { k: 'e', h: 'Econ', f: (r: any) => <b>{fx(r.bowl.econ)}</b>, v: (r: any) => -r.bowl.econ }]} /></>;
      case 'hs': return <DataTable rank rowKey={(_r: any, i) => String(i)} rows={rec.filter(fp).slice(0, 200)} cols={[{ k: 'p', h: 'Batter', l: true, f: (x: any) => { const p = M.players.get(M.canonKey(x.e.name, x.m.date)); return <span className="flex items-center gap-2.5"><Avatar p={p} size={30} /><PlayerLink p={p} name={x.e.name} /></span>; } }, { k: 'r', h: 'Score', f: (x: any) => <b>{x.e.r}{x.e.out ? '' : '*'}</b> }, { k: 'b', h: 'Balls', f: (x: any) => x.e.b }, { k: 'v', h: 'Against', l: true, f: (x: any) => x.inn._opp?.code || '', hideSm: true }, { k: 'd', h: 'Date', f: (x: any) => <Link className="link" to={`/matches/${encodeURIComponent(x.m.id)}`}>{dfmt(x.m.date)}</Link> }]} />;
      case 'bb': return <DataTable rank rowKey={(_r: any, i) => String(i)} rows={rec.filter(fp).slice(0, 200)} cols={[{ k: 'p', h: 'Bowler', l: true, f: (x: any) => { const p = M.players.get(M.canonKey(x.e.name, x.m.date)); return <span className="flex items-center gap-2.5"><Avatar p={p} size={30} /><PlayerLink p={p} name={x.e.name} /></span>; } }, { k: 'f', h: 'Figures', f: (x: any) => <b>{x.e.w}/{x.e.r}</b> }, { k: 'o', h: 'Overs', f: (x: any) => x.e.o }, { k: 'v', h: 'Against', l: true, f: (x: any) => x.inn._team?.code || '', hideSm: true }, { k: 'd', h: 'Date', f: (x: any) => <Link className="link" to={`/matches/${encodeURIComponent(x.m.id)}`}>{dfmt(x.m.date)}</Link> }]} />;
      case 'career': return <><p className="text-[12.5px] text-mute">All-time career totals, every match played (filters don’t apply).</p><DataTable rank rowKey={(r: any) => r.p.key} rows={career.filter(fp)} initial="r" cols={[pcol, { k: 'm', h: 'M', f: (r: any) => r.m, v: (r: any) => r.m }, { k: 'r', h: 'Runs', f: (r: any) => <b>{n0(r.bat.r)}</b>, v: (r: any) => r.bat.r }, { k: 'a', h: 'Avg', f: (r: any) => fx(r.bat.avg, 1), v: (r: any) => r.bat.avg ?? -1, hideSm: true }, { k: 'hs', h: 'HS', f: (r: any) => r.bat.hs, v: (r: any) => r.bat.hs }, { k: 'w', h: 'Wkts', f: (r: any) => <b>{r.bowl.w}</b>, v: (r: any) => r.bowl.w }, { k: 'bb', h: 'Best', f: (r: any) => `${r.bowl.bw}/${r.bowl.br}`, hideSm: true }, { k: 'pm', h: 'POTM', f: (r: any) => r.potm, v: (r: any) => r.potm }]} /></>;
    }
    return null;
  })();
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Leaderboards" title="Statistics" sub="Every batting and bowling leaderboard, filtered by tournament, season, team, player and format. Tap a column to sort." />
      <div className="hscroll-hint no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:flex-wrap sm:px-0 sm:![mask-image:none] sm:![-webkit-mask-image:none]">{BOARDS.map(([k, l]) => <button key={k} onClick={() => setB(k)} className={`chip !h-9 !px-3.5 !text-[12.5px] ${b === k ? '!bg-gold !text-[#1a1203] !border-gold' : ''}`}>{l}</button>)}</div>
      <div className="flex flex-wrap items-center gap-2">{b !== 'career' && <Filters f={f} set={setF} />}<label className="relative ml-auto"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" /><input className="input h-10 w-52 pl-9" placeholder="Filter by player" value={q} onChange={e => setQ(e.target.value)} /></label></div>
      <Section title={BOARDS.find(x => x[0] === b)![1]}>{board}</Section>
      {b !== 'career' && b !== 'hs' && b !== 'bb' && <p className="text-[11.5px] text-mute">Counted from uploaded match scorecards only. LCL = Club-format scorecards, The Hundred = 100-ball scorecards; Leagues = both. Player profiles show official STUMPS career totals, which also include older matches without a scorecard.</p>}
    </div>
  );
}

export function Records() {
  const { M } = useData();
  const [f, setF] = useState(ALL);
  const rec = useMemo(() => M ? LCL.records(M, f) : null, [M, f]);
  const hats = useMemo(() => M ? LCL.hatTricks(M).slice().reverse() : [], [M]);
  if (!M || !rec) return <Loading />;
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Record book" title="Records" sub="The best individual and team performances in LCL scorecards. Filter by format, tournament or team." />
      <Filters f={f} set={setF} />
      <RecordGrid rec={rec} />
      {rec.topPartnerships?.length > 0 && <Section title="Highest partnerships"><div className="card divide-y divide-line/70">{rec.topPartnerships.map((pt: any, i: number) => <Link key={i} to={`/matches/${encodeURIComponent(pt.inn._m.id)}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-card2"><span className="w-12 text-[12px] font-semibold text-mute">{pt.wkt}{['st', 'nd', 'rd'][pt.wkt - 1] || 'th'} wkt</span><span className="flex-1 text-[13.5px]">{pt.a?.name} & {pt.b?.name} <span className="text-mute">· {pt.inn._team.code} · {dfmt(pt.inn._m.date)}</span></span><span className="score text-[22px]">{pt.runs}{pt.unbroken ? '*' : ''}</span></Link>)}</div></Section>}
      <Section title={`Hat-tricks (${hats.length})`}>{hats.length ? <div className="grid gap-2 sm:grid-cols-2">{hats.map((h: any, i: number) => <Link key={i} to={`/matches/${encodeURIComponent(h.m.id)}`} className="card flex items-center gap-3 p-3 hover:border-gold/50"><Avatar p={h.p} name={h.name} size={36} /><div className="min-w-0 flex-1"><div className="truncate font-semibold">{h.p?.name || h.name}{h.len > 3 ? ` · ${h.len} in a row` : ''}</div><div className="truncate text-[12px] text-mute">{h.victims.join(', ')} · {h.tour.name} · {dfmt(h.date)}</div></div></Link>)}</div> : <Empty title="No hat-tricks yet" />}</Section>
    </div>
  );
}
