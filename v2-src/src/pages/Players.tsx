import { PeriodPick, inPeriod } from '../components/PeriodPick';
import { PlayerLegacy } from '../components/LegacyBits';
import { PlayerShowcase } from '../components/Showcase';
import { DismissalCard } from '../components/Week';
import { StumpsCheck } from '../components/StumpsCheck';
import { ArenaProfile } from '../components/ArenaParts';
import YearReview from '../components/YearReview';
import { BadgeShelf, PlayerWatch, RankHistory } from '../components/Insights';
import { CareerStory, HofBadge, SeasonWrapped } from '../components/Legacy';
import { sb } from '../lib/supabase';
import { quizPublic } from '../lib/quiz';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../lib/auth';
import { Link, useParams } from 'react-router-dom';
import { Search, MapPin, Shield, Trophy, Medal, Star, Calendar, Swords } from 'lucide-react';
import { LCL, profileOf, resultText, useData } from '../lib/data';
import { cleanRole, dfmt, fx, n0 } from '../lib/format';
import { Avatar, DataTable, Empty, Loading, PageHead, Pill, Section, Seg, Stat, TeamBadge, TeamLink } from '../components/ui';
import { MiniBars } from '../components/charts';
import { ThisIsMe } from '../components/PlayerLink';
import { PlayerAbout } from '../components/MyPlayer';
import PlayerBalls from '../components/PlayerBalls';
import CareerCardButton from '../components/CareerCard';
import { currentTour } from '../lib/hooks';

const NAT: Record<string, string> = { IND: 'India', IRE: 'Ireland', AUS: 'Australia', ENG: 'England', NZ: 'New Zealand', RSA: 'South Africa', SL: 'Sri Lanka' };

// numbers to ranges: [1,3,4,5,7,8] -> "1, 3–5, 7–8"
const ranges = (ns: number[], fmt: (a: number, b: number) => string) => { const u = [...new Set(ns)].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < u.length; i++) { let j = i; while (j + 1 < u.length && u[j + 1] === u[j] + 1) j++; out.push(j === i ? String(u[i]) : fmt(u[i], u[j])); i = j; } return out.join(', '); };
// years a player played for a team, with gaps: "2020–22, 2024–27"
const yearsOf = (xs: any[]) => ranges(xs.map(x => +String(x.m.date || '').slice(0, 4)).filter(Boolean), (a, b) => `${a}–${String(b).slice(2)}`);
const shortTour = (n: string) => String(n || '').replace(/Legendary Cricket League/i, 'LCL').replace(/\bSeason\s*0?(\d+)/i, 'Season $1');
// "LCL Season 4" -> { league: "LCL", n: 4 }
const seasonOf = (n: string) => { const t = shortTour(n), m = t.match(/^(.*?)\s*Season\s*(\d+)\s*$/i); return m ? { league: m[1].trim() || t, n: +m[2] } : { league: t, n: null as number | null }; };
export default function Players() {
  const { M } = useData();
  const [q, setQ] = useState(''), [role, setRole] = useState('all'), [sort, setSort] = useState<'ovr' | 'm' | 'name'>('ovr'), [n, setN] = useState(36);
  const cards = useMemo(() => M ? LCL.playerCards(M) : null, [M]);
  const list = useMemo(() => {
    if (!M) return [];
    const cm = new Map(cards ? cards.rows.map((r: any) => [r.p, r]) : []);
    const ql = q.toLowerCase().trim();
    return [...M.players.values()].filter((p: any) => p.matches.length || p.career).map((p: any) => ({ p, c: cm.get(p) as any, prof: profileOf(M, p) }))
      .filter(x => (!ql || [x.p.name, x.prof?.full, x.prof?.short].some(s => s && String(s).toLowerCase().includes(ql))) && (role === 'all' || x.c?.role === role))
      .sort((a, b) => sort === 'name' ? a.p.name.localeCompare(b.p.name) : sort === 'm' ? (LCL.careerNow(M, b.p)?.m ?? b.p.matches.length) - (LCL.careerNow(M, a.p)?.m ?? a.p.matches.length) : (b.c?.ovr || 0) - (a.c?.ovr || 0) || b.p.matches.length - a.p.matches.length);
  }, [M, cards, q, role, sort]);
  if (!M) return <Loading />;
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Squad list" title="Players" sub={`${list.length} players. Each keeps one career record across every team they have played for.`} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex-1 min-w-[220px]"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" /><input className="input h-10 pl-9" placeholder="Search by name" value={q} onChange={e => { setQ(e.target.value); setN(36); }} /></label>
        <Seg label="Role" value={role} onChange={setRole} options={[['all', 'All'], ['Batter', 'Batters'], ['Bowler', 'Bowlers'], ['All-rounder', 'All-rounders']]} />
        <select aria-label="Sort" className="select" value={sort} onChange={e => setSort(e.target.value as any)}><option value="ovr">Top rated</option><option value="m">Most matches</option><option value="name">A–Z</option></select>
      </div>
      {list.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {list.slice(0, n).map(({ p, c, prof }) => <Link key={p.key} to={`/players/${p.slug}`} className="card group overflow-hidden transition hover:-translate-y-1 hover:border-gold/50">
          <div className="relative grid h-32 place-items-center hero-navy">
            <Avatar p={p} size={84} className="ring-4 ring-gold/30 transition group-hover:ring-gold/70" />
            {c && <span className="absolute left-2 top-2 rounded-lg bg-gold px-1.5 font-disp text-[16px] font-extrabold text-[#1a1203]">{c.ovr}</span>}
            {(p.dom || p.intl) && <span className="absolute right-2 top-2"><TeamBadge t={p.dom || p.intl} size={26} /></span>}
          </div>
          <div className="p-3"><div className="truncate font-semibold group-hover:text-gold">{p.name}</div>
            <div className="truncate text-[12px] text-mute">{c?.role || 'Player'} · {LCL.careerNow(M, p)?.m ?? p.matches.length} matches</div>
            {prof?.district && <div className="mt-0.5 truncate text-[11px] text-mute">{prof.district}</div>}
          </div>
        </Link>)}
      </div> : <Empty title="No players match that search" />}
      {list.length > n && <div className="text-center"><button className="btn-ghost" onClick={() => setN(n + 36)}>Show more</button></div>}
    </div>
  );
}

const sc = (s: any) => ({
  m: s.m, inn: s.inn, r: s.r, hs: s.hs >= 0 ? `${s.hs}${s.hsNo ? '*' : ''}` : '–', avg: s.inn - s.no > 0 ? s.r / (s.inn - s.no) : null, sr: s.b ? s.r / s.b * 100 : null,
  f50: s.f50, f100: s.f100, f4: s.f4, s6: s.s6, w: s.w, winn: s.winn, bb: s.bw >= 0 ? `${s.bw}/${s.br}` : '–', bavg: s.w ? s.rc / s.w : null, econ: s.balls ? s.rc / (s.balls / 6) : null, bsr: s.w ? s.balls / s.w : null, w5: s.w5, potm: s.potm
});

// a player's statistics for one year / month, from full scorecards — same shape as LCL.playerScopes rows
function periodScopes(M: any, p: any, yr: string, mo: string) {
  const blank = () => ({ m: 0, inn: 0, no: 0, r: 0, b: 0, hs: -1, hsNo: false, f4: 0, s6: 0, f50: 0, f100: 0, w: 0, winn: 0, balls: 0, rc: 0, bw: -1, br: 0, w5: 0, potm: 0 });
  const defs: { id: string; label: string; ok: (m: any) => boolean }[] = [{ id: 'career', label: 'All cricket', ok: () => true }, { id: 'intl', label: 'International', ok: m => m._cat === 'International' }, { id: 'dom', label: 'Domestic', ok: m => m._cat === 'Domestic' }];
  [...new Set(p.matches.map((x: any) => x.m.format))].forEach((f: any) => defs.push({ id: 'fmt:' + f, label: LCL.FMT_NAME(f), ok: m => m.format === f }));
  return defs.map(d => {
    const s: any = blank();
    for (const x of p.matches) {
      if (x.m.lite || !inPeriod(x.m.date, yr, mo) || !d.ok(x.m)) continue;
      s.m++; if (x.potm) s.potm++;
      for (const { e } of x.bat) { s.inn++; if (!e.out) s.no++; s.r += e.r; s.b += e.b; s.f4 += e.f4; s.s6 += e.s6; if (e.r >= 100) s.f100++; else if (e.r >= 50) s.f50++; if (e.r > s.hs || (e.r === s.hs && !e.out)) { s.hs = e.r; s.hsNo = !e.out; } }
      for (const { e } of x.bowl) { if (e.balls > 0) s.winn++; s.balls += e.balls; s.rc += e.r; s.w += e.w; if (e.w >= 5) s.w5++; if (e.w > s.bw || (e.w === s.bw && e.r < s.br)) { s.bw = e.w; s.br = e.r; } }
    }
    return { id: d.id, label: d.label, kind: d.id, s };
  }).filter(r => r.s.m);
}

// 🧠 Quiz Night honours: wins and podiums for linked players (shared, loaded once)
let honoursP: Promise<{ player_key: string; rnk: number }[]> | null = null;
function QuizBadge({ k }: { k: string }) {
  const [h, setH] = useState<{ w: number; pod: number } | null>(null);
  useEffect(() => { (honoursP ||= quizPublic.honours()).then(rows => { const m = rows.filter(r => r.player_key === k); if (m.length) setH({ w: m.filter(r => r.rnk === 1).length, pod: m.length }); }).catch(() => { }); }, [k]);
  if (!h) return null;
  return <span className="chip !bg-gold/20 !border-gold/40 !text-gold" title="LCL Quiz Night">🧠 {h.w ? `Quiz Champion${h.w > 1 ? ` ×${h.w}` : ''}` : `Quiz podium${h.pod > 1 ? ` ×${h.pod}` : ''}`}</span>;
}

// 🔨 bought at an LCL auction (real, finished auctions); and how he has played since
function AuctionBadge({ k, M, p }: { k: string; M: any; p: any }) {
  const [x, setX] = useState<any | null>(null);
  useEffect(() => { sb.rpc('auction_player_info', { p_key: k }).then((r: any) => { const L = r.data || []; setX(L.find((z: any) => z.status === 'sold') || null); }, () => { }); }, [k]);
  if (!x) return null;
  const since = (p.matches || []).filter((m: any) => m.m?.date && x.at && new Date(m.m.date) > new Date(x.at));
  const r = since.reduce((n: number, m: any) => n + m.bat.reduce((a: number, b: any) => a + (b.e.r || 0), 0), 0), w = since.reduce((n: number, m: any) => n + m.bowl.reduce((a: number, b: any) => a + (b.e.w || 0), 0), 0);
  return <span className="chip !bg-white/10 !border-white/15 !text-white" title={since.length ? `Since the auction: ${since.length} matches, ${r} runs, ${w} wickets` : x.auction}>
    🔨 {x.retained ? 'Retained by' : 'Bought by'} {x.code} · {Number(x.price).toLocaleString('en-IN')} {x.unit}{since.length ? ` · since: ${r} runs, ${w} wkts` : ''}</span>;
}

export function PlayerProfile() {
  const { slug = '' } = useParams();
  const { M, fixtures } = useData();
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<'overview' | 'batting' | 'bowling' | 'history' | 'tournaments' | 'achievements' | 'story'>('overview');
  const [yr, setYr] = useState('all'), [mo, setMo] = useState('all');
  const p = M ? M.playerBySlug.get(slug) : null;
  const data = useMemo(() => {
    if (!M || !p) return null;
    const scopes = LCL.playerScopes(M, p);
    const card = LCL.playerCards(M).rows.find((r: any) => r.p === p) || null;
    const cab = LCL.playerCabinet(M, p);
    const win = LCL.playerWinRecord(M, p);
    const miles = LCL.careerMilestones(M, p);
    const ranks: any[] = [];
    const W = LCL.rankWeek();
    LCL.formTables(M).forEach((T: any) => { const rk = LCL.formRank(M, T.key, W.asOf); const b = rk.bat.find((r: any) => r.p === p), w = rk.bowl.find((r: any) => r.p === p); if (b || w) ranks.push({ T, b, w }); });
    const feats = M.milestones.filter((x: any) => x.p === p).slice().reverse();
    const awards: any[] = [];
    new Set(p.matches.map((x: any) => x.m._tour)).forEach((t: any) => LCL.awards(M, t).list.forEach((a: any) => { if (a.p === p) awards.push({ t, a }); }));
    return { scopes, card, cab, win, miles, ranks, feats, awards };
  }, [M, p]);
  if (!M) return <Loading />;
  if (!p || !data) return <Empty title="Player not found" />;
  const prof = profileOf(M, p);
  const career = data.scopes.find((s: any) => s.kind === 'career');
  const C = career ? sc(career.s) : null;
  const tourNow = currentTour(M, fixtures);
  const last20 = p.matches.slice(-20);
  const fmtRows = data.scopes.filter((s: any) => s.kind === 'fmt' || s.kind === 'comp');
  const tabRows: any[] = yr === 'all' && mo === 'all' ? [career, ...data.scopes.filter((s: any) => s.kind === 'intl' || s.kind === 'dom'), ...fmtRows].filter(Boolean) : periodScopes(M, p, yr, mo);
  const tourRows = data.scopes.filter((s: any) => s.kind === 'tour');
  const teamRows = data.scopes.filter((s: any) => s.kind === 'team');
  // domestic teams: one row per team and league, its seasons combined ("LCL Season 1, 3–5, 7–8"), newest first
  const domRows = (() => { const by = new Map<string, any>(); p.matches.forEach((x: any) => { if (x.m._cat !== 'Domestic' || !x.team || !x.m._tour) return; const so = seasonOf(x.m._tour.name), k = so.league + '|' + x.team.name;
    const o = by.get(k) || { k, team: x.team, league: so.league, ns: [] as number[], other: new Set<string>(), tours: new Map<string, any>(), m: 0, r: 0, w: 0, last: '' }; by.set(k, o);
    if (so.n != null) o.ns.push(so.n); else o.other.add(shortTour(x.m._tour.name)); o.tours.set(x.m._tour.key, x.m._tour);
    o.m++; x.bat.forEach(({ e }: any) => { o.r += e.r || 0; }); x.bowl.forEach(({ e }: any) => { o.w += e.w || 0; }); if (String(x.m.date) > o.last) o.last = String(x.m.date); });
    return [...by.values()].map(o => ({ ...o, label: [o.ns.length ? `${o.league} Season ${ranges(o.ns, (a, b) => `${a}–${b}`)}` : '', ...o.other].filter(Boolean).join(', ') })).sort((a, b) => b.last.localeCompare(a.last)); })();

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-3xl hero-navy shadow-glass">
        <div className="absolute inset-0 opacity-30" style={{ background: 'radial-gradient(600px 260px at 15% 30%, rgb(245 185 66 / .35), transparent 60%)' }} />
        <div className="relative flex flex-col items-center gap-5 p-6 sm:flex-row sm:items-end sm:p-8">
          <Avatar p={p} size={148} className="ring-4 ring-gold/60 shadow-glow" />
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="eyebrow">{cleanRole(prof?.role) || data.card?.role || 'Player'}{prof?.jersey ? ` · #${prof.jersey}` : ''}{data.card ? ` · ${data.card.level}` : ''}</div>
            <div className="mt-1.5 flex flex-wrap justify-center gap-2 sm:justify-start"><HofBadge p={p} /><SeasonWrapped p={p} /></div>
            <h1 className="font-disp text-[42px] sm:text-[56px] font-extrabold uppercase leading-none tracking-wide">{p.name}</h1>
            {prof?.full && prof.full.toLowerCase() !== p.name.toLowerCase() && <div className="mt-1 text-white/70">{prof.full}</div>}
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              {p.intl && <span className="chip !bg-white/10 !border-white/15 !text-white"><TeamBadge t={p.intl} size={18} className="!rounded-md" />{p.intl.name}</span>}
              {p.dom && <span className="chip !bg-white/10 !border-white/15 !text-white"><TeamBadge t={p.dom} size={18} className="!rounded-md" />{p.dom.name}</span>}
              {prof?.district && <span className="chip !bg-white/10 !border-white/15 !text-white"><MapPin size={12} />{prof.district}</span>}
              {prof?.natTeam && NAT[prof.natTeam] && !p.intl && <span className="chip !bg-white/10 !border-white/15 !text-white">{NAT[prof.natTeam]}</span>}
              <QuizBadge k={p.key} />
              <AuctionBadge k={p.key} M={M} p={p} />
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start"><ThisIsMe p={p} /><CareerCardButton M={M} p={p} C={C} card={data.card} tour={tourNow} /><Link to={`/compare?a=${p.slug}`} className="chip !h-9 !bg-white/10 !border-white/20 !text-white"><Swords size={15} />Compare</Link></div>
          </div>
          {data.card && <div className="text-center"><div className="score text-[64px] leading-none text-gold">{data.card.ovr}</div><div className="text-[11px] font-bold uppercase tracking-widest text-white/60">Player rating</div></div>}
        </div>
      </section>

      {C && <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8 stagger">
        <Stat label="Matches" value={n0(C.m)} /><Stat label="Runs" value={n0(C.r)} accent /><Stat label="Bat avg" value={fx(C.avg, 1)} /><Stat label="Strike rate" value={fx(C.sr, 0)} />
        <Stat label="Wickets" value={n0(C.w)} accent /><Stat label="Bowl avg" value={fx(C.bavg, 1)} /><Stat label="Economy" value={fx(C.econ, 2)} /><Stat label="POTM" value={n0(C.potm)} />
      </div>}

      <div className="seg w-full">{([['overview', 'Overview'], ['batting', 'Batting'], ['bowling', 'Bowling'], ['history', 'Match history'], ['tournaments', 'Tournaments'], ['achievements', 'Records & achievements'], ['story', 'Story']] as const).map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>

      {tab === 'story' && <CareerStory p={p} />}
      {tab === 'overview' && <><PlayerWatch p={p} /><PlayerShowcase p={p} /><BadgeShelf p={p} /><RankHistory p={p} /></>}
      {tab === 'overview' && <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Section title="Last 20 matches" eyebrow="Performance">
            <div className="card card-pad space-y-5">
              <MiniBars label="Runs" color="rgb(var(--gold))" items={last20.map((x: any) => ({ v: x.bat.reduce((s: number, b: any) => s + b.e.r, 0), t: `${dfmt(x.m.date)} v ${x.m._teams.find((t: any) => t !== x.team)?.code || ''}` }))} />
              <MiniBars label="Wickets" color="rgb(var(--blue))" items={last20.map((x: any) => ({ v: x.bowl.reduce((s: number, b: any) => s + b.e.w, 0), t: `${dfmt(x.m.date)} v ${x.m._teams.find((t: any) => t !== x.team)?.code || ''}` }))} />
            </div>
          </Section>
          {data.ranks.length > 0 && <Section title="Current rankings" eyebrow="Ratings 0–1,000"><div className="grid gap-3 sm:grid-cols-2">{data.ranks.map((r: any) => <Link to="/rankings" key={r.T.key} className="card card-pad hover:border-gold/50">
            <div className="text-[12px] font-bold uppercase tracking-wider text-mute">{r.T.label}{r.T.cat === 'League' ? ' league' : ''}</div>
            <div className="mt-2 flex gap-6">{r.b && <div><div className="score text-[28px]">#{r.b.rank}</div><div className="text-[11.5px] text-mute">Batting · {r.b.rating}</div></div>}{r.w && <div><div className="score text-[28px]">#{r.w.rank}</div><div className="text-[11.5px] text-mute">Bowling · {r.w.rating}</div></div>}</div>
          </Link>)}</div></Section>}
          <DismissalCard p={p} />
          <YearReview p={p} />
          <ArenaProfile p={p} />
          {isAdmin && <StumpsCheck p={p} />}
        </div>
        <div className="space-y-4">
          <PlayerAbout p={p} />
          {data.win[0] && <div className="card card-pad"><div className="mb-2 text-[13px] font-bold uppercase tracking-wider">Win record</div>{data.win.slice(0, 6).map((w: any) => <div key={w.k} className="flex items-center justify-between py-1.5 text-[13px]"><span className="text-sub">{w.label}</span><span className="tabular-nums"><b>{w.w}</b>–{w.l} <span className="text-mute">({Math.round(w.pct * 100)}%)</span></span></div>)}</div>}
          {(teamRows.length > 0 || domRows.length > 0) && <div className="card card-pad"><div className="mb-2 text-[13px] font-bold uppercase tracking-wider">Teams</div>
            {teamRows.length > 0 && domRows.length > 0 && <div className="mt-1 text-[10.5px] font-bold uppercase tracking-wider text-mute">International</div>}
            {teamRows.map((s: any) => { const t = [...M.teams.values()].find((x: any) => x.name === s.label), y = yearsOf(p.matches.filter((x: any) => x.m._cat === 'International' && x.team && x.team.name === s.label)); return <div key={s.id} className="flex items-center gap-2 py-1.5 text-[13px]">{t && <TeamBadge t={t} size={24} />}<span className="min-w-0 flex-1">{t ? <TeamLink t={t} /> : s.label}{y && <span className="ml-1 text-mute">({y})</span>}</span><span className="shrink-0 text-mute">{s.s.m} m · {n0(s.s.r)} r · {s.s.w} w</span></div>; })}
            {domRows.length > 0 && <div className="mt-2 text-[10.5px] font-bold uppercase tracking-wider text-mute">Domestic</div>}
            {domRows.map((r: any) => <div key={r.k} className="flex items-center gap-2 py-1.5 text-[13px]"><TeamBadge t={r.team} size={24} /><span className="min-w-0 flex-1"><TeamLink t={r.team} /> <span className="text-mute">({r.label})</span></span><span className="shrink-0 text-mute">{r.m} m · {n0(r.r)} r · {r.w} w</span></div>)}
          </div>}
        </div>
      </div>}

      {(tab === 'batting' || tab === 'bowling') && <div className="flex flex-wrap items-center gap-2"><PeriodPick year={yr} month={mo} set={(y, m) => { setYr(y); setMo(m); }} />{yr !== 'all' && <span className="text-[12px] text-mute">From full scorecards only{tabRows.length ? '' : ' — no matches in this period'}</span>}</div>}
      {tab === 'batting' && <PlayerBalls p={p} mode="bat" />}
      {tab === 'batting' && <DataTable rowKey={(s: any) => s.id} rows={tabRows} cols={[
        { k: 'l', h: 'Level', l: true, f: (s: any) => <b>{s.label}</b> }, { k: 'm', h: 'M', f: (s: any) => s.s.m }, { k: 'i', h: 'Inns', f: (s: any) => s.s.inn },
        { k: 'r', h: 'Runs', f: (s: any) => <b className="text-ink">{n0(s.s.r)}</b>, v: (s: any) => s.s.r }, { k: 'hs', h: 'HS', f: (s: any) => sc(s.s).hs },
        { k: 'a', h: 'Avg', f: (s: any) => fx(sc(s.s).avg, 1) }, { k: 'sr', h: 'SR', f: (s: any) => fx(sc(s.s).sr, 1) }, { k: '50', h: '50s', f: (s: any) => s.s.f50 }, { k: '100', h: '100s', f: (s: any) => s.s.f100 },
        { k: '4', h: '4s', f: (s: any) => s.s.f4, hideSm: true }, { k: '6', h: '6s', f: (s: any) => s.s.s6, hideSm: true }
      ]} />}
      {tab === 'bowling' && <PlayerBalls p={p} mode="bowl" />}
      {tab === 'bowling' && <DataTable rowKey={(s: any) => s.id} rows={tabRows} cols={[
        { k: 'l', h: 'Level', l: true, f: (s: any) => <b>{s.label}</b> }, { k: 'm', h: 'M', f: (s: any) => s.s.m }, { k: 'i', h: 'Inns', f: (s: any) => s.s.winn },
        { k: 'w', h: 'Wkts', f: (s: any) => <b className="text-ink">{n0(s.s.w)}</b>, v: (s: any) => s.s.w }, { k: 'bb', h: 'Best', f: (s: any) => sc(s.s).bb },
        { k: 'a', h: 'Avg', f: (s: any) => fx(sc(s.s).bavg, 1) }, { k: 'e', h: 'Econ', f: (s: any) => fx(sc(s.s).econ, 2) }, { k: 'sr', h: 'SR', f: (s: any) => fx(sc(s.s).bsr, 1) }, { k: '5', h: '5w', f: (s: any) => s.s.w5 }
      ]} />}
      {tab === 'history' && <div className="card divide-y divide-line/70">{p.matches.slice().reverse().slice(0, 60).map((x: any) => {
        const r = x.bat.reduce((s: number, b: any) => s + b.e.r, 0), out = x.bat.some((b: any) => b.e.out), w = x.bowl.reduce((s: number, b: any) => s + b.e.w, 0), rc = x.bowl.reduce((s: number, b: any) => s + b.e.r, 0);
        const opp = x.m._teams.find((t: any) => t !== x.team);
        return <Link key={x.m.id} to={`/matches/${encodeURIComponent(x.m.id)}`} className="flex items-center gap-3 px-4 py-3 hover:bg-card2">
          <TeamBadge t={opp} size={34} />
          <div className="min-w-0 flex-1"><div className="truncate text-[14px] font-semibold">v {opp?.name} {x.potm && <Pill tone="gold">POTM</Pill>}</div><div className="truncate text-[12px] text-mute">{x.m._tour.name} · {dfmt(x.m.date)} · {resultText(x.m)}</div></div>
          <div className="text-right text-[13px] tabular-nums">{x.bat.length ? <div><b>{r}{out ? '' : '*'}</b> <span className="text-mute">({x.bat.reduce((s: number, b: any) => s + b.e.b, 0)})</span></div> : <div className="text-mute">DNB</div>}{x.bowl.length > 0 && <div className="text-mute">{w}/{rc}</div>}</div>
        </Link>;
      })}{p.matches.length > 60 && <div className="p-3 text-center text-[12.5px] text-mute">Showing the latest 60 of {p.matches.length} matches.</div>}{!p.matches.length && <div className="p-6 text-center text-mute">No scorecards yet.</div>}</div>}
      {tab === 'tournaments' && <DataTable rowKey={(s: any) => s.id} rows={tourRows} initial="r" cols={[
        { k: 'l', h: 'Tournament', l: true, f: (s: any) => <b>{s.label}</b> }, { k: 'm', h: 'M', f: (s: any) => s.s.m, v: (s: any) => s.s.m },
        { k: 'r', h: 'Runs', f: (s: any) => n0(s.s.r), v: (s: any) => s.s.r }, { k: 'a', h: 'Avg', f: (s: any) => fx(sc(s.s).avg, 1) }, { k: 'sr', h: 'SR', f: (s: any) => fx(sc(s.s).sr, 0) },
        { k: 'w', h: 'Wkts', f: (s: any) => s.s.w, v: (s: any) => s.s.w }, { k: 'e', h: 'Econ', f: (s: any) => fx(sc(s.s).econ, 2) }, { k: 'bb', h: 'Best', f: (s: any) => sc(s.s).bb }
      ]} empty="No tournament scorecards yet." />}
      {tab === 'achievements' && <div className="grid gap-4 lg:grid-cols-2">
        <PlayerCabinet p={p} C={data.cab} />
        <PlayerLegacy k={p.key} />
        {isAdmin && <Section title="Milestones" eyebrow="Admins only"><div className="card divide-y divide-line/70">
          {data.miles.filter((x: any) => x.scope.kind === 'career').map((x: any, i: number) => <div key={i} className="px-4 py-3"><div className="flex justify-between text-[13.5px]"><b>{x.title}</b><span className="tabular-nums">{n0(x.value)} <span className="text-mute">/ {n0(x.next)}</span></span></div><div className="mt-1.5 h-1.5 rounded-full bg-card2"><div className="h-1.5 rounded-full bg-gold" style={{ width: `${Math.min(100, (x.value - x.reached) / (x.next - x.reached) * 100)}%` }} /></div><div className="mt-1 text-[11.5px] text-mute">{n0(x.need)} more to reach {n0(x.next)}</div></div>)}
        </div></Section>}
        <Section title="Career feats" className="lg:col-span-2"><div className="grid gap-2 sm:grid-cols-2">{data.feats.slice(0, 30).map((x: any, i: number) => <Link key={i} to={`/matches/${encodeURIComponent(x.m.id)}`} className="card flex items-center gap-3 px-4 py-2.5 hover:border-gold/50"><Star size={15} className="text-gold" /><span className="flex-1 text-[13.5px]"><b>{x.label}</b> {x.detail}</span><span className="text-[11.5px] text-mute"><Calendar size={11} className="inline" /> {dfmt(x.m.date)}</span></Link>)}{!data.feats.length && <p className="text-[13px] text-mute">No fifties, hundreds or five-wicket hauls in scorecards yet.</p>}</div></Section>
      </div>}
    </div>
  );
}

// trophy cabinet (career honours, as on the old site): team titles, runner-up, tournament awards, Team of the Tournament, POTM
const AW_ICON: Record<string, string> = { pot: '🌟', mvp: '🌟', orange: '🟠', purple: '🟣', allround: '⚡', sixes: '💥', sr: '🚀', econ: '🎯' };
function PlayerCabinet({ p, C }: { p: any; C: any }) {
  // two-team series are series trophies (shown on team pages), not player titles
  const multi = (o: any) => new Set(o.t.matches.flatMap((m: any) => m._teams.map((t: any) => t.name))).size > 2;
  C = { ...C, titles: C.titles.filter((t: any) => multi(t.o)), runnerUp: C.runnerUp.filter((t: any) => multi(t.o)) };
  const fin = p.matches.filter((x: any) => x.m._final), finW = fin.filter((x: any) => x.m._winner && x.m._winner === x.team).length;
  const tl = (o: any) => <Link to={`/tournaments/${encodeURIComponent(o.t.key)}`} className="hover:text-gold">{shortTour(o.t.name)}</Link>;
  const pot = C.awards.filter((a: any) => a.id === 'pot' || a.id === 'mvp').length;
  const n = C.titles.length + C.runnerUp.length + C.awards.length + C.xi.length + C.potm;
  return <Section title="Trophy cabinet" eyebrow="Career honours">
    {!n ? <div className="card card-pad text-[13px] text-mute">No titles or awards yet in the uploaded scorecards.</div> : <div className="card card-pad space-y-3">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{[['🏆', C.titles.length, 'Titles'], ['🥈', C.runnerUp.length, 'Runner-up'], ['🌟', pot, 'Player of the Tournament'], ['🏅', C.potm, 'Player of the Match'], ['⭐', C.xi.length, 'Team of the Tournament'], ['🏟️', `${fin.length}`, `Finals (${finW} won)`]].map(([i, v, l]) => <div key={l as string} className="rounded-xl bg-card2/60 p-2 text-center"><div className="text-[18px]">{i}</div><div className="score text-[22px] text-gold">{v}</div><div className="text-[10.5px] leading-tight text-mute">{l}</div></div>)}</div>
      {(C.titles.length > 0 || C.runnerUp.length > 0) && <div><div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-mute">Team titles</div>
        {C.titles.map((t: any, i: number) => <div key={'t' + i} className="flex flex-wrap items-baseline gap-x-2 py-0.5 text-[13px]"><span>🏆 {tl(t.o)}</span><span className="text-mute">{title(t.team.name)}{t.cap ? ' · 👑 captain in the final' : t.final ? ' · played the final' : ` · ${t.n} match${t.n === 1 ? '' : 'es'}`}</span></div>)}
        {C.runnerUp.map((t: any, i: number) => <div key={'r' + i} className="flex flex-wrap items-baseline gap-x-2 py-0.5 text-[13px]"><span>🥈 {tl(t.o)}</span><span className="text-mute">{title(t.team.name)} · runner-up</span></div>)}</div>}
      {(C.awards.length > 0 || C.xi.length > 0) && <div><div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-mute">Individual awards</div>
        {C.awards.map((a: any, i: number) => <div key={'a' + i} className="flex flex-wrap items-baseline gap-x-2 py-0.5 text-[13px]"><span>{AW_ICON[a.id] || '🎖️'} {a.name}</span><span className="text-mute">{tl(a.o)}{a.value ? ` · ${a.value}` : ''}</span></div>)}
        {C.xi.map((x: any, i: number) => <div key={'x' + i} className="flex flex-wrap items-baseline gap-x-2 py-0.5 text-[13px]"><span>⭐ Team of the Tournament</span><span className="text-mute">{tl(x.o)}{x.captain ? ' (captain)' : ''}</span></div>)}</div>}
      {C.potm > 0 && <div><div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-mute">Player of the Match</div>
        <div className="flex flex-wrap gap-1.5">{[...C.potmBy.entries()].sort((a: any, b: any) => b[1] - a[1]).map(([k, v]: any) => <span key={k} className="chip !h-7 !text-[12px]">🏅 {shortTour(k)} · {v}</span>)}</div></div>}
      <p className="text-[11.5px] text-mute">A title counts when he played at least one match for the champion team in that tournament. Tournament awards are worked out from the uploaded scorecards of finished tournaments. Two-team series (series trophies) are not counted here; they are on the team pages and the Series trophies page.</p>
    </div>}
  </Section>;
}
const title = (s: string) => String(s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
