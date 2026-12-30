import PointsRace from '../components/PointsRace';
import { useLocks } from '../lib/extras';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Trophy, Calendar, Users, Award } from 'lucide-react';
import { LCL, P, useData } from '../lib/data';
import { firstDate, lastDate, toursByDate, useSeasonLeaders } from '../lib/hooks';
import { dfmt, fx, n0 } from '../lib/format';
import { Avatar, DataTable, Empty, FormStrip, Loading, PageHead, Pill, PlayerLink, Section, Seg, TeamBadge, TeamLink } from '../components/ui';
import { FixtureCard, MatchCard } from '../components/cards';

export default function Tournaments() {
  const { M, fixtures } = useData();
  const [cat, setCat] = useState<'all' | 'Domestic' | 'International'>('all');
  const [q, setQ] = useState(''), [ny, setNy] = useState(1);
  const list = useMemo(() => M ? toursByDate(M).filter((t: any) => (cat === 'all' || t.category === cat) && (!q || t.name.toLowerCase().includes(q.toLowerCase()))) : [], [M, cat, q]);
  if (!M) return <Loading />;
  const live = new Set(fixtures.filter(f => f.status !== 'done' && f.T).map(f => f.T.key));
  const years = [...new Set(list.map((t: any) => lastDate(t).slice(0, 4)))];
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Competitions" title="Tournaments" sub={`${M.tours.size} tournaments and series since 2020 — leagues, World Cups and bilateral series.`}>
        <div className="flex flex-wrap gap-2"><Seg label="Category" value={cat} onChange={setCat} options={[['all', 'All'], ['Domestic', 'Leagues'], ['International', 'International']]} /><input className="input h-10 max-w-[240px] !bg-white/10 !border-white/20 !text-white placeholder:!text-white/50" placeholder="Search tournaments" value={q} onChange={e => setQ(e.target.value)} /></div>
      </PageHead>
      {years.slice(0, q ? 99 : ny).map(y => <Section key={y} title={y}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.filter((t: any) => lastDate(t).slice(0, 4) === y).map((t: any) => <Link key={t.key} to={`/tournaments/${t.key}`} className="card card-pad group block transition hover:-translate-y-0.5 hover:border-gold/50">
          <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold uppercase tracking-wider text-mute">{t.category === 'Domestic' ? (t.league || 'League') : t.type || 'International'}</span>{live.has(t.key) ? <Pill tone="live">Ongoing</Pill> : t.tier === 1 ? <Pill tone="gold">Tier 1</Pill> : <Pill>Tier {t.tier}</Pill>}</div>
          <div className="mt-1.5 font-disp text-[21px] font-bold uppercase leading-tight group-hover:text-gold">{t.name}</div>
          <div className="mt-1 text-[12px] text-mute">{dfmt(firstDate(t))} – {dfmt(lastDate(t))} · {t.matches.length} matches</div>
          {t._champ && <div className="mt-2 flex items-center gap-2 text-[13px] font-semibold"><Trophy size={14} className="text-gold" />{t._champ.name}</div>}
        </Link>)}</div>
      </Section>)}
      {!q && years.length > ny && <button className="btn-ghost w-full" onClick={() => setNy(ny + 2)}>Show earlier years ({years.slice(ny).join(', ')})</button>}
      {!list.length && <Empty title="No tournaments match" />}
    </div>
  );
}

export function TournamentPage() {
  const { L: locksL } = useLocks();
  const { key = '' } = useParams();
  const { M, fixtures } = useData();
  const [tab, setTab] = useState<'overview' | 'table' | 'fixtures' | 'results' | 'stats' | 'records' | 'awards' | 'history'>('overview');
  const t = M ? M.tours.get(key) : null;
  const L = useSeasonLeaders(t || null);
  const d = useMemo(() => {
    if (!M || !t) return null;
    return { table: LCL.pointsTable(M, t), awards: LCL.awards(M, t), rec: LCL.records(M, { tour: t.key }), teams: [...new Set(t.matches.flatMap((m: any) => m._teams))],
      editions: [...M.tours.values()].filter((x: any) => x.competition === t.competition).sort((a: any, b: any) => lastDate(b).localeCompare(lastDate(a))) };
  }, [M, t]);
  if (!M) return <Loading />;
  if (!t || !d) return <Empty title="Tournament not found" />;
  const fx_ = fixtures.filter(f => f.T === t && f.status !== 'done');
  const final = t.matches.find((m: any) => m._final);
  const tabs: [typeof tab, string][] = [['overview', 'Overview'], ['table', 'Points table'], ['fixtures', `Fixtures${fx_.length ? ` (${fx_.length})` : ''}`], ['results', 'Results'], ['stats', 'Player stats'], ['records', 'Records'], ['awards', 'Awards'], ['history', 'Champions']];

  const locked = !!locksL?.some(x => x.tour_key === t.key);
  return (
    <div className="space-y-5">
      <PageHead eyebrow={`${t.category === 'Domestic' ? (t.league || 'League') : 'International'} · Tier ${t.tier}`} title={t.name}
        sub={<span className="flex flex-wrap gap-x-4 gap-y-1"><span className="flex items-center gap-1.5"><Calendar size={14} />{dfmt(firstDate(t))} – {dfmt(lastDate(t))}</span><span className="flex items-center gap-1.5"><Users size={14} />{d.teams.length} teams</span><span>{t.matches.length} matches played</span>{t._champ && <span className="flex items-center gap-1.5 font-semibold text-gold"><Trophy size={14} />Champions: {t._champ.name}</span>}{locked && <span className="flex items-center gap-1.5 font-semibold text-pitch" title="Finished season: its scorecards and records can no longer change">🔒 Records locked</span>}</span>} />
      <div className="seg w-full">{tabs.map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>

      {tab === 'overview' && <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {final && <Section title="Final"><MatchCard m={final} /></Section>}
          {fx_[0] && <Section title="Next match"><FixtureCard f={fx_[0]} /></Section>}
          <Section title="Participating teams"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{d.teams.map((x: any) => <Link key={x.code} to={`/teams/${x.id}`} className="card flex items-center gap-2.5 p-3 hover:border-gold/50"><TeamBadge t={x} size={34} /><span className="truncate text-[13.5px] font-semibold">{x.name}</span></Link>)}</div></Section>
          <Section title="Latest results"><div className="grid gap-3 md:grid-cols-2">{t.matches.slice(-4).reverse().map((m: any) => <MatchCard key={m.id} m={m} />)}</div></Section>
        </div>
        <div className="space-y-4">
          <MiniLeader title="Most runs" rows={L.runs.slice(0, 5)} v={(r: any) => r.bat.r} />
          <MiniLeader title="Most wickets" rows={L.wkts.slice(0, 5)} v={(r: any) => r.bowl.w} />
          <MiniLeader title="Most sixes" rows={L.six.slice(0, 5)} v={(r: any) => r.bat.s6} />
        </div>
      </div>}

      {tab === 'table' && (d.table.length ? <div className="card overflow-hidden"><div className="overflow-x-auto no-scrollbar"><table className="tbl">
        <thead><tr><th className="l w-8">#</th><th className="l">Team</th><th>P</th><th>W</th><th>L</th><th>T/NR</th><th>NRR</th><th>Pts</th><th className="hidden sm:table-cell">Form</th></tr></thead>
        <tbody>{d.table.map((r: any, i: number) => <tr key={r.t.code}><td className="l font-semibold text-mute">{i + 1}</td><td className="l"><span className="flex items-center gap-2"><TeamBadge t={r.t} size={28} /><TeamLink t={r.t} className="font-semibold" /></span></td><td>{r.p}</td><td>{r.w}</td><td>{r.l}</td><td>{r.ti + r.nr + r.d}</td><td>{r.nrr == null ? '–' : (r.nrr > 0 ? '+' : '') + r.nrr.toFixed(3)}</td><td className="font-bold text-ink">{r.pct != null ? `${(r.pct * 100).toFixed(1)}%` : r.pts}</td><td className="hidden sm:table-cell"><FormStrip form={r.form} /></td></tr>)}</tbody>
      </table></div><div className="border-t border-line px-4 py-2 text-[11.5px] text-mute">League matches only (knockouts not counted). NRR = net run rate.</div></div> : <Empty title="No points table for this tournament" />)}
      {tab === 'table' && d.table.length > 0 && !/test\s*championship/i.test(t.name + ' ' + (t.competition || '')) && <PointsRace tour={t} />}
      {tab === 'fixtures' && (fx_.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{fx_.map(f => <FixtureCard key={f.id} f={f} />)}</div> : <Empty title="No fixtures left" icon="📅">Every scheduled match has been played.</Empty>)}
      {tab === 'results' && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{t.matches.slice().reverse().map((m: any) => <MatchCard key={m.id} m={m} />)}</div>}
      {tab === 'stats' && <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Batting"><DataTable rank rowKey={(r: any) => r.p.key} rows={L.runs} limit={15} initial="r" cols={[
          { k: 'p', h: 'Player', l: true, f: (r: any) => <span className="flex items-center gap-2"><Avatar p={r.p} size={28} /><PlayerLink p={r.p} /></span> }, { k: 'i', h: 'Inns', f: (r: any) => r.bat.inn },
          { k: 'r', h: 'Runs', f: (r: any) => <b>{r.bat.r}</b>, v: (r: any) => r.bat.r }, { k: 'sr', h: 'SR', f: (r: any) => fx(r.bat.sr, 0), v: (r: any) => r.bat.sr || 0 }, { k: '6', h: '6s', f: (r: any) => r.bat.s6, v: (r: any) => r.bat.s6 }]} /></Section>
        <Section title="Bowling"><DataTable rank rowKey={(r: any) => r.p.key} rows={L.wkts} limit={15} initial="w" cols={[
          { k: 'p', h: 'Player', l: true, f: (r: any) => <span className="flex items-center gap-2"><Avatar p={r.p} size={28} /><PlayerLink p={r.p} /></span> }, { k: 'i', h: 'Inns', f: (r: any) => r.bowl.inn },
          { k: 'w', h: 'Wkts', f: (r: any) => <b>{r.bowl.w}</b>, v: (r: any) => r.bowl.w }, { k: 'e', h: 'Econ', f: (r: any) => fx(r.bowl.econ), v: (r: any) => -(r.bowl.econ || 99) }, { k: 'bb', h: 'Best', f: (r: any) => `${r.bowl.bw}/${r.bowl.br}` }]} /></Section>
        <Section title="MVP points" className="lg:col-span-2"><p className="-mt-1 text-[12.5px] text-mute">1 point per run, 20 per wicket, 15 per Player of the Match award.</p><DataTable rank rowKey={(r: any) => r.p.key} rows={L.mvp} limit={10} cols={[
          { k: 'p', h: 'Player', l: true, f: (r: any) => <span className="flex items-center gap-2"><Avatar p={r.p} size={28} /><PlayerLink p={r.p} /></span> }, { k: 'r', h: 'Runs', f: (r: any) => r.bat.r }, { k: 'w', h: 'Wkts', f: (r: any) => r.bowl.w }, { k: 'pm', h: 'POTM', f: (r: any) => r.potm }, { k: 'mvp', h: 'Points', f: (r: any) => <b className="text-gold">{r.mvp}</b> }]} /></Section>
      </div>}
      {tab === 'records' && <RecordGrid rec={d.rec} />}
      {tab === 'awards' && (d.awards.list.length ? <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{d.awards.list.map((a: any) => <Link key={a.id} to={a.p ? `/players/${a.p.slug}` : '#'} className="card card-pad flex items-center gap-3 hover:border-gold/50"><Avatar p={a.p} size={56} /><div><div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gold"><Award size={13} />{a.name}</div><div className="font-semibold">{a.p?.name}</div><div className="text-[12px] text-mute">{a.value}</div></div></Link>)}</div>
        {!d.awards.final && <p className="text-[12.5px] text-mute">Awards so far — they become final when the tournament ends.</p>}
        {d.awards.xi?.length > 0 && <Section title="Team of the tournament"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{d.awards.xi.map((x: any, i: number) => <Link key={i} to={`/players/${x.p.slug}`} className="card flex items-center gap-2.5 p-3 hover:border-gold/50"><Avatar p={x.p} size={36} /><div className="min-w-0"><div className="truncate text-[13.5px] font-semibold">{x.p.name}</div><div className="text-[11px] text-mute">{x.role} · {x.r}r {x.w}w</div></div></Link>)}</div></Section>}
      </div> : <Empty title="No awards yet" icon="🏅" />)}
      {tab === 'history' && <div className="card divide-y divide-line/70">{d.editions.map((x: any) => <Link key={x.key} to={`/tournaments/${x.key}`} className={`flex items-center gap-3 px-4 py-3 hover:bg-card2 ${x === t ? 'bg-gold/5' : ''}`}><Trophy size={18} className={x._champ ? 'text-gold' : 'text-mute'} /><div className="flex-1"><div className="font-semibold">{x.name}</div><div className="text-[12px] text-mute">{dfmt(firstDate(x))} – {dfmt(lastDate(x))} · {x.matches.length} matches</div></div>{x._champ ? <span className="flex items-center gap-2 text-[13px] font-semibold"><TeamBadge t={x._champ} size={26} />{x._champ.name}</span> : <span className="text-[12px] text-mute">No champion recorded</span>}</Link>)}</div>}
    </div>
  );
}

function MiniLeader({ title, rows, v }: { title: string; rows: any[]; v: (r: any) => number }) {
  return <div className="card"><div className="border-b border-line px-4 py-2.5 text-[12.5px] font-bold uppercase tracking-wider">{title}</div>{rows.length ? rows.map((r, i) => <Link key={r.p.key} to={`/players/${r.p.slug}`} className="flex items-center gap-2.5 px-4 py-2 hover:bg-card2"><span className="w-4 text-[12px] font-bold text-mute">{i + 1}</span><Avatar p={r.p} size={30} /><span className="flex-1 truncate text-[13.5px] font-medium">{r.p.name}</span><span className="score text-[20px]">{v(r)}</span></Link>) : <div className="p-4 text-[13px] text-mute">No scorecards yet.</div>}</div>;
}

export function RecordGrid({ rec }: { rec: any }) {
  const { M } = useData();
  const ind = (l: string, arr: any[], f: (x: any) => string, sub: (x: any) => string) => ({ l, arr, f, sub, who: (x: any) => P(M, x.e.name, x.m.date) });
  const blocks = [
    ind('Highest individual scores', rec.highestScore, x => `${x.e.r}${x.e.out ? '' : '*'}`, x => `${x.e.b} balls · v ${x.inn._opp?.code || ''} · ${dfmt(x.m.date)}`),
    ind('Best bowling figures', rec.bestFigures, x => `${x.e.w}/${x.e.r}`, x => `${x.e.o} ov · v ${x.inn._team?.code || ''} · ${dfmt(x.m.date)}`),
    ind('Most sixes in an innings', rec.mostSixesInn, x => `${x.e.s6}`, x => `${x.e.r} runs · ${dfmt(x.m.date)}`),
    ind('Most fours in an innings', rec.mostFoursInn, x => `${x.e.f4}`, x => `${x.e.r} runs · ${dfmt(x.m.date)}`),
    ind('Best strike rate (10+ balls)', rec.bestSR, x => fx(x.e.r / x.e.b * 100, 0), x => `${x.e.r} off ${x.e.b} · ${dfmt(x.m.date)}`),
    ind('Best economy (2+ overs)', rec.bestEcon, x => fx(x.e.r / (x.e.balls / 6)), x => `${x.e.w}/${x.e.r} in ${x.e.o} · ${dfmt(x.m.date)}`)
  ];
  const agg = (l: string, arr: any[], f: (x: any) => any, sub: (x: any) => string) => ({ l, arr, f, sub, who: (x: any) => x.p });
  const career = [
    agg('Most runs', rec.mostRuns, x => n0(x.bat.r), x => `${x.bat.inn} inns · HS ${x.bat.hs}`), agg('Most wickets', rec.mostWkts, x => x.bowl.w, x => `${x.bowl.inn} inns · best ${x.bowl.bw}/${x.bowl.br}`),
    agg('Most sixes', rec.mostSixes, x => x.bat.s6, x => `${n0(x.bat.r)} runs`), agg('Most fours', rec.mostFours, x => x.bat.f4, x => `${n0(x.bat.r)} runs`)
  ];
  const team = [
    { l: 'Highest team totals', arr: rec.highestTotal, f: (x: any) => `${x.inn.total}/${x.inn.wkts}`, sub: (x: any) => `v ${x.inn._opp?.name || ''} · ${dfmt(x.m.date)}`, t: (x: any) => x.inn._team },
    { l: 'Lowest all-out totals', arr: rec.lowestAllOut, f: (x: any) => `${x.inn.total}`, sub: (x: any) => `v ${x.inn._opp?.name || ''} · ${dfmt(x.m.date)}`, t: (x: any) => x.inn._team }
  ];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {[...career, ...blocks].map(b => <RecList key={b.l} title={b.l} rows={b.arr.map((x: any) => ({ x, p: b.who(x), v: b.f(x), s: b.sub(x), to: x.m ? `/matches/${encodeURIComponent(x.m.id)}` : x.p ? `/players/${x.p.slug}` : '#' }))} />)}
      {team.map(b => <div key={b.l} className="card"><div className="border-b border-line px-4 py-2.5 text-[12.5px] font-bold uppercase tracking-wider">{b.l}</div>{b.arr.map((x: any, i: number) => <Link key={i} to={`/matches/${encodeURIComponent(x.m.id)}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-card2"><TeamBadge t={b.t(x)} size={30} /><span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{b.t(x)?.name}</span><span className="block truncate text-[11.5px] text-mute">{b.sub(x)}</span></span><span className="score text-[22px]">{b.f(x)}</span></Link>)}{!b.arr.length && <div className="p-4 text-[13px] text-mute">None yet.</div>}</div>)}
    </div>
  );
}
function RecList({ title, rows }: { title: string; rows: { p: any; v: any; s: string; to: string; x: any }[] }) {
  return <div className="card"><div className="border-b border-line px-4 py-2.5 text-[12.5px] font-bold uppercase tracking-wider">{title}</div>{rows.length ? rows.map((r, i) => <Link key={i} to={r.to} className="flex items-center gap-3 px-4 py-2.5 hover:bg-card2"><span className={`w-4 text-[12px] font-bold ${i ? 'text-mute' : 'text-gold'}`}>{i + 1}</span><Avatar p={r.p} name={r.x?.e?.name} size={32} /><span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{r.p?.name || r.x?.e?.name}</span><span className="block truncate text-[11.5px] text-mute">{r.s}</span></span><span className={`score text-[22px] ${i ? '' : 'text-gold'}`}>{r.v}</span></Link>) : <div className="p-4 text-[13px] text-mute">None yet.</div>}</div>;
}
