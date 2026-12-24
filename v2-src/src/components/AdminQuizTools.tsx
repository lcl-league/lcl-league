import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, Pause, Play, RefreshCw, Square } from 'lucide-react';
import { quizAdmin, type FairRow, type ReportRow, type Repeat } from '../lib/quiz';
import { ANSWER, REVEAL, ROUNDS, roundName } from '../lib/quizgen';

// Admin tools for Quiz Night: live controls, prize hold, fair-play check, question check / swap,
// reported questions and the weekly repeat.
const sec = (ms: number) => (ms / 1000).toFixed(1) + 's';
const err = (e: any) => alert(e?.message || String(e));

// Pause / Resume / Cancel while a quiz is running
export function LiveControls({ e, onDone }: { e: any; onDone: () => void }) {
  const [busy, setBusy] = useState('');
  const run = async (k: string, f: () => Promise<void>, ask?: string) => { if (ask && !confirm(ask)) return; setBusy(k); try { await f(); onDone(); } catch (x) { err(x); } setBusy(''); };
  return <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-red/10 p-2 text-[12.5px]">
    <span className="font-bold text-red">● LIVE{e.paused ? ' — paused' : ''}</span>
    {e.paused ? <button className="btn-gold btn-sm" disabled={!!busy} onClick={() => run('r', () => quizAdmin.resume(e.id))}>{busy === 'r' ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Resume (next question in 10 s)</button>
      : <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => run('p', () => quizAdmin.pause(e.id), 'Pause the quiz? The question on screen finishes, then everyone waits until you press Resume.')}>{busy === 'p' ? <Loader2 size={14} className="animate-spin" /> : <Pause size={14} />} Pause</button>}
    <button className="btn-ghost btn-sm text-red" disabled={!!busy} onClick={() => run('c', () => quizAdmin.cancel(e.id), `Cancel "${e.title}" now? It stops for everyone straight away and no prizes are given.`)}><Square size={13} /> Cancel quiz</button>
  </div>;
}

// prizes after a quiz: they are paid 30 minutes after the end, so admins can check fair play first
export function PrizeControls({ e, onDone }: { e: any; onDone: () => void }) {
  const has = (e.prizes || []).some((x: number) => +x > 0);
  if (!has || e.cancelled) return <span className="text-[12px] text-mute">{e.cancelled ? 'Cancelled — no prizes' : 'No prizes'}</span>;
  if (e.paid_at) return <span className="text-[12px] text-pitch">Prizes paid ✓</span>;
  const due = Date.parse(e.ends_at) + 30 * 60e3, mins = Math.max(0, Math.ceil((due - Date.now()) / 60e3));
  const act = async (a: 'hold' | 'release' | 'now') => { if (a === 'now' && !confirm('Pay the prizes now?')) return; try { await quizAdmin.pay(e.id, a); onDone(); } catch (x) { err(x); } };
  return <span className="flex flex-wrap items-center gap-1.5 text-[12px]">
    {e.pay_hold ? <><span className="font-semibold text-gold">Prizes on hold</span><button className="btn-ghost btn-sm" onClick={() => act('release')}>Release</button></>
      : <><span className="text-sub">Prizes paid {mins ? `in ${mins} min` : 'in a few minutes'}</span><button className="btn-ghost btn-sm" onClick={() => act('hold')}>Hold</button></>}
    <button className="btn-ghost btn-sm" onClick={() => act('now')}>Pay now</button>
  </span>;
}

// fair-play check: who left the screen, who was suspiciously fast, who moved phones
export function FairPlay({ e, onDone }: { e: any; onDone: () => void }) {
  const [rows, setRows] = useState<FairRow[] | null>(null);
  const load = () => quizAdmin.fairplay(e.id).then(setRows).catch(x => { err(x); setRows([]); });
  useEffect(() => { load(); }, [e.id]);
  if (!rows) return <p className="p-2 text-[12px] text-mute">Loading…</p>;
  if (!rows.length) return <p className="p-2 text-[12px] text-mute">Nobody played.</p>;
  const flag = (r: FairRow) => [r.away && `left the screen ${r.away}×`, r.very_fast >= 2 && `${r.very_fast} right answers under 1.2 s`, r.correct >= 3 && r.avg_ms < 2000 && `average ${sec(r.avg_ms)}`, r.phones_changed && `changed phone ${r.phones_changed}×`].filter(Boolean) as string[];
  const dq = async (r: FairRow) => { const on = !r.dq; const why = on ? prompt(`Disqualify ${r.name}? They drop out of the results and get no prize. Reason (optional):`) : ''; if (on && why === null) return;
    try { await quizAdmin.dq(e.id, r.id, on, why || undefined); await load(); onDone(); } catch (x) { err(x); } };
  return <div className="mt-2 rounded-lg bg-card2 p-2 text-[12.5px]">
    <p className="mb-1.5 text-[11.5px] text-mute">Flags are only hints — a very good player can be fast. Disqualified players drop out of the results, the season table and the prizes.</p>
    <div className="space-y-1.5">{rows.map(r => { const f = flag(r); return <div key={r.id} className={`rounded-lg bg-card p-2.5 ${r.dq ? 'opacity-60' : ''}`}>
      <div className="flex items-center gap-2"><span className="min-w-0 flex-1"><b className={r.dq ? 'line-through' : ''}>{r.name}</b>{r.player ? <span className="text-mute"> ({r.player})</span> : ''}{r.dq && <span className="ml-1 text-[11px] font-bold text-red">DISQUALIFIED</span>}</span>
        <span className="score text-[17px] text-gold">{r.points}</span>
        <button className={`btn-ghost btn-sm ${r.dq ? '' : 'text-red'}`} disabled={!!e.paid_at} onClick={() => dq(r)}>{r.dq ? 'Undo' : 'Disqualify'}</button></div>
      <div className="mt-0.5 text-[11.5px] text-sub">{r.correct}/{r.answered} right · average {r.avg_ms ? sec(r.avg_ms) : '–'} · fastest {r.fastest_ms ? sec(r.fastest_ms) : '–'}</div>
      <div className="mt-0.5 text-[11.5px]">{f.length ? <span className="inline-flex items-start gap-1 text-gold"><AlertTriangle size={12} className="mt-0.5 shrink-0" />{f.join(' · ')}</span> : <span className="text-pitch">✓ Nothing unusual</span>}</div>
    </div>; })}</div>
  </div>;
}

// the questions of a scheduled quiz: check them and swap any bank question for another
export function EventQuestions({ e }: { e: any }) {
  const [qs, setQs] = useState<any[] | null>(null), [busy, setBusy] = useState(-1);
  const load = () => quizAdmin.questions(e.id).then(setQs).catch(x => { err(x); setQs([]); });
  useEffect(() => { load(); }, [e.id]);
  if (!qs) return <p className="p-2 text-[12px] text-mute">Loading…</p>;
  return <ol className="mt-2 max-h-[420px] space-y-1.5 overflow-y-auto rounded-lg bg-card2 p-2 text-[12.5px]">{qs.map(q => <li key={q.idx} className="rounded-lg bg-card p-2">
    <div className="flex gap-2"><span className="text-mute">{q.idx + 1}.</span><span className="min-w-0 flex-1"><span className="mr-1 rounded bg-blue/20 px-1 text-[10px] font-bold text-blue">{roundName(q.kind)}</span>{q.q}{q.q_ml && <span className="block text-sub">{q.q_ml}</span>}</span>
      {!q.started && q.kind !== 'lcl' && <button className="shrink-0 text-mute hover:text-gold" title="Swap for another question" disabled={busy >= 0} onClick={async () => { setBusy(q.idx); try { await quizAdmin.swap(e.id, q.idx); await load(); } catch (x) { err(x); } setBusy(-1); }}>{busy === q.idx ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}</button>}</div>
    <div className="ml-5 mt-1 flex flex-wrap gap-1">{q.options.map((o: any) => <span key={o.id} className={`rounded-full px-2 py-0.5 text-[11.5px] ${o.id === q.answer ? 'bg-pitch/20 font-bold text-pitch' : 'bg-card2 text-sub'}`}>{o.t}</span>)}</div></li>)}</ol>;
}

// questions players reported as wrong
export function QuizReports({ n, onDone }: { n: number; onDone: () => void }) {
  const [rows, setRows] = useState<ReportRow[] | null | undefined>(null), [pick, setPick] = useState<Record<string, string>>({});
  const load = () => quizAdmin.reports().then(setRows);
  useEffect(() => { load(); }, [n]);
  if (!rows) return null;
  const act = async (r: ReportRow, a: 'answer' | 'void' | 'drop' | 'dismiss') => {
    const k = r.event_id + ':' + r.idx, ans = pick[k];
    if (a === 'answer' && (!ans || ans === r.answer)) return alert('Choose the right option first.');
    const msg = { answer: `Change the right answer to "${r.options.find(o => o.id === ans)?.t}"? Everyone's points for this question are worked out again, and the question bank is fixed.`, void: 'Cancel this question? Nobody gets points for it.', drop: 'Remove this question from the question bank so it never comes again?', dismiss: 'The question is fine — close the reports?' }[a];
    if (r.paid && a !== 'dismiss' && a !== 'drop') { if (!confirm(msg + '\n\nPrizes for this quiz are already paid — they will not change.')) return; } else if (!confirm(msg)) return;
    try { await quizAdmin.fix(r.event_id, r.idx, a, ans); await load(); onDone(); } catch (x) { err(x); } };
  return <div className="space-y-2 rounded-2xl border border-line p-3.5">
    <div className="font-semibold">⚑ Reported questions {rows.length ? <span className="ml-1 rounded-full bg-red px-2 text-[12px] text-white">{rows.length}</span> : null}</div>
    {!rows.length && <p className="text-[12.5px] text-mute">No reports. Players can tap "This answer looks wrong" after each answer is shown.</p>}
    {rows.map(r => { const k = r.event_id + ':' + r.idx, total = Object.values(r.picks).reduce((a, b) => a + b, 0) || 1;
      return <div key={k} className="rounded-xl bg-card2 p-3 text-[13px]">
        <div className="text-[11.5px] text-mute">{r.title} · question {r.idx + 1} · {roundName(r.kind)} · {r.reports} report{r.reports > 1 ? 's' : ''}</div>
        <div className="mt-0.5 font-semibold">{r.q}</div>
        <div className="mt-1.5 grid gap-1">{r.options.map(o => <label key={o.id} className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 ${o.id === r.answer ? 'bg-pitch/15' : 'bg-card'}`}>
          <input type="radio" name={k} checked={(pick[k] || r.answer) === o.id} onChange={() => setPick(p => ({ ...p, [k]: o.id }))} />
          <span className="min-w-0 flex-1">{o.t}{o.id === r.answer && <b className="text-pitch"> — marked right</b>}</span><span className="text-[11.5px] text-mute">{Math.round(100 * (r.picks[o.id] || 0) / total)}% picked</span></label>)}</div>
        <ul className="mt-1.5 space-y-0.5 text-[12px] text-sub">{r.notes.map((x, i) => <li key={i}>• <b>{x.name}</b>{x.note ? `: ${x.note}` : ''}</li>)}</ul>
        <div className="mt-2 flex flex-wrap gap-1.5"><button className="btn-gold btn-sm" onClick={() => act(r, 'answer')}>Make the chosen option right</button><button className="btn-ghost btn-sm" onClick={() => act(r, 'void')}>Cancel the question</button>
          {r.in_bank && <button className="btn-ghost btn-sm" onClick={() => act(r, 'drop')}>Remove from bank</button>}<button className="btn-ghost btn-sm" onClick={() => act(r, 'dismiss')}>It's fine</button></div>
      </div>; })}
  </div>;
}

// a quiz night made automatically every week from the question bank
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TZS: [string, string][] = [['Asia/Kolkata', 'India time (IST)'], ['Asia/Dubai', 'UAE time']];
export function QuizRepeat({ bank, onDone }: { bank: Record<string, number>; onDone: () => void }) {
  const [r, setR] = useState<Repeat | null | undefined>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  useEffect(() => { quizAdmin.repeatGet().then(x => setR(x ? { ...x, at_time: String(x.at_time).slice(0, 5), prizes: (x.prizes || []).map(Number) } : undefined)); }, []);
  if (r === null) return null;
  if (r === undefined) return null;
  const n = ROUNDS.filter(([k]) => k !== 'lcl').reduce((s, [k]) => s + (r.counts[k] || 0), 0), rounds = ROUNDS.filter(([k]) => k !== 'lcl' && (r.counts[k] || 0) > 0).length;
  const est = n * (5 + ANSWER + REVEAL) + Math.max(0, rounds - 1) * (rounds > 2 ? 30 : 45);
  const save = async () => { if (est > 900) return setMsg('Too long — use fewer questions (15 minutes at most).'); setBusy(true); setMsg('');
    try { await quizAdmin.repeatSet(r); setMsg(r.enabled ? `Saved ✓ Every ${DAYS[r.weekday]} at ${r.at_time}. Each quiz is made a day before — admins get a notification to check the questions.` : 'Saved ✓ (weekly repeat is off)'); onDone(); } catch (x: any) { setMsg(x.message); } setBusy(false); };
  return <div className="space-y-2.5 rounded-2xl border border-line p-3.5">
    <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={r.enabled} onChange={e => setR({ ...r, enabled: e.target.checked })} /> 🔁 Weekly Quiz Night on repeat</label>
    <p className="text-[12px] text-mute">The quiz is made automatically one day before from the question bank (least-used questions first). Members are reminded 10 minutes before. LCL-stats questions need the planner above, so they are not in the weekly quiz.</p>
    <div className="grid gap-2 sm:grid-cols-4">
      <label><span className="label">Day</span><select className="select h-11 w-full" value={r.weekday} onChange={e => setR({ ...r, weekday: +e.target.value })}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>
      <label><span className="label">Time</span><input type="time" className="input h-11" value={r.at_time} onChange={e => setR({ ...r, at_time: e.target.value })} /></label>
      <label className="sm:col-span-2"><span className="label">Time zone</span><select className="select h-11 w-full" value={r.tz} onChange={e => setR({ ...r, tz: e.target.value })}>{TZS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="sm:col-span-4"><span className="label">Title</span><input className="input h-11" value={r.title} onChange={e => setR({ ...r, title: e.target.value })} /></label>
    </div>
    <div><span className="label">Questions in each round</span><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{ROUNDS.filter(([k]) => k !== 'lcl').map(([k, l]) => <label key={k} className="rounded-xl bg-card2 p-2"><span className="block text-[12px] font-semibold text-sub">{l} <span className="text-mute">· {bank[k] || 0}</span></span>
      <input type="number" min={0} max={50} className="input mt-1 h-10" value={r.counts[k] || 0} onChange={e => setR({ ...r, counts: { ...r.counts, [k]: Math.max(0, +e.target.value || 0) } })} /></label>)}</div></div>
    <div><span className="label">Gold prizes (1st / 2nd / 3rd / everyone else who played)</span><div className="grid grid-cols-4 gap-2">{[0, 1, 2, 3].map(i => <input key={i} type="number" min={0} step="any" className="input h-10" value={r.prizes[i] ?? 0} onChange={e => { const p = [...r.prizes]; p[i] = Math.max(0, +e.target.value || 0); setR({ ...r, prizes: p }); }} />)}</div></div>
    <p className={`text-[12.5px] ${est > 900 ? 'text-red' : 'text-sub'}`}>About {Math.round(est / 60)} minutes{est > 900 ? ' — over 15 minutes, use fewer questions' : ''}.</p>
    <button className="btn-gold btn-sm" disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save weekly quiz</button>
    {msg && <p className="text-[12.5px] text-pitch">{msg}</p>}
  </div>;
}

// after a quiz: one-page report — who played, scores, hardest and slowest questions, reports, late joins, early leavers
export function QuizSummary({ id }: { id: number }) {
  const [s, setS] = useState<any>(undefined);
  useEffect(() => { quizAdmin.summary(id).then(setS).catch(() => setS(null)); }, [id]);
  if (s === undefined) return <div className="mt-2 flex items-center gap-2 text-[12.5px] text-mute"><Loader2 size={14} className="animate-spin" /> Making the report…</div>;
  if (!s) return <p className="mt-2 text-[12.5px] text-mute">No report for this quiz.</p>;
  if (s.missing) return <p className="mt-2 rounded-lg bg-card2 p-2 text-[12.5px] text-sub">Run <b className="text-ink">supabase/dec24g.sql</b> in Supabase to turn on quiz reports.</p>;
  const sec = (ms: number) => (ms / 1000).toFixed(1) + 's';
  const stat = (l: string, v: any, warn = false) => <div className="rounded-lg bg-card p-2 text-center"><div className={`score text-[20px] ${warn ? 'text-gold' : ''}`}>{v ?? '–'}</div><div className="text-[10.5px] font-bold uppercase tracking-wide text-mute">{l}</div></div>;
  const notes: string[] = [];
  if (!s.played) notes.push('Nobody answered a question.');
  if (s.late) notes.push(`${s.late} joined more than a minute late.`);
  if (s.left_early) notes.push(`${s.left_early} stopped before the end.`);
  if (s.switched) notes.push(`${s.switched} moved to another phone during the quiz.`);
  if (s.unanswered) notes.push(`${s.unanswered} question${s.unanswered === 1 ? ' was' : 's were'} not answered by anyone.`);
  if (s.reports) notes.push(`${s.reports} question report${s.reports === 1 ? '' : 's'} — see “Reported questions” below.`);
  if (s.avg_correct != null && s.avg_correct < 35) notes.push('Questions look too hard (under 35% correct).');
  if (s.avg_correct != null && s.avg_correct > 85) notes.push('Questions look too easy (over 85% correct).');
  return <div className="mt-2 space-y-2.5 rounded-xl bg-card2 p-2.5 text-[12.5px]">
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{stat('Joined', s.joined)}{stat('Played', s.played)}{stat('Correct', s.avg_correct != null ? s.avg_correct + '%' : '–')}{stat('Questions', s.questions)}{stat('Late', s.late, s.late > 0)}{stat('Reports', s.reports, s.reports > 0)}</div>
    <div className={`rounded-lg p-2 ${notes.length ? 'bg-gold/10 text-ink' : 'bg-pitch/10'}`}>{notes.length ? notes.map((n, i) => <div key={i}>• {n}</div>) : '✅ Everything went smoothly.'}</div>
    {s.rounds?.length > 0 && <div><b className="text-[11px] uppercase tracking-wide text-mute">Rounds</b><div className="mt-1 flex flex-wrap gap-1.5">{s.rounds.map((r: any) => <span key={r.session} className="rounded-full bg-card px-2 py-0.5">{roundName(r.kind)} · {r.pct ?? '–'}% correct</span>)}</div></div>}
    {s.board?.length > 0 && <div><b className="text-[11px] uppercase tracking-wide text-mute">Scores</b>{s.board.slice(0, 10).map((r: any, i: number) => <div key={i} className="flex justify-between py-0.5"><span>{i + 1}. {r.name}{r.late ? ' · late' : ''}{r.away ? ` · left screen ${r.away}×` : ''}{r.switches ? ' · changed phone' : ''}</span><span className="font-semibold">{r.points} pts · {r.correct}/{r.answered}</span></div>)}</div>}
    {s.hardest?.length > 0 && <div><b className="text-[11px] uppercase tracking-wide text-mute">Hardest questions</b>{s.hardest.map((q: any) => <div key={q.idx} className="py-0.5">Q{q.idx}. {q.q} <span className="text-mute">— {q.pct}% right</span></div>)}</div>}
    {s.slowest?.length > 0 && <div><b className="text-[11px] uppercase tracking-wide text-mute">Slowest to answer</b>{s.slowest.map((q: any) => <div key={q.idx} className="py-0.5">Q{q.idx}. {q.q} <span className="text-mute">— {sec(q.avg_ms)} on average</span></div>)}</div>}
    {s.reported?.length > 0 && <div><b className="text-[11px] uppercase tracking-wide text-mute">Reported</b>{s.reported.map((q: any) => <div key={q.idx} className="py-0.5">Q{q.idx}. {q.q} <span className="text-gold">— {q.reports} report{q.reports === 1 ? '' : 's'}</span></div>)}</div>}
    <p className="text-[11.5px] text-mute">{(s.prizes || []).length ? 'Prizes are paid by the usual prize controls above.' : 'No prizes for this quiz.'}</p>
  </div>;
}
