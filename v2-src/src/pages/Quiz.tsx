import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { useMyLink } from '../components/PlayerLink';
import { PageHead } from '../components/ui';
import QuizGame from '../components/QuizGame';
import { DEMO_CRICKET, demoAdapter, loadQuiz, quizPublic, type Adapter, type Entry, type MonRow, type Period } from '../lib/quiz';
import { SB_URL } from '../lib/supabase';
import { P, photoOf } from '../lib/data';
import { makeLclQuestions } from '../lib/quizgen';

// LCL Quiz Night: a live quiz everyone plays at the same time — session 1 LCL, session 2 real cricket.
const ROUNDS: [string, string, string][] = [
  ['🏏', 'LCL (last 12 months)', 'From LCL’s own scorecards of the last 12 months: champions, matches and the players’ own stats and photos.'],
  ['🏆', 'Sports', 'Real cricket, football and other sports — World Cups, IPL, Olympics, chess, tennis and more.'],
  ['🎬', 'Cinema & Music', 'Malayalam movies and songs, plus Bollywood and Tamil hits.'],
  ['🧠', 'General Knowledge', 'Kerala, India and the world — history, places, people and science.'],
  ['🧮', 'Quick maths', 'Simple sums and puzzles you can do in your head.'],
]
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
  // paid quizzes: entry fee, pot so far, my entry and pass
  const [champs, setChamps] = useState<{ week: string; name: string; player: string | null; points: number }[]>([]);
  useEffect(() => { quizPublic.champions().then(setChamps).catch(() => { }); }, []);
  const [en, setEn] = useState<Entry | null>(null), [enBusy, setEnBusy] = useState(''), [enMsg, setEnMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const evId = a?.ev?.id;
  useEffect(() => { if (!evId) { setEn(null); return; } let off = false; const go = () => quizPublic.entry(evId).then(x => { if (!off) setEn(x); }).catch(() => { }); go(); const t = setInterval(go, 30000); return () => { off = true; clearInterval(t); }; }, [evId, play]);
  const enter = async () => { if (!evId || !en) return; const pass = !en.champion && en.pass_end && new Date(a!.ev.at ?? a!.ev.starts).toISOString().slice(0, 10) <= en.pass_end;
    if (!pass && !confirm(`Pay ${en.fee} Gold to enter "${a!.ev.title}"? 80% of all entry Gold goes into the prize pot.`)) return;
    setEnBusy('enter'); setEnMsg(null); try { setEn(await quizPublic.enter(evId)); setEnMsg({ t: pass ? 'You are in — your quiz pass covers this quiz ✓' : `You are in ✓ ${en.fee} Gold paid.` }); } catch (e: any) { setEnMsg({ t: e.message, bad: true }); } setEnBusy(''); };
  const buyPass = async (k: 'week' | 'month' | 'year') => { if (!en) return; const price = k === 'week' ? en.week : k === 'month' ? en.month : en.year;
    if (!confirm(`Buy a ${k === 'week' ? 'weekly' : k === 'month' ? 'monthly' : 'yearly'} quiz pass for ${price} Gold? It covers every daily quiz for ${k === 'week' ? '7 days' : k === 'month' ? '30 days' : '365 days'}.`)) return;
    setEnBusy(k); setEnMsg(null); try { const r = await quizPublic.passBuy(k); setEnMsg({ t: `Pass bought ✓ Valid ${r.starts} to ${r.ends}.` }); if (evId) setEn(await quizPublic.entry(evId)); } catch (e: any) { setEnMsg({ t: e.message, bad: true }); } setEnBusy(''); };
  useEffect(() => { if (!a || play) return; const ev = a.ev; if (Date.now() < ev.starts - 15 * 60e3 || Date.now() > ev.ends) return; const f = () => a.live(null).then(setLv).catch(() => { }); f(); const t = setInterval(f, 5000); return () => clearInterval(t); }, [a, play]);
  // several quizzes in one evening: when the next one's lobby opens, switch to it
  const nx = a?.more?.[0], sw = !!(a && nx && !play && now > a.ev.ends && now >= nx.starts - 10 * 60e3);
  useEffect(() => { if (sw) loadQuiz().then(setA).catch(() => { }); }, [sw]);
  // season leaderboard: points from every quiz night so far
  const [season, setSeason] = useState<Awaited<ReturnType<typeof quizPublic.season>>>([]);
  useEffect(() => { quizPublic.season().then(setSeason); }, [play]);
  // leaderboards: tonight / this month / season; the month's leader is the Quiz Champion
  const [bt, setBt] = useState<'night' | 'month' | 'season'>('night'), [night, setNight] = useState<Period[]>([]), [month, setMonth] = useState<Period[]>([]);
  useEffect(() => { const d = new Date(), d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()), m0 = new Date(d.getFullYear(), d.getMonth(), 1), far = new Date(Date.now() + 864e5);
    quizPublic.period(d0, far).then(setNight); quizPublic.period(m0, far).then(setMonth); }, [play]);
  useEffect(() => { if (!night.length && month.length) setBt('month'); }, [night.length, month.length]);
  // practice: real questions from finished quizzes, on this phone only — no points, no Gold
  const [practice, setPractice] = useState<Adapter | null>(null), [pBusy, setPBusy] = useState(false);
  const startPractice = async () => { setPBusy(true); try { const qs = await quizPublic.practice(10); if (qs.length >= 3) setPractice(demoAdapter(qs, profile?.full_name || 'You', 5000, 'Practice — LCL Quiz')); } finally { setPBusy(false); } };
  const photoFor = (name: string, player: string | null) => { if (!M || !player) return null; const p = P(M, player); return p ? photoOf(M, p) : null; };
  const who = `${profile?.full_name || 'LCL member'} · ${String(profile?.mobile || '').slice(-4)}`;
  // admins: a demo with real LCL questions and sample cricket questions, on this phone only
  const demo = useMemo(() => sp.get('demo') === '1' && isAdmin && M ? demoAdapter([...makeLclQuestions(M, s09, [], 4).map(q => ({ ...q, session: 1 })), ...DEMO_CRICKET], profile?.full_name || 'You') : null, [sp, isAdmin, M]);
  if (practice) return <QuizGame a={practice} who={who} photoFor={photoFor} onExit={() => setPractice(null)} />;
  if (demo) return <QuizGame a={demo} who={who} photoFor={photoFor} onExit={() => setSp({})} />;
  if (a && play) return <QuizGame a={a} who={who} photoFor={photoFor} onExit={() => { setPlay(false); loadQuiz().then(setA); }} />;

  const st = !session ? 'out' : !ready ? 'wait' : link?.status === 'approved' || isAdmin ? 'ok' : link?.status === 'pending' ? 'pending' : 'none';
  const ev = a?.ev, live = ev && now >= ev.starts - 10 * 60e3 && now < ev.ends + 5e3, over = ev && now >= ev.ends;
  return <div className="space-y-5">
    <PageHead eyebrow="Games" title="LCL Quiz Night" sub="A live quiz for the whole LCL family every night at 10:00 and 10:30 PM India time — LCL, sports, cinema & music, GK and quick maths. Everyone answers the same question at the same time.">
      {!ev && <span className="inline-flex items-center gap-2 rounded-full bg-gold px-3.5 py-1.5 text-[13px] font-extrabold uppercase tracking-wider text-[#1a1200]">⏳ Next quiz coming soon</span>}
    </PageHead>

    {session && <RateCard open={sp.get('rate') === '1'} />}
    {ev && <div className="card relative overflow-hidden p-5 text-center sm:p-6">
      <div className="pointer-events-none absolute -right-4 -top-6 text-[120px] opacity-[.07]">🧠</div>
      <div className="eyebrow">{over ? 'Finished' : live ? 'Starting now' : 'Next quiz'}{ev.audience === 'admins' ? ' · admins-only test' : ''}</div>
      <h2 className="mt-1 font-disp text-[30px] font-extrabold uppercase leading-tight">{ev.title}</h2>
      <p className="mt-1 text-[14px] text-sub">{when(ev.at ?? ev.starts)} · about {Math.round((ev.ends - ev.starts) / 60e3)} minutes · <button className="font-semibold text-gold underline" onClick={() => document.getElementById('quiz-rules')?.scrollIntoView({ behavior: 'smooth' })}>Rules & points</button></p>
      {ev.prizes?.some(Boolean) && <div className="mt-3 inline-flex flex-wrap justify-center gap-2 text-[13.5px] font-bold">{['🥇', '🥈', '🥉', '🙌 Everyone else'].map((m, i) => ev.prizes[i] ? <span key={m} className="rounded-full bg-gold/15 px-3 py-1 text-gold">{m} {ev.prizes[i]} Gold</span> : null)}</div>}
      {en && <div className="mx-auto mt-3 grid max-w-md grid-cols-3 gap-2 text-center">{([['Entry', `${en.fee} Gold`], ['Prize pot', `${en.pot} Gold`], ['Players', `${en.players}`]] as const).map(([l, v]) => <div key={l} className="rounded-xl bg-gold/10 px-2 py-2"><div className="text-[11px] font-bold uppercase tracking-wider text-sub">{l}</div><div className="text-[18px] font-extrabold text-gold">{v}</div></div>)}
        <p className="col-span-3 text-[12.5px] text-sub">80% of all entry Gold is the prize pot, shared by the top 40% ({en.winners} {en.winners === 1 ? 'player' : 'players'} now) — bigger shares at the top.</p></div>}
      {!over && <div className="score mt-4 text-[44px] text-gold">{now < ev.starts ? left(ev.starts - now) : 'LIVE'}</div>}
      {lv && !over && <div className="mt-1 text-[14px] font-semibold text-pitch">👥 {lv.online} online {now < ev.starts ? 'in the lobby' : 'playing now'}</div>}
      <div className="mt-4">{over ? <button className="btn-gold" onClick={() => setPlay(true)}>See the results & answers</button>
        : st !== 'ok' ? <p className="text-[13.5px] text-sub">Link your player profile to take part.</p>
        : en && !en.entered ? (en.open ? <div><button className="btn-gold h-12 px-8 text-[16px]" disabled={!!enBusy} onClick={enter}>{!en.champion && en.pass_end && new Date(ev.at ?? ev.starts).toISOString().slice(0, 10) <= en.pass_end ? 'Enter with my quiz pass' : `Pay ${en.fee} Gold & enter`}</button>{en.coins != null && <p className="mt-1.5 text-[12.5px] text-mute">You have {en.coins} Gold</p>}</div> : <p className="text-[13.5px] text-sub">Entry for this quiz is closed.</p>)
        : live ? <button className="btn-gold h-12 px-8 text-[16px]" onClick={() => { try { document.documentElement.requestFullscreen?.(); } catch { /* */ } setPlay(true); }}>Join the quiz</button>
        : <p className="text-[13.5px] text-sub">{en?.entered ? <>✅ You are in. </> : ''}The <b className="text-ink">Join</b> button appears 10 minutes before the start.</p>}</div>
      {enMsg && <p className={`mt-2 text-[13px] ${enMsg.bad ? 'text-red' : 'text-pitch'}`}>{enMsg.t}</p>}
      {en && st === 'ok' && <div className="mt-5 border-t border-line pt-4"><div className="eyebrow">🎟️ Quiz pass — every daily quiz, no need to pay each time</div>
        {en.pass_end && <p className="mt-1 text-[13px] font-semibold text-pitch">Your pass is valid until {new Date(en.pass_end + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.</p>}
        <div className="mt-2 flex flex-wrap justify-center gap-2"><button className="btn-ghost btn-sm" disabled={!!enBusy} onClick={() => buyPass('week')}>Weekly pass · {en.week} Gold <span className="text-pitch">(10% off)</span></button><button className="btn-ghost btn-sm" disabled={!!enBusy} onClick={() => buyPass('month')}>Monthly pass · {en.month} Gold <span className="text-pitch">(25% off)</span></button><button className="btn-ghost btn-sm" disabled={!!enBusy} onClick={() => buyPass('year')}>Yearly pass · {en.year} Gold <span className="text-pitch">(50% off)</span></button></div></div>}
      {!!a?.more?.length && <div className="mt-5 border-t border-line pt-4"><div className="eyebrow">Also today</div>
        <div className="mt-2 flex flex-wrap justify-center gap-2">{a.more.map(x => <span key={x.id} className="rounded-full bg-gold/15 px-3 py-1.5 text-[13.5px] font-bold text-gold">{x.title} · {new Date(x.at ?? x.starts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>)}</div></div>}
    </div>}

    {champs.length > 0 && <div className="card card-pad"><div className="eyebrow">🏆 Weekly Quiz Champions</div>
      <p className="mt-1 text-[12.5px] text-sub">Every Friday at 10:30 PM IST: the Weekly Champion Quiz (5 Gold entry, quiz passes don't cover it). The winner goes on this wall.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">{champs.map(c => <div key={c.week + c.name} className="flex items-center gap-3 rounded-xl bg-gold/10 px-3 py-2"><span className="text-[22px]">🏆</span><span className="min-w-0 flex-1"><b className="block truncate">{c.name}</b><span className="block text-[11.5px] text-mute">{c.player ? `${c.player} · ` : ''}week of {new Date(c.week + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span></span><span className="score text-[18px] text-gold">{c.points}</span></div>)}</div></div>}
    <div className="card card-pad flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="eyebrow">How to take part</div><p className="mt-1 text-[15px] font-semibold">Link your profile to participate</p>
        <p className="mt-0.5 text-[13px] text-sub">Only members with a linked LCL profile can play, so every score goes to the right person.</p></div>
      {st === 'out' && <Link to="/account" className="btn-gold shrink-0">Sign in to get ready</Link>}
      {st === 'none' && <Link to="/profile" className="btn-gold shrink-0">Link your profile</Link>}
      {st === 'pending' && <Link to="/profile" className="btn-ghost shrink-0">⏳ Link waiting for approval</Link>}
      {st === 'ok' && <span className="shrink-0 rounded-xl bg-pitch/15 px-4 py-2.5 text-[14px] font-bold text-pitch">✓ You're ready{link?.player_name ? ` — ${link.player_name}` : ''}</span>}
    </div>

    {st === 'ok' && <div className="card card-pad flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="eyebrow">🎯 Practice</div><p className="mt-1 text-[15px] font-semibold">Warm up any time</p>
        <p className="mt-0.5 text-[13px] text-sub">10 real questions from past quizzes, on your phone only — same timer, no points and no Gold.</p></div>
      <button className="btn-ghost shrink-0" disabled={pBusy || !!live} onClick={startPractice}>{pBusy ? 'Loading…' : live ? 'Not during a live quiz' : 'Start practice'}</button>
    </div>}
    {isAdmin && <QuizAdminLive a={a || null} now={now} />}
    {isAdmin && <QuizFeedbackAdmin />}
    <div className="card overflow-hidden" id="quiz-rules">
      <div className="border-b border-line bg-gold/10 px-5 py-3"><div className="eyebrow">📘 Quiz rules & points</div><p className="mt-0.5 text-[13px] text-sub">Please read before you join — it takes one minute.</p></div>
      <div className="grid gap-5 p-5 lg:grid-cols-3">
        <div><h3 className="font-disp text-[20px] font-bold uppercase">How it works</h3>
          <ol className="mt-2 space-y-1.5 text-[13.5px] text-sub">
            <li>1️⃣ Daily quizzes at <b className="text-ink">10:00 and 10:30 PM India time</b>. Entry is <b className="text-ink">2 Gold</b> per quiz (or use a weekly, monthly or yearly pass). Pay any time before the start, then tap <b className="text-ink">Join</b> — it appears 10 minutes before the start.</li>
            <li>2️⃣ Everyone gets the <b className="text-ink">same question at the same time</b>.</li>
            <li>3️⃣ A few seconds to read, then <b className="text-ink">8 seconds to answer</b>. You can change your answer until the time is up.</li>
            <li>4️⃣ Each question has 3 to 5 options — only one is right. The right answer is shown for 10 seconds after every question.</li>
            <li>5️⃣ Rounds (LCL, Sports, Cinema & Music, General Knowledge, Quick maths) with a short break between them. A quiz takes about 8–15 minutes.</li>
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
            <li>💰 Paid quizzes: 80% of all entry Gold is the prize pot, and the <b className="text-ink">top 40% of players share it</b> — 1st gets the biggest share, then less and less down the list. You need at least 1 right answer to win.</li>
            <li>↩️ Fewer than 5 players, or the quiz is cancelled? Everyone gets their entry Gold back automatically.</li>
            <li>🔥 Play on 7 days in a row: <b className="text-ink">+5 Gold</b> streak bonus (again at 14, 21 days…). Plus +1 Gold daily login bonus.</li>
            <li>🏆 Every Friday's 10:30 PM quiz is the <b className="text-ink">Weekly Champion Quiz</b> (5 Gold entry) — the winner goes on the Champions wall.</li>
            <li>📊 Every quiz also adds up on the season leaderboard.</li>
            <li>🔗 Only members with a <b className="text-ink">linked player profile</b> can play.</li>
            <li>🚫 Switching to another app or tab scores 0 for that question.</li>
            <li>📱 One phone per player — joining on a second phone stops the first.</li>
            <li>🔒 Your name is printed across every question and the options are in a different order on every phone, so screenshots and sharing don't help.</li>
            <li>⚑ Think an answer is wrong? Tap “This answer looks wrong” — admins check every report and fix the points.</li>
            <li>🌴 Every question can be read in Malayalam — tap മലയാളം.</li>
          </ul></div>
      </div>
    </div>

    {(season.length > 0 || month.length > 0) && (() => { const L = bt === 'night' ? night : bt === 'month' ? month : season; const champ = month[0];
      return <div className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="eyebrow">🏆 Quiz leaderboard</div>
          <div className="seg">{([['night', 'Tonight'], ['month', 'This month'], ['season', 'Season']] as const).map(([k, l]) => <button key={k} aria-pressed={bt === k} onClick={() => setBt(k)}>{l}</button>)}</div></div>
        {champ && <p className="mt-2 rounded-xl bg-gold/10 px-3 py-2 text-[13px]">🧠 <b className="text-gold">Quiz Champion of {new Date().toLocaleString([], { month: 'long' })}:</b> {champ.name}{champ.player ? ` (${champ.player})` : ''} · {champ.points} points from {champ.quizzes} {champ.quizzes === 1 ? 'quiz' : 'quizzes'}</p>}
        <p className="mt-2 text-[12.5px] text-mute">{bt === 'night' ? 'All of tonight’s quizzes added together.' : bt === 'month' ? 'Every quiz this month — the leader at the end of the month is the Quiz Champion.' : 'Points from every Quiz Night so far. The top 3 of each night get a 🧠 badge on their player page.'}</p>
        {!L.length ? <p className="mt-3 text-[13px] text-sub">No finished quizzes in this period yet.</p>
        : <div className="mt-2 divide-y divide-line/60">{L.slice(0, 15).map((r, i) => <div key={i} className={`flex items-center gap-3 py-2 ${r.me ? 'text-gold' : ''}`}>
          <span className="w-6 text-center font-bold text-mute">{i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
          <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{r.name}{r.me ? ' (you)' : ''}{bt === 'month' && i === 0 ? ' 🧠' : ''}</b><span className="text-[11.5px] text-mute">{r.player ? `${r.player} · ` : ''}{r.quizzes} {r.quizzes === 1 ? 'quiz' : 'quizzes'}{r.wins ? ` · ${r.wins} ${r.wins === 1 ? 'win' : 'wins'}` : ''}</span></span>
          <span className="score text-[19px] text-gold">{r.points}</span></div>)}</div>}
      </div>; })()}

    <div className="eyebrow">Rounds — each quiz night picks some of these</div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{ROUNDS.map(([i, t, d]) => <div key={t} className="card p-5"><div className="text-[38px] leading-none">{i}</div><h3 className="mt-3 font-disp text-[24px] font-bold uppercase">{t}</h3><p className="mt-1 text-[13.5px] text-sub">{d}</p></div>)}</div>
  </div>;
}

// admins: live monitor during a quiz + a 150-player rehearsal (reads only) before a big night
function QuizAdminLive({ a, now }: { a: Adapter | null; now: number }) {
  const ev = a?.ev, on = !!ev && now >= ev.starts - 2 * 60e3 && now < ev.ends + 15 * 60e3;
  const [m, setM] = useState<{ online: number; joined: number; rows: MonRow[] } | null>(null), [ms, setMs] = useState<number | null>(null);
  useEffect(() => { if (!on || !ev) return; let stop = false; const f = async () => { const t0 = performance.now(); const r = await quizPublic.monitor(ev.id); if (stop) return; setMs(Math.round(performance.now() - t0)); if (r) setM(r); }; f(); const t = setInterval(f, 5000); return () => { stop = true; clearInterval(t); }; }, [on, ev?.id]);
  const [rh, setRh] = useState<{ n: number; run: boolean; done: number; err: number; lat: number[]; rps: number; t: number } | null>(null), [n, setN] = useState(150);
  const rehearse = async () => {
    const k = Object.keys(localStorage).find(x => /^sb-.*-auth-token$/.test(x)); const tok = k ? JSON.parse(localStorage.getItem(k) || '{}').access_token : '';
    const res = await quizPublic.results(); const id = res[0]?.id; if (!id || !tok) { alert('Need a finished quiz and a signed-in admin.'); return; }
    const H = { apikey: 'sb_publishable_hy_BLGeyceUp1kid2i-sJA_kuqEPirp', Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
    const call = async (fn: string, body: any) => { const t0 = performance.now(); try { const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); await r.text(); return { ok: r.ok, ms: performance.now() - t0 }; } catch { return { ok: false, ms: performance.now() - t0 }; } };
    const st = { n, run: true, done: 0, err: 0, lat: [] as number[], rps: 0, t: Date.now() }; setRh({ ...st });
    const end = Date.now() + 60000, add = (r: { ok: boolean; ms: number }) => { st.done++; if (!r.ok) st.err++; st.lat.push(r.ms); };
    const player = async (p: number) => { await new Promise(z => setTimeout(z, Math.random() * 8000)); let q = 0;
      while (Date.now() < end) { add(await call('quiz_live', { p_event: id, p_idx: q % 20 })); if (q % 2 === 0) { add(await call('quiz_question', { p_event: id, p_idx: q % 20 })); add(await call('quiz_reveal', { p_event: id, p_idx: q % 20 })); }
        q++; await new Promise(z => setTimeout(z, 7000 + Math.random() * 2000)); } };
    const tick = setInterval(() => setRh({ ...st, lat: st.lat.slice(), rps: Math.round(st.done / ((Date.now() - st.t) / 1000)) }), 1000);
    await Promise.all(Array.from({ length: n }, (_, p) => player(p))); clearInterval(tick);
    setRh({ ...st, run: false, lat: st.lat.slice(), rps: Math.round(st.done / ((Date.now() - st.t) / 1000)) });
  };
  const pct = (L: number[], p: number) => { if (!L.length) return 0; const s = L.slice().sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]); };
  const curIdx = m?.rows.findIndex(r => Date.parse(r.t_read) <= Date.now() && Date.now() < Date.parse(r.t_close) + 10000) ?? -1;
  return <div className="card card-pad space-y-3">
    <div className="eyebrow">🛡 Admins · Quiz live monitor</div>
    {!on ? <p className="text-[13px] text-sub">Shows here from 2 minutes before a quiz until 15 minutes after it: every question, how many answered and got it right, and warnings if a question was slow.</p>
    : !m ? <p className="text-[13px] text-sub">Loading…{ms ? ` (${ms} ms)` : ''}</p>
    : <>
      <div className="flex flex-wrap gap-2 text-[13px]"><span className="chip">👥 {m.online} online</span><span className="chip">{m.joined} joined</span><span className={`chip ${ms && ms > 3000 ? '!border-red !text-red' : ''}`}>⚡ server {ms} ms{ms && ms > 3000 ? ' — slow!' : ''}</span></div>
      <div className="max-h-[50vh] overflow-y-auto rounded-xl border border-line text-[12.5px]">{m.rows.map((r, i) => { const closed = Date.now() > Date.parse(r.t_close); const bad = closed && r.answered === 0 && m.joined >= 3, low = closed && !bad && m.joined >= 4 && r.answered < m.joined * 0.4;
        return <div key={r.idx} className={`flex items-center gap-2 border-b border-line/60 px-3 py-1.5 ${i === curIdx ? 'bg-gold/15' : bad ? 'bg-red/10' : low ? 'bg-gold/5' : ''}`}>
          <span className="w-7 text-mute">{r.idx + 1}</span><span className="min-w-0 flex-1 truncate">{r.q}</span>
          <span className="w-20 text-right">{closed || i === curIdx ? <>{r.answered} ans · <b className="text-pitch">{r.right}</b> ✓</> : '—'}</span>
          {r.voided ? <span className="text-red">cancelled</span> : bad ? <span className="font-bold text-red">⚠ nobody</span> : low ? <span className="text-gold">⚠ low</span> : null}</div>; })}</div>
      <p className="text-[11.5px] text-mute">⚠ nobody = 0 answers (it is cancelled automatically after the quiz). ⚠ low = fewer than 4 in 10 players answered — maybe a slow moment.</p>
    </>}
    <div className="border-t border-line pt-3"><div className="eyebrow">🧪 Rehearsal</div>
      <p className="mt-1 text-[12.5px] text-sub">Simulates many players for 60 seconds from this device (reading questions, answers and the live count from the last finished quiz — nothing is saved, no scores change). Run it on a quiet evening, never during a live quiz.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2"><select className="input !w-auto" value={n} onChange={e => setN(+e.target.value)} disabled={rh?.run}>{[50, 100, 150, 200].map(x => <option key={x} value={x}>{x} players</option>)}</select>
        <button className="btn-ghost" disabled={rh?.run || on} onClick={rehearse}>{rh?.run ? 'Running…' : on ? 'Not during a quiz' : 'Start rehearsal'}</button></div>
      {rh && <div className="mt-2 grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-5">{[['Requests', rh.done], ['Per second', rh.rps], ['Errors', rh.err], ['Typical', pct(rh.lat, 0.5) + ' ms'], ['Slowest 5%', pct(rh.lat, 0.95) + ' ms']].map(([l, v]) => <div key={l as string} className="rounded-xl bg-card2 p-2 text-center"><div className="text-[11px] uppercase text-mute">{l}</div><b className={l === 'Errors' && rh.err ? 'text-red' : ''}>{v}</b></div>)}</div>}
      {rh && !rh.run && <p className={`mt-2 text-[13px] font-semibold ${rh.err === 0 && pct(rh.lat, 0.95) < 2000 ? 'text-pitch' : 'text-red'}`}>{rh.err === 0 && pct(rh.lat, 0.95) < 2000 ? `✓ ${rh.n} players: fine — 95% of requests answered within ${pct(rh.lat, 0.95)} ms.` : `⚠ ${rh.n} players: ${rh.err} errors, slowest 5% took ${pct(rh.lat, 0.95)} ms — too slow for this many players.`}</p>}
    </div>
  </div>;
}

// players of a finished quiz night: 1–5 stars and a comment (asked once per night)
function RateCard({ open }: { open: boolean }) {
  const [p, setP] = useState<{ night: string; quizzes: number } | null>(null), [stars, setStars] = useState(0), [c, setC] = useState(''), [done, setDone] = useState(false), [busy, setBusy] = useState(false), [e, setE] = useState('');
  useEffect(() => { quizPublic.fbPending().then(setP); }, []);
  useEffect(() => { if (open && p) setTimeout(() => document.getElementById('quiz-rate')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300); }, [open, p]);
  if (done) return <div className="card card-pad text-center"><div className="text-[34px]">🙏</div><b className="block text-[16px]">Thank you for your feedback!</b><p className="mt-1 text-[13px] text-sub">The LCL team reads every comment.</p></div>;
  if (!p) return null;
  const nightTxt = new Date(p.night + 'T12:00:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const send = async () => { setBusy(true); setE(''); try { await quizPublic.fbSend(p.night, stars, c); setDone(true); } catch (x: any) { setE(x.message); } finally { setBusy(false); } };
  return <div id="quiz-rate" className={`card card-pad space-y-3 ${open ? 'border-gold shadow-glow' : 'border-gold/40'}`}>
    <div><div className="eyebrow">⭐ Your feedback</div><b className="mt-1 block text-[17px]">How was Quiz Night on {nightTxt}?</b>
      <p className="mt-0.5 text-[13px] text-sub">You played {p.quizzes === 1 ? 'the quiz' : `${p.quizzes} quizzes`} — please rate it and tell us what to improve. It takes 20 seconds.</p></div>
    <div className="flex justify-center gap-1.5" role="radiogroup" aria-label="Stars">{[1, 2, 3, 4, 5].map(n => <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setStars(n)}
      className={`grid h-12 w-12 place-items-center rounded-xl text-[30px] transition ${n <= stars ? 'scale-105' : 'opacity-40 grayscale'}`}>⭐</button>)}</div>
    {stars > 0 && <p className="text-center text-[13px] font-semibold text-gold">{['', 'Poor', 'Not great', 'Okay', 'Good', 'Excellent!'][stars]}</p>}
    <textarea className="input min-h-[80px]" maxLength={600} value={c} onChange={x => setC(x.target.value)} placeholder="What did you like? What should we improve? (optional)" />
    {e && <p className="text-[13px] text-red">{e}</p>}
    <button className="btn-gold w-full" disabled={!stars || busy} onClick={send}>{busy ? 'Sending…' : 'Send feedback'}</button>
  </div>;
}

// admins: quiz night ratings and comments
function QuizFeedbackAdmin() {
  const [L, setL] = useState<Awaited<ReturnType<typeof quizPublic.fbAdmin>> | null>(null);
  useEffect(() => { quizPublic.fbAdmin().then(setL); const t = setInterval(() => quizPublic.fbAdmin().then(setL), 30000); return () => clearInterval(t); }, []);
  if (!L || !L.length) return null;
  return <div className="card card-pad space-y-3"><div className="eyebrow">🛡 Admins · Quiz Night feedback</div>
    {L.slice(0, 3).map(f => <div key={f.night} className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><b>{new Date(f.night + 'T12:00:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}</b>
        <span className="text-[13px]"><span className="score text-[22px] text-gold">{Number(f.avg).toFixed(1)}</span> ⭐ · {f.count} of {f.players} players rated</span></div>
      <div className="space-y-1">{[5, 4, 3, 2, 1].map(n => { const v = f.stars[n] || 0; return <div key={n} className="flex items-center gap-2 text-[12px]"><span className="w-8 text-right">{n} ⭐</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-card2"><span className="block h-full rounded-full bg-gold" style={{ width: `${f.count ? 100 * v / f.count : 0}%` }} /></span><span className="w-6 text-mute">{v}</span></div>; })}</div>
      {f.comments.length > 0 && <div className="max-h-60 space-y-1.5 overflow-y-auto">{f.comments.map((x, i) => <div key={i} className="rounded-xl bg-card2 px-3 py-2 text-[13px]"><b>{x.name}</b> <span className="text-gold">{'⭐'.repeat(x.stars)}</span><p className="text-sub">{x.comment}</p></div>)}</div>}
    </div>)}
  </div>;
}
