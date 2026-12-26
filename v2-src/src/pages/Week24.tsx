import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gavel, Loader2, Search } from 'lucide-react';
import { LCL, useData } from '../lib/data';
import { useAuth } from '../lib/auth';
import { dfmt } from '../lib/format';
import { bracket, umpireDuties, type Bracket } from '../lib/more3';
import { MilestoneList, useMilestones } from '../components/Week';
import { useRecordWatch } from '../components/Insights';
import { Avatar, DataTable, Empty, Loading, PageHead, PlayerLink, Section, Seg, TeamBadge } from '../components/ui';

const pct = (x: number | null) => x == null ? '–' : Math.round(x * 100) + '%';
const title = (s: string) => s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

// ---------------- captains: every captain's record ----------------
export function Captains() {
  const { M } = useData(); const [q, setQ] = useState(''), [min, setMin] = useState('5');
  const L = useMemo(() => M ? LCL.legacy(M) : null, [M]);
  if (!M || !L) return <Loading />;
  const rows = (L.captains as any[]).filter(c => c.n >= +min && (!q || c.p.name.toLowerCase().includes(q.toLowerCase())));
  return <div className="space-y-5">
    <PageHead eyebrow="Teams & players" title="Captains" sub="Every captain's record from the scorecards: matches in charge, wins, titles, finals and the longest winning run. The rating mixes win share (steadied over the first 10 matches), titles and finals." />
    <div className="flex flex-wrap items-center gap-2"><Seg label="Minimum matches as captain" value={min} onChange={setMin} options={[['1', 'All'], ['5', '5+ matches'], ['10', '10+'], ['25', '25+']]} />
      <label className="relative ml-auto"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" /><input className="input h-10 w-52 pl-9" placeholder="Find a captain" value={q} onChange={e => setQ(e.target.value)} /></label></div>
    <DataTable rank rowKey={(c: any) => c.p.key} rows={rows} initial="sc" limit={50} empty="No captains with that many matches." cols={[
      { k: 'p', h: 'Captain', l: true, f: (c: any) => <span className="flex items-center gap-2.5"><Avatar p={c.p} size={32} /><span className="min-w-0"><PlayerLink p={c.p} /><span className="block text-[11px] text-mute">{dfmt(String(c.first.date).slice(0, 10))} – {dfmt(String(c.last.date).slice(0, 10))}</span></span></span> },
      { k: 't', h: 'Teams', l: true, f: (c: any) => <span className="flex flex-wrap gap-1">{[...c.teams.entries()].sort((a: any, b: any) => b[1] - a[1]).slice(0, 4).map(([t, n]: any) => <span key={t.name} title={`${t.name}: ${n}`}><TeamBadge t={t} size={20} /></span>)}</span>, hideSm: true },
      { k: 'n', h: 'M', f: (c: any) => c.n, v: (c: any) => c.n }, { k: 'w', h: 'W', f: (c: any) => c.w, v: (c: any) => c.w }, { k: 'l', h: 'L', f: (c: any) => c.l, v: (c: any) => c.l },
      { k: 'pc', h: 'Win %', f: (c: any) => <b>{pct(c.pct)}</b>, v: (c: any) => c.pct ?? -1 },
      { k: 'ti', h: 'Titles', f: (c: any) => c.titles.length ? <span className="text-gold">🏆 {c.titles.length}</span> : '–', v: (c: any) => c.titles.length },
      { k: 'fi', h: 'Finals', f: (c: any) => c.finals || '–', v: (c: any) => c.finals, hideSm: true },
      { k: 'ws', h: 'Best run', f: (c: any) => c.ws ? `${c.ws} W` : '–', v: (c: any) => c.ws, hideSm: true },
      { k: 'sc', h: 'Rating', f: (c: any) => <b className="text-ink">{c.score}</b>, v: (c: any) => c.score },
    ]} />
    <p className="text-[12px] text-mute">Captain = the player marked (c) on the STUMPS scorecard (or set by an admin). Ties and no-results count as matches but not as wins or losses.</p>
  </div>;
}

// ---------------- umpire duties ----------------
export function Umpires() {
  const { M, fixtures } = useData();
  const rows = useMemo(() => M ? umpireDuties(M, fixtures) : [], [M, fixtures]);
  if (!M) return <Loading />;
  const soon = fixtures.filter((f: any) => f.umpire && f.status === 'upcoming' && f.start && +f.start - Date.now() < 7 * 864e5).sort((a: any, b: any) => +a.start - +b.start);
  const top = rows.slice(0, 3).filter(r => r.done.length > 0).map(r => r.label);
  return <div className="space-y-5">
    <PageHead eyebrow="Match day" title="Umpire duties" sub="Which team umpires which match. Thank you to every team that gives up its evening to umpire — the league can't run without you." />
    <Section title="Next 7 days">{soon.length ? <div className="card divide-y divide-line/70">{soon.map((f: any) => { const r = rows.find(x => x.next.includes(f)); return <Link key={f.id} to={`/calendar?d=${String(f.date).slice(0, 10)}`} className="flex items-center gap-3 p-3 hover:bg-card2">
      <Gavel size={18} className="shrink-0 text-gold" />{r?.team && <TeamBadge t={r.team} size={30} />}
      <span className="min-w-0 flex-1"><b className="block truncate">{r ? title(r.label) : f.umpire}</b><span className="text-[12px] text-mute">umpires {f.A?.code || f.a} v {f.B?.code || f.b}{f.title ? ` · ${f.title}` : ''}</span></span>
      <span className="text-right text-[12.5px]"><b className="block">{dfmt(String(f.date).slice(0, 10))}</b><span className="text-mute">{f.time}</span></span></Link>; })}</div>
      : <p className="text-[13px] text-mute">No umpire duties in the next 7 days.</p>}</Section>
    <Section title="Duties by team" eyebrow="All fixtures on the website">
      <DataTable rowKey={(r: any) => r.label} rows={rows} initial="d" empty="No umpire duties listed yet." cols={[
        { k: 't', h: 'Team', l: true, f: (r: any) => <span className="flex items-center gap-2.5">{r.team ? <TeamBadge t={r.team} size={28} /> : <Gavel size={18} className="text-mute" />}<b>{title(r.label)}</b>{top.includes(r.label) && <span className="rounded-full bg-gold/15 px-2 text-[10.5px] font-bold text-gold">🏅 thank you</span>}</span> },
        { k: 'd', h: 'Done', f: (r: any) => <b className="text-ink">{r.done.length}</b>, v: (r: any) => r.done.length },
        { k: 'u', h: 'Coming up', f: (r: any) => r.next.length || '–', v: (r: any) => r.next.length },
        { k: 'n', h: 'Next duty', l: true, f: (r: any) => r.next[0] ? <span className="text-[12.5px]">{dfmt(String(r.next[0].date).slice(0, 10))} · {r.next[0].A?.code || r.next[0].a} v {r.next[0].B?.code || r.next[0].b}</span> : '–', hideSm: true },
      ]} />
    </Section>
    <p className="text-[12px] text-mute">Duties come from the fixture list. "Done" counts matches that have already started. 🏅 = the three teams with the most duties.</p>
  </div>;
}

// ---------------- milestone watch ----------------
export function MilestoneWatch() {
  const { M } = useData(); const near = useMilestones(); const RW = useRecordWatch(40); const [k, setK] = useState('all');
  if (!M) return <Loading />;
  const kinds: [string, string][] = [['all', 'All'], ['runs', 'Runs'], ['wickets', 'Wickets'], ['matches', 'Matches'], ['Player of the Match awards', 'Player of the Match']];
  return <div className="space-y-5">
    <PageHead eyebrow="Stats & history" title="Milestone watch" sub="Players close to a big number — counted from the same career totals as each player's page (STUMPS totals plus every scorecard uploaded since, all formats)." />
    {RW.length > 0 && <Section title="Within reach on the scorecards"><div className="card divide-y divide-line/70">{RW.map((r: any, i: number) => <Link key={i} to={`/players/${r.p.slug}`} className="flex items-center gap-3 px-3 py-2 hover:bg-card2"><Avatar p={r.p} size={32} /><span className="min-w-0 flex-1 truncate font-semibold">{r.p.name}</span>
      <span className="text-right text-[12.5px] text-sub">{r.kind === 'mark' ? <>needs <b className="text-gold">{r.need}</b> for {r.target.toLocaleString('en-IN')} {r.l}</> : <>is <b className="text-gold">{r.need}</b> {r.l} from the all-time lead ({r.leader.name})</>}</span></Link>)}</div></Section>}
    <Section title="Career milestones" action={<Seg label="Kind" value={k} onChange={setK} options={kinds} />}>
      <MilestoneList rows={near.filter(n => k === 'all' || n.what === k)} limit={60} />
    </Section>
  </div>;
}

// ---------------- playoff picks ----------------
export function PlayoffPicks() {
  const { s09 } = useData(); const { isAdmin } = useAuth(); const season = s09?.season || 'S09';
  const teams: string[] = useMemo(() => (s09?.teams || []).map((t: any) => t.name), [s09]);
  const code = (n: string) => (s09?.teams || []).find((t: any) => t.name === n)?.code || title(n);
  const [S, setS] = useState<Bracket | undefined | null>(null), [a, setA] = useState(''), [b, setB] = useState(''), [c, setC] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const load = () => bracket.state(season).then(x => { setS(x); if (x?.mine) { setA(x.mine.fin_a); setB(x.mine.fin_b); setC(x.mine.champ); } }).catch(e => { setMsg(e.message); setS(undefined); });
  useEffect(() => { if (s09) load(); }, [s09]);
  if (!s09 || S === null) return <Loading />;
  if (S === undefined) return <Empty title="Playoff picks are not set up yet" icon="🏆">An admin needs to run the latest database update first.</Empty>;
  const lock = S.lock ? new Date(S.lock) : null, open = !!lock && Date.now() < +lock && !S.result;
  const save = async () => { setBusy(true); setMsg(''); try { await bracket.pick(season, a, b, c); setMsg('Saved ✓ You can change it until the knockouts start.'); await load(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const bar = (rows: { team: string; n: number }[], total: number) => <div className="space-y-1.5">{rows.slice(0, 6).map(r => <div key={r.team} className="flex items-center gap-2 text-[12.5px]"><span className="w-14 font-semibold">{code(r.team)}</span><span className="h-2 flex-1 rounded-full bg-card2"><span className="block h-2 rounded-full bg-gold" style={{ width: `${total ? r.n / total * 100 : 0}%` }} /></span><span className="w-10 text-right text-mute">{total ? Math.round(r.n / total * 100) : 0}%</span></div>)}</div>;
  return <div className="space-y-5">
    <PageHead eyebrow="Games & Gold" title="Playoff picks" sub="Before the knockouts start, pick the two teams you think will reach the Final and the champion. 10 Gold for each correct finalist, 25 Gold for the champion — up to 45 Gold." />
    {S.result && <div className="card card-pad border-gold/60"><b className="text-gold">🏆 {title(S.result.champ)} are the champions</b><p className="text-[13px] text-sub">Final: {title(S.result.fin_a)} v {title(S.result.fin_b)}. Gold has been paid to everyone who got picks right.</p>
      {S.mine && <p className="mt-1 text-[13px]">Your picks earned <b className="text-gold">{S.mine.paid ?? 0} Gold</b>.</p>}</div>}
    <div className="card card-pad space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><b>Your picks</b><span className="text-[12px] text-mute">{!lock ? 'Opens when the playoff fixtures are listed.' : open ? `Closes ${lock.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} India time (first knockout match)` : 'Closed — the knockouts have started.'}</span></div>
      <div className="grid gap-2 sm:grid-cols-2">{[[a, setA, 'Finalist 1'], [b, setB, 'Finalist 2']].map(([v, set, l]: any) => <label key={l} className="text-[12px] text-mute">{l}
        <select className="input mt-1 h-10 w-full" value={v} disabled={!open} onChange={e => { set(e.target.value); if (c === v) setC(''); }}><option value="">Choose a team</option>{teams.map(t => <option key={t} value={t} disabled={t === (l === 'Finalist 1' ? b : a)}>{title(t)}</option>)}</select></label>)}</div>
      {a && b && <div><div className="text-[12px] text-mute">Champion</div><div className="mt-1 flex gap-2">{[a, b].map(t => <button key={t} disabled={!open} onClick={() => setC(t)} className={`chip !h-10 flex-1 ${c === t ? '!border-gold !bg-gold !text-[#1a1203]' : ''}`}>🏆 {title(t)}</button>)}</div></div>}
      {open && <button className="btn-gold w-full sm:w-auto" disabled={busy || !a || !b || !c} onClick={save}>{busy && <Loader2 size={15} className="animate-spin" />} {S.mine ? 'Update my picks' : 'Save my picks'}</button>}
      {msg && <p className="text-[12.5px] text-gold">{msg}</p>}
    </div>
    <div className="grid gap-3 md:grid-cols-2">
      <div className="card card-pad"><b className="text-[13px]">Fans' champion pick</b><p className="mb-2 text-[11.5px] text-mute">{S.members} fan{S.members === 1 ? '' : 's'} have picked</p>{S.champ.length ? bar(S.champ, S.members) : <p className="text-[12.5px] text-mute">No picks yet.</p>}</div>
      <div className="card card-pad"><b className="text-[13px]">Fans' finalists</b><p className="mb-2 text-[11.5px] text-mute">Share of fans picking each team to reach the Final</p>{S.fin.length ? bar(S.fin, S.members) : <p className="text-[12.5px] text-mute">No picks yet.</p>}</div>
    </div>
    {S.board && S.board.length > 0 && <Section title="Everyone's picks" eyebrow="Shown once picks close">
      <DataTable rowKey={(r: any, i) => r.name + i} rows={S.board} cols={[
        { k: 'n', h: 'Fan', l: true, f: (r: any) => <b className={r.me ? 'text-gold' : ''}>{r.name}{r.me ? ' (you)' : ''}</b> },
        { k: 'f', h: 'Finalists', l: true, f: (r: any) => `${code(r.fin_a)} v ${code(r.fin_b)}` },
        { k: 'c', h: 'Champion', l: true, f: (r: any) => code(r.champ) },
        ...(S.result ? [{ k: 'g', h: 'Gold', f: (r: any) => r.paid ?? '–', v: (r: any) => r.paid ?? -1 }] : []),
      ]} /></Section>}
    {isAdmin && !S.result && lock && Date.now() >= +lock && <AdminSettle season={season} teams={teams} onDone={load} />}
    <p className="text-[12px] text-mute">Gold is paid automatically the morning after the Final's scorecard is on the website. Gold has no cash value.</p>
  </div>;
}
function AdminSettle({ season, teams, onDone }: { season: string; teams: string[]; onDone: () => void }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [c, setC] = useState(''), [msg, setMsg] = useState('');
  return <div className="card card-pad space-y-2 border-dashed"><b className="text-[13px]">Admin: settle by hand</b><p className="text-[12px] text-mute">Only needed if the Final's scorecard is late. This pays everyone and can't be undone.</p>
    <div className="grid gap-2 sm:grid-cols-3">{[[a, setA], [b, setB], [c, setC]].map(([v, s]: any, i) => <select key={i} className="input h-10" value={v} onChange={e => s(e.target.value)}><option value="">{['Finalist', 'Finalist', 'Champion'][i]}</option>{teams.map(t => <option key={t} value={t}>{title(t)}</option>)}</select>)}</div>
    <button className="btn-ghost btn-sm" disabled={!a || !b || !c} onClick={async () => { if (!confirm(`Pay out playoff picks: Final ${title(a)} v ${title(b)}, champion ${title(c)}?`)) return; try { const n = await bracket.settle(season, a, b, c); setMsg(`Settled: ${n} fans.`); onDone(); } catch (e: any) { setMsg(e.message); } }}>Settle and pay</button>
    {msg && <p className="text-[12.5px] text-gold">{msg}</p>}</div>;
}
