import { FinalePosters, SeasonNumbers } from '../components/SeasonPack';
import { TopFourRace } from '../components/Insights';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Crown, Megaphone, Share2, Trophy, Wand2 } from 'lucide-react';
import { LCL, P, resultText, useData, type Model } from '../lib/data';
import { useAuth } from '../lib/auth';
import { currentTour } from '../lib/hooks';
import { Avatar, Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';
import { races } from './Awards';
import { loadGames, seasonTotals, type BoardRow } from '../lib/games';
import { mg } from '../lib/manage';

// Season finale: the road to the final (playoff bracket, projected from the table) and, once the final is played,
// the champions page with the season awards, team of the tournament and the games champions.
const norm = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function teamOf(M: Model, name: string) { const n = String(name || '').toUpperCase().replace(/GAINTS/, 'GIANTS'); return [...M.teams.values()].find((t: any) => t.name.toUpperCase().replace(/GAINTS/, 'GIANTS') === n) || null; }
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function usePlayoffs(M: Model | null, s09: any, tour: any) {
  return useMemo(() => {
    if (!M || !s09 || !tour) return null;
    const table: any[] = LCL.pointsTable(M, tour);
    const ko = (s09.fixtures || []).filter((f: any) => /semi|final|eliminator|qualifier/i.test(f.title || '')).sort((a: any, b: any) => (a.start || '').localeCompare(b.start || ''));
    // league matches without a scorecard yet: still to play, or played and waiting for the scorecard (result not known here)
    const done = new Set((s09.results || []).flatMap((r: any) => r.ids || []));
    const leftF = (s09.fixtures || []).filter((f: any) => !/semi|final|eliminator|qualifier/i.test(f.title || '') && !done.has(f.id) && !tour.matches.some((m: any) => m.id === f.id));
    const leagueLeft = leftF.length, left = leftF.map((f: any) => ({ a: table.find(r => r.t === teamOf(M, f.a))?.t, b: table.find(r => r.t === teamOf(M, f.b))?.t, d: String(f.start || '').slice(0, 10), waiting: Date.parse(f.start) < Date.now() - 4 * 36e5 }));
    const played = (title: string) => tour.matches.find((m: any) => m._ko && norm(m.title) === norm(title)) || (/^final$/i.test(title) ? tour.matches.find((m: any) => m._final) : null);
    // a team is shown in a playoff slot only once it is certain: every remaining result counted for and against it
    // (level on points counts as "could be either side", because net run rate can still change)
    const win = +(tour.pointsWin ?? 2), rem = new Map<any, number>();
    left.forEach((x: any) => { [x.a, x.b].forEach(t => t && rem.set(t, (rem.get(t) || 0) + 1)); });
    const lo = (r: any) => r.pts, hi = (r: any) => r.pts + win * (rem.get(r.t) || 0);
    const rank = new Map<any, [number, number]>(table.map((r: any) => [r.t, [1 + table.filter((u: any) => u !== r && lo(u) > hi(r)).length, 1 + table.filter((u: any) => u !== r && hi(u) >= lo(r)).length]]));
    const unknown = left.some((x: any) => !x.a || !x.b);   // a fixture we can't match to the table: show nobody early
    const sure = (t: any, a: number, b: number) => { const k = rank.get(t); return !unknown && !!k && k[0] >= a && k[1] <= b; };
    const side = (name: string): { t: any; projected: boolean; label: string } => {
      const tb = /table\s*(\d)/i.exec(name); if (tb) { const k = +tb[1], r = table[k - 1];
        if (!leagueLeft) return { t: r?.t || null, projected: false, label: name };
        const [a, b] = k <= 2 ? [1, 2] : [3, 4];   // Semi Final 1 is 1st v 2nd; the Eliminator is 3rd v 4th
        return r && sure(r.t, a, b) ? { t: r.t, projected: true, label: sure(r.t, k, k) ? `${name} · confirmed` : `${k <= 2 ? 'Top 2' : '3rd or 4th'} confirmed` } : { t: null, projected: true, label: name }; }
      const w = /(.+?)\s+(winner|loser)$/i.exec(name); if (w) { const m = played(w[1]); if (m && m._winner) return { t: w[2].toLowerCase() === 'winner' ? m._winner : m._teams.find((x: any) => x !== m._winner), projected: false, label: name }; return { t: null, projected: true, label: name }; }
      return { t: teamOf(M, name), projected: false, label: name };
    };
    const games = ko.map((f: any) => { const m = played(f.title); return { f, m, a: m ? { t: m._teams[0], projected: false, label: '' } : side(f.label_a || f.a), b: m ? { t: m._teams[1], projected: false, label: '' } : side(f.label_b || f.b) }; });
    return { table, games, leagueLeft, left, rank, final: games.find((g: any) => /^final$/i.test(g.f.title)) };
  }, [M, s09, tour]);
}

export default function Finale() {
  const { M, s09, fixtures } = useData();
  const { isAdmin } = useAuth();
  const [sp] = useSearchParams();
  const tour = useMemo(() => M ? currentTour(M, fixtures) : null, [M, fixtures]);
  const po = usePlayoffs(M, s09, tour);
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  if (!M || !s09) return <Loading />;
  if (!tour || !po) return <Empty title="No season in progress" />;
  const preview = isAdmin && sp.get('preview') === '1' && !tour._champ;
  const champ = tour._champ || (preview ? po.table[0]?.t : null);
  return champ ? <Champions M={M} s09={s09} tour={tour} champ={champ} preview={preview} admin={isAdmin} /> : <Road M={M} tour={tour} po={po} admin={isAdmin} />;
}

function Side({ s }: { s: { t: any; projected: boolean; label: string } }) {
  return <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
    {s.t ? <TeamBadge t={s.t} size={40} /> : <span className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-line text-mute">?</span>}
    <b className="w-full truncate text-[12.5px]">{s.t ? s.t.name : 'To be decided'}</b>
    <span className="text-[10.5px] text-mute">{s.projected && s.t ? `✓ ${s.label}` : s.t ? '' : s.label}</span>
  </div>;
}

function Road({ M, tour, po, admin }: { M: Model; tour: any; po: NonNullable<ReturnType<typeof usePlayoffs>>; admin: boolean }) {
  const fin = po.final, left = fin ? Date.parse(fin.f.start) - Date.now() : 0;
  const cd = left > 0 ? [Math.floor(left / 864e5), Math.floor(left % 864e5 / 36e5), Math.floor(left % 36e5 / 6e4), Math.floor(left % 6e4 / 1e3)] : null;
  return <div className="space-y-5">
    <PageHead eyebrow={tour.name} title="Road to the Final" sub={po.leagueLeft ? `${po.leagueLeft} league match${po.leagueLeft === 1 ? '' : 'es'} to go — the top 4 reach the playoffs. Teams below are where the table stands today.` : 'The playoffs are set. Two more wins to the title.'} />
    {cd && <div className="card overflow-hidden"><div className="hero-navy p-5 text-center"><div className="text-[11px] font-bold uppercase tracking-[.2em] text-gold">🏆 The Final · {when(fin!.f.start)}</div>
      <div className="mt-3 flex justify-center gap-2">{cd.map((v, i) => <div key={i} className="w-16 rounded-xl bg-black/30 py-2"><div className="score text-[30px] leading-none text-white">{String(v).padStart(2, '0')}</div><div className="mt-1 text-[10px] uppercase text-white/60">{['Days', 'Hrs', 'Min', 'Sec'][i]}</div></div>)}</div></div></div>}
    {fin && fin.a.t && fin.b.t && !fin.a.projected && !fin.b.projected && !fin.m && <FinalHub M={M} a={fin.a.t} b={fin.b.t} id={fin.f.id} />}
    <Section title="Playoffs"><div className="grid gap-3 md:grid-cols-2">{po.games.map((g: any) => <div key={g.f.id} className={`card p-3.5 ${/^final$/i.test(g.f.title) ? 'border-gold/60 md:col-span-2' : ''}`}>
      <div className="flex items-center justify-between text-[12px]"><b className={/^final$/i.test(g.f.title) ? 'text-gold' : ''}>{/^final$/i.test(g.f.title) ? '🏆 ' : ''}{g.f.title}</b><span className="text-mute">{when(g.f.start)}</span></div>
      <div className="mt-3 flex items-center gap-2"><Side s={g.a} /><span className="score text-[18px] text-gold">VS</span><Side s={g.b} /></div>
      {g.m ? <p className="mt-2 text-center text-[12.5px] font-semibold text-gold">{resultText(g.m)}</p> : <p className="mt-2 text-center text-[11px] text-mute">{g.f.title === 'Semi Final 1' ? 'Winner goes straight to the Final · loser gets a second chance' : g.f.title === 'Eliminator' ? 'Loser is out · winner plays Semi Final 2' : g.f.title === 'Semi Final 2' ? 'Winner joins the Final' : ''}</p>}
    </div>)}</div></Section>
    <Section title="Race for the top 4"><div className="card divide-y divide-line/60">{po.table.map((r: any, i: number) => <div key={r.t.code} className={`flex items-center gap-2.5 px-3 py-2 ${i < 4 ? 'bg-gold/[.07]' : ''}`}>
      <span className={`w-5 text-center text-[13px] font-bold ${i < 4 ? 'text-gold' : 'text-mute'}`}>{i + 1}</span><TeamBadge t={r.t} size={26} /><span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{r.t.name}</span>
      {po.leagueLeft > 0 && (() => { const k = po.rank.get(r.t); return k ? k[1] <= 4 ? <span className="rounded-full bg-pitch/20 px-2 py-0.5 text-[10.5px] font-bold text-pitch">✓ Qualified</span> : k[0] > 4 ? <span className="rounded-full bg-red/15 px-2 py-0.5 text-[10.5px] font-bold text-red">Out</span> : null : null; })()}<span className="text-[11.5px] text-mute">{r.p} played</span><span className="w-8 text-right score text-[18px] text-gold">{r.pts}</span></div>)}</div></Section>
    {po.leagueLeft > 0 && <TopFourRace table={po.table} left={po.left} win={+(tour.pointsWin ?? 2)} />}
    <div className="grid gap-3 sm:grid-cols-2">
      <Link to="/awards" className="card flex items-center gap-3 p-3.5 hover:bg-card2"><Trophy size={22} className="text-gold" /><span className="flex-1"><b className="block text-[14px]">Season awards race</b><span className="text-[12px] text-mute">Orange Cap, Purple Cap, MVP…</span></span>›</Link>
      <Link to="/top4" className="card flex items-center gap-3 p-3.5 hover:bg-card2"><span className="text-[22px]">🔮</span><span className="flex-1"><b className="block text-[14px]">Your Top 4 pick</b><span className="text-[12px] text-mute">Scores when the league ends</span></span>›</Link>
    </div>
    <SeasonNumbers tour={tour} soFar />
    <div className="grid gap-3 sm:grid-cols-2"><Link to="/playoff-picks" className="card flex items-center gap-3 p-3.5 hover:bg-card2"><span className="text-[22px]">🏆</span><span className="min-w-0"><b className="block">Playoff picks</b><span className="text-[12px] text-mute">Pick the finalists and the champion — up to 45 Gold</span></span></Link></div>
    {admin && <p className="text-center text-[12px]"><Link to="/finale?preview=1" className="link">Admin: preview the champions page</Link></p>}
  </div>;
}

function Champions({ M, s09, tour, champ, preview, admin }: { M: Model; s09: any; tour: any; champ: any; preview: boolean; admin: boolean }) {
  const fin = tour.matches.filter((m: any) => m._final).pop(), runner = fin && fin._winner ? fin._teams.find((t: any) => t !== fin._winner) : null;
  const potf = fin?.potm ? P(M, fin.potm, fin.date) : null;
  const aw = useMemo(() => LCL.awards(M, tour), [M, tour]), rc = useMemo(() => races(M, tour), [M, tour]);
  const squad = useMemo(() => { const out = new Map<any, number>(); M.players.forEach((p: any) => p.matches.forEach((x: any) => { if (x.m._tour === tour && x.team === champ) out.set(p, (out.get(p) || 0) + LCL.mvpPoints(x)); })); return [...out.entries()].sort((a, b) => b[1] - a[1]); }, [M, tour, champ]);
  const [games, setGames] = useState<{ pred: BoardRow[]; fan: BoardRow[] } | null>(null), [msg, setMsg] = useState('');
  useEffect(() => { loadGames(s09).then(g => setGames(seasonTotals(g.ix, g.gp, g.gf))).catch(() => { }); }, [s09]);
  const sn = /season\s*(\d+)/i.exec(tour.name)?.[1];
  const title = `LCL Season ${sn ? sn.padStart(2, '0') : ''} Champions`.replace('  ', ' ');
  const share = `🏆 ${champ.name} are the ${title}! 🎉\n${fin ? resultText(fin) + '\n' : ''}\n👉 https://lcl-league.github.io/lcl-league/#/finale`;
  const announce = async () => { if (!confirm(`Send “🏆 ${champ.name} are the ${title}!” to every member now?`)) return; try { await mg.notifySend({ title: `🏆 ${champ.name} are the ${title}!`, body: `${fin ? resultText(fin) + '. ' : ''}See the champions, the season awards and the team of the tournament.`, category: 'tournament', audience: 'all', users: [], url: 'index.html#/finale', priority: 'high', at: null, popup: true }); await mg.pushFlush(); setMsg('Announced to every member ✓'); } catch (e: any) { setMsg(e.message); } };
  const pick = (id: string) => rc.list.find(r => r.id === id)?.rows[0];
  const awardRows: [string, string, any][] = [['🏅', 'Player of the Tournament', pick('mvp')], ['🟠', 'Orange Cap', pick('orange')], ['🟣', 'Purple Cap', pick('purple')], ['⚡', 'Best All-rounder', pick('allround')], ['💥', 'Most Sixes', pick('sixes')], ['🚀', 'Best Strike Rate', pick('sr')], ['🎯', 'Best Economy', pick('econ')], ['⭐', 'Emerging Player', pick('emerging')]];
  return <div className="space-y-5">
    {preview && <div className="card card-pad border-red/50 text-center text-[13px]"><b className="text-red">Admin preview</b> — this is how the page will look after the final. The table leader is shown as a stand-in champion; fans can’t see this.</div>}
    <section className="relative overflow-hidden rounded-3xl p-6 text-center shadow-glass" style={{ background: 'radial-gradient(ellipse at top, rgba(245,200,66,.45), rgba(10,18,40,.95) 60%), #0a1228' }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60" style={{ backgroundImage: 'radial-gradient(circle, rgba(255,215,90,.9) 1px, transparent 1.5px)', backgroundSize: '26px 26px', maskImage: 'linear-gradient(to bottom, black, transparent 70%)' }} />
      <div className="relative">
        <div className="text-[12px] font-bold uppercase tracking-[.25em] text-gold">🏆 {title}</div>
        <div className="mx-auto mt-4 w-fit rounded-full p-2 ring-4 ring-gold/60 shadow-glow"><TeamBadge t={champ} size={120} /></div>
        <h1 className="mt-4 font-disp text-[40px] font-extrabold uppercase leading-none tracking-wide text-white sm:text-[60px]">{champ.name}</h1>
        {fin ? <p className="mt-2 text-[14px] font-semibold text-gold">{resultText(fin)}</p> : preview ? <p className="mt-2 text-[13px] text-white/70">The final result appears here</p> : null}
        {runner && <p className="mt-1 text-[12.5px] text-white/70">Runners-up: <b className="text-white">{runner.name}</b></p>}
        <div className="mt-4 flex flex-wrap justify-center gap-2"><a className="btn-gold btn-sm" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(share)}`}><Share2 size={15} /> Share</a><Link to="/studio" className="btn btn-sm border border-white/25 bg-white/10 text-white"><Wand2 size={15} /> Make a champions poster</Link></div>
      </div>
    </section>
    <FinalePosters title={title} champ={champ} fin={fin} runner={runner} potf={potf} awards={awardRows} />
    {potf && <Link to={`/players/${potf.slug}`} className="card flex items-center gap-4 p-4"><Avatar p={potf} size={64} /><span><span className="block text-[11px] font-bold uppercase tracking-wider text-gold">Player of the Final</span><b className="score text-[26px] uppercase">{potf.name}</b></span></Link>}
    <Section title={<span className="flex items-center gap-2"><Crown size={18} className="text-gold" /> Champion squad</span>}><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{squad.slice(0, 12).map(([p, v]) => <Link key={p.key} to={`/players/${p.slug}`} className="card flex items-center gap-2.5 p-2.5"><Avatar p={p} size={36} /><span className="min-w-0"><b className="block truncate text-[13px]">{p.name}</b><span className="text-[11px] text-mute">{v} MVP pts</span></span></Link>)}</div></Section>
    <Section title="Season awards"><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{awardRows.filter(a => a[2]).map(([i, n, r]) => <Link key={n} to={`/players/${r.p.slug}`} className="card flex items-center gap-3 p-3"><Avatar p={r.p} size={46} /><span className="min-w-0 flex-1"><span className="block text-[11px] font-bold uppercase tracking-wider text-gold">{i} {n}</span><b className="block truncate text-[15px]">{r.p.name}</b><span className="text-[11.5px] text-mute">{r.show} {r.sub || ''}</span></span></Link>)}</div></Section>
    <SeasonNumbers tour={tour} />
    {aw.xi?.length > 0 && <Section title="Team of the Tournament"><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{aw.xi.map((x: any, i: number) => <Link key={i} to={`/players/${x.p.slug}`} className="card flex items-center gap-2.5 p-2.5"><Avatar p={x.p} size={36} /><span className="min-w-0"><b className="block truncate text-[13px]">{x.p.name}{x.captain && <span className="text-gold"> (c)</span>}</b><span className="text-[11px] text-mute">{x.role} · {x.r}r {x.w}w</span></span></Link>)}</div></Section>}
    {games && <Section title="Games champions"><div className="grid gap-3 sm:grid-cols-2">{([['🎯 Predictions', games.pred], ['⭐ Fantasy', games.fan]] as const).map(([t, rows]) => <div key={t} className="card p-3"><b className="text-[14px]">{t}</b>
      {rows.slice(0, 3).map((r, i) => <div key={r.who} className="mt-2 flex items-center gap-2 text-[13.5px]"><span className="text-[20px]">{['🥇', '🥈', '🥉'][i]}</span><b className="min-w-0 flex-1 truncate">{r.name}{r.me ? ' (you)' : ''}</b><span className="score text-[18px] text-gold">{Math.round(r.pts * 10) / 10}</span></div>)}</div>)}</div>
      <p className="mt-2 text-center text-[12px]"><Link to="/play?tab=board" className="link">Full leaderboards</Link></p></Section>}
    {admin && !preview && <div className="card card-pad space-y-2 border-gold/40"><b className="flex items-center gap-2 text-[14px]"><Megaphone size={17} className="text-gold" /> Admin: wrap up the season</b>
      <p className="text-[12.5px] text-mute">1) Announce the champions to every member (phone alert + pop-up). 2) Pay the season prize pool from the Admin page → Reward pools.</p>
      <div className="flex flex-wrap gap-2"><button className="btn-gold btn-sm" onClick={announce}>📣 Announce champions</button><Link to="/admin" className="btn-ghost btn-sm">Pay season prizes</Link></div>{msg && <p className="text-[13px] text-gold">{msg}</p>}</div>}
  </div>;
}

// the days before the Final: head-to-head of the two finalists + where fans join in
function FinalHub({ M, a, b, id }: { M: Model; a: any; b: any; id: string }) {
  const h = useMemo(() => { const ms = M.matches.filter((m: any) => !m.lite && m._teams?.some((t: any) => t.name === a.name) && m._teams?.some((t: any) => t.name === b.name));
    return { n: ms.length, a: ms.filter((m: any) => m._winner?.name === a.name).length, b: ms.filter((m: any) => m._winner?.name === b.name).length, last: ms[ms.length - 1] }; }, [M, a, b]);
  return <div className="card card-pad space-y-3">
    <b className="block text-[11.5px] uppercase tracking-wider text-gold">🏆 Final countdown hub</b>
    <div className="flex items-center justify-center gap-4 text-center"><div className="flex-1"><TeamBadge t={a} size={44} /><b className="mt-1 block text-[13px]">{a.name}</b><span className="score text-[30px] text-gold">{h.a}</span></div>
      <span className="text-[12px] text-mute">all-time<br />head-to-head<br />{h.n} match{h.n === 1 ? '' : 'es'}</span>
      <div className="flex-1"><TeamBadge t={b} size={44} /><b className="mt-1 block text-[13px]">{b.name}</b><span className="score text-[30px] text-gold">{h.b}</span></div></div>
    {h.last && <p className="text-center text-[12px] text-mute">Last meeting {String(h.last.date).slice(0, 10)}: {resultText(h.last)}</p>}
    <div className="grid gap-2 sm:grid-cols-3">
      <Link to="/playoff-picks" className="btn-gold">🏆 Pick the champion</Link>
      <Link to={`/arena?tab=chat&room=${encodeURIComponent('match:' + id)}`} className="btn-ghost">🔥 Final room in the Arena</Link>
      <Link to={`/arena?tab=create&type=team`} className="btn-ghost">⚔️ Challenge on the Final</Link>
    </div>
  </div>;
}
