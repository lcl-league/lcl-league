import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Trophy, MapPin, Coins, Calendar, Hash, Award, Star } from 'lucide-react';
import { LCL, P, oversOf, resultText, teamScore, useData } from '../lib/data';
import { fmtName, FORMATS, toursByDate } from '../lib/hooks';
import { dfmt, fx, plural } from '../lib/format';
import { Avatar, DataTable, Empty, LiveDot, Loading, PageHead, Pill, PlayerLink, Section, Seg, TeamBadge, TeamLink } from '../components/ui';
import { FixtureCard, MatchCard } from '../components/cards';
import { Commentary } from '../components/Commentary';
import MatchCharts, { hasCharts } from '../components/MatchCharts';
import { ShareResultButton } from '../components/ShareCard';

type F = { cat: string; fmt: string; tour: string; team: string };
export function Filters({ f, set, show = ['cat', 'fmt', 'tour', 'team'] }: { f: F; set: (f: F) => void; show?: (keyof F)[] }) {
  const { M } = useData();
  const tours = useMemo(() => M ? toursByDate(M).filter((t: any) => (f.cat === 'all' || t.category === f.cat)) : [], [M, f.cat]);
  const teams = useMemo(() => {
    if (!M) return [];
    // with a tournament picked, only the teams that played in it
    const inTour = f.tour === 'all' ? null : new Set(M.matches.filter((m: any) => m._tour?.key === f.tour).flatMap((m: any) => m._teams.map((t: any) => t.code)));
    return [...M.teams.values()].filter((t: any) => (f.cat === 'all' || t.category === f.cat) && (!inTour || inTour.has(t.code))).sort((a: any, b: any) => a.name.localeCompare(b.name));
  }, [M, f.cat, f.tour]);
  return (
    <div className="flex flex-wrap gap-2">
      {show.includes('cat') && <select aria-label="Category" className="select" value={f.cat} onChange={e => set({ ...f, cat: e.target.value, tour: 'all', team: 'all' })}><option value="all">All cricket</option><option value="International">International</option><option value="Domestic">Leagues (LCL, Hundred)</option></select>}
      {show.includes('fmt') && <select aria-label="Format" className="select" value={f.fmt} onChange={e => set({ ...f, fmt: e.target.value })}><option value="all">All formats</option>{FORMATS.map(x => <option key={x} value={x}>{fmtName(x)}</option>)}</select>}
      {show.includes('tour') && <select aria-label="Tournament" className="select max-w-[240px]" value={f.tour} onChange={e => set({ ...f, tour: e.target.value, team: 'all' })}><option value="all">All tournaments</option>{tours.map((t: any) => <option key={t.key} value={t.key}>{t.name}</option>)}</select>}
      {show.includes('team') && <select aria-label="Team" className="select max-w-[200px]" value={f.team} onChange={e => set({ ...f, team: e.target.value })}><option value="all">All teams</option>{teams.map((t: any) => <option key={t.code} value={t.code}>{t.name}</option>)}</select>}
      {Object.values(f).some(v => v !== 'all') && <button className="btn-ghost btn-sm" onClick={() => set({ cat: 'all', fmt: 'all', tour: 'all', team: 'all' })}>Clear</button>}
    </div>
  );
}
export const ALL: F = { cat: 'all', fmt: 'all', tour: 'all', team: 'all' };

export default function Matches() {
  const { M, fixtures } = useData();
  const [sp, setSp] = useSearchParams();
  const view = (sp.get('view') || 'results') as 'live' | 'upcoming' | 'results';
  const [f, setF] = useState<F>(ALL);
  const [n, setN] = useState(24);
  const ms = useMemo(() => M ? M.matches.filter((m: any) => (f.cat === 'all' || m._cat === f.cat) && (f.fmt === 'all' || m.format === f.fmt) && (f.tour === 'all' || m._tour.key === f.tour) && (f.team === 'all' || m._teams.some((t: any) => t.code === f.team))).slice().reverse() : [], [M, f]);
  if (!M) return <Loading />;
  const live = fixtures.filter(x => x.status === 'live' || x.status === 'awaiting');
  const up = fixtures.filter(x => x.status === 'upcoming' && (f.team === 'all' || x.A.code === f.team || x.B.code === f.team));
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Fixtures & results" title="Matches" sub={`${M.matches.length.toLocaleString()} matches since 2020, every one with its result — most with a full scorecard.`}>
        <Seg label="Match list" value={view} onChange={v => setSp({ view: v })} options={[['live', <span className="flex items-center gap-1.5">{live.length > 0 && <LiveDot />}Live</span>], ['upcoming', `Upcoming (${fixtures.filter(x => x.status === 'upcoming').length})`], ['results', 'Completed']]} />
      </PageHead>
      {view === 'live' && (live.length ? <div className="grid gap-3 md:grid-cols-2">{live.map(x => <FixtureCard key={x.id} f={x} />)}</div>
        : <Empty title="No match in progress right now" icon="📡">LCL matches are scored live and the scorecard is added after each game. Matches show here while they are being played.</Empty>)}
      {view === 'upcoming' && <>
        <Filters f={f} set={setF} show={['team']} />
        {up.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 stagger">{up.map(x => <FixtureCard key={x.id} f={x} />)}</div> : <Empty title="No upcoming fixtures" icon="📅" />}
      </>}
      {view === 'results' && <>
        <Filters f={f} set={x => { setF(x); setN(24); }} />
        <div className="text-[13px] text-mute">{plural(ms.length, 'match', 'matches')}</div>
        {ms.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{ms.slice(0, n).map((m: any) => <MatchCard key={m.id} m={m} />)}</div> : <Empty title="No matches for these filters" />}
        {ms.length > n && <div className="text-center"><button className="btn-ghost" onClick={() => setN(n + 24)}>Load more</button></div>}
      </>}
    </div>
  );
}

export function Live() {
  const { M, fixtures } = useData();
  if (!M) return <Loading />;
  const live = fixtures.filter(x => x.status === 'live'), wait = fixtures.filter(x => x.status === 'awaiting');
  const next = fixtures.filter(x => x.status === 'upcoming').slice(0, 4);
  return (
    <div className="space-y-6">
      <PageHead eyebrow="Match centre" title={<span className="flex items-center gap-3">Live scores {live.length > 0 && <span className="inline-flex items-center gap-2 rounded-full bg-red px-3 py-1 text-[14px] tracking-wider"><span className="h-2 w-2 rounded-full bg-white animate-pulseDot" />{live.length} LIVE</span>}</span>}
        sub="LCL matches are scored live. A match shows as in progress from its start time, and its full scorecard appears here once the match report is uploaded — usually the same night." />
      <Section title="In progress">{live.length ? <div className="grid gap-3 md:grid-cols-2">{live.map(x => <FixtureCard key={x.id} f={x} />)}</div> : <Empty title="No match being played right now" icon="📡">{next[0]?.start ? `Next: ${next[0].A.name} v ${next[0].B.name}, ${dfmt(next[0].date)}.` : ''}</Empty>}</Section>
      {wait.length > 0 && <Section title="Finished — scorecard to come"><div className="grid gap-3 md:grid-cols-2">{wait.map(x => <FixtureCard key={x.id} f={x} />)}</div></Section>}
      <Section title="Coming up"><div className="grid gap-3 md:grid-cols-2">{next.map(x => <FixtureCard key={x.id} f={x} />)}</div></Section>
      <Section title="Just finished"><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{M.matches.slice(-3).reverse().map((m: any) => <MatchCard key={m.id} m={m} />)}</div></Section>
    </div>
  );
}

// ---------------- match details ----------------
export function MatchDetail() {
  const { id = '' } = useParams();
  const { M } = useData();
  const [tab, setTab] = useState<'summary' | 'scorecard' | 'commentary' | 'charts' | 'partnerships' | 'fow' | 'info'>('summary');
  const [inn, setInn] = useState(0);
  if (!M) return <Loading />;
  const m = M.byId.get(decodeURIComponent(id));
  if (!m) return <Empty title="Match not found">It may have been renamed. Try the match list.</Empty>;
  const [a, b] = m._teams;
  const I = m.innings[inn];
  const potm = m.potm ? P(M, m.potm, m.date) : null;
  const hats = LCL.hatTricks(M).filter((h: any) => h.m === m);
  const hasParts = LCL.PARTNERSHIP_FORMATS.includes(m.format);
  const tabs: [typeof tab, string][] = [['summary', 'Summary'], ['scorecard', 'Scorecard'], ['commentary', 'Commentary'], ...(hasCharts(m) ? [['charts', 'Charts']] as [typeof tab, string][] : []), ...(hasParts ? [['partnerships', 'Partnerships']] as [typeof tab, string][] : []), ['fow', 'Fall of wickets'], ['info', 'Match info']];
  const innTabs = !m.lite && m.innings.length > 1 && (tab === 'scorecard' || tab === 'partnerships' || tab === 'fow' || tab === 'commentary') && (
    <Seg label="Innings" value={String(inn)} onChange={v => setInn(+v)} options={m.innings.map((x: any, k: number) => [String(k), `${x._team.code}${m.format === 'Test' ? (k < 2 ? ' 1st' : ' 2nd') : ''} · ${x.total}/${x.wkts}`])} />
  );
  const tops = m.innings.map((x: any) => ({
    inn: x,
    bat: (x.batting || []).filter((e: any) => !e.placeholder).sort((p: any, q: any) => q.r - p.r || p.b - q.b).slice(0, 2),
    bowl: (x.bowling || []).filter((e: any) => e.w > 0).sort((p: any, q: any) => q.w - p.w || p.r - q.r).slice(0, 2)
  }));

  return (
    <div className="space-y-5">
      {/* scoreboard */}
      <section className="relative overflow-hidden rounded-3xl hero-navy p-5 sm:p-7 shadow-glass">
        <div className="relative">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-white/65">
            <Link to={`/tournaments/${m._tour.key}`} className="font-semibold uppercase tracking-wider hover:text-gold">{m._tour.name}{m.title ? ` · ${m.title}` : ''}</Link>
            <span className="flex items-center gap-2"><Pill tone="gold">{m.format === 'Club' ? (m._tour.league || 'League') : fmtName(m.format)}</Pill>{dfmt(m.date)}</span>
          </div>
          {/* phones: one team per row */}
          <div className="mt-4 space-y-2.5 sm:hidden">
            {[a, b].map((t: any) => t && <div key={t.code} className="flex items-center gap-3">
              <TeamBadge t={t} size={44} />
              <div className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${m._winner === t ? 'text-white' : 'text-white/70'}`}>{t.name}</div>
              <div className="text-right"><div className={`score text-[30px] leading-none ${m._winner === t ? 'text-white' : 'text-white/70'}`}>{teamScore(m, t)}</div><div className="text-[11.5px] text-white/55">{oversOf(m, t)}</div></div>
            </div>)}
          </div>
          <div className="mt-5 hidden grid-cols-[1fr_auto_1fr] items-center gap-3 sm:grid">
            {[a, b].map((t: any, k: number) => t && <div key={t.code} className={`flex items-center gap-3 ${k ? 'flex-row-reverse text-right' : ''} ${k ? 'order-3' : ''}`}>
              <TeamBadge t={t} size={56} />
              <div className="min-w-0"><div className={`truncate text-[14px] font-semibold ${m._winner === t ? 'text-white' : 'text-white/70'}`}>{t.name}</div>
                <div className={`score text-[34px] sm:text-[44px] leading-none ${m._winner === t ? 'text-white' : 'text-white/70'}`}>{teamScore(m, t)}</div>
                <div className="text-[12px] text-white/55">{oversOf(m, t)}</div></div>
            </div>)}
            <div className="order-2 text-center score text-[20px] text-white/40">VS</div>
          </div>
          <div className="mt-5 rounded-xl bg-white/[.07] px-4 py-2.5 text-center text-[14px] font-semibold text-gold">{resultText(m)}</div>
          {!m.lite && <div className="mt-3 flex justify-center"><ShareResultButton M={M} m={m} /></div>}
        </div>
      </section>

      <div className="seg w-full" role="tablist">{tabs.map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
      {innTabs}
      {m.lite && tab !== 'info' && tab !== 'summary' && <Empty title="Result only for this match" icon="📄">This match came from an older record, which keeps team scores but not the full scorecard.</Empty>}

      {tab === 'summary' && <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {!m.lite && tops.map((x: any, k: number) => <div key={k} className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5"><span className="flex items-center gap-2 font-semibold"><TeamBadge t={x.inn._team} size={24} />{x.inn._team.name}</span><span className="score text-[22px]">{x.inn.total}/{x.inn.wkts} <span className="text-[13px] font-sans text-mute">({x.inn.overs} ov)</span></span></div>
            <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-line/70">
              <div className="p-3 space-y-2">{x.bat.map((e: any, i: number) => <div key={i} className="flex items-center gap-2"><Avatar p={P(M, e.name, m.date)} size={30} /><PlayerLink p={P(M, e.name, m.date)} name={e.name} className="flex-1 truncate text-[13.5px]" /><span className="score text-[19px]">{e.r}{e.out ? '' : '*'}</span><span className="text-[11px] text-mute">({e.b})</span></div>)}</div>
              <div className="p-3 space-y-2">{x.bowl.map((e: any, i: number) => <div key={i} className="flex items-center gap-2"><Avatar p={P(M, e.name, m.date)} size={30} /><PlayerLink p={P(M, e.name, m.date)} name={e.name} className="flex-1 truncate text-[13.5px]" /><span className="score text-[19px]">{e.w}/{e.r}</span><span className="text-[11px] text-mute">({e.o})</span></div>)}{!x.bowl.length && <div className="text-[12.5px] text-mute">No wickets</div>}</div>
            </div>
          </div>)}
          {hats.map((h: any, i: number) => <div key={i} className="card card-pad border-gold/40 bg-gold/10 text-[14px]"><b className="text-gold">Hat-trick!</b> <PlayerLink p={h.p} name={h.name} /> took {h.victims.join(', ')} with consecutive deliveries.</div>)}
        </div>
        <div className="space-y-4">
          <div className="card card-pad text-center">
            <div className="eyebrow">Player of the Match</div>
            {potm ? <Link to={`/players/${potm.slug}`} className="mt-3 flex flex-col items-center gap-2"><Avatar p={potm} size={84} className="ring-4" /><span className="font-disp text-[24px] font-bold uppercase">{potm.name}</span></Link> : <p className="mt-2 text-[13px] text-mute">{m.potm || 'Not recorded for this match'}</p>}
          </div>
          <InfoList m={m} />
        </div>
      </div>}

      {tab === 'scorecard' && I && !m.lite && <Scorecard m={m} I={I} />}
      {tab === 'charts' && <MatchCharts m={m} />}
      {tab === 'commentary' && !m.lite && <div className="space-y-4">
        {I && I.overSeq && <div className="card card-pad space-y-2">
          <div className="text-[13px] text-mute mb-1">Over by over</div>
          {I.overSeq.map((o: string[], k: number) => <div key={k} className="flex items-center gap-3 border-b border-line/60 pb-2"><span className="w-16 text-[12px] font-semibold text-mute">Over {k + 1}</span><span className="flex flex-1 flex-wrap gap-1">{o.map((t, j) => <span key={j} className={`grid h-7 min-w-7 place-items-center rounded-full px-1.5 text-[12px] font-bold ${/^W$/i.test(t) ? 'bg-red text-white' : t === '6' ? 'bg-gold text-[#1a1203]' : t === '4' ? 'bg-blue text-white' : 'bg-card2 text-sub'}`}>{t === '0' ? '•' : t}</span>)}</span><span className="score text-[18px]">{o.reduce((s, t) => s + (/^\d+$/.test(t) ? +t : 0), 0)}</span></div>)}
        </div>}
        <Commentary m={m} />
      </div>}
      {tab === 'partnerships' && I && !m.lite && <Partnerships I={I} />}
      {tab === 'fow' && I && !m.lite && (I.fow.length ? <div className="card overflow-hidden"><table className="tbl"><thead><tr><th className="l">Wicket</th><th className="l">Batter</th><th>Score</th><th>Over</th></tr></thead><tbody>
        {I.fow.map((x: any) => { const p = P(M, x.name, m.date); return <tr key={x.wkt}><td className="l font-semibold">{x.wkt}</td><td className="l"><PlayerLink p={p} name={x.name} /></td><td className="font-semibold">{x.score}-{x.wkt}</td><td>{x.over}</td></tr>; })}
      </tbody></table></div> : <Empty title="No wickets fell in this innings" />)}
      {tab === 'info' && <InfoList m={m} />}
    </div>
  );
}

function InfoList({ m }: { m: any }) {
  const { M } = useData();
  const rows: [any, string, any][] = [
    [Trophy, 'Tournament', <Link to={`/tournaments/${m._tour.key}`} className="link">{m._tour.name}</Link>],
    [Hash, 'Match', m.title || '–'],
    [Calendar, 'Date', dfmt(m.date)],
    [Award, 'Format', `${m.format === 'Club' ? (m._tour.league || 'League') : fmtName(m.format)}${m.oversLimit ? ` · ${m.oversLimit} overs` : ''}`],
    [Coins, 'Toss', m.toss ? `${LCL.teamInfo(m.toss.team, M.cfg).name}, chose to ${m.toss.decision}` : (m.tossText || '–')],
    [MapPin, 'Venue', m.venue || '–'],
    [Star, 'Source', /^h-/.test(m.id) ? 'Result only' : `Match report · ID ${m.id}`]
  ];
  return <div className="card divide-y divide-line/70">{rows.map(([I, l, v]) => <div key={l} className="flex items-center gap-3 px-4 py-3 text-[13.5px]"><I size={16} className="text-gold shrink-0" /><span className="w-24 shrink-0 text-mute">{l}</span><span className="min-w-0 flex-1 font-medium">{v}</span></div>)}</div>;
}

function Scorecard({ m, I }: { m: any; I: any }) {
  const { M } = useData();
  const bat = I.batting.filter((e: any) => !e.placeholder);
  const topB = [...bat].sort((x: any, y: any) => y.r - x.r)[0], topW = [...I.bowling].sort((x: any, y: any) => y.w - x.w || x.r - y.r)[0];
  return (
    <div className="space-y-4">
      <Section title={<span className="flex items-center gap-2"><TeamBadge t={I._team} size={30} />{I._team.name} batting</span>} action={<span className="score text-[26px]">{I.total}/{I.wkts} <span className="text-[13px] font-sans text-mute">{I.overs} ov · RR {fx(I.total / (I.balls / 6))}</span></span>}>
        <DataTable rowKey={(e: any, i) => e.name + i} rows={bat} cols={[
          { k: 'n', h: 'Batter', l: true, f: (e: any) => { const p = P(M, e.name, m.date); return <span className="flex items-center gap-2.5 py-0.5"><Avatar p={p} size={30} /><span className="min-w-0"><span className="flex items-center gap-1"><PlayerLink p={p} name={e.name} />{e.captain && <span className="text-[11px] text-mute">(c)</span>}{e.keeper && <span className="text-[11px] text-mute">(wk)</span>}{e === topB && e.r > 0 && <Star size={12} className="text-gold fill-gold" />}</span><span className="block max-w-[220px] truncate text-[11.5px] text-mute">{e.dis}</span></span></span>; } },
          { k: 'r', h: 'R', f: (e: any) => <b className="text-ink">{e.r}</b>, v: (e: any) => e.r }, { k: 'b', h: 'B', f: (e: any) => e.b, v: (e: any) => e.b },
          { k: '4', h: '4s', f: (e: any) => e.f4, v: (e: any) => e.f4 }, { k: '6', h: '6s', f: (e: any) => e.s6, v: (e: any) => e.s6 },
          { k: 'sr', h: 'SR', f: (e: any) => e.b ? fx(e.r / e.b * 100, 1) : '–', v: (e: any) => e.b ? e.r / e.b : -1 }
        ]} />
        <div className="text-[12.5px] text-mute">Extras {I.extras}{I.extrasText ? ` (${I.extrasText})` : ''} · Total <b className="text-ink">{I.total}/{I.wkts}</b> in {I.overs} overs</div>
      </Section>
      <Section title={`${I._opp ? I._opp.name : ''} bowling`}>
        <DataTable rowKey={(e: any, i) => e.name + i} rows={I.bowling} cols={[
          { k: 'n', h: 'Bowler', l: true, f: (e: any) => { const p = P(M, e.name, m.date); return <span className="flex items-center gap-2.5"><Avatar p={p} size={30} /><PlayerLink p={p} name={e.name} />{e === topW && e.w > 0 && <Star size={12} className="text-gold fill-gold" />}</span>; } },
          { k: 'o', h: 'O', f: (e: any) => e.o }, { k: 'm', h: 'M', f: (e: any) => e.m }, { k: 'r', h: 'R', f: (e: any) => e.r, v: (e: any) => e.r },
          { k: 'w', h: 'W', f: (e: any) => <b className="text-ink">{e.w}</b>, v: (e: any) => e.w },
          { k: 'ec', h: 'Econ', f: (e: any) => e.balls ? fx(e.r / (e.balls / 6)) : '–', v: (e: any) => e.balls ? -e.r / e.balls : -99 },
          { k: 'd', h: 'Dots', f: (e: any) => e.dots, hideSm: true }, { k: 'wd', h: 'Wd', f: (e: any) => e.wd, hideSm: true }, { k: 'nb', h: 'NB', f: (e: any) => e.nb, hideSm: true }
        ]} />
      </Section>
    </div>
  );
}

function Partnerships({ I }: { I: any }) {
  const { M } = useData();
  const parts = LCL.partnerships(I);
  if (!parts.length) return <Empty title="No partnerships for this innings" />;
  const max = Math.max(...parts.map((p: any) => p.runs), 1);
  return <div className="card card-pad space-y-3">{parts.map((p: any, i: number) => <div key={i}>
    <div className="flex items-center justify-between text-[13px]"><span><span className="mr-2 font-semibold text-mute">{p.wkt}{['st', 'nd', 'rd'][p.wkt - 1] || 'th'} wkt</span>{p.a ? <><PlayerLink p={P(M, p.a.name, I._m.date)} name={p.a.name} /> & <PlayerLink p={P(M, p.b.name, I._m.date)} name={p.b.name} /></> : '–'}</span><span className="score text-[18px]">{p.runs}{p.unbroken ? '*' : ''} <span className="text-[12px] font-sans text-mute">({p.balls})</span></span></div>
    <div className="mt-1 h-2 rounded-full bg-card2"><div className="h-2 rounded-full bg-gradient-to-r from-blue to-pitch" style={{ width: `${p.runs / max * 100}%` }} /></div>
  </div>)}</div>;
}
