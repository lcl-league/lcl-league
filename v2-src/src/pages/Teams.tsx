import { PeriodPick, inPeriod } from '../components/PeriodPick';
import TeamHistory from '../components/TeamHistory';
import { useMemo, useState } from 'react';
import { R } from '../lib/root';
import { Link, useParams } from 'react-router-dom';
import { Trophy, Crown, Medal } from 'lucide-react';
import { LCL, P, brandOf, teamScore, useData } from '../lib/data';
import { fmtName, lastDate } from '../lib/hooks';
import { dfmt, n0 } from '../lib/format';
import { Avatar, DataTable, Empty, Loading, PageHead, PlayerLink, Section, Seg, Stat, TeamBadge } from '../components/ui';
import { FixtureCard, MatchCard } from '../components/cards';

const record = (M: any, t: any) => {
  let w = 0, l = 0, o = 0; t.matches.forEach((m: any) => { if (m._winner === t) w++; else if (m._winner) l++; else o++; });
  return { p: t.matches.length, w, l, o, pct: t.matches.length ? w / t.matches.length : 0 };
};

export default function Teams() {
  const { M } = useData();
  const [cat, setCat] = useState<'Domestic' | 'International'>('Domestic');
  const list = useMemo(() => M ? [...M.teams.values()].filter((t: any) => t.category === cat).map((t: any) => ({ t, r: record(M, t), last: t.matches[t.matches.length - 1]?.date || '' })).sort((a, b) => b.last.slice(0, 4).localeCompare(a.last.slice(0, 4)) || b.r.p - a.r.p) : [], [M, cat]);
  if (!M) return <Loading />;
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Franchises & countries" title="Teams" sub="Every LCL league franchise and international side, with squads, results and records.">
        <Seg label="Category" value={cat} onChange={setCat} options={[['Domestic', 'League teams'], ['International', 'International teams']]} />
      </PageHead>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 stagger">
        {list.map(({ t, r, last }) => { const b = brandOf(M, t); return (
          <Link key={t.code} to={`/teams/${t.id}`} className="card group overflow-hidden transition hover:-translate-y-1 hover:border-gold/50">
            <div className="relative h-20" style={{ background: `linear-gradient(120deg, ${b.c1}, ${b.c3})` }}><div className="absolute inset-x-0 bottom-0 h-1" style={{ background: b.c2 }} /><span className="absolute right-3 top-2 font-disp text-[44px] font-extrabold text-white/15">{t.code}</span></div>
            <div className="relative z-10 -mt-8 px-4"><TeamBadge t={t} size={60} className="ring-4 ring-card" /></div><div className="min-w-0 px-4 pt-2"><div className="truncate font-disp text-[21px] font-bold uppercase leading-tight group-hover:text-gold">{t.name}</div><div className="text-[11.5px] text-mute">Last played {dfmt(last)}</div></div>
            <div className="grid grid-cols-4 gap-2 p-4 text-center"><div><div className="score text-[20px]">{r.p}</div><div className="text-[10.5px] uppercase text-mute">Played</div></div><div><div className="score text-[20px] text-pitch">{r.w}</div><div className="text-[10.5px] uppercase text-mute">Won</div></div><div><div className="score text-[20px] text-red">{r.l}</div><div className="text-[10.5px] uppercase text-mute">Lost</div></div><div><div className="score text-[20px] text-gold">{Math.round(r.pct * 100)}%</div><div className="text-[10.5px] uppercase text-mute">Win</div></div></div>
          </Link>); })}
      </div>
    </div>
  );
}

export function TeamProfile() {
  const { id = '' } = useParams();
  const { M, s09, fixtures } = useData();
  const [tab, setTab] = useState<'overview' | 'squad' | 'fixtures' | 'results' | 'stats' | 'records' | 'history'>('overview');
  const t = M ? [...M.teams.values()].find((x: any) => x.id === id) : null;
  const [yr, setYr] = useState('all'), [mo, setMo] = useState('all');
  const d = useMemo(() => {
    if (!M || !t) return null;
    const r = record(M, t);
    const fmts = [...new Set(t.matches.map((m: any) => m.format))].map((f: any) => { const ms = t.matches.filter((m: any) => m.format === f); const w = ms.filter((m: any) => m._winner === t).length; return { f, p: ms.length, w, l: ms.filter((m: any) => m._winner && m._winner !== t).length }; });
    const agg = LCL.aggregate(M, { team: t.code, year: yr, month: mo });
    const rec = LCL.records(M, { team: t.code, year: yr, month: mo });
    const honours = LCL.teamHonours(M, t);
    const titles = [...M.tours.values()].filter((x: any) => x._champ === t);
    const capt = new Map<string, any>(); t.matches.slice().reverse().forEach((m: any) => m.innings.forEach((i: any) => { if (i._team === t) i.batting.forEach((e: any) => { if (e.captain) { const p = P(M, e.name, m.date); if (p && !capt.has(p.key)) capt.set(p.key, { p, last: m.date }); } }); }));
    const squad = s09 && (s09.teams || []).find((x: any) => LCL.teamInfo(x.name, M.cfg).name === t.name);
    const recentPlayers = (() => { const seen = new Map<string, any>(); t.matches.slice(-12).forEach((m: any) => m.innings.forEach((i: any) => { if (i._team === t) i.batting.forEach((e: any) => { const p = P(M, e.name, m.date); if (p) seen.set(p.key, p); }); })); return [...seen.values()]; })();
    return { r, fmts, agg, rec, honours, titles, captains: [...capt.values()], squad, recentPlayers };
  }, [M, t, s09, yr, mo]);
  if (!M) return <Loading />;
  if (!t || !d) return <Empty title="Team not found" />;
  const b = brandOf(M, t);
  const up = fixtures.filter(f => f.status !== 'done' && (f.A.name === t.name || f.B.name === t.name));
  const cap = d.squad?.captain ? P(M, d.squad.captain) : d.captains[0]?.p;

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-3xl shadow-glass text-white" style={{ background: `linear-gradient(120deg, ${b.c1} 0%, ${b.c3} 70%, #071426 100%)` }}>
        <div className="absolute inset-x-0 bottom-0 h-1.5" style={{ background: b.c2 }} />
        <span className="pointer-events-none absolute -right-4 -top-6 font-disp text-[180px] font-extrabold leading-none text-white/10">{t.code}</span>
        <div className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
          <TeamBadge t={t} size={110} className="ring-4 ring-white/25 !rounded-3xl" />
          <div className="flex-1"><div className="eyebrow !text-white/80">{t.category === 'Domestic' ? 'LCL league franchise' : 'International team'}</div>
            <h1 className="font-disp text-[40px] sm:text-[56px] font-extrabold uppercase leading-none tracking-wide">{t.name}</h1>
            <div className="mt-3 flex flex-wrap gap-2 text-[13px]">{cap && <span className="chip !bg-black/25 !border-white/20 !text-white"><Crown size={13} className="text-gold" />Captain: {cap.name}</span>}{d.titles.length > 0 && <span className="chip !bg-black/25 !border-white/20 !text-white"><Trophy size={13} className="text-gold" />{d.titles.length} title{d.titles.length > 1 ? 's' : ''}</span>}<span className="chip !bg-black/25 !border-white/20 !text-white">Since {dfmt(t.matches[0]?.date)}</span></div>
          </div>
        </div>
      </section>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label="Played" value={d.r.p} /><Stat label="Won" value={d.r.w} accent /><Stat label="Lost" value={d.r.l} /><Stat label="Win %" value={`${Math.round(d.r.pct * 100)}%`} /></div>
      {t.category === 'International' && <Link to={`/international-years?team=${encodeURIComponent(t.name)}`} className="block rounded-xl border border-gold/40 bg-gold/5 px-4 py-2.5 text-[13.5px] font-semibold text-gold">📅 {t.name} year by year — T10, T20I, ODI & Test →</Link>}
      <div className="seg w-full">{([['overview', 'Overview'], ['squad', 'Squad'], ['fixtures', `Fixtures${up.length ? ` (${up.length})` : ''}`], ['results', 'Results'], ['stats', 'Statistics'], ['records', 'Records'], ['history', 'History']] as const).map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>

      {tab === 'overview' && <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {up[0] && <Section title="Next match"><FixtureCard f={up[0]} /></Section>}
          <Section title="Latest results"><div className="grid gap-3 md:grid-cols-2">{t.matches.slice(-4).reverse().map((m: any) => <MatchCard key={m.id} m={m} />)}</div></Section>
        </div>
        <div className="space-y-4">
          <div className="card card-pad"><div className="mb-2 text-[13px] font-bold uppercase tracking-wider">Achievements</div>
            {d.titles.map((x: any) => <Link key={x.key} to={`/tournaments/${x.key}`} className="flex items-center gap-2 py-1.5 text-[13.5px] link"><Trophy size={15} className="text-gold" />{x.name}</Link>)}
            {d.honours.map((h: any) => <div key={h.id} className="flex items-center gap-2 py-1.5 text-[13.5px]"><Medal size={15} className="text-blue" />{h.name} {h.value && !/NaN/.test(h.value) && <span className="text-mute">{h.value}</span>}</div>)}
            {!d.titles.length && !d.honours.length && <p className="text-[13px] text-mute">No titles yet.</p>}
          </div>
          <div className="card card-pad"><div className="mb-2 text-[13px] font-bold uppercase tracking-wider">By format</div>{d.fmts.map(f => <div key={f.f} className="flex justify-between py-1.5 text-[13px]"><span>{fmtName(f.f)}</span><span className="tabular-nums"><b>{f.w}</b>–{f.l} <span className="text-mute">of {f.p}</span></span></div>)}</div>
          {d.captains.length > 0 && <div className="card card-pad"><div className="mb-2 text-[13px] font-bold uppercase tracking-wider">Captains</div>{d.captains.slice(0, 6).map(c => <div key={c.p.key} className="flex items-center gap-2 py-1.5"><Avatar p={c.p} size={28} /><PlayerLink p={c.p} className="flex-1 text-[13.5px]" /><span className="text-[11.5px] text-mute">last {dfmt(c.last)}</span></div>)}</div>}
        </div>
      </div>}

      {tab === 'squad' && (() => {
        const rows = d.squad ? d.squad.players.map((x: any) => ({ p: P(M, x.name), x })) : d.recentPlayers.map((p: any) => ({ p, x: null }));
        return <div className="space-y-3">
          <p className="text-[13px] text-mute">{d.squad ? `${s09.title} squad, from the auction.` : 'Players from this team’s last 12 matches.'}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{rows.map(({ p, x }: any, i: number) => <Link key={i} to={p ? `/players/${p.slug}` : '#'} className="card card-pad flex items-center gap-3 hover:border-gold/50">
            <Avatar p={p} name={x?.name} src={x?.photo ? R + x.photo : undefined} size={46} />
            <div className="min-w-0"><div className="truncate font-semibold">{p?.name || x?.name}{x?.captain && <Crown size={13} className="ml-1 inline text-gold" />}</div><div className="truncate text-[11.5px] text-mute">{x?.cat ? `${x.cat}${x.price ? ` · ${x.price / 100} Cr` : ''}` : `${p?.matches.length || 0} matches`}</div></div>
          </Link>)}</div>
        </div>;
      })()}
      {tab === 'fixtures' && (up.length ? <div className="grid gap-3 md:grid-cols-2">{up.map(f => <FixtureCard key={f.id} f={f} />)}</div> : <Empty title="No fixtures scheduled" icon="📅" />)}
      {tab === 'results' && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{t.matches.slice().reverse().slice(0, 45).map((m: any) => <MatchCard key={m.id} m={m} />)}</div>}
      {(tab === 'stats' || tab === 'records') && <div className="flex flex-wrap gap-2"><PeriodPick year={yr} month={mo} set={(y, m) => { setYr(y); setMo(m); }} />{yr !== 'all' && <span className="self-center text-[12px] text-mute">{(() => { const ms = t.matches.filter((m: any) => inPeriod(m.date, yr, mo)); return `${ms.length} matches · ${ms.filter((m: any) => m._winner === t).length} won · ${ms.filter((m: any) => m._winner && m._winner !== t).length} lost`; })()}</span>}</div>}
      {tab === 'stats' && <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Most runs"><DataTable rank rows={d.agg.filter((r: any) => r.bat.r > 0).sort((a: any, b: any) => b.bat.r - a.bat.r)} limit={10} rowKey={(r: any) => r.p.key} cols={[{ k: 'p', h: 'Player', l: true, f: (r: any) => <span className="flex items-center gap-2"><Avatar p={r.p} size={28} /><PlayerLink p={r.p} /></span> }, { k: 'm', h: 'M', f: (r: any) => r.m }, { k: 'r', h: 'Runs', f: (r: any) => <b>{n0(r.bat.r)}</b> }, { k: 'hs', h: 'HS', f: (r: any) => r.bat.hs }]} /></Section>
        <Section title="Most wickets"><DataTable rank rows={d.agg.filter((r: any) => r.bowl.w > 0).sort((a: any, b: any) => b.bowl.w - a.bowl.w)} limit={10} rowKey={(r: any) => r.p.key} cols={[{ k: 'p', h: 'Player', l: true, f: (r: any) => <span className="flex items-center gap-2"><Avatar p={r.p} size={28} /><PlayerLink p={r.p} /></span> }, { k: 'm', h: 'M', f: (r: any) => r.m }, { k: 'w', h: 'Wkts', f: (r: any) => <b>{r.bowl.w}</b> }, { k: 'bb', h: 'Best', f: (r: any) => `${r.bowl.bw}/${r.bowl.br}` }]} /></Section>
      </div>}
      {tab === 'history' && <TeamHistory t={t} />}
      {tab === 'records' && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[['Highest total', d.rec.highestTotal[0], (x: any) => `${x.inn.total}/${x.inn.wkts}`], ['Lowest all out', d.rec.lowestAllOut[0], (x: any) => `${x.inn.total}`], ['Highest chase', d.rec.highestChase[0], (x: any) => `${x.inn.total}/${x.inn.wkts}`]].map(([l, x, f]: any) => x && <Link key={l} to={`/matches/${encodeURIComponent(x.m.id)}`} className="card card-pad hover:border-gold/50"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">{l}</div><div className="score text-[34px] text-gold">{f(x)}</div><div className="text-[12px] text-mute">v {x.inn._opp?.name} · {dfmt(x.m.date)}</div></Link>)}
        {[['Highest score', d.rec.highestScore[0], (x: any) => `${x.e.r}${x.e.out ? '' : '*'}`], ['Best bowling', d.rec.bestFigures[0], (x: any) => `${x.e.w}/${x.e.r}`]].map(([l, x, f]: any) => x && <Link key={l} to={`/matches/${encodeURIComponent(x.m.id)}`} className="card card-pad hover:border-gold/50"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">{l}</div><div className="score text-[34px] text-gold">{f(x)}</div><div className="text-[12px] text-mute">{x.e.name} · {dfmt(x.m.date)}</div></Link>)}
        {d.rec.winStreaks[0] && <div className="card card-pad"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">Longest winning run</div><div className="score text-[34px] text-gold">{d.rec.winStreaks[0].len}</div><div className="text-[12px] text-mute">{dfmt(d.rec.winStreaks[0].from.date)} – {dfmt(d.rec.winStreaks[0].to.date)}</div></div>}
      </div>}
    </div>
  );
}

export function TeamMini({ t }: { t: any }) { const { M } = useData(); return M ? <span className="flex items-center gap-2"><TeamBadge t={t} size={24} />{t.name}</span> : null; }
export { teamScore, lastDate };
