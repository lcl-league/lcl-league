import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { useMyLink } from '../components/PlayerLink';
import { PageHead } from '../components/ui';
import QuizGame from '../components/QuizGame';
import { DEMO_CRICKET, demoAdapter, loadQuiz, quizPublic, type Adapter } from '../lib/quiz';
import { P, photoOf } from '../lib/data';
import { makeLclQuestions } from '../lib/quizgen';

// LCL Quiz Night: a live quiz everyone plays at the same time — session 1 LCL, session 2 real cricket.
const ROUNDS: [string, string, string][] = [
  ['🏏', 'LCL', 'From LCL’s own scorecards: seasons, champions, matches and the players’ own stats and photos.'],
  ['🌍', 'Real cricket', 'World Cups, IPL, legends, records and grounds.'],
  ['⚽', 'Football', 'World Cups, famous clubs, stars and Indian football.'],
  ['🌴', 'Kerala GK', 'Kerala’s history, reformers, literature, places and culture.'],
  ['🇮🇳', 'India GK', 'Freedom struggle, landmarks, symbols, science and sport.'],
];
const when = (t: number) => new Date(t).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const left = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m` : `${m}m ${s % 60}s`; };

export default function Quiz() {
  const { session, profile, isAdmin } = useAuth();
  const { link, ready } = useMyLink();
  const { M, s09 } = useData();
  const [sp, setSp] = useSearchParams();
  const [a, setA] = useState<Adapter | null | undefined>(null), [loaded, setLoaded] = useState(false), [play, setPlay] = useState(false), [now, setNow] = useState(Date.now());
  useEffect(() => { loadQuiz().then(x => { setA(x); setLoaded(true); }).catch(() => setLoaded(true)); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  // how many are in the lobby / playing right now
  const [lv, setLv] = useState<{ online: number } | null>(null);
  useEffect(() => { if (!a || play) return; const ev = a.ev; if (Date.now() < ev.starts - 15 * 60e3 || Date.now() > ev.ends) return; const f = () => a.live(null).then(setLv).catch(() => { }); f(); const t = setInterval(f, 5000); return () => clearInterval(t); }, [a, play]);
  // several quizzes in one evening: when the next one's lobby opens, switch to it
  const nx = a?.more?.[0], sw = !!(a && nx && !play && now > a.ev.ends && now >= nx.starts - 10 * 60e3);
  useEffect(() => { if (sw) loadQuiz().then(setA).catch(() => { }); }, [sw]);
  // season leaderboard: points from every quiz night so far
  const [season, setSeason] = useState<Awaited<ReturnType<typeof quizPublic.season>>>([]);
  useEffect(() => { quizPublic.season().then(setSeason); }, [play]);
  const photoFor = (name: string, player: string | null) => { if (!M || !player) return null; const p = P(M, player); return p ? photoOf(M, p) : null; };
  const who = `${profile?.full_name || 'LCL member'} · ${String(profile?.mobile || '').slice(-4)}`;
  // admins: a demo with real LCL questions and sample cricket questions, on this phone only
  const demo = useMemo(() => sp.get('demo') === '1' && isAdmin && M ? demoAdapter([...makeLclQuestions(M, s09, [], 4).map(q => ({ ...q, session: 1 })), ...DEMO_CRICKET], profile?.full_name || 'You') : null, [sp, isAdmin, M]);
  if (demo) return <QuizGame a={demo} who={who} photoFor={photoFor} onExit={() => setSp({})} />;
  if (a && play) return <QuizGame a={a} who={who} photoFor={photoFor} onExit={() => { setPlay(false); loadQuiz().then(setA); }} />;

  const st = !session ? 'out' : !ready ? 'wait' : link?.status === 'approved' || isAdmin ? 'ok' : link?.status === 'pending' ? 'pending' : 'none';
  const ev = a?.ev, live = ev && now >= ev.starts - 10 * 60e3 && now < ev.ends + 5e3, over = ev && now >= ev.ends;
  return <div className="space-y-5">
    <PageHead eyebrow="Games" title="LCL Quiz Night" sub="A live quiz for the whole LCL family on days without matches — cricket, football, Kerala and India GK. Everyone answers the same question at the same time.">
      {!ev && <span className="inline-flex items-center gap-2 rounded-full bg-gold px-3.5 py-1.5 text-[13px] font-extrabold uppercase tracking-wider text-[#1a1200]">⏳ Next quiz coming soon</span>}
    </PageHead>

    {ev && <div className="card relative overflow-hidden p-5 text-center sm:p-6">
      <div className="pointer-events-none absolute -right-4 -top-6 text-[120px] opacity-[.07]">🧠</div>
      <div className="eyebrow">{over ? 'Finished' : live ? 'Starting now' : 'Next quiz'}{ev.audience === 'admins' ? ' · admins-only test' : ''}</div>
      <h2 className="mt-1 font-disp text-[30px] font-extrabold uppercase leading-tight">{ev.title}</h2>
      <p className="mt-1 text-[14px] text-sub">{when(ev.starts)} · about {Math.round((ev.ends - ev.starts) / 60e3)} minutes</p>
      {ev.prizes?.some(Boolean) && <div className="mt-3 inline-flex flex-wrap justify-center gap-2 text-[13.5px] font-bold">{['🥇', '🥈', '🥉', '🙌 Everyone else'].map((m, i) => ev.prizes[i] ? <span key={m} className="rounded-full bg-gold/15 px-3 py-1 text-gold">{m} {ev.prizes[i]} Gold</span> : null)}</div>}
      {!over && <div className="score mt-4 text-[44px] text-gold">{now < ev.starts ? left(ev.starts - now) : 'LIVE'}</div>}
      {lv && !over && <div className="mt-1 text-[14px] font-semibold text-pitch">👥 {lv.online} online {now < ev.starts ? 'in the lobby' : 'playing now'}</div>}
      <div className="mt-4">{over ? <button className="btn-gold" onClick={() => setPlay(true)}>See the results & answers</button>
        : st !== 'ok' ? <p className="text-[13.5px] text-sub">Link your player profile to take part.</p>
        : live ? <button className="btn-gold h-12 px-8 text-[16px]" onClick={() => { try { document.documentElement.requestFullscreen?.(); } catch { /* */ } setPlay(true); }}>Join the quiz</button>
        : <p className="text-[13.5px] text-sub">The <b className="text-ink">Join</b> button appears 10 minutes before the start.</p>}</div>
      {!!a?.more?.length && <div className="mt-5 border-t border-line pt-4"><div className="eyebrow">Also today</div>
        <div className="mt-2 flex flex-wrap justify-center gap-2">{a.more.map(x => <span key={x.id} className="rounded-full bg-gold/15 px-3 py-1.5 text-[13.5px] font-bold text-gold">{x.title} · {new Date(x.starts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>)}</div></div>}
    </div>}

    <div className="card card-pad flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="eyebrow">How to take part</div><p className="mt-1 text-[15px] font-semibold">Link your profile to participate</p>
        <p className="mt-0.5 text-[13px] text-sub">Only members with a linked LCL profile can play, so every score goes to the right person.</p></div>
      {st === 'out' && <Link to="/account" className="btn-gold shrink-0">Sign in to get ready</Link>}
      {st === 'none' && <Link to="/profile" className="btn-gold shrink-0">Link your profile</Link>}
      {st === 'pending' && <Link to="/profile" className="btn-ghost shrink-0">⏳ Link waiting for approval</Link>}
      {st === 'ok' && <span className="shrink-0 rounded-xl bg-pitch/15 px-4 py-2.5 text-[14px] font-bold text-pitch">✓ You're ready{link?.player_name ? ` — ${link.player_name}` : ''}</span>}
    </div>

    {season.length > 0 && <div className="card card-pad">
      <div className="eyebrow">🏆 Quiz season leaderboard</div>
      <p className="mt-0.5 text-[12.5px] text-mute">Points from every Quiz Night so far. The top 3 of each night get a 🧠 badge on their player page.</p>
      <div className="mt-2 divide-y divide-line/60">{season.slice(0, 15).map((r, i) => <div key={i} className={`flex items-center gap-3 py-2 ${r.me ? 'text-gold' : ''}`}>
        <span className="w-6 text-center font-bold text-mute">{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
        <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{r.name}{r.me ? ' (you)' : ''}</b><span className="text-[11.5px] text-mute">{r.player ? `${r.player} · ` : ''}{r.quizzes} {r.quizzes === 1 ? 'quiz' : 'quizzes'}{r.wins ? ` · ${r.wins} ${r.wins === 1 ? 'win' : 'wins'}` : ''}{r.podiums ? ` · ${r.podiums} top-3` : ''}</span></span>
        <span className="score text-[19px] text-gold">{r.points}</span></div>)}</div>
    </div>}

    <div className="eyebrow">Rounds — each quiz night picks some of these</div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{ROUNDS.map(([i, t, d]) => <div key={t} className="card p-5"><div className="text-[38px] leading-none">{i}</div><h3 className="mt-3 font-disp text-[24px] font-bold uppercase">{t}</h3><p className="mt-1 text-[13.5px] text-sub">{d}</p></div>)}</div>

    <div className="card card-pad">
      <div className="eyebrow">Rules</div>
      <ul className="mt-2 grid gap-2 text-[13.5px] text-sub sm:grid-cols-2">
        <li>📖 A few seconds to read each question, then <b className="text-ink">8 seconds</b> to answer — you can change your answer until time is up.</li>
        <li>🔢 Every question has 3 to 5 options — one is right.</li>
        <li>⚡ Right answers score 100–200 points: the faster, the more.</li>
        <li>⏱️ One or more rounds with a short break between them — all done within 15 minutes.</li>
        <li>🚫 Leaving the quiz screen (another app or tab) scores 0 for that question.</li>
        <li>🔒 Your name is printed across every question, and options are in a different order on every phone.</li>
        <li>📱 One phone per player — if you join on a second phone, the first one stops.</li>
        <li>🤝 Same points? The faster average answer time wins. Gold prizes are paid about 30 minutes after the quiz, once admins have checked fair play.</li>
        <li>⚑ Think an answer is wrong? Tap “This answer looks wrong” — admins check every report and fix the points.</li>
        <li>🌴 Kerala GK questions can be read in Malayalam — tap മലയാളം on the question.</li>
      </ul>
      {isAdmin && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4"><button className="btn-gold btn-sm" disabled={!M} onClick={() => setSp({ demo: '1' })}>▶ Try the demo (admins)</button><Link to="/admin" className="btn-ghost btn-sm">Schedule a quiz night</Link>
        {loaded && a === undefined && <span className="text-[12px] text-gold">Run supabase/quiz.sql to turn on Quiz Night.</span>}</div>}
    </div>
  </div>;
}
