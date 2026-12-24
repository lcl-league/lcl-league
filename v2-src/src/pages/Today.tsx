import { FanVote } from '../components/Extras24';
import { MatchPreview } from '../components/Insights';
import { useQuickResults } from '../lib/more';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, Lock } from 'lucide-react';
import { useData, type Model } from '../lib/data';
import { Empty, Loading, PageHead, TeamBadge } from '../components/ui';
import { ct, fantasyDetail, fx, isOpen, loadGames, lockAt, predPoints, tcase, tcode, type CMine, type Games, type MyTeam, type PMatch } from '../lib/games';

// Match-day hub: everything a fan needs for today's matches on one screen.
const istDay = (t: number | string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const hms = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(v => String(v).padStart(2, '0')).join(':'); };
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
function teamOf(M: Model, name: string) { const n = name.toUpperCase().replace(/GAINTS/, 'GIANTS'); return [...M.teams.values()].find((t: any) => t.name.toUpperCase().replace(/GAINTS/, 'GIANTS') === n) || null; }

// one load shared by everything on the page (Home's match-day banner and For you card ask at the same time); kept 60 s
let dayCache: { s09: any; at: number; p: Promise<[Games, MyTeam[], CMine[]]> } | null = null;
function loadDay(s09: any) {
  if (dayCache && dayCache.s09 === s09 && Date.now() - dayCache.at < 60e3) return dayCache.p;
  const p = loadGames(s09).then(async g => { const [t, c] = await Promise.all([fx.myTeams(g.ix).catch(() => [] as MyTeam[]), ct.mine().catch(() => [] as CMine[])]); return [g, t, c] as [Games, MyTeam[], CMine[]]; });
  dayCache = { s09, at: Date.now(), p }; p.catch(() => { dayCache = null; }); return p;
}
export function useMatchDay() {
  const { s09 } = useData();
  const [G, setG] = useState<Games | null>(null), [teams, setTeams] = useState<MyTeam[]>([]), [cts, setCts] = useState<CMine[]>([]), [err, setErr] = useState('');
  useEffect(() => { if (!s09) return; let dead = false;
    loadDay(s09).then(([g, t, c]) => { if (!dead) { setG(g); setTeams(t); setCts(c); } }).catch(e => !dead && setErr(e.message));
    return () => { dead = true; }; }, [s09]);
  const day = useMemo(() => { if (!G) return null;
    const today = istDay(Date.now()), byDay = (d: string) => G.ms.filter(m => istDay(m.starts_at) === d).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const todays = byDay(today); if (todays.length) return { today: true, d: today, ms: todays };
    const next = G.ms.filter(m => Date.parse(m.starts_at) > Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
    return next ? { today: false, d: istDay(next.starts_at), ms: byDay(istDay(next.starts_at)) } : { today: false, d: '', ms: [] as PMatch[] };
  }, [G]);
  const status = (m: PMatch) => { const pick = G?.mine[m.match_id], ts = teams.filter(t => t.match_id === m.match_id), bs = new Set(cts.filter(c => c.match_id === m.match_id && c.is_me && c.size !== 100).map(c => c.contest_id)).size;
    return { pick: !!pick, teams: ts.length, battles: bs, ready: !!pick && ts.length > 0 }; };
  return { G, teams, cts, day, status, err };
}

export default function Today() {
  const { M } = useData();
  const { G, teams, cts, day, status, err } = useMatchDay();
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  if (err) return <div className="card card-pad text-red">{err}</div>;
  if (!M || !G || !day) return <Loading />;
  if (!day.ms.length) return <div className="space-y-5"><PageHead eyebrow="Match day" title="No matches scheduled" /><Empty title="Fixtures appear here as soon as they are announced" /></div>;
  const first = day.ms.find(m => isOpen(m));
  const label = new Date(day.ms[0].starts_at).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const ready = day.ms.filter(m => isOpen(m) && status(m).ready).length, openN = day.ms.filter(isOpen).length;
  return <div className="space-y-5">
    <PageHead eyebrow={day.today ? '🏏 Match day' : 'Next match day'} title={day.today ? 'Today’s matches' : label} sub={day.today ? `${label} · ${day.ms.length} match${day.ms.length === 1 ? '' : 'es'}${openN ? ` · you’re ready for ${ready} of ${openN}` : ''}` : `${day.ms.length} match${day.ms.length === 1 ? '' : 'es'} — get your picks and teams in early.`} />
    {first && <div className="card flex items-center gap-3 border-gold/50 bg-gold/10 p-3.5"><Lock size={18} className="text-gold" /><span className="min-w-0 flex-1"><span className="block text-[11px] font-bold uppercase tracking-wider text-gold">Next lock · {tcode(G.ix, first.team_a)} v {tcode(G.ix, first.team_b)}</span><span className="text-[12px] text-sub">Picks and teams lock 30 min before the start</span></span><span className="score text-[26px] text-gold">{hms(lockAt(first) - Date.now())}</span></div>}
    <div className="space-y-4">{day.ms.map(m => <MatchCard key={m.match_id} M={M} G={G} m={m} st={status(m)} teams={teams.filter(t => t.match_id === m.match_id)} cts={cts.filter(c => c.match_id === m.match_id)} />)}</div>
  </div>;
}

function Step({ done, to, icon, title, sub, cta }: { done: boolean; to: string; icon: string; title: string; sub: string; cta: string }) {
  return <Link to={to} className={`flex items-center gap-3 rounded-xl border p-3 transition ${done ? 'border-pitch/40 bg-pitch/10' : 'border-gold/40 bg-card2 hover:border-gold'}`}>
    <span className="text-[22px]">{icon}</span><span className="min-w-0 flex-1"><b className="block text-[13.5px]">{title}</b><span className="block truncate text-[11.5px] text-mute">{sub}</span></span>
    {done ? <span className="flex items-center gap-1 text-[12px] font-bold text-pitch"><Check size={15} /> Done</span> : <span className="flex items-center text-[12px] font-bold text-gold">{cta}<ChevronRight size={15} /></span>}
  </Link>;
}

function MatchCard({ M, G, m, st, teams, cts }: { M: Model; G: Games; m: PMatch; st: { pick: boolean; teams: number; battles: number }; teams: MyTeam[]; cts: CMine[] }) {
  const { Q } = useQuickResults(); const q = Q[m.match_id];
  const A = teamOf(M, m.team_a), B = teamOf(M, m.team_b), fxr = G.ix.fxById[m.match_id], open = isOpen(m), started = Date.now() >= Date.parse(m.starts_at), r = G.ix.result[m.match_id];
  const pick = G.mine[m.match_id], pp = r ? predPoints(G.ix, pick, r) : null, best = r && teams.length ? Math.max(...teams.map(t => fantasyDetail(G.ix, t, r).total)) : null;
  const battles = [...new Set(cts.filter(c => c.is_me && c.size !== 100).map(c => c.contest_id))].length;
  return <article className="card overflow-hidden">
    <div className="hero-navy relative p-4">
      <div className="flex items-center justify-between text-[11.5px] text-white/70"><span>{fxr?.title || m.title || 'Match'}</span>{r ? <span className="font-bold text-gold">RESULT</span> : started ? <span className="font-bold text-gold">SCORECARD DUE {new Date(Date.parse(m.starts_at) + 7 * 864e5).toLocaleDateString([], { day: 'numeric', month: 'short' }).toUpperCase()}</span> : <span>{time(m.starts_at)}</span>}</div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
        <div className="flex flex-col items-center gap-1.5">{A && <TeamBadge t={A} size={50} />}<b className="text-[13.5px] leading-tight text-white">{tcase(m.team_a)}</b></div>
        <span className="score text-[26px] text-gold">VS</span>
        <div className="flex flex-col items-center gap-1.5">{B && <TeamBadge t={B} size={50} />}<b className="text-[13.5px] leading-tight text-white">{tcase(m.team_b)}</b></div>
      </div>
      {r && <p className="mt-3 text-center text-[13px] font-semibold text-gold">{tcase(r.text || '')}</p>}
      {!r && q && <p className="mt-3 text-center text-[13px] font-semibold text-gold">🏁 {q.text}{q.potm ? ` · POTM ${q.potm}` : ''}</p>}
    </div>
    <div className="space-y-2 p-3">
      {!r && !started && <MatchPreview a={m.team_a} b={m.team_b} compact />}
      {started && <FanVote matchId={m.match_id} a={m.team_a} b={m.team_b} start={m.starts_at} />}
      {open ? <>
        <Step done={st.pick} to="/play" icon="🎯" title="Your prediction" sub={st.pick ? `Winner: ${tcase(pick!.pick)}` : 'Winner, POTM, top scorer, top wicket taker'} cta="Predict" />
        <Step done={st.teams > 0} to={`/fantasy?m=${encodeURIComponent(m.match_id)}`} icon="⭐" title="Your fantasy team" sub={st.teams ? `${st.teams} team${st.teams > 1 ? 's' : ''} saved — tap to edit` : 'Pick your players, captain and vice-captain'} cta="Make team" />
        <Step done={battles > 0} to={`/fantasy?m=${encodeURIComponent(m.match_id)}`} icon="⚔️" title="Gold battles" sub={battles ? `In ${battles} battle${battles > 1 ? 's' : ''} — add more or invite friends` : st.teams ? 'Join a battle with your team' : 'Save a team first, then join'} cta="Join" />
      </> : r ? <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-card2 p-2.5"><div className="score text-[22px] text-gold">{pp ? pp.total : '–'}</div><div className="text-[10.5px] uppercase text-mute">Prediction pts</div></div>
        <div className="rounded-xl bg-card2 p-2.5"><div className="score text-[22px] text-gold">{best ?? '–'}</div><div className="text-[10.5px] uppercase text-mute">Fantasy pts</div></div>
        <Link to="/fantasy?tab=fin" className="rounded-xl bg-card2 p-2.5"><div className="score text-[22px] text-gold">{battles}</div><div className="text-[10.5px] uppercase text-mute">Battles ›</div></Link>
      </div> : <div className="rounded-xl bg-card2 p-3 text-center text-[13px] text-sub">🔒 Picks and teams are locked{st.pick || st.teams ? ` — you have ${[st.pick && 'a prediction', st.teams && `${st.teams} team${st.teams > 1 ? 's' : ''}`, battles && `${battles} battle${battles > 1 ? 's' : ''}`].filter(Boolean).join(', ')}` : ''}. Points arrive when the scorecard is uploaded (within a week).</div>}
    </div>
  </article>;
}
