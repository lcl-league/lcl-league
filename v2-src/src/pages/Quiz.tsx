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
      <p className="mt-1 text-[14px] text-sub">{when(ev.at ?? ev.starts)} · about {Math.round((ev.ends - ev.starts) / 60e3)} minutes · <button className="font-semibold text-gold underline" onClick={() => document.getElementById('quiz-rules')?.scrollIntoView({ behavior: 'smooth' })}>Rules & points</button></p>
      {ev.prizes?.some(Boolean) && <div className="mt-3 inline-flex flex-wrap justify-center gap-2 text-[13.5px] font-bold">{['🥇', '🥈', '🥉', '🙌 Everyone else'].map((m, i) => ev.prizes[i] ? <span key={m} className="rounded-full bg-gold/15 px-3 py-1 text-gold">{m} {ev.prizes[i]} Gold</span> : null)}</div>}
      {!over && <div className="score mt-4 text-[44px] text-gold">{now < ev.starts ? left(ev.starts - now) : 'LIVE'}</div>}
      {lv && !over && <div className="mt-1 text-[14px] font-semibold text-pitch">👥 {lv.online} online {now < ev.starts ? 'in the lobby' : 'playing now'}</div>}
      <div className="mt-4">{over ? <button className="btn-gold" onClick={() => setPlay(true)}>See the results & answers</button>
        : st !== 'ok' ? <p className="text-[13.5px] text-sub">Link your player profile to take part.</p>
        : live ? <button className="btn-gold h-12 px-8 text-[16px]" onClick={() => { try { document.documentElement.requestFullscreen?.(); } catch { /* */ } setPlay(true); }}>Join the quiz</button>
        : <p className="text-[13.5px] text-sub">The <b className="text-ink">Join</b> button appears 10 minutes before the start.</p>}</div>
      {!!a?.more?.length && <div className="mt-5 border-t border-line pt-4"><div className="eyebrow">Also today</div>
        <div className="mt-2 flex flex-wrap justify-center gap-2">{a.more.map(x => <span key={x.id} className="rounded-full bg-gold/15 px-3 py-1.5 text-[13.5px] font-bold text-gold">{x.title} · {new Date(x.at ?? x.starts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>)}</div></div>}
    </div>}

    <div className="card card-pad flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="eyebrow">How to take part</div><p className="mt-1 text-[15px] font-semibold">Link your profile to participate</p>
        <p className="mt-0.5 text-[13px] text-sub">Only members with a linked LCL profile can play, so every score goes to the right person.</p></div>
      {st === 'out' && <Link to="/account" className="btn-gold shrink-0">Sign in to get ready</Link>}
      {st === 'none' && <Link to="/profile" className="btn-gold shrink-0">Link your profile</Link>}
      {st === 'pending' && <Link to="/profile" className="btn-ghost shrink-0">⏳ Link waiting for approval</Link>}
      {st === 'ok' && <span className="shrink-0 rounded-xl bg-pitch/15 px-4 py-2.5 text-[14px] font-bold text-pitch">✓ You're ready{link?.player_name ? ` — ${link.player_name}` : ''}</span>}
    </div>

    <div className="card overflow-hidden" id="quiz-rules">
      <div className="border-b border-line bg-gold/10 px-5 py-3"><div className="eyebrow">📘 Quiz rules & points</div><p className="mt-0.5 text-[13px] text-sub">Please read before you join — it takes one minute.</p></div>
      <div className="grid gap-5 p-5 lg:grid-cols-3">
        <div><h3 className="font-disp text-[20px] font-bold uppercase">How it works</h3>
          <ol className="mt-2 space-y-1.5 text-[13.5px] text-sub">
            <li>1️⃣ Open this page and tap <b className="text-ink">Join</b> — it appears 10 minutes before the start.</li>
            <li>2️⃣ Everyone gets the <b className="text-ink">same question at the same time</b>.</li>
            <li>3️⃣ A few seconds to read, then <b className="text-ink">8 seconds to answer</b>. You can change your answer until the time is up.</li>
            <li>4️⃣ Each question has 3 to 5 options — only one is right. The right answer is shown after every question.</li>
            <li>5️⃣ Rounds (Cricket, Football, Kerala GK, India GK) with a short break between them. A quiz takes about 8–15 minutes.</li>
          </ol></div>
        <div><h3 className="font-disp text-[20px] font-bold uppercase">Points</h3>
          <p className="mt-2 text-[13.5px] text-sub">A right answer scores <b className="text-ink">100 points</b> plus a <b className="text-ink">speed bonus of up to 100</b> — the faster you answer, the more you get.</p>
          <div className="mt-2 overflow-hidden rounded-xl border border-line text-[13.5px]">
            {[['✅ Right, answered at once', '200'], ['✅ Right, with 6 s left', '175'], ['✅ Right, with 4 s left', '150'], ['✅ Right, with 2 s left', '125'], ['✅ Right, at the last moment', '100'], ['❌ Wrong answer', '0'], ['⏳ No answer / left the quiz screen', '0']].map(([t, n], i) =>
              <div key={t} className={`flex items-center justify-between px-3 py-1.5 ${i % 2 ? 'bg-card2/40' : ''}`}><span>{t}</span><b className={n === '0' ? 'text-mute' : 'text-gold'}>{n}</b></div>)}
          </div>
          <p className="mt-2 text-[12.5px] text-mute">No minus points — a wrong answer just scores 0, so always try. Points from every question are added up.</p></div>
        <div><h3 className="font-disp text-[20px] font-bold uppercase">Winning & fair play</h3>
          <ul className="mt-2 space-y-1.5 text-[13.5px] text-sub">
            <li>🏆 Most points wins. <b className="text-ink">Same points?</b> The faster average answer time wins.</li>
            <li>🪙 Each quiz has its own leaderboard and prizes{ev?.prizes?.some(Boolean) ? <> — 🥇 {ev.prizes[0]} · 🥈 {ev.prizes[1]} · 🥉 {ev.prizes[2]} Gold{ev.prizes[3] ? ', plus a little Gold for everyone who plays' : ''}</> : ''}. Gold is paid about 30 minutes after the quiz, after the fair-play check.</li>
            <li>📊 Every quiz also adds up on the season leaderboard.</li>
            <li>🔗 Only members with a <b className="text-ink">linked player profile</b> can play.</li>
            <li>🚫 Switching to another app or tab scores 0 for that question.</li>
            <li>📱 One phone per player — joining on a second phone stops the first.</li>
            <li>🔒 Your name is printed across every question and the options are in a different order on every phone, so screenshots and sharing don't help.</li>
            <li>⚑ Think an answer is wrong? Tap “This answer looks wrong” — admins check every report and fix the points.</li>
            <li>🌴 Kerala GK questions can be read in Malayalam — tap മലയാളം.</li>
          </ul></div>
      </div>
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
  </div>;
}
