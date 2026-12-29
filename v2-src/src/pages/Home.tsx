import { LegacyHomeCard } from '../components/LegacyBits';
import { LinkProfileCard } from '../components/Growth';
import { LiveHomeCard } from '../components/LiveMode';
import { WhatsNewCard } from './Guide';
import { GoldReadyCard } from '../components/GoldChip';
import { ForYou, MiniFixtures, MiniResults, Shortcuts, ThisWeek } from '../components/HomeParts';
import { ArenaHome } from '../components/ArenaParts';
import { HotStreaks, RecordWatch } from '../components/Insights';
import OffSeason from '../components/OffSeason';
import { SponsorStrip } from '../components/Sponsors';
import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/supabase';
import { Flame, Sparkles, Star, Trophy, Zap, Cake, Heart } from 'lucide-react';
import { LCL, resultText, teamScore, useData, P } from '../lib/data';
import { currentTour, lastDate, toursByDate, useSeasonLeaders } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { dfmt, dday, tfmt, n0 } from '../lib/format';
import { Avatar, Empty, FormStrip, LiveDot, Loading, More, Pill, PlayerLink, Pitchlines, Section, TeamBadge, TeamLink } from '../components/ui';
import { FixtureCard, MatchCard } from '../components/cards';
import { InstallBanner } from '../components/Install';
import { useMatchDay } from './Today';
import { buildNews } from './News';
import { PhotoNudge, useMyPlayer } from '../components/MyPlayer';
import { loadQuiz } from '../lib/quiz';
import { auctionApi, type AListItem } from '../lib/auction';

// WATCH LIVE AUCTION: shown on the home page while an auction is live or its waiting room is open
function AuctionLiveBanner() {
  const { session } = useAuth(); const [x, setX] = useState<AListItem | null>(null);
  useEffect(() => { if (!session) return; const f = () => auctionApi.list().then(L => setX((L || []).find(a => a.status === 'live') || (L || []).find(a => a.status === 'waiting' && a.mode === 'real') || null)).catch(() => { }); f(); const t = setInterval(f, 30000); return () => clearInterval(t); }, [session]);
  if (!x) return null;
  const live = x.status === 'live';
  return <Link to={`/auction-center/${x.id}`} className={`flex items-center gap-3 rounded-2xl border-2 p-4 ${live ? 'border-red/60 bg-[linear-gradient(120deg,#3a1020,#0b1328)]' : 'border-gold/50 bg-[linear-gradient(120deg,#2a2210,#0b1328)]'}`}>
    <span className="text-[30px]">🔨</span><span className="min-w-0 flex-1"><span className={`block text-[11px] font-bold uppercase tracking-[.2em] ${live ? 'text-red' : 'text-gold'}`}>{live ? '● Live auction' : 'Auction waiting room open'}</span><b className="block truncate text-[17px]">{x.name}</b></span>
    <span className="btn-gold btn-sm shrink-0">{x.my_team ? 'Bid now' : live ? 'Watch live auction' : 'Join'}</span></Link>;
}
import { isOpen, lockAt } from '../lib/games';

export default function Home() {
  const { M, fixtures, news, celebrations } = { ...useData(), news: useData().M?.data.news || [] } as any;
  const { profile, isAdmin } = useAuth();
  const tour = useMemo(() => M ? currentTour(M, fixtures) : null, [M, fixtures]);
  const L = useSeasonLeaders(tour);
  const table = useMemo(() => M && tour ? LCL.pointsTable(M, tour) : [], [M, tour]);
  // heavy history stats wait until the top of the page is on screen (keeps phones quick)
  const [late, setLate] = useState(false);
  useEffect(() => { if (!M || late) return; const w = window as any; const id = w.requestIdleCallback ? w.requestIdleCallback(() => setLate(true), { timeout: 900 }) : setTimeout(() => setLate(true), 150); return () => { w.cancelIdleCallback ? w.cancelIdleCallback(id) : clearTimeout(id); }; }, [M, late]);
  const cards = useMemo(() => M && late ? LCL.playerCards(M) : null, [M, late]);
  const feats = useMemo(() => M ? [...M.milestones].filter((x: any) => x.m && x.p).sort((a: any, b: any) => (b.m.date || '').localeCompare(a.m.date || '')).slice(0, 8) : [], [M]);
  const recs = useMemo(() => M && late ? LCL.records(M, {}) : null, [M, late]);
  const hats = useMemo(() => M && late ? LCL.hatTricks(M).slice(-3).reverse() : [], [M, late]);
  // the member's own date: wishes show from 00:00 to 23:59 on their phone, wherever they live
  const localMd = () => { const d = new Date(); return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const [md, setMd] = useState(localMd);
  useEffect(() => { const t = setInterval(() => setMd(localMd()), 30000); return () => clearInterval(t); }, []);
  const [near, setNear] = useState<{ kind: string; name: string; md: string }[]>([]);
  useEffect(() => { api.celebrationsNear().then(setNear).catch(() => { }); }, [md]);
  const extra = near.filter(x => x.md === md).map(x => ({ md, t: x.kind, n: x.name }));
  const me = useMyPlayer().p;
  const homeNews = useMemo(() => M ? buildNews(M, fixtures).sort((a: any, b: any) => b.d.localeCompare(a.d)).slice(0, 3) : [], [M, fixtures]);
  if (!M) return <Loading />;

  const live = fixtures.filter((f: any) => f.status === 'live');
  const up = fixtures.filter((f: any) => f.status === 'upcoming').slice(0, 6);
  const awaiting = fixtures.filter((f: any) => f.status === 'awaiting');
  const recent = M.matches.slice(-6).reverse();
  // the next match day: every match of that day (live ones first), so a double-header shows both
  const nextDay = up[0]?.date;
  const featuredList = [...live, ...(nextDay ? fixtures.filter((f: any) => f.status === 'upcoming' && f.date === nextDay) : [])].slice(0, 3);
  const featured = featuredList[0] || null;
  const latest = M.matches[M.matches.length - 1];
  const trending = cards ? [...cards.rows].filter((r: any) => r.form && r.form.ratio != null && r.form.n >= 5).sort((a: any, b: any) => b.form.ratio - a.form.ratio).slice(0, 10) : [];
  const trend = trending.length ? trending : (cards ? cards.rows.slice(0, 8) : []);
  const tours = toursByDate(M).filter((t: any) => t.tier === 1).slice(0, 4);
  const today = [...(celebrations || []).filter((c: any) => c.md === md), ...extra].filter((c: any, i: number, a: any[]) => a.findIndex(x => x.t === c.t && String(x.n).toLowerCase() === String(c.n).toLowerCase()) === i);
  const ko = fixtures.find((f: any) => f.status === 'upcoming' && /semi|final|eliminator|qualifier/i.test(f.title || ''));
  const pickClose = ko ? `till ${dfmt(ko.date, false)}` : null;
  const hello = profile?.full_name ? profile.full_name.split(' ')[0] : 'legend';

  return (
    <div className="space-y-6">
      <LiveHomeCard /><PhotoNudge />
      {/* today's wishes, at the very top with decoration: the whole day on the member's own phone */}
      {today.length > 0 && (() => { const mine = me ? today.filter((c: any) => String(c.n).toLowerCase() === me.name.toLowerCase()) : [];
        const pl = (n: string) => M ? [...M.players.values()].find((p: any) => String(p.name).toLowerCase() === String(n).toLowerCase()) : undefined;
        return <>
          <style>{`@keyframes lclfall{0%{transform:translateY(-30px) rotate(0)}100%{transform:translateY(340px) rotate(360deg)}}@keyframes lclglow{0%,100%{box-shadow:0 0 0 0 rgba(242,183,5,.35)}50%{box-shadow:0 0 28px 4px rgba(242,183,5,.45)}}`}</style>
          <section className="relative overflow-hidden rounded-3xl border-2 border-gold bg-gradient-to-br from-[#3b1d5c] via-[#1b2a5e] to-[#5c1d3b] p-5 text-center text-white sm:p-7" style={{ animation: 'lclglow 2.6s ease-in-out infinite' }}>
            {Array.from({ length: 14 }, (_, k) => <span key={k} aria-hidden="true" className="pointer-events-none absolute top-0 select-none text-[18px] opacity-80" style={{ left: `${(k * 37) % 100}%`, animation: `lclfall ${5 + (k % 5)}s linear ${k * 0.45}s infinite` }}>{['🎉', '🎊', '✨', '🎈', '💛', '🌟'][k % 6]}</span>)}
            <div className="relative">
              <div className="text-[12px] font-extrabold uppercase tracking-[.3em] text-gold">🎉 Celebrations today 🎉</div>
              <div className="mt-4 flex flex-wrap justify-center gap-5">{today.map((c: any, i: number) => { const p = pl(c.n);
                return <div key={i} className="flex min-w-[150px] flex-col items-center">
                  <div className="relative"><Avatar p={p} name={c.n} size={84} className="ring-4 ring-gold" /><span className="absolute -bottom-1 -right-1 text-[30px]">{c.t === 'bday' ? '🎂' : '💍'}</span></div>
                  <div className="mt-3 text-[13px] font-bold uppercase tracking-wider text-gold">{c.t === 'bday' ? 'Happy Birthday' : 'Happy Wedding Anniversary'}</div>
                  <div className="font-disp text-[28px] font-extrabold uppercase leading-tight">{c.n}</div>
                  {c.tm && <div className="mt-0.5 text-[12px] text-white/70">{c.tm}</div>}
                </div>; })}</div>
              <p className="mt-4 text-[14px] text-white/80">Wishing you a wonderful day from the whole LCL family 💛</p>
            </div>
          </section>
          {mine.length > 0 && <div className="card relative overflow-hidden border-gold bg-gradient-to-br from-gold/30 via-gold/10 to-transparent p-5 text-center shadow-glow">
            <div className="text-[44px] leading-none">{mine[0].t === 'bday' ? '🎂🎉' : '💍🎉'}</div>
            <b className="mt-2 block text-[22px]">{mine[0].t === 'bday' ? 'Happy birthday' : 'Happy anniversary'}, {me!.name}!</b>
            <p className="mt-1 text-[14px] text-sub">This is your day — the whole LCL family is wishing you 💛</p></div>}
        </>; })()}
      {/* featured banner */}
      <section className="relative overflow-hidden rounded-3xl hero-navy p-5 sm:p-8 shadow-glass">
        <Pitchlines />
        <div className="relative grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <div className="eyebrow">Welcome back, {hello}</div>
            <h1 className="mt-1 font-disp text-[30px] sm:text-[54px] font-extrabold uppercase leading-[.95] tracking-wide">{tour ? tour.name : 'Legendary Cricket League'}</h1>
            <p className="mt-2 text-white/70 text-[14.5px]">{tour ? `${tour.matches.length} matches played${fixtures.filter((f: any) => f.T === tour && f.status !== 'done').length ? ` · ${fixtures.filter((f: any) => f.T === tour && f.status !== 'done').length} to come` : ''}` : ''}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {tour && <Link to={`/tournaments/${tour.key}`} className="btn-gold btn-sm">Points table & fixtures</Link>}
              <Link to="/matches" className="btn btn-sm border border-white/20 bg-white/10 text-white hover:bg-white/15">All matches</Link>
            </div>
          </div>
          {featured ? (
            <div className="space-y-3">{featuredList.map((f: any, i: number) => (
            <div key={f.id} className="glass rounded-2xl !bg-white/[.06] !border-white/15 p-4">
              <div className="mb-3 flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-white/60">
                <span className="truncate font-semibold">{f.title || 'Next match'}</span>
                {f.status === 'live' ? <Pill tone="live"><LiveDot /> In progress</Pill> : <Pill tone="gold">{featuredList.length > 1 ? `Match ${i + 1} of ${featuredList.length}` : 'Next match'}</Pill>}
              </div>
              <div className="flex items-center gap-3">
                <div className="flex flex-1 flex-col items-center gap-2 text-center"><TeamBadge t={f.A} size={featuredList.length > 1 ? 54 : 64} /><span className="text-[13px] font-semibold">{f.A.name}</span></div>
                <div className="text-center"><div className="score text-[30px] text-white/80">VS</div>{f.start && <div className="text-[12px] text-white/60">{dday(f.date)} {dfmt(f.date, false)}<br />{tfmt(f.start)}</div>}</div>
                <div className="flex flex-1 flex-col items-center gap-2 text-center"><TeamBadge t={f.B} size={featuredList.length > 1 ? 54 : 64} /><span className="text-[13px] font-semibold">{f.B.name}</span></div>
              </div>
              {f.umpire && <div className="mt-3 text-center text-[12px] text-white/55">Umpire duty: {f.umpire}</div>}
            </div>))}</div>
          ) : latest && (
            <Link to={`/matches/${encodeURIComponent(latest.id)}`} className="glass block rounded-2xl !bg-white/[.06] !border-white/15 p-4">
              <div className="mb-2 text-[11px] uppercase tracking-wider text-white/60">Latest result · {dfmt(latest.date)}</div>
              {latest._teams.map((t: any) => <div key={t.code} className="flex items-center gap-3 py-1"><TeamBadge t={t} size={40} /><span className="flex-1 font-semibold">{t.name}</span><span className="score text-2xl">{teamScore(latest, t)}</span></div>)}
              <div className="mt-2 text-[13px] font-semibold text-gold">{resultText(latest)}</div>
            </Link>
          )}
        </div>
      </section>
      {/* one banner at a time: the most useful one right now */}
      <div className="one-banner">
        <AuctionLiveBanner />
        <MatchDayBanner />
        <QuizHomeBanner />
        <GoldReadyCard />
        <LinkProfileCard />
        <WhatsNewCard />
        <InstallBanner />
      </div>
      <OffSeason />
      {/* games: one tap from the home page */}
      <Shortcuts pickClose={pickClose} />
      <ForYou tour={tour} table={table} />



      {awaiting.length > 0 && <Section title="Waiting for scorecards" eyebrow="Finished"><div className="grid gap-3 md:grid-cols-2">{awaiting.map((f: any) => <FixtureCard key={f.id} f={f} />)}</div></Section>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Coming up" eyebrow="Fixtures" action={<More to="/calendar">Calendar</More>}>
          {up.length ? <MiniFixtures list={up.slice(0, 5)} /> : <Empty title="No fixtures scheduled right now" icon="📅">New fixtures appear here as soon as the league publishes them.</Empty>}
        </Section>
        <Section title="Recent results" eyebrow="Scorecards" action={<More to="/matches?view=results" />}>
          <MiniResults list={recent.slice(0, 4)} />
        </Section>
      </div>

      <ThisWeek />
      <ArenaHome />

      {/* middle: season leaders + table */}
      <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">
        {tour && table.length > 0 && (
          <Section title="Points table" eyebrow={tour.name} action={<More to={`/tournaments/${tour.key}`}>Full table</More>}>
            <div className="card overflow-hidden"><div className="overflow-x-auto no-scrollbar"><table className="tbl">
              <thead><tr><th className="l w-8">#</th><th className="l">Team</th><th>P</th><th>W</th><th>L</th><th>NRR</th><th>Pts</th><th className="hidden sm:table-cell">Form</th></tr></thead>
              <tbody>{table.map((r: any, i: number) => <tr key={r.t.code} className={i < 4 ? '' : 'opacity-80'}>
                <td className="l"><span className={`grid h-6 w-6 place-items-center rounded-md text-[11px] font-bold ${i < 4 ? 'bg-gold/20 text-gold' : 'text-mute'}`}>{i + 1}</span></td>
                <td className="l"><span className="flex items-center gap-2"><TeamBadge t={r.t} size={26} /><TeamLink t={r.t} className="font-semibold" /></span></td>
                <td>{r.p}</td><td>{r.w}</td><td>{r.l}</td><td>{r.nrr == null ? '–' : (r.nrr > 0 ? '+' : '') + r.nrr.toFixed(2)}</td><td className="font-bold text-ink">{r.pts}</td>
                <td className="hidden sm:table-cell"><FormStrip form={r.form} /></td></tr>)}</tbody>
            </table></div><div className="border-t border-line px-4 py-2 text-[11.5px] text-mute">Top 4 (gold) are in the qualifying places.</div></div>
          </Section>
        )}
        <div className="space-y-6">
          <Link to="/finale" className="card flex items-center gap-3 p-3 hover:bg-card2"><span className="text-[22px]">🏆</span><span className="min-w-0 flex-1"><b className="block text-[14px]">{tour?._champ ? `${tour._champ.name} are the champions!` : 'Road to the Final'}</b><span className="block text-[12px] text-sub">{tour?._champ ? 'Champions, season awards and team of the tournament' : 'Playoff bracket, race for the top 4 and the final countdown'}</span></span><span className="text-gold">›</span></Link>
          <Link to="/awards" className="card flex items-center gap-3 border-gold/40 bg-gold/10 p-3 hover:bg-gold/15"><span className="text-[22px]">🏆</span><span className="min-w-0 flex-1"><b className="block text-[14px]">Season Awards Race</b><span className="block text-[12px] text-sub">Orange Cap, Purple Cap, MVP, Most Sixes and more</span></span><span className="text-gold">›</span></Link>
          <Link to="/week" className="card flex items-center gap-3 p-3 hover:bg-card2"><span className="text-[22px]">🗓️</span><span className="min-w-0 flex-1"><b className="block text-[14px]">Weekly Roundup</b><span className="block text-[12px] text-sub">Player of the Week, Team of the Week, table movers and all results</span></span><span className="text-gold">›</span></Link>
          <Leaders title="Top run scorers" rows={L.runs.slice(0, 5)} val={(r: any) => r.bat.r} sub={(r: any) => `${r.bat.inn} inns · SR ${r.bat.sr ? r.bat.sr.toFixed(0) : '–'}`} icon={<Flame size={16} className="text-gold" />} />
          <Leaders title="Leading wicket-takers" rows={L.wkts.slice(0, 5)} val={(r: any) => r.bowl.w} sub={(r: any) => `Econ ${r.bowl.econ ? r.bowl.econ.toFixed(2) : '–'} · best ${r.bowl.bw}/${r.bowl.br}`} icon={<Zap size={16} className="text-blue" />} />
        </div>
      </div>

      <Section title="Trending players" eyebrow="In form now" action={<More to="/players" />}>
        <div className="-mx-3 flex gap-3 overflow-x-auto px-3 pb-2 no-scrollbar sm:mx-0 sm:px-0">
          {trend.map((r: any) => <Link key={r.p.key} to={`/players/${r.p.slug}`} className="card group w-[168px] shrink-0 overflow-hidden transition hover:-translate-y-1 hover:border-gold/50">
            <div className="relative h-28 hero-navy grid place-items-center"><Avatar p={r.p} size={76} className="ring-4 ring-gold/40" /><span className="absolute right-2 top-2 rounded-lg bg-gold px-1.5 py-0.5 font-disp text-[15px] font-extrabold text-[#1a1203]">{r.ovr}</span></div>
            <div className="p-3"><div className="truncate font-semibold group-hover:text-gold">{r.p.name}</div><div className="text-[12px] text-mute">{r.role}{r.p.dom ? ` · ${r.p.dom.code}` : ''}</div><div className="mt-1 flex items-center justify-between text-[11px] font-semibold"><span className="text-pitch">Form: {r.form.label}</span><span className="text-mute">{r.form.runs ?? 0}r · {r.form.wkts ?? 0}w</span></div></div>
          </Link>)}
        </div>
      </Section>

      {/* bottom */}
      <LegacyHomeCard />
      <div className="grid gap-6 lg:grid-cols-2">
        {isAdmin && <Section title="Player milestones" eyebrow="Latest feats" action={<More to="/records" />}>
          <div className="card divide-y divide-line/70">{feats.map((x: any, i: number) => <Link key={i} to={`/matches/${encodeURIComponent(x.m.id)}`} className="flex items-center gap-3 p-3 hover:bg-card2">
            <Avatar p={x.p} size={38} /><div className="min-w-0 flex-1"><div className="truncate text-[14px] font-semibold">{x.p.name} <span className="text-gold">· {x.label}</span></div><div className="truncate text-[12px] text-mute">{x.detail} v {x.m._teams.find((t: any) => t !== (x.p.byMatch.get(x.m.id) || {}).team)?.name} · {dfmt(x.m.date)}</div></div><Star size={16} className="text-gold shrink-0" />
          </Link>)}</div>
        </Section>}
        <Section title="Cricket records" eyebrow="All-time LCL" action={<More to="/records" />}>
          {recs && <div className="grid gap-3 sm:grid-cols-2">
            <RecTile label="Highest score" x={recs.highestScore[0]} v={(x: any) => `${x.e.r}${x.e.out ? '' : '*'}`} who={(x: any) => P(M, x.e.name, x.m.date)} sub={(x: any) => `${x.e.b} balls · ${dfmt(x.m.date)}`} />
            <RecTile label="Best bowling" x={recs.bestFigures[0]} v={(x: any) => `${x.e.w}/${x.e.r}`} who={(x: any) => P(M, x.e.name, x.m.date)} sub={(x: any) => `${x.e.o} overs · ${dfmt(x.m.date)}`} />
            <RecTile label="Most runs" x={recs.mostRuns[0]} v={(x: any) => n0(x.bat.r)} who={(x: any) => x.p} sub={(x: any) => `${x.bat.inn} innings`} />
            <RecTile label="Most wickets" x={recs.mostWkts[0]} v={(x: any) => n0(x.bowl.w)} who={(x: any) => x.p} sub={(x: any) => `${x.bowl.inn} innings`} />
          </div>}
          {hats.length > 0 && <div className="card card-pad"><div className="mb-2 flex items-center gap-2 text-[13px] font-bold"><Sparkles size={16} className="text-gold" />Recent hat-tricks</div>
            {hats.map((h: any, i: number) => <div key={i} className="text-[13px] text-sub py-1"><PlayerLink p={h.p} name={h.name} /> — {h.victims.join(', ')} <span className="text-mute">· {dfmt(h.date)}</span></div>)}</div>}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Latest news" eyebrow="LCL Daily" action={<More to="/news" />}>
          {homeNews.length ? <div className="space-y-3">{homeNews.map((n: any) => <Link key={n.id} to={n.to || '/news'} className="card card-pad block hover:border-gold/50"><div className="text-[11px] font-semibold uppercase tracking-wider text-gold">{n.type} · {dfmt(n.d)}</div><div className="mt-1 font-semibold">{n.head}</div><p className="mt-1 line-clamp-2 text-[13px] text-mute">{n.body}</p></Link>)}</div>
            : <Empty title="No news yet" icon="📰" />}
        </Section>
        <Section title="Season links" eyebrow="Quick links">
          <div className="grid gap-2">{([['/finale', '🏟️', 'What each team needs', 'Exact results each team needs for the top 4'], ['/playoff-picks', '🏆', 'Playoff picks', 'Pick the finalists and the champion — up to 45 Gold'], ['/season-guide', '📖', 'Season guide', 'Captains, squads and players to watch'], ['/trophy-cabinets', '🏆', 'Trophy cabinets', 'Every team\'s titles and runner-up finishes']] as const).map(([to, i, t, d]) => <Link key={to} to={to} className="card flex items-center gap-3 p-3 hover:bg-card2"><span className="text-[22px]">{i}</span><span className="min-w-0 flex-1"><b className="block text-[14px]">{t}</b><span className="block text-[12px] text-mute">{d}</span></span><span className="text-gold">›</span></Link>)}</div>
        </Section>
      </div>
      <HotStreaks />
      <RecordWatch />
      <SponsorStrip spot="home" className="pt-2" />
    </div>
  );
}

function Leaders({ title, rows, val, sub, icon }: { title: string; rows: any[]; val: (r: any) => any; sub: (r: any) => string; icon: any }) {
  return (
    <div className="card">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-[13px] font-bold uppercase tracking-wider">{icon}{title}</div>
      {rows.length ? rows.map((r, i) => <Link key={r.p.key} to={`/players/${r.p.slug}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-card2">
        <span className={`w-5 text-center font-disp text-[18px] font-bold ${i === 0 ? 'text-gold' : 'text-mute'}`}>{i + 1}</span><Avatar p={r.p} size={36} />
        <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{r.p.name}</span><span className="block truncate text-[11.5px] text-mute">{sub(r)}</span></span>
        <span className="score text-[24px]">{val(r)}</span></Link>) : <div className="p-4 text-[13px] text-mute">No scorecards yet this season.</div>}
    </div>
  );
}
function RecTile({ label, x, v, who, sub }: { label: string; x: any; v: (x: any) => any; who: (x: any) => any; sub: (x: any) => string }) {
  if (!x) return null;
  const p = who(x);
  return <div className="card card-pad"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">{label}</div><div className="mt-1 flex items-center gap-3"><Avatar p={p} size={40} /><div className="min-w-0 flex-1"><PlayerLink p={p} className="block truncate" /><div className="truncate text-[11.5px] text-mute">{sub(x)}</div></div><div className="score text-[30px] text-gold">{v(x)}</div></div></div>;
}

// match day: one tap to everything for today's games
function MatchDayBanner() {
  const { day, status } = useMatchDay();
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  if (!day || !day.today || !day.ms.length) return null;
  const open = day.ms.filter(isOpen), ready = open.filter(m => status(m).ready).length, nx = open[0];
  const left = nx ? Math.max(0, Math.floor((lockAt(nx) - Date.now()) / 1000)) : 0, hms = [Math.floor(left / 3600), Math.floor(left % 3600 / 60), left % 60].map(v => String(v).padStart(2, '0')).join(':');
  return <Link to="/today" className="card flex items-center gap-3 border-gold bg-gradient-to-r from-gold/25 to-gold/5 p-3.5 shadow-glow">
    <span className="text-[30px] leading-none">🏏</span>
    <span className="min-w-0 flex-1"><b className="block text-[15px]">Match day! {day.ms.length} match{day.ms.length === 1 ? '' : 'es'} today</b>
      <span className="block text-[12px] text-sub">{open.length ? (ready === open.length ? '✅ You’re ready for every match' : `You’re ready for ${ready} of ${open.length} — tap to finish`) : 'Picks are locked · follow the results'}</span></span>
    {nx && <span className="text-right"><span className="block text-[10px] font-bold uppercase tracking-wider text-gold">Locks in</span><span className="score text-[22px] text-gold">{hms}</span></span>}
  </Link>;
}

// quiz day: a countdown to the next quiz, from 12 hours before until it ends
function QuizHomeBanner() {
  const [q, setQ] = useState<{ title: string; starts: number; ends: number; n: number } | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { loadQuiz().then(a => { if (a && !a.ev.cancelled && a.ev.ends > Date.now() && a.ev.starts - Date.now() < 12 * 36e5) setQ({ title: a.ev.title, starts: a.ev.starts, ends: a.ev.ends, n: (a.more?.length || 0) + 1 }); }).catch(() => { }); }, []);
  useEffect(() => { if (!q) return; const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, [q]);
  if (!q || Date.now() > q.ends) return null;
  const left = Math.max(0, Math.floor((q.starts - Date.now()) / 1000)), on = left === 0;
  const hms = [Math.floor(left / 3600), Math.floor(left % 3600 / 60), left % 60].map(v => String(v).padStart(2, '0')).join(':');
  return <Link to="/quiz" className="card flex items-center gap-3 border-gold bg-gradient-to-r from-gold/25 to-gold/5 p-3.5 shadow-glow">
    <span className="text-[30px] leading-none">🧠</span>
    <span className="min-w-0 flex-1"><b className="block text-[15px]">{on ? 'Quiz is on now — join!' : q.n > 1 ? `Quiz night: ${q.n} quizzes tonight` : 'Quiz night today'}</b>
      <span className="block truncate text-[12px] text-sub">{q.title} · Join opens 10 minutes before the start</span></span>
    {!on && <span className="text-right"><span className="block text-[10px] font-bold uppercase tracking-wider text-gold">Starts in</span><span className="score text-[22px] text-gold">{hms}</span></span>}
  </Link>;
}
