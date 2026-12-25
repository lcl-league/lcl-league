import { lazyR } from '../lib/lazy';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
const AdminCommunity = lazyR(() => import('./AdminCommunity'));
import { FileUp, Gift, Megaphone, MessageSquare, Trash2 } from 'lucide-react';
import { useData } from '../lib/data';
import { R } from '../lib/root';
import { api } from '../lib/supabase';
import { Section } from './ui';
import { admin, c4, feedback, loadGames, rewards, seasonShares, seasonTotals, SURVEY_Q, type FB, type Pool } from '../lib/games';

// Admin tools that used to live on the old games page.
export default function AdminGames() {
  return <>
    <Scorecards />
    <div className="grid gap-5 lg:grid-cols-2"><GiftCoins /><Notice /></div>
    <Suspense fallback={null}><AdminCommunity /></Suspense>
    <Pools />
    <div id="a-feedback" className="scroll-mt-24"><Inbox /></div>
  </>;
}

function Scorecards() {
  const [q, setQ] = useState<any[] | null>(null), [st, setSt] = useState<Record<string, any>>({}), [busy, setBusy] = useState(''), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [n, setN] = useState(0);
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { let dead = false; const load = () => Promise.all([admin.scQueue().catch(() => []), fetch(R + 'data/uploads.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}))]).then(([a, b]) => { if (!dead) { setQ(a); setSt(b); } });
    load(); const t = setInterval(load, 30000); return () => { dead = true; clearInterval(t); }; }, [n]);
  const up = async (files: File[]) => { const bad = files.filter(f => !/\.pdf$/i.test(f.name) || f.size > 5 * 1048576); if (bad.length) return setMsg({ t: 'Only PDF files up to 5 MB: ' + bad.map(f => f.name).join(', '), bad: true });
    setBusy('up'); setMsg(null); let ok = 0; for (const f of files) { try { await admin.scUpload(f); ok++; } catch (e: any) { setMsg({ t: `${f.name}: ${e.message}`, bad: true }); } }
    if (ok) setMsg({ t: `${ok} file${ok === 1 ? '' : 's'} uploaded ✓ The website updates in about 5–15 minutes.` }); setBusy(''); setN(x => x + 1); };
  const tc = (s: string) => s.replace(/\b\w+/g, w => w[0] + w.slice(1).toLowerCase());
  return <Section title={<span className="flex items-center gap-2"><FileUp size={18} className="text-gold" /> Scorecards</span>}>
    <div className="card card-pad space-y-3">
      <p className="text-[12.5px] text-sub">Upload the <b className="text-ink">“Match Report” PDFs</b>. The website reads them and publishes results, stats, points table and player pages in about <b className="text-ink">5–15 minutes</b>. Fantasy battles and predictions then settle by themselves. Uploading the same match again replaces the earlier copy.</p>
      <input ref={inp} type="file" accept="application/pdf,.pdf" multiple hidden onChange={e => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) up(f); }} />
      <button className="btn-gold w-full" disabled={busy === 'up'} onClick={() => inp.current?.click()}><FileUp size={17} /> {busy === 'up' ? 'Uploading…' : 'Choose PDF files'}</button>
      {msg && <p className={`text-center text-[13px] ${msg.bad ? 'text-red' : 'text-gold'}`}>{msg.t}</p>}
      <div className="divide-y divide-line/60">{(q || []).slice().reverse().slice(0, 12).map(u => { const s = st[u.id] || {};
        const badge = u.removed ? (s.status === 'removed' ? ['🗑 Removed', 'text-mute'] : ['⏳ Removing…', 'text-gold']) : s.status === 'published' ? ['✅ Published', 'text-pitch'] : s.status === 'error' ? ['⚠️ Not published', 'text-red'] : ['⏳ Waiting for website update', 'text-gold'];
        return <div key={u.id} className="flex items-start gap-2 py-2.5"><div className="min-w-0 flex-1"><div className={`text-[12px] font-semibold ${badge[1]}`}>{badge[0]}</div>
          <div className="truncate text-[13px]">{s.status === 'published' ? <b>{(s.teams || []).map(tc).join(' v ')}</b> : u.file_name}</div>
          <div className="text-[11px] text-mute">{s.status === 'published' ? `${s.text || ''}${s.potm ? ' · POTM ' + s.potm : ''} · ` : s.status === 'error' ? `${s.error || ''} · ` : ''}uploaded {new Date(u.created_at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</div></div>
          {!u.removed && <button className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-mute hover:text-red" aria-label="Remove" onClick={async () => { if (!confirm(`Remove ${u.file_name}? The match comes off the website.`)) return; try { await admin.scRemove(u.id); setN(x => x + 1); } catch (e: any) { setMsg({ t: e.message, bad: true }); } }}><Trash2 size={16} /></button>}</div>; })}
        {q && !q.length && <p className="py-2 text-[13px] text-mute">No uploads yet.</p>}</div>
    </div></Section>;
}

function GiftCoins() {
  const [q, setQ] = useState(''), [hits, setHits] = useState<any[]>([]), [who, setWho] = useState<any>(null), [kind, setKind] = useState('birthday'), [n, setN] = useState(5), [m, setM] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (q.trim().length < 2) { setHits([]); return; } const t = setTimeout(() => api.adminTeamSearch(q.trim()).then(setHits).catch(() => setHits([])), 250); return () => clearTimeout(t); }, [q]);
  const first = (s: string) => (s || '').split(' ')[0];
  const wish = (k: string, nm: string) => k === 'birthday' ? `Happy Birthday, ${nm}! 🎂 Wishing you a fantastic year ahead — a small gift from the LCL family!` : k === 'anniversary' ? `Happy Wedding Anniversary, ${nm}! 💍 Wishing you both many more happy years together — a small gift from the LCL family!` : `A special gift for you, ${nm}, from the Legendary Cricket League! 🏏`;
  const pick = (u: any) => { setWho(u); setQ(''); setHits([]); setM(wish(kind, first(u.name))); };
  const send = async () => { setBusy(true); setMsg(''); try { await admin.gift(who.id, n, kind, m.trim()); setMsg(`🎁 ${n} gold coin${n === 1 ? '' : 's'} sent to ${first(who.name)} ✓`); setWho(null); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  return <Section title={<span className="flex items-center gap-2"><Gift size={18} className="text-gold" /> Gift gold coins</span>}><div className="card card-pad space-y-2.5">
    {!who ? <><input className="input h-11" placeholder="Search a member by name or mobile" value={q} onChange={e => setQ(e.target.value)} />
      {hits.length > 0 && <div className="divide-y divide-line/60 rounded-xl border border-line">{hits.slice(0, 6).map(u => <button key={u.id} onClick={() => pick(u)} className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] hover:bg-card2"><b>{u.name}</b><span className="text-mute">{u.mobile}</span></button>)}</div>}</>
      : <><div className="flex items-center justify-between rounded-xl bg-card2 px-3 py-2 text-[13.5px]"><b>🎁 To {who.name}</b><button className="text-[12px] text-sub" onClick={() => setWho(null)}>Change</button></div>
        <select className="select h-10 w-full" value={kind} onChange={e => { setKind(e.target.value); setM(wish(e.target.value, first(who.name))); }}><option value="birthday">🎂 Birthday</option><option value="anniversary">💍 Wedding anniversary</option><option value="gift">🎁 Other gift</option></select>
        <div className="flex gap-1.5">{[1, 2, 3, 4, 5, 6, 7].map(x => <button key={x} onClick={() => setN(x)} className={`h-9 flex-1 rounded-lg border text-[13px] font-bold ${n === x ? 'border-gold bg-gold text-[#14100a]' : 'border-line bg-card2'}`}>{x}</button>)}</div>
        <textarea className="input h-24 py-3" maxLength={500} value={m} onChange={e => setM(e.target.value)} />
        <button className="btn-gold w-full" disabled={busy} onClick={send}>{busy ? 'Sending…' : `Send ${n} gold coin${n === 1 ? '' : 's'}`}</button></>}
    {msg && <p className="text-center text-[13px] text-gold">{msg}</p>}
  </div></Section>;
}

function Notice() {
  const [t, setT] = useState(''), [b, setB] = useState(''), [e, setE] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { if (!confirm(`Publish “${t}” as a pop-up notice for every member?`)) return; setBusy(true); setMsg(''); try { await admin.noticeAdd(t.trim(), b.trim(), e ? new Date(e).toISOString() : null); setMsg('Notice published ✓'); setT(''); setB(''); setE(''); } catch (x: any) { setMsg(x.message); } setBusy(false); };
  return <Section title={<span className="flex items-center gap-2"><Megaphone size={18} className="text-gold" /> Pop-up notice</span>}><div className="card card-pad space-y-2.5">
    <p className="text-[12px] text-mute">Shown once to every member when they next open the site — for news or changes. For an instant alert on phones, use “Send a notification” below.</p>
    <input className="input h-11" placeholder="Title" maxLength={120} value={t} onChange={x => setT(x.target.value)} />
    <textarea className="input h-24 py-3" placeholder="Message" maxLength={2000} value={b} onChange={x => setB(x.target.value)} />
    <label className="block"><span className="label">Show until (optional)</span><input type="datetime-local" className="input h-11" value={e} onChange={x => setE(x.target.value)} /></label>
    <button className="btn-gold w-full" disabled={busy || t.trim().length < 2 || b.trim().length < 2} onClick={go}>{busy ? 'Publishing…' : 'Publish notice'}</button>
    {msg && <p className="text-center text-[13px] text-gold">{msg}</p>}
  </div></Section>;
}

const day = (d?: string) => d ? new Date(d + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' }) : '';
function Pools() {
  const { s09 } = useData();
  const [pools, setPools] = useState<Pool[] | null>(null), [n, setN] = useState(0), [msg, setMsg] = useState(''), [edit, setEdit] = useState<Record<string, string>>({}), [add, setAdd] = useState(false), [board, setBoard] = useState<any[] | null>(null);
  const [f, setF] = useState({ title: '', amount: '50', start: '', end: '', pay: '', weighted: false, note: '' });
  useEffect(() => { rewards.pools().then(setPools).catch(() => setPools(null)); }, [n]);
  useEffect(() => { if (s09) loadGames(s09).then(g => setBoard(seasonTotals(g.ix, g.gp, g.gf).pred)).catch(() => { }); }, [s09]);
  const lb = useMemo(() => (pools || []).find(p => p.kind === 'leaderboard'), [pools]);
  if (pools === null) return null;
  const run = async (f: () => Promise<any>, ok: string) => { setMsg(''); try { await f(); setMsg(ok); setN(x => x + 1); } catch (e: any) { setMsg(e.message); } };
  return <Section title="🎁 Reward pools"><div className="card card-pad space-y-3">
    <div className="divide-y divide-line/60">{pools.map(p => <div key={p.id} className={`flex flex-wrap items-center gap-2 py-2 ${p.enabled ? '' : 'opacity-60'}`}>
      <div className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{p.title}</b><span className="text-[11.5px] text-mute">{p.status}{p.start_day ? ` · ${day(p.start_day)}${p.end_day !== p.start_day ? '–' + day(p.end_day) : ''}` : ''}{p.pay_day ? ` → paid ${day(p.pay_day)}` : ''}{p.kind !== 'template' ? ` · ${p.fans} fans` : ''}{+(p.paid_fans || 0) ? ` · paid 🪙${c4(p.paid_total || 0)}` : ''}</span></div>
      <input className="input h-9 w-28 px-2 text-[13px]" type="number" min={0} step="0.0001" value={edit[p.id] ?? String(p.amount)} onChange={e => setEdit({ ...edit, [p.id]: e.target.value })} />
      {edit[p.id] != null && +edit[p.id] !== +p.amount && <button className="btn-gold btn-sm" onClick={() => run(() => admin.poolSet(p.id, +edit[p.id], p.enabled), `${p.title}: amount saved ✓`)}>Save</button>}
      <button className={`btn-sm rounded-lg border px-2 ${p.enabled ? 'border-pitch/50 text-pitch' : 'border-line text-mute'}`} onClick={() => run(() => admin.poolSet(p.id, +p.amount, !p.enabled), `${p.title} ${p.enabled ? 'switched off' : 'switched on'} ✓`)}>{p.enabled ? 'On' : 'Off'}</button>
    </div>)}</div>
    {!add ? <button className="btn-ghost btn-sm" onClick={() => setAdd(true)}>+ New reward pool</button> : <div className="space-y-2 rounded-xl border border-line p-3">
      <input className="input h-10" placeholder="Title, e.g. 🎉 Final day reward" maxLength={80} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
      <div className="grid grid-cols-2 gap-2"><label><span className="label">Amount (gold)</span><input className="input h-10" type="number" min={0} value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label><label><span className="label">Pay from</span><input className="input h-10" type="date" value={f.pay} onChange={e => setF({ ...f, pay: e.target.value })} /></label>
        <label><span className="label">Log in from</span><input className="input h-10" type="date" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} /></label><label><span className="label">until (incl.)</span><input className="input h-10" type="date" value={f.end} onChange={e => setF({ ...f, end: e.target.value })} /></label></div>
      <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={f.weighted} onChange={e => setF({ ...f, weighted: e.target.checked })} /> Every login day is one entry</label>
      <input className="input h-10" placeholder="Note (optional)" maxLength={300} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} />
      <div className="flex gap-2"><button className="btn-ghost btn-sm" onClick={() => setAdd(false)}>Cancel</button><button className="btn-gold btn-sm" disabled={f.title.trim().length < 2 || !f.start || !f.end || !f.pay} onClick={() => run(async () => { await admin.poolAdd({ ...f, amount: +f.amount }); setAdd(false); }, 'Pool created ✓')}>Create pool</button></div>
    </div>}
    {lb && board && board.length > 0 && !+(lb.paid_fans || 0) && <div className="rounded-xl border border-red/30 p-3 text-[12.5px]"><b>🏆 Season prize pool · 🪙{c4(lb.amount)}</b><p className="mt-1 text-mute">Pays every member by the current predictions table ({board.length} members; 1st gets {(seasonShares(board.length)[0] * 100).toFixed(1)}%). Do this only after the final — it can be done once.</p>
      <button className="btn-sm mt-2 rounded-lg border border-red/50 px-3 font-semibold text-red" onClick={() => confirm(`Pay the 🪙${c4(lb.amount)} season pool to ${board.length} members now? This can only be done once.`) && run(async () => { const k = await admin.paySeason(lb.id, board.map(r => r.who)); return k; }, 'Season prizes paid ✓')}>Pay season prizes now</button></div>}
    {msg && <p className="text-center text-[13px] text-gold">{msg}</p>}
  </div></Section>;
}

function Inbox() {
  const [list, setList] = useState<FB[] | null | undefined>(undefined), [sv, setSv] = useState<any[] | null>(null), [tab, setTab] = useState<'fb' | 'sv'>('fb'), [reply, setReply] = useState<Record<number, string>>({}), [n, setN] = useState(0);
  useEffect(() => { feedback.all().then(setList).catch(() => setList([])); }, [n]);
  useEffect(() => { if (tab === 'sv' && !sv) feedback.surveyAll().then(setSv).catch(() => setSv([])); }, [tab]);
  const avg = (k: string) => { const v = (sv || []).map(r => +r.answers?.[k]).filter(x => x > 0); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '—'; };
  const fresh = (list || []).filter(f => f.status === 'new').length;
  return <Section title={<span className="flex items-center gap-2"><MessageSquare size={18} className="text-gold" /> Feedback inbox {fresh > 0 && <span className="rounded-full bg-red px-2 text-[11px] text-white">{fresh} new</span>}</span>}>
    <div className="seg mb-3 !flex max-w-sm">{([['fb', 'Feedback'], ['sv', 'Survey results']] as const).map(([k, l]) => <button key={k} aria-pressed={tab === k} className="!flex-1" onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'fb' ? (list === null ? <div className="card card-pad text-[13px] text-mute">Run <b>feedback.sql</b> in Supabase to switch on the feedback box.</div>
      : <div className="space-y-2">{(list || []).map(f => <div key={f.id} className={`card p-3 ${f.status === 'new' ? 'border-gold/50' : ''}`}>
        <div className="flex items-center justify-between gap-2 text-[12px]"><b className="text-[13.5px]">{f.name}</b><span className="text-mute">{f.kind}{f.rating ? ` · ${'⭐'.repeat(f.rating)}` : ''} · {new Date(f.created_at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></div>
        <p className="mt-1 whitespace-pre-wrap text-[13.5px]">{f.message}</p>
        {f.reply && <p className="mt-1.5 rounded-lg bg-gold/10 p-2 text-[12.5px]"><b className="text-gold">Your reply:</b> {f.reply}</p>}
        <div className="mt-2 flex gap-2"><input className="input h-9 min-w-0 flex-1 px-3 text-[13px]" placeholder="Reply (the member gets a notification)" value={reply[f.id] || ''} onChange={e => setReply({ ...reply, [f.id]: e.target.value })} />
          <button className="btn-gold btn-sm" disabled={!(reply[f.id] || '').trim()} onClick={async () => { await feedback.set(f.id, 'done', reply[f.id]); setReply({ ...reply, [f.id]: '' }); setN(x => x + 1); }}>Reply</button>
          {f.status !== 'done' && <button className="btn-ghost btn-sm" onClick={async () => { await feedback.set(f.id, 'done'); setN(x => x + 1); }}>Done</button>}</div>
      </div>)}{list && !list.length && <div className="card card-pad text-[13px] text-mute">No feedback yet.</div>}</div>)
      : <div className="card card-pad">{!sv ? <p className="text-[13px] text-mute">Loading…</p> : <>
        <p className="mb-2 text-[13px]"><b>{sv.length}</b> response{sv.length === 1 ? '' : 's'}</p>
        <div className="divide-y divide-line/60">{SURVEY_Q.map(([k, l]) => <div key={k} className="flex justify-between py-1.5 text-[13px]"><span>{l}</span><b className="text-gold">{avg(k)}</b></div>)}</div>
        <div className="mt-3 max-h-80 space-y-2 overflow-auto">{sv.filter(r => r.answers?.fav || r.answers?.req || r.answers?.comments).map((r, i) => <div key={i} className="rounded-lg bg-card2 p-2 text-[12.5px]"><b>{r.name}</b>{r.answers.fav && <div>❤️ {r.answers.fav}</div>}{r.answers.req && <div>💡 {r.answers.req}</div>}{r.answers.comments && <div>💬 {r.answers.comments}</div>}</div>)}</div></>}</div>}
  </Section>;
}
