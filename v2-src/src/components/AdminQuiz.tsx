import { useEffect, useState } from 'react';
import { BlackDayWarn } from './BlackDay';
import { promoPoster, sharePng } from '../lib/quizposter';
import { Link } from 'react-router-dom';
import { Brain, Image as ImageIcon, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useData } from '../lib/data';
import { api } from '../lib/supabase';
import { mg } from '../lib/manage';
import { quizAdmin } from '../lib/quiz';
import { durationOf, fromBank, GROUPS, makeLclQuestions, ROUNDS, roundName, splitEven, type QQ } from '../lib/quizgen';
import { Section } from './ui';
import { EventQuestions, FairPlay, LiveControls, PrizeControls, QuizReports, QuizRepeat, QuizSummary } from './AdminQuizTools';

// Admin: plan a Quiz Night (session 1 LCL from our own stats, session 2 real cricket from the private bank).
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const mins = (s: number) => `${Math.floor(s / 60)} min ${s % 60 ? `${s % 60} s` : ''}`.trim();

export default function AdminQuiz() {
  const { M, s09 } = useData();
  const [evs, setEvs] = useState<any[] | null | undefined>(null), [bank, setBank] = useState<Record<string, number>>({}), [n, setN] = useState(0);
  const [f, setF] = useState({ title: 'LCL Quiz Night', at: local(new Date(Date.now() + 2 * 864e5)), aud: 'all', notify: true });
  const [prz, setPrz] = useState([6, 4, 2, 0.1234]);
  // questions per round, in this order; a round with 0 is left out (each round is a session)
  const [cnt, setCnt] = useState<Record<string, number>>({ lcl: 6, g_sports: 6, g_cinema: 6, g_gk: 6, maths: 4 });
  const [single, setSingle] = useState(false);   // planner: combined rounds or single topics
  const [qs, setQs] = useState<QQ[]>([]), [busy, setBusy] = useState(''), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [res, setRes] = useState<Record<number, any[]>>({});
  useEffect(() => { quizAdmin.events().then(setEvs); quizAdmin.bankCounts().then(setBank); }, [n]);
  const [open, setOpen] = useState<Record<number, string>>({});
  // the LCL round was removed from daily quizzes (30 Dec 2026), so the bank is no longer refilled with LCL questions
  const LCL_ROUND = false;
  useEffect(() => { if (!LCL_ROUND || !M || !evs) return; const day = new Date().toISOString().slice(0, 10); try { if (localStorage.getItem('lcl.lclq.day') === day) return; } catch { /* */ }
    (async () => { try { const keys = ((await api.adminLinks().catch(() => [])) || []).filter((l: any) => l.status === 'approved').map((l: any) => l.player_key);
      const rows = makeLclQuestions(M, s09, keys, 40).filter(q => !q.image && q.options.length >= 3).map(q => { const ans = q.options.find(o => o.id === q.answer)!; return { c: 'lclq', q: q.q, o: [ans.t, ...q.options.filter(o => o !== ans).map(o => o.t)], l: 2, m: q.q_ml || null }; });
      if (rows.length) { setBank(await quizAdmin.importBank(rows)); try { localStorage.setItem('lcl.lclq.day', day); } catch { /* */ } } } catch { /* import not installed yet */ } })();
  }, [M, !!evs]);
  const tog = (id: number, k: string) => setOpen(o => ({ ...o, [id]: o[id] === k ? '' : k }));
  // while a quiz is running (or about to), keep the list fresh
  useEffect(() => { const near = (evs || []).some((e: any) => Date.parse(e.starts_at) - Date.now() < 15 * 60e3 && Date.parse(e.ends_at) > Date.now() - 35 * 60e3); if (!near) return; const t = setInterval(() => setN(x => x + 1), 15000); return () => clearInterval(t); }, [evs]);
  if (evs === null) return null;
  const linked = async () => ((await api.adminLinks().catch(() => [])) || []).filter((l: any) => l.status === 'approved').map((l: any) => l.player_key);
  // planner rows: the 5 combined rounds, or every single topic (cricket special nights etc.)
  const plan: [string, string, string[]][] = single ? ROUNDS.map(([k, l]) => [k, l, [k]]) : GROUPS;
  const gen = async (want: Record<string, number> = cnt, rows: [string, string, string[]][] = plan) => {
    if (!M) return []; const keys = await linked(); const out: QQ[] = []; let session = 0;
    for (const [k, label, parts] of rows) { const n = want[k] || 0; if (!n) continue; session++; const round = parts.length > 1 ? label.replace(/^\S+\s/, '') : roundName(parts[0]);
      let list: QQ[] = [];
      for (const [c, m] of splitEven(n, parts)) { if (!m) continue; list.push(...(c === 'lcl' ? makeLclQuestions(M, s09, keys, m).map(q => ({ ...q, kind: 'lcl' })) : fromBank(await quizAdmin.bank(m, c), c, session))); }
      if (parts.length > 1) list = list.sort(() => Math.random() - 0.5);
      out.push(...list.map(q => ({ ...q, session, round }))); }
    return out;
  };
  const make = async () => { setBusy('gen'); setMsg(null); try { const x = await gen(); setQs(x); const got = (k: string) => { const r = plan.find(p => p[0] === k)!; return x.filter(q => r[2].includes(q.kind)).length; }; const short = plan.filter(([k]) => (cnt[k] || 0) > got(k)).map(([k, l]) => `${l}: only ${got(k)}`); if (short.length) setMsg({ t: `Not enough questions — ${short.join(', ')}. Run the question bank file in Supabase, or ask for fewer.`, bad: true }); } catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(''); };
  const replace = async (i: number) => { const q = qs[i]; const pool = q.kind === 'lcl' ? (M ? makeLclQuestions(M, s09, await linked(), 40) : []) : fromBank(await quizAdmin.bank(15, q.kind), q.kind, q.session);
    const fresh = pool.find(x => !qs.some(y => y.q === x.q)); if (fresh) setQs(a => a.map((y, k) => k === i ? { ...fresh, session: q.session, round: q.round } : y)); };
  const secs = durationOf(qs);
  const publish = async (list: QQ[], startsAt: Date, aud: string, title: string, notify: boolean, prizes: number[] = []) => {
    const id = await quizAdmin.create({ title, starts_at: startsAt.toISOString(), audience: aud, prizes, sessions: [...new Set(list.map(q => q.session))].map(no => ({ no, name: (() => { const f = list.find(q => q.session === no)!; return f.round || roundName(f.kind); })() })), break_secs: new Set(list.map(q => q.session)).size > 2 ? 30 : 45, questions: list.map(q => ({ session: q.session, kind: q.kind, q: q.q, q_ml: q.q_ml || null, image: q.image || null, options: q.options, answer: q.answer, read_secs: q.read_secs })) });
    if (notify && aud === 'all') { const at = new Date(Math.max(Date.now() + 60e3, startsAt.getTime() - 10 * 60e3)); await mg.notifySend({ title: '🧠 LCL Quiz Night starts soon!', body: `${title} starts at ${startsAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Open the website and tap Join.${prizes.some(Boolean) ? ` Prizes: ${prizes.slice(0, 3).filter(Boolean).join(' / ')} Gold${prizes[3] ? `, and ${prizes[3]} Gold for everyone who plays` : ''}.` : ''}`, category: 'website', audience: 'all', users: [], url: 'index.html#/quiz', priority: 'high', at: at.toISOString(), popup: true }).catch(() => { }); }
    return id;
  };
  const go = async () => { if (!confirm(`Publish "${f.title}" for ${f.aud === 'all' ? 'everyone' : 'admins only'} on ${new Date(f.at).toLocaleString()}?`)) return; setBusy('pub'); setMsg(null);
    try { await publish(qs, new Date(f.at), f.aud, f.title, f.notify, prz); setMsg({ t: 'Quiz Night scheduled ✓' }); setQs([]); setN(x => x + 1); } catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(''); };
  const test = async () => { setBusy('test'); setMsg(null);
    try { const list = await gen({ g_sports: 4, g_cinema: 3, g_gk: 3 }, GROUPS); const start = new Date(Date.now() + 3 * 60e3); await publish(list, start, 'admins', 'Admin test quiz', false); setMsg({ t: `Test quiz for admins starts at ${start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} — open the Quiz page to join.` }); setN(x => x + 1); } catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(''); };
  const now = Date.now();
  return <Section title={<span id="quiz" className="flex items-center gap-2"><Brain size={18} className="text-gold" /> Quiz Night</span>} eyebrow="Live quiz for members">
    <div className="card card-pad space-y-3">
      {evs === undefined ? <p className="rounded-xl bg-card2 p-3 text-[13px] text-sub">Run <b className="text-ink">supabase/quiz.sql</b> and then the question bank file in Supabase to turn on Quiz Night.</p> : <>
        <div className="flex flex-wrap gap-2"><Link to="/quiz?demo=1" className="btn-gold btn-sm">▶ Try the demo</Link><button className="btn-ghost btn-sm" disabled={!!busy || !M} onClick={test}>{busy === 'test' && <Loader2 size={14} className="animate-spin" />}Real test for admins (starts in 3 min)</button></div>
        <p className="text-[12px] text-mute">Question bank: {ROUNDS.filter(([k]) => k !== 'lcl').map(([k, l]) => `${l} ${bank[k] || 0}`).join(' · ')}. LCL questions are made from the league’s own scorecards, using linked players first.</p>
        <label className="btn-ghost btn-sm inline-flex cursor-pointer">{busy === 'imp' ? <Loader2 size={14} className="animate-spin" /> : '＋'} Add questions from file<input type="file" accept=".json,application/json" className="hidden" disabled={!!busy} onChange={async ev => { const file = ev.target.files?.[0]; ev.target.value = ''; if (!file) return; setBusy('imp'); setMsg(null);
          try { const rows = JSON.parse(await file.text()); if (!Array.isArray(rows) || !rows.length || !rows.every((r: any) => r && r.q && r.c && Array.isArray(r.o) && r.o.length >= 2)) throw new Error('This is not a quiz questions file.');
            const c = await quizAdmin.importBank(rows); setBank(c); setMsg({ t: `${rows.length} questions added ✓ — ${ROUNDS.filter(([k]) => k !== 'lcl').map(([k, l]) => `${l} ${c[k] || 0}`).join(' · ')}` }); }
          catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(''); }} /></label>
        {evs.length > 0 && <div className="divide-y divide-line/60 rounded-xl border border-line">{evs.map(e => { const t = Date.parse(e.starts_at), done = Date.parse(e.ends_at) < now;
          const running = !done && t <= now && !e.cancelled, upcoming = t > now && !e.cancelled;
          return <div key={e.id} className="px-3 py-2.5"><div className="flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1 basis-full sm:basis-0"><b className="block text-[14px]">{e.title}{e.audience === 'admins' ? ' · admins test' : ''}{e.auto ? ' · 🤖 auto' : ''}{e.cancelled ? ' · cancelled' : ''}</b><span className="text-[12px] text-mute">{new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {e.questions} questions · {e.players} players{done ? ' · finished' : ''}{e.reports ? ` · ⚑ ${e.reports} reported` : ''}</span></span>
            {upcoming && <button className="btn-ghost btn-sm" onClick={() => tog(e.id, 'qs')}>Questions</button>}
            {done && <button className="btn-ghost btn-sm" onClick={() => tog(e.id, 'rep')}>📋 Report</button>}
            {done && <button className="btn-ghost btn-sm" onClick={() => tog(e.id, 'fair')}>Fair play</button>}
            {!done && <button className="btn-ghost btn-sm" title="Poster to share on WhatsApp" onClick={async () => { const b = await promoPoster({ title: e.title, when: new Date(t).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }), rounds: (e.sessions || []).map((x: any) => x.name), prizes: (e.prizes || []).map(Number), minutes: Math.max(1, Math.round((Date.parse(e.ends_at) - t) / 60e3)) }); await sharePng(b, 'lcl-quiz-night.png', `🧠 ${e.title} — ${new Date(t).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' })}. Join on the LCL website: https://lcl-league.github.io/lcl-league/#/quiz`); }}><ImageIcon size={14} /> Poster</button>}
            {done && <button className="btn-ghost btn-sm" onClick={() => { if (res[e.id]) setRes(r => { const c = { ...r }; delete c[e.id]; return c; }); else quizAdmin.results(e.id).then(x => setRes(r => ({ ...r, [e.id]: x }))).catch(() => { }); }}>Results</button>}
            {!running && <button className="btn-ghost btn-sm text-red" aria-label="Delete" onClick={async () => { if (confirm(`Delete "${e.title}" and all its answers?`)) { await quizAdmin.remove(e.id); setN(x => x + 1); } }}><Trash2 size={14} /></button>}</div>
            {running && <LiveControls e={e} onDone={() => setN(x => x + 1)} />}
            {done && <div className="mt-1.5"><PrizeControls e={e} onDone={() => setN(x => x + 1)} /></div>}
            {open[e.id] === 'qs' && <EventQuestions e={e} />}
            {open[e.id] === 'fair' && <FairPlay e={e} onDone={() => setN(x => x + 1)} />}
            {open[e.id] === 'rep' && <QuizSummary id={e.id} />}
            {res[e.id] && <div className="mt-2 rounded-lg bg-card2 p-2 text-[12.5px]">{res[e.id].length ? res[e.id].slice(0, 15).map((r: any, i: number) => <div key={i} className="flex justify-between py-0.5"><span>{i + 1}. {r.name}{r.player ? ` (${r.player})` : ''}{r.away ? ` · left screen ${r.away}×` : ''}</span><b className="text-gold">{r.points}</b></div>) : 'No answers.'}</div>}
          </div>; })}</div>}
        <QuizReports n={n} onDone={() => setN(x => x + 1)} />
        <div className="space-y-2.5 rounded-2xl border border-line p-3.5">
          <div className="font-semibold">Plan a Quiz Night</div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label><span className="label">Title</span><input className="input h-11" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
            <label><span className="label">Starts at (your time)</span><input type="datetime-local" className="input h-11" value={f.at} onChange={e => setF({ ...f, at: e.target.value })} /><BlackDayWarn at={f.at} /></label>
            <div className="sm:col-span-2"><span className="label">Rounds — questions in each (0 = leave it out; each round is a session, in this order)</span>
              <div className="mb-2 flex gap-2"><button className={`btn-sm ${!single ? 'btn-gold' : 'btn-ghost'}`} onClick={() => { setSingle(false); setCnt({ lcl: 6, g_sports: 6, g_cinema: 6, g_gk: 6, maths: 4 }); }}>Combined rounds</button><button className={`btn-sm ${single ? 'btn-gold' : 'btn-ghost'}`} onClick={() => { setSingle(true); setCnt({ lcl: 0, cricket: 26 }); }}>Single topics</button></div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{plan.map(([k, l, parts]) => <label key={k} className="rounded-xl bg-card2 p-2"><span className="block text-[12px] font-semibold text-sub">{l}{k !== 'lcl' ? <span className="text-mute"> · {parts.reduce((t, c) => t + (bank[c] || 0), 0)}</span> : ''}</span>{parts.length > 1 && <span className="block text-[10.5px] text-mute">{parts.map(roundName).join(' + ')}</span>}<input type="number" min={0} max={50} className="input mt-1 h-10" value={cnt[k] || 0} onChange={e => setCnt({ ...cnt, [k]: Math.max(0, +e.target.value || 0) })} /></label>)}</div></div>
            <label><span className="label">Who can play</span><select className="select h-11 w-full" value={f.aud} onChange={e => setF({ ...f, aud: e.target.value })}><option value="all">Everyone with a linked profile</option><option value="admins">Admins only (test)</option></select></label>
            <div className="sm:col-span-2"><span className="label">Gold prizes — paid about 30 minutes after the quiz ends, after the fair-play check (0 = none)</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{['🥇 1st', '🥈 2nd', '🥉 3rd', '🙌 Everyone else who played'].map((l, i) => <label key={l} className="rounded-xl bg-card2 p-2"><span className="block text-[12px] font-semibold text-sub">{l}</span><input type="number" min={0} max={5000} step="any" className="input mt-1 h-10" value={prz[i]} onChange={e => setPrz(p => p.map((x, k) => k === i ? Math.max(0, +e.target.value || 0) : x))} /></label>)}</div></div>
            <label className="flex items-end gap-2 pb-2 text-[13.5px]"><input type="checkbox" checked={f.notify} onChange={e => setF({ ...f, notify: e.target.checked })} /> Notify members 10 minutes before</label>
          </div>
          <button className="btn-gold btn-sm" disabled={!!busy || !M} onClick={make}>{busy === 'gen' && <Loader2 size={14} className="animate-spin" />}{qs.length ? 'Make new questions' : 'Make the questions'}</button>
          {qs.length > 0 && <>
            <p className={`text-[13px] ${secs > 900 ? 'text-red' : 'text-sub'}`}>Total time: <b>{mins(secs)}</b>{secs > 900 ? ' — over 15 minutes, use fewer questions.' : ' (within 15 minutes ✓)'} · {[...new Set(qs.map(q => q.round || roundName(q.kind)))].map(r => `${qs.filter(q => (q.round || roundName(q.kind)) === r).length} ${r}`).join(' + ')}</p>
            <ol className="max-h-[520px] space-y-2 overflow-y-auto pr-1">{qs.map((q, i) => <li key={i} className="rounded-xl bg-card2 p-3 text-[13px]">
              <div className="flex gap-2"><span className="shrink-0 text-mute">{i + 1}.</span><span className="min-w-0 flex-1"><span className={`mr-1.5 rounded px-1.5 text-[10.5px] font-bold ${q.kind === 'lcl' ? 'bg-gold/20 text-gold' : q.kind === 'cricket' ? 'bg-blue/20 text-blue' : 'bg-pitch/20 text-pitch'}`}>{q.round && q.round !== roundName(q.kind) ? `${q.round} · ` : ''}{roundName(q.kind)}</span>{q.q} <span className="text-[11px] text-mute">· read {q.read_secs}s</span></span>
                <button className="shrink-0 text-mute hover:text-gold" title="Swap for another question" onClick={() => replace(i)}><RefreshCw size={14} /></button><button className="shrink-0 text-mute hover:text-red" title="Remove" onClick={() => setQs(a => a.filter((_, k) => k !== i))}><Trash2 size={14} /></button></div>
              {q.image && <img src={q.image} alt="" className="ml-5 mt-1.5 h-14 w-14 rounded-lg object-cover" />}
              <div className="ml-5 mt-1.5 flex flex-wrap gap-1.5">{q.options.map(o => <span key={o.id} className={`rounded-full px-2.5 py-0.5 text-[12px] ${o.id === q.answer ? 'bg-pitch/20 font-bold text-pitch' : 'bg-card text-sub'}`}>{o.t}</span>)}</div></li>)}</ol>
            <button className="btn-gold w-full" disabled={!!busy || secs > 900 || qs.length < 2} onClick={go}>{busy === 'pub' && <Loader2 size={14} className="animate-spin" />}Publish Quiz Night</button>
            <p className="text-[11.5px] text-mute">Only admins see this list. Members get each question at its time and the answer only after it closes.</p></>}
        </div>
        <QuizRepeat bank={bank} onDone={() => setN(x => x + 1)} /></>}
      {msg && <p className={`text-[13px] ${msg.bad ? 'text-red' : 'text-pitch'}`}>{msg.t}</p>}
    </div>
  </Section>;
}
