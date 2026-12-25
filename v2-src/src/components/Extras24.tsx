import { useEffect, useMemo, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { useData } from '../lib/data';
import { ago } from '../lib/format';
import { backup, jobs, potm, quiet, useVotes, type Quiet } from '../lib/more2';
import { Section } from './ui';

// ---------------- quiet hours + daily limit (Settings) ----------------
export function QuietCard() {
  const [q, setQ] = useState<Quiet | null | undefined>(null), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { quiet.get().then(setQ).catch(() => setQ(undefined)); }, []);
  if (q === undefined) return null;
  if (!q) return <div className="card card-pad"><Loader2 className="animate-spin" /></div>;
  const save = async (n: Quiet) => { setQ(n); setBusy(true); setMsg(''); try { await quiet.set({ ...n, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata' }); setMsg('Saved.'); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  return <div className="card card-pad space-y-3">
    <label className="flex items-center justify-between gap-3"><span><b className="block text-[14px]">🌙 Quiet hours</b><span className="text-[12px] text-mute">No phone alerts at night. They still wait for you in the 🔔.</span></span>
      <input type="checkbox" className="h-5 w-5" checked={q.quiet} onChange={e => save({ ...q, quiet: e.target.checked })} /></label>
    {q.quiet && <div className="flex items-center gap-2 text-[13px]">From <input type="time" className="input h-10 w-28" value={q.q_from.slice(0, 5)} onChange={e => setQ({ ...q, q_from: e.target.value })} onBlur={() => save(q)} /> to <input type="time" className="input h-10 w-28" value={q.q_to.slice(0, 5)} onChange={e => setQ({ ...q, q_to: e.target.value })} onBlur={() => save(q)} /></div>}
    <label className="flex items-center justify-between gap-3"><span><b className="block text-[14px]">📵 Daily limit</b><span className="text-[12px] text-mute">After this many phone alerts in a day, the rest go to the 🔔 only.</span></span>
      <select className="select h-10" value={q.cap ?? ''} onChange={e => save({ ...q, cap: e.target.value ? +e.target.value : null })}><option value="">No limit</option>{[3, 5, 8, 12, 20].map(n => <option key={n} value={n}>{n} a day</option>)}</select></label>
    {(busy || msg) && <div className="text-[12.5px] text-sub">{busy ? 'Saving…' : msg}</div>}
  </div>;
}

// ---------------- fans' Player of the Match ----------------
const N = (s: any) => String(s || '').toUpperCase().replace(/GAINTS/g, 'GIANTS').trim();
export function FanVote({ matchId, a, b, start }: { matchId: string; a: string; b: string; start: string | Date }) {
  const { s09 } = useData(); const { V, reload } = useVotes([matchId]); const [pick, setPick] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const t0 = +new Date(start), open = Date.now() >= t0 && Date.now() <= t0 + 3 * 864e5;
  const players = useMemo(() => (s09?.teams || []).filter((t: any) => [N(a), N(b)].includes(N(t.name))).flatMap((t: any) => (t.players || []).map((p: any) => p.name as string)).sort(), [s09, a, b]);
  if (Date.now() < t0) return null;
  const total = V.reduce((s, v) => s + v.votes, 0), mine = V.find(v => v.mine), top = V.slice().sort((x, y) => y.votes - x.votes).slice(0, 3);
  return <div className="rounded-xl bg-card2 p-3">
    <div className="flex items-center justify-between"><b className="text-[13px]">🗳️ Fans’ Player of the Match</b><span className="text-[11.5px] text-mute">{total} vote{total === 1 ? '' : 's'}</span></div>
    {top.length > 0 && <div className="mt-1.5 space-y-1">{top.map(v => <div key={v.player} className="text-[12.5px]"><div className="flex justify-between"><span className={v.mine ? 'font-bold text-gold' : ''}>{v.player}</span><span className="text-sub">{Math.round(v.votes / Math.max(1, total) * 100)}%</span></div><div className="h-1.5 rounded-full bg-card"><div className="h-full rounded-full bg-gold" style={{ width: `${v.votes / Math.max(1, total) * 100}%` }} /></div></div>)}</div>}
    {open ? <div className="mt-2 flex gap-2"><select className="select h-10 min-w-0 flex-1" value={pick || mine?.player || ''} onChange={e => setPick(e.target.value)} aria-label="Your vote"><option value="">{mine ? 'Change your vote…' : 'Pick a player…'}</option>{players.map((n: string) => <option key={n}>{n}</option>)}</select>
      <button className="btn-gold btn-sm h-10" disabled={busy || !pick} onClick={async () => { setBusy(true); setErr(''); try { await potm.vote(matchId, pick); setPick(''); reload(); } catch (e: any) { setErr(e.message); } setBusy(false); }}>{mine ? 'Change' : 'Vote'}</button></div>
      : <div className="mt-1 text-[11.5px] text-mute">Voting closed.</div>}
    {err && <div className="mt-1 text-[12px] text-red">{err}</div>}
  </div>;
}

// ---------------- admins: automatic jobs + backup ----------------
const JOB: Record<string, string> = { 'lcl-notify': 'Phone alerts', 'lcl-notify-daily': 'Daily alerts', 'lcl-notify-players': 'Player alerts', 'lcl-auto-settle': 'Battle & prediction payouts', 'lcl-sync-fixtures': 'Fixtures sync',
  'lcl-milestones': 'Milestone alerts', 'lcl-rank-top': 'Ranking #1 alerts', 'lcl-notify-admin-posters': 'Poster alerts', 'lcl-quiz-payout': 'Quiz prizes', 'lcl-quiz-auto': 'Weekly quiz', 'lcl-auction-tick': 'Auction timer', 'lcl-admin-watch': 'Overdue scorecards & weekly summary', 'lcl-dec24': 'Nightly summary & backup reminder',
  'lcl-page-views-trim': 'Page usage clean-up', 'lcl-quiz-report': 'Quiz report alerts',
  'lcl-arena': 'Arena results', 'lcl-arena-daily': 'Arena daily pick', 'lcl-arena-digest': 'Arena weekly digest', 'lcl-arena-matchday': 'Arena match-day reminders', 'lcl-arena-month': 'Arena monthly champion & gold', 'lcl-arena-report': 'Arena admin report', 'lcl-launch': 'Launch alert (2 PM)', 'lcl-night-watch': 'Night scorecard reminder', 'lcl-umpire': 'Umpire duty reminders', 'lcl-chase': 'Morning missing-scorecard reminder', 'lcl-month-admin': 'Monthly admin summary' };
// how often a job should run, in minutes, from its schedule (*/5, 6-59/10, 7 * * * *, …)
const every = (s: string) => { const [m, h, dm, , dw] = s.split(' '); if (dm && dm !== '*') return 44640; const st = /\/(\d+)/.exec(m); if (st) return +st[1]; if (m === '*') return 1; if (h === '*') return 60; return dw && dw !== '*' ? 10080 : 1440; };
export function AdminOps() {
  const [J, setJ] = useState<any>(null), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  useEffect(() => { if (open) jobs().then(x => setJ(x === undefined ? { missing: true } : x)).catch(e => setJ({ error: e.message })); }, [open]);
  // a daily or weekly job that hasn't had its first run yet is not late
  const late = (j: any) => !j.last?.start ? every(j.schedule) < 1440 : Date.now() - Date.parse(j.last.start) > every(j.schedule) * 2.5 * 6e4 + 5 * 6e4;
  const bad = J?.jobs ? J.jobs.filter((j: any) => j.active && (late(j) || j.last?.status === 'failed')).length : 0;
  const dl = async () => { setBusy(true); setMsg(''); try { const d = await backup(); if (!d) throw new Error('Run dec24.sql in Supabase first.'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' })); a.download = `LCL backup ${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); setMsg('Backup downloaded. Keep it somewhere safe (Google Drive, OneDrive or your computer).'); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  return <Section title="⚙️ Automatic jobs & backup" eyebrow="Admins" action={<button className="btn-ghost btn-sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Check'}</button>}>
    <div className="card divide-y divide-line/70">
      {open && (!J ? <div className="p-4"><Loader2 className="animate-spin" /></div> : J.missing ? <div className="p-3 text-[13px] text-mute">Run <b>dec24.sql</b> in Supabase first.</div> : J.error ? <div className="p-3 text-[13px] text-red">{J.error}</div> : <>
        <div className={`p-3 text-[13.5px] font-semibold ${bad ? 'text-red' : 'text-pitch'}`}>{bad ? `⚠️ ${bad} job${bad > 1 ? 's' : ''} late or failing` : '✅ All automatic jobs are running'}{J.pending_push ? <span className="ml-2 text-[12px] font-normal text-mute">· {J.pending_push} phone alerts waiting to send</span> : null}</div>
        {J.jobs.map((j: any) => { const l = late(j), f = j.last?.status === 'failed'; return <div key={j.name} className="flex items-center gap-2 px-3 py-2 text-[13px]"><span>{!j.active ? '⏸️' : f ? '❌' : l ? '⚠️' : '✅'}</span><span className="min-w-0 flex-1"><b className="block truncate">{JOB[j.name] || j.name}</b><span className="text-[11.5px] text-mute">every {every(j.schedule) >= 44640 ? 'month' : every(j.schedule) >= 10080 ? 'week' : every(j.schedule) >= 1440 ? 'day' : every(j.schedule) >= 60 ? 'hour' : `${every(j.schedule)} min`}{j.failed24 ? ` · ${j.failed24} failed in 24 h` : ''}{f && j.last?.msg ? ` · ${j.last.msg}` : ''}</span></span><span className={`text-[12px] ${l || f ? 'text-red' : 'text-sub'}`}>{j.last?.start ? ago(j.last.start) : 'not run yet'}</span></div>; })}
        {J.settle && <div className="px-3 py-2 text-[12px] text-mute">Last payout check {J.settle.at ? ago(J.settle.at) : '–'}: {J.settle.note}</div>}
      </>)}
      <div className="flex flex-wrap items-center gap-3 p-3"><button className="btn-gold btn-sm" disabled={busy} onClick={dl}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={15} />}Download backup</button><span className="text-[12px] text-mute">Head admin only · accounts, Gold, games, quiz, auctions and settings. Match history is already safe in the website files.</span></div>
      {msg && <div className="p-3 text-[12.5px] text-sub">{msg}</div>}
    </div>
  </Section>;
}
