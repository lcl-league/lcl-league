import { useEffect, useRef, useState } from 'react';
import type { Adapter, BoardRow, QView, Reveal } from '../lib/quiz';

// Watch Quiz Night live without playing. Each question is shown only AFTER its time is up, together with the right
// answer — so watchers can never pass answers to players. Live leaderboard and progress update by themselves.
export default function QuizWatch({ a, onExit }: { a: Adapter; onExit: () => void }) {
  const [now, setNow] = useState(Date.now());
  const [slots, setSlots] = useState(a.slots), [ends, setEnds] = useState(a.ev.ends);
  const [board, setBoard] = useState<BoardRow[]>([]), [online, setOnline] = useState(0), [answered, setAnswered] = useState(0);
  const [shown, setShown] = useState<{ idx: number; q: QView; r: Reveal } | null>(null);
  const busy = useRef(false), lastIdx = useRef(-1);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  // timetable can change if admins pause or resume
  useEffect(() => { const t = setInterval(() => a.refresh().then(x => { if (x) { setSlots(x.slots); setEnds(x.ends); } }).catch(() => { }), 20000); return () => clearInterval(t); }, [a]);
  const cur = slots.find(s => now >= s.read && now < s.close);
  const done = slots.filter(s => now >= s.close);
  const last = done[done.length - 1];
  useEffect(() => {
    const tick = () => { a.board().then(setBoard).catch(() => { }); a.live(cur?.idx ?? null).then(l => { setOnline(l.online); setAnswered(l.answered); }).catch(() => { }); };
    tick(); const t = setInterval(tick, 10000); return () => clearInterval(t);
  }, [a, cur?.idx]);
  // the last finished question, with its answer
  useEffect(() => {
    if (!last || last.idx === lastIdx.current || busy.current) return;
    busy.current = true; lastIdx.current = last.idx;
    Promise.all([a.question(last.idx), a.reveal(last.idx)]).then(([q, r]) => setShown({ idx: last.idx, q, r })).catch(() => { lastIdx.current = -1; }).finally(() => { busy.current = false; });
  }, [a, last?.idx, now]);
  const total = slots.length, sess = (n: number) => a.ev.sessions.find(x => x.no === n)?.name;
  const secs = (ms: number) => Math.max(0, Math.ceil(ms / 1000));
  const over = now >= ends;
  return <div className="space-y-4">
    <div className="card card-pad text-center">
      <div className="flex items-center justify-between"><button onClick={onExit} className="btn-ghost btn-sm">← Back</button><span className="rounded-full bg-red/15 px-3 py-1 text-[12px] font-extrabold uppercase tracking-wider text-red">{over ? 'Finished' : '● Live'}</span></div>
      <h2 className="mt-2 font-disp text-[26px] font-extrabold uppercase leading-tight">👀 Watching {a.ev.title}</h2>
      <p className="mt-1 text-[13px] text-sub">You're watching, not playing. Each question appears here after its time is up, with the right answer.</p>
      <div className="mx-auto mt-3 grid max-w-md grid-cols-3 gap-2">{([['Question', `${Math.min(total, done.length + (cur ? 1 : 0))} / ${total}`], ['Online', online], ['Players', board.length]] as [string, any][]).map(([l, v]) =>
        <div key={l} className="rounded-xl bg-gold/10 px-2 py-2"><div className="text-[11px] font-bold uppercase tracking-wider text-sub">{l}</div><div className="text-[18px] font-extrabold text-gold">{v}</div></div>)}</div>
      {now < a.ev.starts ? <p className="score mt-4 text-[34px] text-gold">Starts in {secs(a.ev.starts - now)}s</p>
        : cur ? <div className="mt-4 rounded-xl border border-gold/40 bg-gold/5 p-3"><b className="text-[15px]">Question {cur.idx + 1}{sess(cur.session) ? ` · ${sess(cur.session)}` : ''}</b>
          <p className="mt-1 text-[13.5px] text-sub">{now < cur.open ? `Players are reading… answers open in ${secs(cur.open - now)}s` : `Players answering — ${secs(cur.close - now)}s left · ${answered} answered`}</p>
          <p className="mt-1 text-[12px] text-mute">🔒 The question is shown when time is up.</p></div>
        : !over && <p className="mt-4 text-[13.5px] text-sub">Short break — next question coming up.</p>}
    </div>
    {shown && <div className="card card-pad">
      <div className="eyebrow">Question {shown.idx + 1} — answer</div>
      {shown.q.image && <img src={shown.q.image} alt="" className="mx-auto mt-2 max-h-48 rounded-xl" />}
      <p className="mt-1 text-[16px] font-semibold leading-snug">{shown.q.q}</p>{shown.q.q_ml && <p className="text-[13.5px] text-sub">{shown.q.q_ml}</p>}
      <div className="mt-3 grid gap-2">{shown.q.options.map(o => <div key={o.id} className={`rounded-xl border px-3 py-2 text-[14px] ${o.id === shown.r.answer ? 'border-pitch bg-pitch/15 font-bold text-pitch' : 'border-line text-sub'}`}>{o.id === shown.r.answer ? '✓ ' : ''}{o.t}{o.ml ? <span className="block text-[12px] opacity-80">{o.ml}</span> : null}</div>)}</div>
      <p className="mt-2 text-[12.5px] text-mute">{shown.r.right} of {shown.r.answered} players got it right.</p>
    </div>}
    <div className="card overflow-hidden"><div className="border-b border-line/60 px-4 py-2.5"><b className="text-[14px]">🏆 Live leaderboard</b><span className="ml-2 text-[12px] text-mute">after question {done.length}</span></div>
      {board.slice(0, 20).map((r, i) => <div key={i} className="flex items-center gap-3 border-b border-line/40 px-4 py-2 last:border-0 text-[13.5px]">
        <span className="w-6 text-center font-bold">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
        <span className="min-w-0 flex-1 truncate"><b>{r.name}</b>{r.player ? <span className="text-mute"> · {r.player}</span> : null}</span>
        <span className="text-[12px] text-mute">{r.correct} ✓</span><b className="tabular-nums text-gold">{r.points}</b></div>)}
      {!board.length && <p className="px-4 py-3 text-[13px] text-mute">Scores appear after the first question.</p>}
    </div>
  </div>;
}
