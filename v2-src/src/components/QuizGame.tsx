import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, EyeOff, Trophy, X } from 'lucide-react';
import type { Adapter, BoardRow, Live, QView, Reveal } from '../lib/quiz';
import { REVEAL } from '../lib/quizgen';

// The live quiz screen. Everyone sees the same question at the same moment: a few seconds to read it,
// then 8 seconds to answer. Leaving the screen during a question scores 0 for that question.
type Phase = { k: 'lobby' } | { k: 'read' | 'answer' | 'reveal'; i: number } | { k: 'break'; i: number } | { k: 'final' };
const fmt = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`; };

export default function QuizGame({ a, who, onExit }: { a: Adapter; who: string; onExit: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(t); }, []);
  const S = a.slots, last = S[S.length - 1];
  const phase: Phase = useMemo(() => {
    if (!S.length || now < S[0].read) return { k: 'lobby' };
    if (now >= last.close + REVEAL * 1000) return { k: 'final' };
    let i = 0; for (let j = 0; j < S.length; j++) if (S[j].read <= now) i = j;
    const s = S[i];
    if (now < s.open) return { k: 'read', i }; if (now < s.close) return { k: 'answer', i };
    const nx = S[i + 1]; if (nx && nx.session !== s.session && now >= s.close + REVEAL * 1000) return { k: 'break', i };
    return { k: 'reveal', i };
  }, [now, S, last]);
  const idx = 'i' in phase ? phase.i : -1;

  // load each question at its reading time, and its answer when it closes
  const [qv, setQv] = useState<Record<number, QView>>({}), [rv, setRv] = useState<Record<number, Reveal>>({}), [board, setBoard] = useState<BoardRow[] | null>(null);
  const busy = useRef<Record<string, boolean>>({});
  useEffect(() => {
    if ((phase.k === 'read' || phase.k === 'answer') && !qv[idx] && !busy.current['q' + idx]) {
      busy.current['q' + idx] = true; const go = () => a.question(idx).then(q => setQv(x => ({ ...x, [idx]: q }))).catch(() => setTimeout(go, 400)); go();
    }
    if ((phase.k === 'reveal' || phase.k === 'break') && !rv[idx] && !busy.current['r' + idx]) {
      busy.current['r' + idx] = true; const go = (n = 0) => a.reveal(idx).then(r => setRv(x => ({ ...x, [idx]: r }))).catch(() => n < 20 && setTimeout(() => go(n + 1), 500)); setTimeout(go, 250);
    }
    if (phase.k === 'final' && !board && !busy.current.board) { busy.current.board = true; setTimeout(() => a.board().then(setBoard).catch(() => setBoard([])), 600); }
  }, [phase.k, idx]);

  // live: join, keep saying "I'm here" every 10 s, and see who is online / how many have answered (every 3 s)
  const [live, setLive] = useState<Live | null>(null), idxRef = useRef(idx); idxRef.current = idx;
  useEffect(() => {
    if (phase.k === 'final') return;
    a.join().catch(() => { }); const j = setInterval(() => a.join().catch(() => { }), 10000);
    const poll = () => a.live(idxRef.current >= 0 ? idxRef.current : null).then(setLive).catch(() => { }); poll(); const l = setInterval(poll, 3000);
    return () => { clearInterval(j); clearInterval(l); };
  }, [a, phase.k === 'final']);

  // answers
  const [chosen, setChosen] = useState<Record<number, string>>({}), [err, setErr] = useState('');
  const pick = (id: string) => { if (phase.k !== 'answer' || chosen[idx] === id || awayAt.current[idx]) return; setChosen(c => ({ ...c, [idx]: id })); a.answer(idx, id).catch(e => setErr(e.message)); };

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
      {live && <div className="mt-3 w-full max-w-sm"><div className="text-[14px] font-semibold text-pitch">👥 {live.online} online and ready</div>
        <div className="mt-2 flex max-h-28 flex-wrap justify-center gap-1.5 overflow-y-auto">{live.names.map((n, i) => <span key={i} className="rounded-full bg-card2 px-2.5 py-0.5 text-[12px] text-sub">{n}</span>)}</div></div>}
      <ul className="mt-5 max-w-sm space-y-1.5 text-left text-[13.5px] text-sub">
        <li>📖 A few seconds to read each question, then <b className="text-ink">8 seconds</b> to answer — you can change your answer until time is up.</li>
        <li>⚡ Right answers score 100–200 points — faster is more.</li>
        <li>🚫 Don’t leave this screen: switching apps or tabs scores <b className="text-ink">0</b> for that question.</li>
        <li>🔒 Your name is printed on every question.</li>
      </ul>
    </div>;
  } else if (phase.k === 'final') {
    body = <div className="flex-1 overflow-y-auto p-5">
      <div className="text-center"><Trophy className="mx-auto text-gold" size={44} /><h2 className="mt-2 font-disp text-[32px] font-extrabold uppercase">Final results</h2><p className="text-[13px] text-sub">{a.ev.title}</p></div>
      <div className="card mx-auto mt-4 max-w-md divide-y divide-line/60">{(board || []).slice(0, 30).map((r, i) => <div key={i} className={`flex items-center gap-3 px-4 py-2.5 ${r.me ? 'bg-gold/10' : ''}`}>
        <span className="w-7 text-center text-[16px]">{i < 3 ? ['🥇', '🥈', '🥉'][i] : <b className="text-[13px] text-mute">{i + 1}</b>}</span>
        <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{r.name}{r.me ? ' (you)' : ''}</b>{(r.player || r.away > 0) && <span className="block text-[11px] text-mute">{r.player || ''}{r.away ? ` · left the screen ${r.away}×` : ''}</span>}</span>
        <span className="score text-[20px] text-gold">{r.points}</span></div>)}{board && !board.length && <p className="p-4 text-center text-[13px] text-mute">No answers recorded.</p>}{!board && <p className="p-4 text-center text-[13px] text-mute">Adding up the scores…</p>}</div>
      <div className="mt-4 text-center"><button className="btn-gold" onClick={onExit}>Close</button></div>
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
          <p className="relative text-center text-[19px] font-semibold leading-snug">{q.q}</p></> : <p className="text-center text-sub">Loading the question…</p>}
      </div>
      {reading && <div className="mt-5 text-center"><Clock className="mx-auto text-blue" size={22} /><p className="mt-1 text-[14px] text-sub">Read the question — options in <b className="text-ink">{fmt(left)}</b></p></div>}
      {(answering || revealing) && q && <div className="mt-4 grid gap-2.5">{q.options.map(o => {
        const isAns = revealing && r && r.answer === o.id, isMine = mine === o.id;
        const cls = revealing && r ? (isAns ? 'border-pitch bg-pitch/20' : isMine ? 'border-red bg-red/15' : 'border-line opacity-60') : isMine ? 'border-gold bg-gold/20' : 'border-line bg-card hover:border-gold/60 active:scale-[.98]';
        return <button key={o.id} disabled={!answering || wasAway} onClick={() => pick(o.id)} className={`flex min-h-[52px] items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-[15.5px] font-semibold transition ${cls}`}>
          <span className="min-w-0 flex-1">{o.t}</span>{revealing && r && isAns && <Check className="shrink-0 text-pitch" size={20} />}{revealing && r && isMine && !isAns && <X className="shrink-0 text-red" size={20} />}</button>; })}</div>}
      {answering && <div className="mt-3 text-center text-[13px] font-semibold">{wasAway ? <span className="text-red">You left the screen — this question scores 0.</span> : mine ? <span className="text-gold">Answer saved ✓ — tap another option to change it ({fmt(left)} left)</span> : <span className={left < 3000 ? 'text-red' : 'text-sub'}>{fmt(left)} left</span>}
        {live && <span className="mt-1 block text-[12px] font-normal text-mute">{live.answered} of {live.online} online have answered</span>}</div>}
      {revealing && <div className="mt-4 text-center">{!r ? <p className="text-[13px] text-sub">Checking answers…</p> : <>
        <p className={`text-[17px] font-bold ${r.correct ? 'text-pitch' : 'text-red'}`}>{r.away ? 'Left the screen — 0 points' : r.correct ? `Correct! +${r.points}` : r.choice ? 'Wrong answer' : 'No answer'}</p>
        <p className="text-[12.5px] text-mute">Your score: {r.me}</p>
        <p className="mt-1 text-[12.5px] text-sub">{r.right} of {r.answered} got it right</p>
        {r.top.length > 0 && <div className="card mx-auto mt-3 max-h-[38vh] max-w-sm divide-y divide-line/60 overflow-y-auto text-left">{r.top.map((t, i) => <div key={i} className={`flex items-center gap-2 px-4 py-1.5 text-[13px] ${t.me ? 'bg-gold/10 font-bold text-gold' : ''}`}><span className="w-6 text-mute">{i + 1}.</span><span className="min-w-0 flex-1 truncate">{t.name}{t.me ? ' (you)' : ''}</span>{t.gain ? <span className="text-[11.5px] text-pitch">+{t.gain}</span> : <span className="text-[11.5px] text-mute">+0</span>}<span className="w-12 text-right">{t.points}</span></div>)}</div>}</>}</div>}
      {err && <p className="mt-2 text-center text-[12px] text-red">{err}</p>}
    </div>;
  }
  return createPortal(<div className="quiz-shield fixed inset-0 z-[95] flex flex-col bg-bg text-ink" onContextMenu={block} onCopy={block} onCut={block} onDragStart={block}>
    <div className="flex items-center gap-3 border-b border-line px-4 py-3">
      <span className="text-[20px]">🧠</span><b className="min-w-0 flex-1 truncate">{a.ev.title}</b>
      {live && phase.k !== 'final' && <span className="rounded-full bg-pitch/15 px-2.5 py-0.5 text-[12px] font-bold text-pitch" title="Players online now">👥 {live.online}</span>}
      {phase.k !== 'lobby' && phase.k !== 'final' && <span className="score rounded-full bg-gold/15 px-3 py-0.5 text-[16px] text-gold">{myTotal}</span>}
      <button className="grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-card2" aria-label="Leave the quiz" onClick={() => { if (phase.k === 'final' || phase.k === 'lobby' || confirm('Leave the quiz? Questions you miss score 0.')) onExit(); }}><X size={18} /></button>
    </div>
    {awayMsg && <div className="flex items-center justify-center gap-2 bg-red/20 px-4 py-2 text-[13px] font-semibold text-red"><EyeOff size={15} /> You left the quiz screen — that question scores 0.</div>}
    {a.demo && <div className="bg-blue/15 px-4 py-1.5 text-center text-[12px] text-blue">Demo for admins — nothing is saved, other players are pretend.</div>}
    {body}
  </div>, document.body);
}
