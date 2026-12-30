import { SponsorStrip } from './Sponsors';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, EyeOff, Share2, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { winnersPoster, sharePng } from '../lib/quizposter';
import { buzz, canVibrate, flash, tone, unlockSound } from '../lib/sound';
import { DEVICE, quizPublic, type Adapter, type BoardRow, type Live, type QView, type Reveal, type ReviewQ } from '../lib/quiz';
import { sb } from '../lib/supabase';
import { REVEAL } from '../lib/quizgen';

// The live quiz screen. Everyone sees the same question at the same moment: a few seconds to read it,
// then 8 seconds to answer. Leaving the screen during a question scores 0 for that question.
type Phase = { k: 'lobby' } | { k: 'read' | 'answer' | 'reveal'; i: number } | { k: 'break'; i: number } | { k: 'final' };
const fmt = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`; };

// little sounds made in the browser (no files): ticks in the last 3 seconds, a chime or a buzz at the answer

// list of all questions with the right answer and what you picked (after the quiz)
export function ReviewList({ items, onReport }: { items: ReviewQ[]; onReport?: (idx: number) => Promise<boolean> }) {
  const [done, setDone] = useState<Record<number, boolean>>({});
  return <ol className="space-y-2.5">{items.map((q, i) => <li key={q.idx} className="rounded-xl bg-card2 p-3 text-[13.5px]">
    <div className="font-semibold"><span className="text-mute">{i + 1}.</span> {q.q}</div>{q.q_ml && <div className="text-[12.5px] text-sub">{q.q_ml}</div>}
    {q.voided && <div className="mt-1 inline-block rounded-full bg-red/15 px-2.5 py-0.5 text-[11.5px] font-bold text-red">🚫 {q.void_note || 'Cancelled — does not count'}</div>}
    {q.image && <img src={q.image} alt="" className="mt-1.5 h-16 w-16 rounded-lg object-cover" />}
    <div className="mt-1.5 flex flex-wrap gap-1.5">{q.options.map(o => <span key={o.id} className={`rounded-full px-2.5 py-0.5 text-[12.5px] ${o.id === q.answer ? 'bg-pitch/20 font-bold text-pitch' : o.id === q.mine ? 'bg-red/15 text-red line-through' : 'bg-card text-sub'}`}>{o.id === q.answer ? '✓ ' : ''}{o.t}</span>)}</div>
    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11.5px] text-mute"><span>{q.away ? 'You left the screen · 0 points' : q.mine ? (q.mine === q.answer ? `You got it · +${q.points}` : 'Your answer was wrong') : 'You didn’t answer'} · {q.right} of {q.answered} got it right</span>
      {onReport && (q.reported || done[q.idx] ? <span className="text-gold">⚑ Reported — admins will check it</span> : <button className="text-gold underline" onClick={async () => { if (await onReport(q.idx)) setDone(d => ({ ...d, [q.idx]: true })); }}>⚑ This answer looks wrong</button>)}</div>
  </li>)}</ol>;
}

export default function QuizGame({ a, who, onExit, photoFor }: { a: Adapter; who: string; onExit: () => void; photoFor?: (name: string, player: string | null) => string | null }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(t); }, []);
  const [S, setS] = useState(a.slots), [paused, setPaused] = useState(!!a.ev.paused), [cancelled, setCancelled] = useState(!!a.ev.cancelled);
  const revRef = useRef(a.ev.rev ?? 0), last = S[S.length - 1];
  const [lang, setLang] = useState<'en' | 'ml'>(() => { try { return localStorage.getItem('lcl.quiz.lang') === 'ml' ? 'ml' : 'en'; } catch { return 'en'; } });
  const setL = (l: 'en' | 'ml') => { setLang(l); try { localStorage.setItem('lcl.quiz.lang', l); } catch { /* */ } };
  const phase: Phase = useMemo(() => {
    if (cancelled && (!S.length || now >= last.close + REVEAL * 1000)) return { k: 'final' };
    if (!S.length || now < S[0].read) return { k: 'lobby' };
    if (now >= last.close + REVEAL * 1000) return { k: 'final' };
    let i = 0; for (let j = 0; j < S.length; j++) if (S[j].read <= now) i = j;
    const s = S[i];
    if (now < s.open) return { k: 'read', i }; if (now < s.close) return { k: 'answer', i };
    const nx = S[i + 1]; if (nx && nx.session !== s.session && now >= s.close + REVEAL * 1000) return { k: 'break', i };
    return { k: 'reveal', i };
  }, [now, S, last, cancelled]);
  const idx = 'i' in phase ? phase.i : -1;

  // load each question at its reading time, and its answer when it closes
  const [qv, setQv] = useState<Record<number, QView>>({}), [rv, setRv] = useState<Record<number, Reveal>>({}), [board, setBoard] = useState<BoardRow[] | null>(null);
  const busy = useRef<Record<string, boolean>>({}); const [qErr, setQErr] = useState('');
  useEffect(() => {
    if ((phase.k === 'read' || phase.k === 'answer') && !qv[idx] && !busy.current['q' + idx]) {
      busy.current['q' + idx] = true; const my = idx; const go = (n = 0) => a.question(my).then(q => { setQv(x => ({ ...x, [my]: q })); setQErr(''); }).catch((e: any) => { if (idxRef.current !== my) return; if (n >= 1) setQErr(/abort|timeout|network|fetch/i.test(String(e?.message || e)) ? 'Slow connection — still trying…' : String(e?.message || 'Still trying…')); setTimeout(() => go(n + 1), n < 3 ? 300 : 800); }); go();
    }
    if ((phase.k === 'reveal' || phase.k === 'break') && !rv[idx] && !busy.current['r' + idx]) {
      busy.current['r' + idx] = true; const my = idx; const go = (n = 0) => a.reveal(my).then(r => setRv(x => ({ ...x, [my]: r }))).catch(() => { if (idxRef.current === my || n < 20) setTimeout(() => go(n + 1), n < 5 ? 300 : 1000); }); go();   // keep trying while this answer is on screen
    }
    if (phase.k === 'final' && !board && !busy.current.board) { busy.current.board = true; setTimeout(() => a.board().then(setBoard).catch(() => setBoard([])), 600); }
  }, [phase.k, idx]);

  // fetch the next question up to 10 s early (it stays hidden until its reading time), so a slow moment never costs a question
  useEffect(() => {
    const j = S.findIndex(x => x.read > now); if (j < 0 || qv[j] || busy.current['p' + j] || busy.current['q' + j] || S[j].read - now > 10000) return;
    busy.current['p' + j] = true; const go = (n = 0) => a.question(j).then(q => setQv(x => ({ ...x, [j]: q }))).catch(() => { if (n < 14 && Date.now() < S[j].read + 2000) setTimeout(() => go(n + 1), 900); }); go();   // own key: never blocks the main loader
  }, [now]);
  // live: join, keep saying "I'm here" every 10 s, and see who is online / how many have answered (every 3 s)
  const [taken, setTaken] = useState(false);
  // report a question whose answer looks wrong
  const [reported, setReported] = useState<Record<number, boolean>>({});
  const report = async (i: number) => { const note = window.prompt('What looks wrong with this question? (optional)'); if (note === null) return false;
    try { await a.report(i, note); setReported(r => ({ ...r, [i]: true })); return true; } catch (e: any) { setErr(e.message); return false; } };
  const [sound, setSound] = useState(() => { try { return localStorage.getItem('lcl.quiz.sound') !== '0'; } catch { return true; } });
  const [live, setLive] = useState<Live | null>(null), idxRef = useRef(idx); idxRef.current = idx;
  // live counts: the server pushes "who is here" and "who answered" to every phone over one live channel;
  // the database is asked only every 20 s as a backup (every 8 s if the live channel is down)
  const [rtOn, setRtOn] = useState(false), [rtNames, setRtNames] = useState<string[] | null>(null), [rtAns, setRtAns] = useState<Record<number, string[]>>({});
  const chRef = useRef<any>(null);
  useEffect(() => {
    if (phase.k === 'final' || a.demo) return;
    let ch: any = null;
    try {
      ch = sb.channel('quiz-' + a.ev.id, { config: { presence: { key: DEVICE }, broadcast: { self: false } } });
      ch.on('presence', { event: 'sync' }, () => { const st = ch.presenceState() as Record<string, { n?: string }[]>; setRtNames(Object.values(st).map(v => v[0]?.n || 'Member')); })
        .on('broadcast', { event: 'ans' }, ({ payload }: any) => { if (payload && typeof payload.i === 'number') setRtAns(x => ({ ...x, [payload.i]: [...new Set([...(x[payload.i] || []), String(payload.d)])] })); })
        .subscribe((st: string) => { if (st === 'SUBSCRIBED') { setRtOn(true); ch.track({ n: who.split(' · ')[0] }).catch(() => { }); } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') setRtOn(false); });
      chRef.current = ch;
    } catch { /* live channel not available: the backup checks below still run */ }
    return () => { try { if (ch) sb.removeChannel(ch); } catch { /* */ } chRef.current = null; setRtOn(false); };
  }, [a, phase.k === 'final']);
  const rtRef = useRef(false); rtRef.current = rtOn;
  useEffect(() => {
    if (phase.k === 'final') return;
    a.join(true).then(r => setTaken(!r.mine)).catch(() => { }); const j = setInterval(() => a.join(false).then(r => setTaken(!r.mine)).catch(() => { }), 20000);
    let stop = false, t = 0;
    const poll = () => { a.live(idxRef.current >= 0 ? idxRef.current : null).then(setLive).catch(() => { }).finally(() => { if (!stop) t = window.setTimeout(poll, (rtRef.current ? 20000 : 8000) + Math.floor(Math.random() * 2000)); }); };
    poll();
    return () => { stop = true; clearInterval(j); clearTimeout(t); };
  }, [a, phase.k === 'final']);

  // answers
  const [chosen, setChosen] = useState<Record<number, string>>({}), [err, setErr] = useState('');
  useEffect(() => {
    if (!live || live.rev === undefined) return;
    setPaused(!!live.paused); if (live.cancelled) setCancelled(true);
    if (live.rev !== revRef.current) { revRef.current = live.rev; a.refresh().then(x => { if (!x) return; setS(x.slots); setPaused(x.paused); setCancelled(x.cancelled); }).catch(() => { }); }
  }, [live]);
  const lv: Live | null = live || rtNames ? { ...(live || { online: 0, joined: 0, answered: 0, names: [] }),
    online: rtOn && rtNames ? Math.max(rtNames.length, 1) : live?.online || 0,
    names: rtOn && rtNames ? rtNames : live?.names || [],
    answered: Math.max(live?.answered || 0, (rtAns[idx]?.length || 0) + (chosen[idx] ? 1 : 0)) } : null;
  const pick = (id: string) => { if (phase.k !== 'answer' || chosen[idx] === id || awayAt.current[idx] || taken) return; setChosen(c => ({ ...c, [idx]: id })); if (sound) tone(660, 60, 'triangle', 0.08); try { chRef.current?.send({ type: 'broadcast', event: 'ans', payload: { i: idx, d: DEVICE } }); } catch { /* */ } const my = idx, until = S[idx].close + 4000; const send = () => a.answer(my, id).then(() => setErr('')).catch(e => { if (/ANOTHER_PHONE/.test(e.message)) setTaken(true); else if (/timeout|network|fetch/i.test(e.message) && Date.now() < until) setTimeout(send, 500); else setErr(/timeout|abort|network|fetch/i.test(e.message) ? `Slow connection — your answer to question ${my + 1} may not have saved.` : e.message); }); send(); };
  useEffect(() => { setErr(''); }, [idx]);   // a message about one question never stays on the next

  // sounds and vibration: tick in the last 3 seconds, chime or buzz when the answer shows
  const lastTick = useRef(''); useEffect(() => {
    if (!sound) return;
    if (phase.k === 'answer') { const s = S[idx], sec = Math.ceil((s.close - now) / 1000), k = idx + ':' + sec; if (sec <= 3 && sec >= 1 && lastTick.current !== k) { lastTick.current = k; if (!canVibrate()) flash('gold'); else buzz(30); tone(sec === 1 ? 990 : 880, 90, 'square', 0.06); } }
  }, [now]);
  const rung = useRef<Record<number, boolean>>({}); useEffect(() => {
    if (phase.k !== 'reveal' || !rv[idx] || rung.current[idx]) return; rung.current[idx] = true; const r = rv[idx];
    if (r.correct) { if (sound) { tone(784, 120); setTimeout(() => tone(1047, 180), 120); } buzz(60); flash('green'); } else { if (sound) tone(180, 260, 'sawtooth', 0.08); buzz([90, 60, 90]); flash('red'); }
  }, [phase.k, idx, rv]);
  const [review, setReview] = useState<ReviewQ[] | null>(null), [posting, setPosting] = useState(false);
  // paid quizzes: each winner's share of the pot (80% of entries, top 40%, bigger at the top) — the same sums the server pays
  const [pot, setPot] = useState<{ pot: number; winners: number } | null>(null);
  useEffect(() => { if (phase.k !== 'final' || a.demo) return; quizPublic.entry(a.ev.id).then(x => setPot(x && x.fee > 0 ? { pot: x.pot, winners: x.winners } : null)).catch(() => { }); }, [phase.k === 'final']);
  const prizeOf = (i: number) => { if (!pot || !board) return 0; const k = Math.min(pot.winners, board.filter(r => r.points > 0).length); if (i >= k || board[i].points <= 0) return 0;
    const tot = k * (k + 1) / 2, sh = (j: number) => Math.floor(pot.pot * (k - j) / tot * 100) / 100; let v = sh(i); if (i === 0) v += pot.pot - Array.from({ length: k }, (_, j) => sh(j)).reduce((x, y) => x + y, 0); return Math.round(v * 100) / 100; };

  // leaving the screen (another app, tab or window) during a question: that question scores 0
  const awayAt = useRef<Record<number, boolean>>({}), [awayMsg, setAwayMsg] = useState(false), ph = useRef(phase); ph.current = phase;
  useEffect(() => {
    const left = () => { const p = ph.current; if ((p.k === 'read' || p.k === 'answer') && !awayAt.current[p.i]) { awayAt.current[p.i] = true; a.away(p.i).catch(() => { }); setAwayMsg(true); } };
    const vis = () => { if (document.visibilityState === 'hidden') left(); };
    document.addEventListener('visibilitychange', vis); window.addEventListener('blur', left); window.addEventListener('pagehide', left);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('blur', left); window.removeEventListener('pagehide', left); };
  }, [a]);
  useEffect(() => { if (awayMsg) { const t = setTimeout(() => setAwayMsg(false), 4000); return () => clearTimeout(t); } }, [awayMsg]);

  const sessName = (n: number) => a.ev.sessions.find(s => s.no === n)?.name || (n === 1 ? 'LCL' : 'Real cricket');
  const inSess = (i: number) => S.filter(s => s.session === S[i].session), qNo = (i: number) => inSess(i).findIndex(s => s.idx === S[i].idx) + 1;
  const myTotal = Object.values(rv).reduce((m, r) => Math.max(m, r.me || 0), 0);
  const block = (e: any) => e.preventDefault();
  const wm = useMemo(() => Array.from({ length: 14 }, () => who), [who]);

  let body: JSX.Element;
  if (phase.k === 'lobby') {
    body = <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
      <div className="text-[56px]">🧠🏏</div><div className="eyebrow mt-2">{a.demo ? 'Demo' : 'Get ready'}</div>
      <h2 className="font-disp text-[34px] font-extrabold uppercase leading-tight">{a.ev.title}</h2>
      <p className="mt-2 text-[14px] text-sub">{[...new Set(S.map(s => s.session))].map(n => `Session ${n} · ${sessName(n)}`).join('  →  ')}</p>
      <div className="score mt-6 text-[64px] text-gold">{fmt(S[0].read - now)}</div>
      {lv && <div className="mt-3 w-full max-w-sm"><div className="text-[14px] font-semibold text-pitch">👥 {lv.online} online and ready</div>
        <div className="mt-2 flex max-h-28 flex-wrap justify-center gap-1.5 overflow-y-auto">{lv.names.map((n, i) => <span key={i} className="rounded-full bg-card2 px-2.5 py-0.5 text-[12px] text-sub">{n}</span>)}</div></div>}
      <ul className="mt-5 max-w-sm space-y-1.5 text-left text-[13.5px] text-sub">
        <li>📖 A few seconds to read each question, then <b className="text-ink">8 seconds</b> to answer — you can change your answer until time is up.</li>
        <li>⚡ Right answers score 100–200 points — faster is more.</li>
        <li>🚫 Don’t leave this screen: switching apps or tabs scores <b className="text-ink">0</b> for that question.</li>
        <li>🔒 Your name is printed on every question.</li>
      </ul>
      <button className="btn-ghost btn-sm mt-4" onClick={() => { unlockSound(); setSound(true); try { localStorage.setItem('lcl.quiz.sound', '1'); } catch { /* */ } tone(784, 120); setTimeout(() => tone(1047, 180), 130); buzz(80); flash('green'); }}>🔊 Test sound{canVibrate() ? ' & vibration' : ''}</button>
      <p className="mt-1 text-[11.5px] text-mute">No sound? Turn the volume up{/iPhone|iPad/.test(navigator.userAgent) ? ' and check the silent switch' : ''}. {canVibrate() ? '' : 'This phone doesn’t let websites vibrate, so the screen flashes instead.'}</p>
      <SponsorStrip spot="quiz" className="mt-5" />
    </div>;
  } else if (phase.k === 'final') {
    body = <div className="flex-1 overflow-y-auto p-5">
      <div className="text-center"><Trophy className="mx-auto text-gold" size={44} /><h2 className="mt-2 font-disp text-[32px] font-extrabold uppercase">Final results</h2><p className="text-[13px] text-sub">{a.ev.title}</p></div>
      <div className="card mx-auto mt-4 max-w-md divide-y divide-line/60">{(board || []).slice(0, 30).map((r, i) => <div key={i} className={`flex items-center gap-3 px-4 py-2.5 ${r.me ? 'bg-gold/10' : ''}`}>
        <span className="w-7 text-center text-[16px]">{i < 3 ? ['🥇', '🥈', '🥉'][i] : <b className="text-[13px] text-mute">{i + 1}</b>}</span>
        <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{r.name}{r.me ? ' (you)' : ''}</b>{(r.player || r.away > 0) && <span className="block text-[11px] text-mute">{r.player || ''}{r.away ? ` · left the screen ${r.away}×` : ''}</span>}</span>
        <span className="text-right"><span className="score block text-[20px] text-gold">{r.points}</span>{prizeOf(i) > 0 && <span className="block text-[11px] font-bold text-pitch">+{prizeOf(i)} Gold</span>}{r.avg_ms > 0 && <span className="block text-[10.5px] text-mute">avg {(r.avg_ms / 1000).toFixed(1)}s</span>}</span></div>)}{board && !board.length && <p className="p-4 text-center text-[13px] text-mute">No answers recorded.</p>}{!board && <p className="p-4 text-center text-[13px] text-mute">Adding up the scores…</p>}</div>
      <p className="mx-auto mt-2 max-w-md text-center text-[11.5px] text-mute">Same points? The faster average answer time wins.{a.ev.prizes?.some(Boolean) && a.ev.audience !== 'demo' ? ` Prizes: 🥇 ${a.ev.prizes[0] || 0} · 🥈 ${a.ev.prizes[1] || 0} · 🥉 ${a.ev.prizes[2] || 0}${a.ev.prizes[3] ? ` · everyone else ${a.ev.prizes[3]}` : ''} Gold, paid about 30 minutes after the quiz.` : ''}</p>
      <div className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2">
        {board && board.length > 0 && <button className="btn-gold btn-sm" disabled={posting} onClick={async () => { setPosting(true); try { const b = await winnersPoster({ title: a.ev.title, date: new Date(a.ev.starts).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), top: board.slice(0, 3).map((r, i) => ({ name: r.name, points: r.points, photo: photoFor?.(r.name, r.player) || null, prize: prizeOf(i) || undefined })) }); await sharePng(b, 'lcl-quiz-winners.png', `🧠 ${a.ev.title} — winners! 🏆`); } finally { setPosting(false); } }}><Share2 size={14} /> Share winners poster</button>}
        <button className="btn-ghost btn-sm" onClick={() => a.review().then(setReview).catch(e => setErr(e.message))}>See all answers</button>
        <button className="btn-ghost btn-sm" onClick={onExit}>Close</button></div>
      <SponsorStrip spot="quiz" className="mt-4" />
      {review && <div className="mx-auto mt-4 max-w-md"><ReviewList items={review} onReport={a.demo ? undefined : report} /></div>}
      {err && <p className="mt-2 text-center text-[12px] text-red">{err}</p>}
    </div>;
  } else if (phase.k === 'break') {
    const r = rv[idx], nx = S[idx + 1];
    body = <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
      <div className="eyebrow">Session {S[idx].session} complete</div><h2 className="mt-1 font-disp text-[30px] font-extrabold uppercase">Next: {sessName(nx.session)}</h2>
      <div className="score mt-3 text-[56px] text-gold">{fmt(nx.read - now)}</div>
      {r && <div className="card mt-4 max-h-[45vh] w-full max-w-sm divide-y divide-line/60 overflow-y-auto text-left">{r.top.map((t, i) => <div key={i} className={`flex justify-between px-4 py-2 text-[14px] ${t.me ? 'font-bold text-gold' : ''}`}><span>{i + 1}. {t.name}</span><span>{t.points}</span></div>)}</div>}
      <p className="mt-3 text-[13px] text-sub">Your score so far: <b className="text-ink">{r?.me ?? myTotal}</b></p>
    </div>;
  } else {
    const s = S[idx], q = qv[idx], r = rv[idx], mine = chosen[idx], wasAway = !!awayAt.current[idx];
    const reading = phase.k === 'read', answering = phase.k === 'answer', revealing = phase.k === 'reveal';
    const left = answering ? s.close - now : reading ? s.open - now : 0, total = answering ? s.close - s.open : s.open - s.read;
    body = <div className="flex flex-1 flex-col overflow-y-auto px-4 pb-6 pt-3">
      <div className="flex items-center justify-between text-[12px] font-semibold text-sub"><span>Session {s.session} · {sessName(s.session)}</span><span>Question {qNo(idx)} / {inSess(idx).length}</span></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-card2"><div className={`h-full rounded-full transition-[width] duration-100 ${answering ? (left < 3000 ? 'bg-red' : 'bg-gold') : 'bg-blue'}`} style={{ width: `${reading || answering ? Math.max(0, Math.min(100, left / total * 100)) : 0}%` }} /></div>
      <div className="relative mt-4 overflow-hidden rounded-2xl border border-line bg-card p-5">
        <div className="pointer-events-none absolute inset-0 flex flex-wrap content-start gap-x-8 gap-y-6 overflow-hidden p-2 opacity-[.07]" aria-hidden="true" style={{ transform: 'rotate(-18deg) scale(1.4)' }}>{wm.map((w, i) => <span key={i} className="whitespace-nowrap text-[13px] font-bold">{w}</span>)}</div>
        {q ? <>{q.image && <img src={q.image} alt="" draggable={false} className="pointer-events-none mx-auto mb-3 h-40 w-40 rounded-2xl object-cover" onContextMenu={block} />}
          <p className="relative text-center text-[19px] font-semibold leading-snug">{lang === 'ml' && q.q_ml ? q.q_ml : q.q}</p>
          {q.q_ml && <div className="relative mt-3 flex justify-center gap-1">{(['en', 'ml'] as const).map(l => <button key={l} onClick={() => setL(l)} className={`rounded-full px-3 py-0.5 text-[12px] font-bold ${lang === l ? 'bg-gold text-[#1a1200]' : 'bg-card2 text-sub'}`}>{l === 'en' ? 'English' : 'മലയാളം'}</button>)}</div>}</> : <p className="text-center text-sub">Loading the question…{qErr && <span className="mt-1 block text-[12px] text-mute">Slow connection — trying again ({qErr === 'timeout' ? 'no reply yet' : qErr})</span>}</p>}
      </div>
      {reading && idx > 0 && S[idx - 1].session === s.session && rv[idx - 1] && qv[idx - 1] && (() => { const pr = rv[idx - 1], po = qv[idx - 1].options.find(o => o.id === pr.answer);
        return <div className={`mt-4 rounded-xl border px-3 py-2 text-center text-[13px] ${pr.correct ? 'border-pitch/50 bg-pitch/10' : 'border-line bg-card2'}`}>Last question: the answer was <b>{po ? (lang === 'ml' && po.ml ? po.ml : po.t) : '—'}</b> {pr.correct ? <span className="font-bold text-pitch">· you got it ✓ +{pr.points}</span> : pr.choice ? <span className="text-red">· you missed it ✗</span> : null}</div>; })()}
      {reading && <div className="mt-5 text-center"><Clock className="mx-auto text-blue" size={22} /><p className="mt-1 text-[14px] text-sub">Read the question — options in <b className="text-ink">{fmt(left)}</b></p></div>}
      {(answering || revealing) && q && <div className="mt-4 grid gap-2.5">{q.options.map(o => {
        const isAns = revealing && r && r.answer === o.id, isMine = mine === o.id;
        const cls = revealing && r ? (isAns ? 'border-pitch bg-pitch/20' : isMine ? 'border-red bg-red/15' : 'border-line opacity-60') : isMine ? 'border-gold bg-gold/20' : 'border-line bg-card hover:border-gold/60 active:scale-[.98]';
        return <button key={o.id} disabled={!answering || wasAway || taken} onClick={() => pick(o.id)} className={`flex min-h-[52px] items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-[15.5px] font-semibold transition ${cls}`}>
          <span className="min-w-0 flex-1">{lang === 'ml' && o.ml ? o.ml : o.t}</span>{revealing && r && isAns && <Check className="shrink-0 text-pitch" size={20} />}{revealing && r && isMine && !isAns && <X className="shrink-0 text-red" size={20} />}</button>; })}</div>}
      {answering && <div className="mt-3 text-center text-[13px] font-semibold">{wasAway ? <span className="text-red">You left the screen — this question scores 0.</span> : mine ? <span className="text-gold">Answer saved ✓ — tap another option to change it ({fmt(left)} left)</span> : <span className={left < 3000 ? 'text-red' : 'text-sub'}>{fmt(left)} left</span>}
        {lv && <span className="mt-1 block text-[12px] font-normal text-mute">{lv.answered} of {lv.online} online have answered</span>}</div>}
      {revealing && <div className="mt-4 text-center">{!r ? <p className="text-[13px] text-sub">Checking answers…</p> : <>
        <p className={`text-[17px] font-bold ${r.correct ? 'text-pitch' : 'text-red'}`}>{r.away ? 'Left the screen — 0 points' : r.correct ? `Correct! +${r.points}` : r.choice ? 'Wrong answer' : 'No answer'}</p>
        <p className="text-[12.5px] text-mute">Your score: {r.me}</p>
        <p className="mt-1 text-[12.5px] text-sub">{r.right} of {r.answered} got it right</p>
        {a.demo ? null : reported[idx] ? <p className="mt-1 text-[12px] text-gold">⚑ Reported — admins will check it</p> : <button className="mt-1 text-[12px] text-mute underline" onClick={() => report(idx)}>⚑ This answer looks wrong?</button>}
        {r.top.length > 0 && <div className="card mx-auto mt-3 max-h-[38vh] max-w-sm divide-y divide-line/60 overflow-y-auto text-left">{r.top.map((t, i) => <div key={i} className={`flex items-center gap-2 px-4 py-1.5 text-[13px] ${t.me ? 'bg-gold/10 font-bold text-gold' : ''}`}><span className="w-6 text-mute">{i + 1}.</span><span className="min-w-0 flex-1 truncate">{t.name}{t.me ? ' (you)' : ''}</span>{t.gain ? <span className="text-[11.5px] text-pitch">+{t.gain}</span> : <span className="text-[11.5px] text-mute">+0</span>}<span className="w-12 text-right">{t.points}</span></div>)}</div>}</>}</div>}
      {err && <p className="mt-2 text-center text-[12px] text-red">{err}</p>}
    </div>;
  }
  return createPortal(<div className="quiz-shield pt-safe fixed inset-0 z-[95] flex flex-col bg-bg text-ink" onContextMenu={block} onCopy={block} onCut={block} onDragStart={block}>
    <div className="flex items-center gap-3 border-b border-line px-4 py-3">
      <span className="text-[20px]">🧠</span><b className="min-w-0 flex-1 truncate">{a.ev.title}</b>
      {lv && phase.k !== 'final' && <span className="rounded-full bg-pitch/15 px-2.5 py-0.5 text-[12px] font-bold text-pitch" title="Players online now">👥 {lv.online}</span>}
      {phase.k !== 'lobby' && phase.k !== 'final' && <span className="score rounded-full bg-gold/15 px-3 py-0.5 text-[16px] text-gold">{myTotal}</span>}
      <button className="grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-card2" aria-label={sound ? 'Sound off' : 'Sound on'} onClick={() => { const v = !sound; setSound(v); try { localStorage.setItem('lcl.quiz.sound', v ? '1' : '0'); } catch { /* */ } if (v) tone(660, 80); }}>{sound ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
      <button className="grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-card2" aria-label="Leave the quiz" onClick={() => { if (phase.k === 'final' || phase.k === 'lobby' || confirm('Leave the quiz? Questions you miss score 0.')) onExit(); }}><X size={18} /></button>
    </div>
    {paused && phase.k !== 'final' && <div className="bg-gold/20 px-4 py-2.5 text-center text-[13px] font-semibold text-gold">⏸ The admins paused the quiz. Stay on this screen — the next question starts 10 seconds after they resume.</div>}
    {cancelled && <div className="bg-red/20 px-4 py-2.5 text-center text-[13px] font-semibold text-red">The admins cancelled this quiz. No prizes are given for it.</div>}
    {taken && phase.k !== 'final' && <div className="bg-red/20 px-4 py-2.5 text-center text-[13px] font-semibold text-red">This quiz is now open on another phone — only one phone per player. <button className="ml-1 underline" onClick={() => a.join(true).then(r => setTaken(!r.mine))}>Play on this phone instead</button></div>}
    {awayMsg && <div className="flex items-center justify-center gap-2 bg-red/20 px-4 py-2 text-[13px] font-semibold text-red"><EyeOff size={15} /> You left the quiz screen — that question scores 0.</div>}
    {a.demo && <div className="bg-blue/15 px-4 py-1.5 text-center text-[12px] text-blue">{a.ev.audience === 'practice' ? 'Practice — on your phone only, no points or Gold. The other players are pretend.' : 'Demo for admins — nothing is saved, other players are pretend.'}</div>}
    {body}
  </div>, document.body);
}
