import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { Pause, Play, Send } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { push } from '../lib/manage';
import { useData } from '../lib/data';
import { Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';
import { mp, overs, type MPBall, type MPState } from '../lib/portal';

// LCL Match Portal — admins only while testing (the database refuses everyone else too).
const resultText = (t: string | null | undefined) => String(t || '').replace(/[A-Z][A-Z ]*[A-Z]/g, w => nice(w));
const nice = (s: string | null | undefined) => String(s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/ Lcl\b/g, '').replace(/Gaints/g, 'Giants');
const STATUS: Record<string, string> = { scheduled: 'Scheduled', toss: 'Toss', xi: 'Playing VI', live: 'Live', hold: 'On hold', break: 'Innings break', done: 'Finished', abandoned: 'Abandoned' };

export default function MatchRoom() {
  const { isAdmin, ready } = useAuth(); const { id } = useParams();
  if (!ready) return <Loading />;
  if (!isAdmin) return <Empty title="Page not found" icon="🧭">Use the menu to find your way.</Empty>;
  return id ? <Room id={+id} /> : <RoomList />;
}

// ───────── list + create (admins) ─────────
const MODES = [
  { id: 'solo', icon: '🧍', title: 'Me + computer', sub: 'You are one player in your team. The computer plays everyone else, captains both teams and gives you overs to bowl and an innings to bat.' },
  { id: 'team', icon: '🧢', title: 'My team v computer', sub: 'You are the captain and play every player in your team. The computer plays the other team.' },
  { id: 'split', icon: '🤝', title: 'Admin v admin', sub: 'You play your team. Another admin taps "Play as …" to take the other team (all admins get an alert).' },
  { id: 'squad', icon: '👥', title: 'Admin teams (2 v 2, 3 v 3…)', sub: 'Admins join a side like a real match. The first admin of each side is captain; the Playing VI is shared out so each admin plays his own players.' },
] as const;
function RoomList() {
  const { s09 } = useData(); const nav = useNavigate(); const [L, setL] = useState<any[] | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const teams = (s09?.teams || []) as any[];
  const [size, setSize] = useState(2); const [mode, setMode] = useState<'solo' | 'team' | 'split' | 'squad'>('solo'), [a, setA] = useState(''), [b, setB] = useState(''), [me, setMe] = useState(''), [when, setWhen] = useState('now'), [at, setAt] = useState(() => new Date(Date.now() + 36e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16));
  useEffect(() => { mp.list().then(x => setL(x || [])).catch(e => { setErr(/function|schema/i.test(e.message) ? 'Run 27 match portal.sql in Supabase first.' : e.message); setL([]); }); }, []);
  const squad = (t: string) => (teams.find(x => x.name === t)?.players || []).map((p: any) => ({ key: String(p.id), name: p.name }));
  const create = async () => { setErr(''); setBusy(true); try {
    const v = await mp.create({ title: 'Test match', team_a: a, team_b: b, start_at: (when === 'now' ? new Date(Date.now() + 6e4) : new Date(at)).toISOString(), test: true, format: 'lcl8', mode, size: mode === 'squad' ? size : undefined, me: mode === 'solo' ? me : undefined, squads: { [a.toUpperCase()]: squad(a), [b.toUpperCase()]: squad(b) } });
    nav('/match-room/' + v); } catch (e: any) { setErr(e.message); } setBusy(false); };
  return <div className="space-y-4">
    <PageHead eyebrow="Admins only · testing" title="🏏 Match Room" sub="Test LCL 8-over matches on the website. The umpire is automatic: toss, time calls, penalties, Free Hits and holds are all handled by the website. Only admins can see this page." />
    <Section title="Start a test match"><div className="card card-pad space-y-3">
      <div className="grid gap-2">{MODES.map((o, n) => <button key={o.id} onClick={() => setMode(o.id)} className={`flex items-start gap-3 rounded-xl border p-3 text-left ${mode === o.id ? 'border-gold bg-gold/10' : 'border-line'}`}>
        <span className="text-[22px]">{o.icon}</span><span><b className="block text-[14px]">{n + 1}. {o.title}</b><span className="text-[12px] text-mute">{o.sub}</span></span></button>)}</div>
      <div className="grid grid-cols-2 gap-2">
        <label className="min-w-0 text-[12px] text-sub">Your team<select className="select mt-1 w-full" value={a} onChange={e => { setA(e.target.value); setMe(''); }}><option value="">Pick…</option>{teams.map(t => <option key={t.name} value={t.name} disabled={t.name === b}>{nice(t.name)}</option>)}</select></label>
        <label className="min-w-0 text-[12px] text-sub">{mode === 'split' || mode === 'squad' ? 'Other side' : 'Computer plays'}<select className="select mt-1 w-full" value={b} onChange={e => setB(e.target.value)}><option value="">Pick…</option>{teams.map(t => <option key={t.name} value={t.name} disabled={t.name === a}>{nice(t.name)}</option>)}</select></label>
      </div>
      {mode === 'squad' && <label className="block text-[12px] text-sub">Admins on each side<select className="select mt-1 block w-full" value={size} onChange={e => setSize(+e.target.value)}>{[2, 3, 4, 6].map(n => <option key={n} value={n}>{n} v {n}</option>)}</select></label>}
      {mode === 'solo' && a && <label className="block text-[12px] text-sub">You play as<select className="select mt-1 block w-full" value={me} onChange={e => setMe(e.target.value)}><option value="">Pick a player…</option>{squad(a).map((p: any) => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label>}
      <div className="space-y-2"><b className="block text-[12.5px] text-sub">When</b>
        <div className="grid grid-cols-2 gap-2"><button className={when === 'now' ? 'btn-gold btn-sm' : 'btn-ghost btn-sm'} onClick={() => setWhen('now')}>⚡ Now (toss in 1 min)</button><button className={when === 'later' ? 'btn-gold btn-sm' : 'btn-ghost btn-sm'} onClick={() => setWhen('later')}>🗓️ Schedule</button></div>
        {when === 'later' && <label className="block text-[12px] text-sub">Toss date and time (your time)<input type="datetime-local" className="input mt-1" value={at} onChange={e => setAt(e.target.value)} /></label>}
        {when === 'later' && <p className="text-[11.5px] text-mute">Any date and teams you like — it isn't linked to the S09 fixtures.</p>}</div>
      <button className="btn-gold w-full" disabled={busy || !a || !b || (mode === 'solo' && !me) || (when === 'later' && !(Date.parse(at) > Date.now()))} onClick={create}>Start test match</button>
      <p className="text-[11.5px] text-mute">Test matches never change official LCL records or stats, and real players get no alerts — only the admins playing.</p>
      {err && <p className="text-[12.5px] text-red">{err}</p>}
    </div></Section>
    <Section title="Test matches (scheduled, live and finished)">{L === null ? <Loading /> : !L.length ? <p className="text-[13px] text-mute">No test matches yet.</p> :
      <div className="card divide-y divide-line">{L.map(x => <Link key={x.id} to={`/match-room/${x.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-card2">
        <span className="min-w-0 flex-1"><b className="block truncate">{nice(x.team_a)} v {nice(x.team_b)}</b><span className="text-[12px] text-mute">{MODES.find(o => o.id === x.mode)?.title || x.title} · {new Date(x.start_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></span>
        <span className="text-[12px] font-semibold text-gold">{x.result?.text ? resultText(x.result.text) : STATUS[x.status]}</span></Link>)}</div>}</Section>
  </div>;
}

// ───────── one match ─────────
function Room({ id }: { id: number }) {
  const [s, setS] = useState<MPState | null | undefined>(undefined), [err, setErr] = useState(''), [busy, setBusy] = useState(false); const off = useRef(0), auto = useRef(false); const [net, setNet] = useState(false);
  if (s?.match?.test && s.role.admin) auto.current = true;
  const load = () => (auto.current ? mp.auto(id).catch(() => null) : Promise.resolve(null)).then(() => mp.get(id)).then(x => { if (x) off.current = Date.parse(x.server_time) - Date.now(); setS(x); }).then(() => setNet(false)).catch(e => { if (/fetch|network|load failed/i.test(e.message)) setNet(true); else { setErr(e.message); setS(x => x === undefined ? null : x); } });
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [id]);
  useEffect(() => { if (import.meta.env.VITE_TEST_AUTH !== '1') return; const f = () => load(); window.addEventListener('mp-demo', f); return () => window.removeEventListener('mp-demo', f); }, [id]);
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(x => x + 1), 1000); return () => clearInterval(t); }, []);
  const [tab, setTab] = useState<RTab>('live');
  if (s === undefined) return <Loading />;
  if (!s) return <Empty title="Match not found" icon="🏏">{err || 'Run 27 match portal.sql in Supabase first.'}</Empty>;
  const act = async (f: () => Promise<any>) => { setBusy(true); setErr(''); try { await f(); await load(); } catch (e: any) { setErr(e.message); } setBusy(false); };
  const x = s.match, nm = (k: string | null) => s.xi.find(p => p.key === k)?.name || nice(k);
  const inn = s.innings.find(i => i.inns === x.inns), cap = s.role.captain_of, adm = s.role.admin && !x.test;
  const left = s.now ? Math.max(0, Math.round((Date.parse(s.now.deadline) - (Date.now() + off.current)) / 1000)) : 0;
  const lim = (s.format.call_mins || [1, 1, 1]).reduce((a: number, b: number) => a + b, 0) * 60, call = lim - left < 60 ? '1st call' : lim - left < 120 ? '2nd call' : 'Final call';
  const P = { s, id, act, busy, nm, inn, cap, adm };
  return <div className="space-y-4">
    <Link to="/match-room" className="text-[12.5px] text-gold">‹ All portal matches</Link>
    <div className="card overflow-hidden"><div className="hero-navy p-4">
      <div className="flex items-center justify-between text-[11.5px] text-white/70"><span>{x.test ? '🧪 Test · ' + (MODES.find(o => o.id === x.mode)?.title || '') : x.title} · LCL 8 overs</span><span className={`rounded-full px-2 py-0.5 font-bold ${x.status === 'live' ? 'bg-red text-white' : x.status === 'hold' ? 'bg-gold text-deep' : 'bg-white/15'}`}>{STATUS[x.status]}</span></div>
      <div className="mt-3 grid grid-cols-2 gap-3">{[x.team_a, x.team_b].map((t: string) => { const i = s.innings.find(z => z.bat_team === t);
        return <div key={t} className="text-center"><b className="block truncate text-[14px] text-white">{nice(t)}</b><div className="score text-[30px] text-gold">{i ? `${i.runs}/${i.wkts}` : '—'}</div><div className="text-[11px] text-white/60">{i ? `${overs(i.balls)} ov` : ''}{x.toss_winner === t ? ' · won toss' : ''}</div></div>; })}</div>
      {x.target && x.inns === 2 && x.status !== 'done' && inn && <p className="mt-2 text-center text-[13px] text-white">Target {x.target} · need <b>{Math.max(0, x.target - inn.runs)}</b> from {Math.max(0, s.format.overs * 6 - inn.balls)} balls</p>}
      {x.result && <p className="mt-2 text-center text-[14px] font-bold text-gold">🏆 {resultText(x.result.text)}</p>}
    </div></div>
    {x.test && ['scheduled', 'toss', 'xi'].includes(x.status) && (x.mode === 'squad' ? <Sides s={s} id={id} act={act} busy={busy} /> : <WhoPlays s={s} id={id} act={act} busy={busy} />)}
    {x.status === 'hold' && <div className="card border-gold/60 p-3 text-[13.5px]">⏸️ <b>Match on hold</b>{x.hold?.name ? ` by ${nice(x.hold.name)}` : ''}: {x.hold?.reason || 'no reason given'}. {x.test ? 'The automatic umpire checks it and resumes play in 30 seconds.' : 'An admin will sort it out and resume.'}</div>}
    {s.now && x.status === 'live' && <div className="card p-3 text-center"><div className="text-[12px] text-mute">Over {s.now.over}{s.now.powerplay ? ' · ⚡ Powerplay' : ''} · {s.now.fh_extra ? 'extra ball after a no-ball over' : 'ball ' + Math.min(6, s.now.ball_next)}{s.now.free_hit ? ' · 🟢 FREE HIT' : ''}</div>
      <div className={`score text-[34px] ${left < 60 ? 'text-red' : 'text-gold'}`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div><div className="text-[11.5px] text-mute">{call} · {({ name_bowler: 'bowling captain names the bowler', bowl: `${nm(s.now.bowler)} to bowl`, name_batter: 'batting captain names the batter', bat: `${nm(s.now.batter)} to bat` } as any)[s.now.status]}</div>
      <OverBalls fh={s.now.fh_extra} balls={s.balls.filter(b => b.i === x.inns && b.o === s.now!.over && b.b > 0)} /></div>}
    {s.role.can_take && <TakeCap s={s} id={id} act={act} busy={busy} />}
    <div id="mr-act" className="scroll-mt-28"><Actions {...P} /></div>
    {net && <p className="text-center text-[12px] text-mute">📶 Reconnecting… (your phone lost the connection for a moment)</p>}
    {err && <p className="card p-3 text-[13px] text-red">{/fetch/i.test(err) ? 'No connection — please try again.' : err}</p>}
    <QuickBar s={s} id={id} act={act} busy={busy} cap={cap} setTab={setTab} />
    <RoomTabs tab={tab} setTab={setTab} s={s} cap={cap} adm={adm} />
    {tab === 'live' && <div className="card divide-y divide-line/60">{[...s.balls].reverse().slice(0, 80).map((b, n) => <div key={n} className={`px-3 py-2 text-[13px] ${b.w ? 'text-red' : b.k === 'note' || b.k === 'award' ? 'text-mute' : b.r >= 4 ? 'text-gold' : ''}`}>{b.c}</div>)}{!s.balls.length && <p className="px-3 py-3 text-[13px] text-mute">Ball-by-ball commentary appears here.</p>}</div>}
    {tab === 'card' && <Scorecards s={s} nm={nm} />}
    {tab === 'chat' && <Chat id={id} s={s} />}
    {tab === 'cap' && (cap || adm) && <CaptainTools {...P} />}
    {tab === 'ump' && <Umpire s={s} id={id} act={act} busy={busy} />}
    {tab === 'ump' && adm && !x.test && <AdminTools {...P} />}
    {tab === 'teams' && x.test && <Sides s={s} id={id} act={act} busy={busy} />}
    <TurnBar s={s} cap={cap} nm={nm} left={left} />
  </div>;
}

function OverBalls({ balls, fh = false }: { balls: MPBall[]; fh?: boolean }) {
  const n = balls.some(z => z.b === 7) || fh ? 7 : 6;
  return <div className="mt-2 flex justify-center gap-1.5">{Array.from({ length: n }, (_, i) => { const b = balls.find(z => z.b === i + 1);
    return <span key={i} className={`grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold ${!b ? 'border border-dashed border-line text-mute' : b.w ? 'bg-red text-white' : b.k === 'penalty' ? 'bg-gold text-deep' : b.r >= 4 ? 'bg-gold/80 text-deep' : 'bg-card2'}`}>{!b ? (i === 6 ? 'FH' : '') : b.w ? 'W' : b.k === 'penalty' ? '+' + b.x : b.k === 'noball' ? b.r + 'nb' : b.r}</span>; })}</div>;
}

function Keypad({ n, label, tip, start = '', sendText = 'Send', keys = ['1', '2', '3', '4', '6'], onSend, onCancel, busy }: { n: number; keys?: string[]; label: string; tip?: string; start?: string; sendText?: string; onSend: (d: string) => void; onCancel?: () => void; busy: boolean }) {
  const [d, setD] = useState<string[]>(() => Array.from({ length: n }, (_, i) => start[i] || '')), [cur, setCur] = useState(() => Math.min(start.length, n - 1));
  useEffect(() => { setD(Array.from({ length: n }, (_, i) => start[i] || '')); setCur(Math.min(start.length, n - 1)); }, [n, start]);
  const put = (k: string) => { const x = [...d]; x[cur] = k; setD(x); const e = x.findIndex((v, i) => !v && i > cur); setCur(e >= 0 ? e : x.findIndex(v => !v) >= 0 ? x.findIndex(v => !v) : Math.min(cur + 1, n - 1)); };
  const del = () => { const x = [...d]; if (x[cur]) x[cur] = ''; else if (cur > 0) { x[cur - 1] = ''; setCur(cur - 1); } setD(x); };
  const full = d.every(Boolean);
  return <div className="space-y-2.5"><b className="block text-[14px]">{label}</b>
    <div className="flex justify-center gap-1.5">{d.map((v, i) => <button key={i} onClick={() => setCur(i)} aria-label={`Ball ${i + 1}`}
      className={`relative grid h-12 w-11 place-items-center rounded-xl text-[24px] font-black ${i === cur ? 'ring-2 ring-gold ring-offset-2 ring-offset-card' : ''} ${v ? 'bg-gold text-deep' : 'border border-dashed border-line text-mute'}`}>
      {v}<span className="absolute -bottom-4 text-[9.5px] font-semibold text-mute">{i + 1}</span></button>)}</div>
    <p className="pt-2 text-center text-[11.5px] text-mute">Tap a box to change that ball.</p>
    <div className="grid grid-cols-3 gap-2">{keys.map(k => <button key={k} className="btn-ghost h-12 text-[22px] font-bold" onClick={() => put(k)}>{k}</button>)}<button className={`btn-ghost h-12 ${keys.length % 3 === 2 ? '' : 'col-span-3'}`} onClick={del} aria-label="Delete">⌫ Delete</button></div>
    {tip && <p className="text-[11.5px] text-mute">💡 {tip}</p>}
    <div className="flex gap-2">{onCancel && <button className="btn-ghost" onClick={onCancel}>Cancel</button>}
      <button className="btn-gold flex-1" disabled={busy || !full} onClick={() => onSend(d.join(''))}>{full ? `${sendText} ${d.join(' ')}` : `Enter ${d.filter(v => !v).length} more`}</button></div>
    <p className="text-[11px] text-mute">🔒 Only you see these digits. Nobody else sees them until each ball is played.</p></div>;
}

function MyOver({ now, id, act, busy, nm }: any) {
  const [edit, setEdit] = useState(false); const done = now.fh_extra ? 0 : now.ball_next - 1, rest = now.my_over.slice(done);
  if (edit) return <Keypad n={rest.length} busy={busy} start={rest} label={done ? `✏️ Change the last ${rest.length} ball${rest.length > 1 ? 's' : ''}` : '✏️ Change your over'} sendText="Save" tip={now.fh_extra ? undefined : now.powerplay ? POWER_TIP : NORMAL_TIP} onCancel={() => setEdit(false)} onSend={d => act(async () => { await mp.bowl(id, d); setEdit(false); })} />;
  return <div className="space-y-2"><b className="block text-[14px]">🎯 Your digits are in{now.batter ? ` — waiting for ${nm(now.batter)} to bat` : ''}</b>
    <div className="flex justify-center gap-1.5">{[...now.my_over].map((v: string, i: number) => <span key={i} className={`grid h-11 w-10 place-items-center rounded-xl text-[22px] font-black ${i < done ? 'bg-card2 text-mute line-through' : 'bg-gold/80 text-deep'}`}>{v}</span>)}</div>
    <button className="btn-ghost w-full" onClick={() => setEdit(true)}>✏️ Change my digits (until the batter plays)</button></div>;
}
function Rebowl({ now, id, act, busy, nm }: any) {
  const done = now.ball_next - 1, rest = now.my_over.slice(done), n = rest.length;
  const head = now.rebowl_why === 'wicket' ? `🎯 Wicket! Bowl the last ${n} ball${n > 1 ? 's' : ''} to ${nm(now.batter)}` : `🔁 New batter: ${nm(now.batter)}. Keep your digits or change them?`;
  return <div className="space-y-3"><b className="block text-[14.5px]">{head}</b>
    <button className="btn-gold w-full" disabled={busy} onClick={() => act(() => mp.bowl(id, rest))}>✅ Keep the same: {rest.split('').join(' ')}</button>
    <div className="border-t border-line pt-3"><Keypad n={n} busy={busy} start={rest} label="…or type new digits" sendText="Bowl" tip={(now.powerplay && n >= 3 ? `Powerplay, ${n} balls: one digit twice and every other digit once (e.g. ${['', '', '', '626', '6621', '66213'][n]}).` : now.powerplay && n === 2 ? 'Powerplay, 2 balls: two different digits (e.g. 6 2).' : now.powerplay ? 'Powerplay, 1 ball: any digit.' : 'No digit more than twice.') + ' Only the balls you type now are checked. If they break the rule, the rest of the over is a no-ball (+1 run) and the batter gets a Free Hit ball.'} onSend={d => act(() => mp.bowl(id, d))} /></div>
    <p className="text-[11.5px] text-mute">If you don't answer in time, your earlier digits are used.</p></div>;
}
const POWER_TIP = 'Powerplay over: use one digit twice and every other digit once (e.g. 6 6 2 3 4 1). If you break this, it is a no-ball over (+1 run): the batter scores all his runs safely and gets a Free Hit ball.';
const NORMAL_TIP = 'Use no digit more than twice. If you break this, it is a no-ball over (+1 run): the batter scores all his runs safely and gets a Free Hit ball.';

function Actions({ s, id, act, busy, nm, inn, cap, adm }: any) {
  const x = s.match, mine = (k: string | null) => !!k && (s.role.controls || []).includes(k), now = s.now;
  const { s09 } = useData();
  if (x.status === 'scheduled') return <div className="card p-3 text-center text-[13.5px]">🪙 The website tosses the coin at {new Date(x.start_at).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })}.</div>;
  if (x.status === 'toss') return <TossBox s={s} id={id} act={act} busy={busy} cap={cap} adm={adm} />;
  if (x.status === 'xi') return <div className="space-y-3"><div className="card p-3 text-center text-[13.5px]">🪙 {nice(x.toss_winner)} won the toss and chose to {x.toss_choice}. Captains submit the <b>Playing VI</b>.</div>
    {[x.team_a, x.team_b].map((t: string) => (cap === t || adm) && <XiPicker key={t} team={t} s={s} s09={s09} busy={busy} onSave={(p: any) => act(() => mp.xi(id, t, p))} />)}</div>;
  if (x.status === 'break') return <div className="card p-3 text-center text-[13.5px]">☕ Innings break — target <b>{x.target}</b>. The second innings starts in about 5 minutes.</div>;
  if (x.status !== 'live' || !now || !inn) return null;
  const batCap = cap === inn.bat_team || adm, bowlCap = cap === inn.bowl_team || adm;
  const active = (team: string) => s.xi.filter((p: any) => p.team === team && p.active);
  const box = (c: any) => <div className="card card-pad space-y-2">{c}</div>;
  const out: any[] = [];
  if (now.status === 'name_bowler' && bowlCap) out.push(box(<><b className="text-[14px]">🎯 Name the bowler for over {now.over}</b><div className="grid grid-cols-2 gap-2">{active(inn.bowl_team).map((p: any) => { const used = s.bowler_overs[p.key] || 0;
    return <button key={p.key} className="btn-ghost justify-between" disabled={busy || used >= s.format.max_overs_bowler} onClick={() => act(() => mp.name(id, 'bowler', p.key))}><span className="truncate">{p.name}</span><span className="text-right text-[11px] leading-tight text-mute">{used}/{s.format.max_overs_bowler}{p.linked ? '' : ' · no account'}{p.key === now.last_bowler ? <><br />bowled last over → no-ball</> : null}</span></button>; })}</div>
    <p className="text-[11.5px] text-mute">A bowler can't bowl two overs in a row — if you pick the bowler of the last over, his over is a no-ball over and the batter gets a Free Hit ball.</p></>));
  if (!inn.batter && batCap && ['name_bowler', 'bowl', 'name_batter'].includes(now.status)) out.push(box(<><b className="text-[14px]">🏏 Name the batter</b><div className="grid grid-cols-2 gap-2">{active(inn.bat_team).filter((p: any) => !s.out.includes(p.key) && !(now.bat_blocked || []).includes(p.key)).map((p: any) =>
    <button key={p.key} className="btn-ghost" disabled={busy} onClick={() => act(() => mp.name(id, 'batter', p.key))}>{p.name}{p.linked ? '' : ' ·⚠'}</button>)}</div></>));
  if (now.status === 'bowl' && mine(now.bowler) && now.rebowl && now.my_over) out.push(box(<Rebowl now={{ ...now, batter: inn.batter }} id={id} act={act} busy={busy} nm={nm} />));
  else if (now.status === 'bowl' && mine(now.bowler)) out.push(box(<Keypad n={now.fh_extra ? 1 : 6} busy={busy} label={now.fh_extra ? `🟢 ${nm(now.bowler)} — bowl the FREE HIT ball (1 digit)` : `🎯 ${nm(now.bowler)} — bowl over ${now.over}${now.powerplay ? ' ⚡ Powerplay' : ''}`} tip={now.fh_extra ? 'Your last over was a no-ball over, so you bowl one extra ball. It is a Free Hit: the batter can\'t be out on it.' : now.powerplay ? POWER_TIP : NORMAL_TIP} sendText="Bowl" onSend={d => act(() => mp.bowl(id, d))} />));
  if (['name_batter', 'bat'].includes(now.status) && mine(now.bowler) && now.my_over) out.push(box(<MyOver now={{ ...now, batter: inn.batter }} id={id} act={act} busy={busy} nm={nm} />));
  if (now.status === 'bat' && mine(inn.batter)) out.push(box(<Keypad n={now.fh_extra ? 1 : 7 - now.ball_next} busy={busy} label={now.fh_extra ? `🟢 ${nm(inn.batter)} — bat the FREE HIT ball (1 digit, you can't be out)` : `🏏 ${nm(inn.batter)} — bat ${7 - now.ball_next} ball${now.ball_next === 6 ? '' : 's'}${now.free_hit ? ' · first ball is a FREE HIT 🟢' : ''}`} keys={['0', '1', '2', '3', '4', '6']} tip="Same digit as the bowler on a ball = out. Any other digit = that many runs. 0 = a safe dot ball (no run)." sendText="Bat" onSend={d => act(() => mp.bat(id, d))} />));
  if (now.status === 'bowl' && bowlCap && now.changes < s.format.mention_changes) out.push(box(<ChangeName label={`🔁 Bowler not online? Change the bowler (${s.format.mention_changes - now.changes} left this over)`} options={active(inn.bowl_team).filter((p: any) => p.key !== now.bowler && (s.bowler_overs[p.key] || 0) < s.format.max_overs_bowler).map((p: any) => p.key === now.last_bowler ? { ...p, name: p.name + ' (bowled last over → no-ball)' } : p)} onPick={(k: string) => act(() => mp.rename(id, 'bowler', k))} busy={busy} />));
  if (now.status === 'bat' && batCap && now.bat_changes < s.format.mention_changes) out.push(box(<ChangeName label={`🔁 Batter not online? Change the batter (${s.format.mention_changes - now.bat_changes} left before the next wicket)`} options={active(inn.bat_team).filter((p: any) => p.key !== inn.batter && !s.out.includes(p.key) && !(now.bat_blocked || []).includes(p.key))} onPick={(k: string) => act(() => mp.rename(id, 'batter', k))} busy={busy} />));
  if (!out.length) out.push(<div className="card p-3 text-center text-[13px] text-mute">{x.test ? '🤖 ' : ''}Waiting for {now.status === 'bowl' ? nm(now.bowler) + (now.rebowl ? (now.rebowl_why === 'wicket' ? ' to bowl the rest of the over' : ' to keep or change his digits for the new batter') : ' to bowl') : now.status === 'bat' ? nm(inn.batter) + ' to bat' : now.status === 'name_bowler' ? 'the bowling captain' : 'the batting captain'}…</div>);
  return <div className="space-y-3">{out.map((c, i) => <div key={i}>{c}</div>)}</div>;
}

function ChangeName({ label, options, onPick, busy }: any) {
  const [k, setK] = useState('');
  return <><b className="text-[13px]">{label}</b><div className="flex gap-2"><select className="select flex-1" value={k} onChange={e => setK(e.target.value)}><option value="">Pick a player…</option>{options.map((p: any) => <option key={p.key} value={p.key}>{p.name}</option>)}</select><button className="btn-gold btn-sm" disabled={busy || !k} onClick={() => onPick(k)}>Change</button></div></>;
}

function XiPicker({ team, s, s09, busy, onSave }: any) {
  const squad = ((s09?.teams || []).find((t: any) => t.name.toUpperCase() === team.toUpperCase())?.players || []).map((p: any) => ({ key: String(p.id), name: p.name }));
  const cur = s.xi.filter((p: any) => p.team === team).map((p: any) => ({ key: p.key, name: p.name }));
  const [pick, setPick] = useState<{ key: string; name: string }[]>(cur), n = s.format.players;
  return <div className="card card-pad space-y-2"><b className="text-[14px]">{nice(team)} — Playing VI in batting order ({pick.length}/{n})</b>
    {cur.length > 0 && <p className="text-[12px] text-pitch">✓ Submitted. You can change it until both teams have submitted.</p>}
    <div className="flex flex-wrap gap-1.5">{pick.map((p, i) => <button key={p.key} className="rounded-full bg-gold px-2.5 py-1 text-[12.5px] font-semibold text-deep" onClick={() => setPick(pick.filter(x => x.key !== p.key))}>{i + 1}. {p.name} ✕</button>)}</div>
    <div className="grid grid-cols-2 gap-1.5">{squad.filter((p: any) => !pick.some(x => x.key === p.key)).map((p: any) => <button key={p.key} className="btn-ghost btn-sm justify-start" disabled={pick.length >= n} onClick={() => setPick([...pick, p])}>+ {p.name}</button>)}</div>
    <button className="btn-gold w-full" disabled={busy || pick.length !== n} onClick={() => onSave(pick)}>Submit Playing VI</button></div>;
}

function Scorecards({ s, nm }: { s: MPState; nm: (k: string | null) => string }) {
  if (!s.innings.length) return null;
  return <div><div className="grid gap-3 md:grid-cols-2">{s.innings.map(i => {
    const B = s.balls.filter(b => b.i === i.inns && b.b > 0);
    const bat = new Map<string, { r: number; b: number; f: number; s: number; out: boolean }>(), bowl = new Map<string, { b: number; r: number; w: number }>();
    B.forEach(b => { if (b.bat && b.k !== 'penalty') { const z = bat.get(b.bat) || { r: 0, b: 0, f: 0, s: 0, out: false }; z.r += b.r; z.b++; if (b.r === 4) z.f++; if (b.r === 6) z.s++; if (b.w) z.out = true; bat.set(b.bat, z); }
      if (b.bowl) { const z = bowl.get(b.bowl) || { b: 0, r: 0, w: 0 }; z.b += b.b > 6 ? 0 : b.k === 'penalty' ? 6 : 1; z.r += b.r + b.x; if (b.w && b.k !== 'hitwicket') z.w++; bowl.set(b.bowl, z); } });
    return <div key={i.inns} className="card p-3 text-[12.5px]"><b className="block text-[14px]">{nice(i.bat_team)} {i.runs}/{i.wkts} ({overs(i.balls)})</b>
      <table className="mt-2 w-full"><thead className="text-mute"><tr><th className="text-left font-normal">Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th></tr></thead><tbody>{[...bat].map(([k, z]) => <tr key={k}><td>{nm(k)}{z.out ? '' : '*'}</td><td className="text-center font-bold">{z.r}</td><td className="text-center">{z.b}</td><td className="text-center">{z.f}</td><td className="text-center">{z.s}</td></tr>)}</tbody></table>
      <table className="mt-2 w-full"><thead className="text-mute"><tr><th className="text-left font-normal">Bowler</th><th>O</th><th>R</th><th>W</th></tr></thead><tbody>{[...bowl].map(([k, z]) => <tr key={k}><td>{nm(k)}</td><td className="text-center">{overs(z.b)}</td><td className="text-center">{z.r}</td><td className="text-center font-bold">{z.w}</td></tr>)}</tbody></table>
      {i.extras > 0 && <p className="mt-1 text-mute">Extras / awarded: {i.extras}</p>}</div>; })}</div></div>;
}

function Chat({ id, s }: { id: number; s: MPState }) {
  const x = s.match, mine = s.role.team, adm = s.role.admin;
  const rooms = ['public', ...(s.role.chat_team ? [s.role.chat_team] : [])];      // a team room is only for that team's own players
  const [room, setRoom] = useState('public'), [L, setL] = useState<any[]>([]), [txt, setTxt] = useState(''), [st, setSt] = useState<any>(null), [err, setErr] = useState('');
  const load = () => { mp.chat(id, room).then(r => setL(r || [])).catch(() => { }); mp.chatState(id).then(setSt).catch(() => { }); };
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [room, id]);
  const closed = room === 'public' && st && !st.public;
  const send = async () => { setErr(''); try { await mp.say(id, room, txt); setTxt(''); load(); } catch (e: any) { setErr(e.message); } };
  return <div><div className="card p-3 space-y-2">
    <div className="flex gap-1.5">{rooms.map(r => <button key={r} onClick={() => setRoom(r)} className={`rounded-full px-3 py-1 text-[12.5px] ${room === r ? 'bg-gold text-deep' : 'bg-card2 text-sub'}`}>{r === 'public' ? '🌍 Match room' : '🔒 ' + nice(r)}</button>)}</div>
    <div className="max-h-[260px] space-y-1 overflow-y-auto">{L.map(m => <div key={m.id} className={`text-[13px] ${m.mine ? 'text-gold' : ''}`}><b>{nice(m.name)}:</b> {m.body}</div>)}{!L.length && <p className="text-[12.5px] text-mute">No messages yet.</p>}</div>
    {closed ? <p className="text-[12.5px] text-mute">🔒 {st.why}</p> : <div className="flex gap-2"><input className="input flex-1" maxLength={300} value={txt} onChange={e => setTxt(e.target.value)} placeholder={room === 'public' ? 'Message everyone…' : 'Only your team sees this…'} /><button className="btn-gold btn-sm" disabled={!txt.trim()} onClick={send}><Send size={14} /></button></div>}
    {err && <p className="text-[12px] text-red">{err}</p>}</div></div>;
}

function CaptainTools({ s, id, act, busy, cap, adm }: any) {
  const x = s.match, { s09 } = useData(); const [team, setTeam] = useState(cap || x.team_a), [kind, setKind] = useState<'sub' | 'impact'>('sub'), [o, setO] = useState(''), [inK, setIn] = useState(''), [why, setWhy] = useState('');
  const squad = ((s09?.teams || []).find((t: any) => t.name.toUpperCase() === team.toUpperCase())?.players || []);
  const bench = squad.filter((p: any) => !s.xi.some((q: any) => q.team === team && q.key === String(p.id)));
  const lf = s.left?.[team] || { sub: 0, impact: 0 };
  return <div><div className="card card-pad space-y-3">
    {['xi', 'live', 'break', 'hold'].includes(x.status) && s.xi.length > 0 && <div className="space-y-2"><b className="text-[13.5px]">🔄 Substitute ({lf.sub} left) · ⚡ Impact Player ({lf.impact} left)</b>
      {adm && <select className="select" value={team} onChange={e => setTeam(e.target.value)}>{[x.team_a, x.team_b].map((t: string) => <option key={t} value={t}>{nice(t)}</option>)}</select>}
      <div className="grid grid-cols-2 gap-1"><button className={kind === 'sub' ? 'btn-gold btn-sm' : 'btn-ghost btn-sm'} onClick={() => setKind('sub')}>Substitute</button><button className={kind === 'impact' ? 'btn-gold btn-sm' : 'btn-ghost btn-sm'} onClick={() => setKind('impact')}>Impact Player</button></div>
      <p className="text-[11.5px] text-mute">{kind === 'sub' ? 'Replaces a Playing VI player who has not batted or bowled.' : 'Replaces any Playing VI player, even one who has played.'} Counts once the first ball is bowled. The player who goes out can't come back.</p>
      <div className="grid grid-cols-2 gap-2"><select className="select" value={o} onChange={e => setO(e.target.value)}><option value="">Out…</option>{s.xi.filter((p: any) => p.team === team && p.active).map((p: any) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
        <select className="select" value={inK} onChange={e => setIn(e.target.value)}><option value="">In…</option>{bench.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      <button className="btn-gold w-full" disabled={busy || !o || !inK} onClick={() => act(() => mp.change(id, team, kind, o, inK, bench.find((p: any) => String(p.id) === inK)?.name || inK))}>Make the change</button></div>}
    {!x.test && cap && !['done', 'abandoned'].includes(x.status) && <HandOver s={s} id={id} act={act} busy={busy} team={cap} />}
    {['toss', 'xi', 'live', 'break'].includes(x.status) && <div className="space-y-2 border-t border-line pt-3"><b className="text-[13.5px]">⏸️ Hold the match</b><p className="text-[11.5px] text-mute">Stops the clock and alerts the admins. They sort out the problem and resume.</p>
      <div className="flex gap-2"><input className="input flex-1" maxLength={300} value={why} onChange={e => setWhy(e.target.value)} placeholder="What's the problem?" /><button className="btn-ghost btn-sm" disabled={busy || why.trim().length < 3} onClick={() => act(() => mp.hold(id, why))}><Pause size={14} /> Hold</button></div></div>}
  </div></div>;
}

function AdminTools({ s, id, act, busy }: any) {
  const x = s.match; const [runs, setRuns] = useState(''), [note, setNote] = useState(''), [bk, setBk] = useState('');
  const inn = s.innings.find((i: any) => i.inns === x.inns);
  const A = (a: string, p: any = {}) => act(() => mp.admin(id, a, { ...p, note }));
  return <div><div className="card card-pad space-y-2 text-[13px]"><b className="block text-[13.5px]">🛠️ Umpire tools (admins)</b>
    <input className="input" value={note} onChange={e => setNote(e.target.value)} placeholder="Note for the commentary (why)" />
    <div className="grid grid-cols-2 gap-2">
      {x.status === 'hold' && <button className="btn-gold col-span-2" disabled={busy} onClick={() => A('resume')}><Play size={14} /> Resume the match</button>}
      <button className="btn-ghost" disabled={busy || x.status !== 'live' && x.status !== 'hold'} onClick={() => confirm('Clear this over and bowl it again?') && A('rebowl')}>↩️ Re-bowl this over</button>
      <button className="btn-ghost" disabled={busy || !inn} onClick={() => confirm('End this innings now?') && A('end_innings')}>⏹️ End innings</button>
    </div>
    <div className="flex gap-2"><input className="input w-24" inputMode="numeric" value={runs} onChange={e => setRuns(e.target.value.replace(/[^-0-9]/g, ''))} placeholder="± runs" /><button className="btn-ghost flex-1" disabled={busy || !runs || !inn} onClick={() => A('award', { runs: +runs })}>Award / correct runs</button></div>
    {inn && <div className="flex gap-2"><select className="select flex-1" value={bk} onChange={e => setBk(e.target.value)}><option value="">Set the batter…</option>{s.xi.filter((p: any) => p.team === inn.bat_team && p.active && !s.out.includes(p.key)).map((p: any) => <option key={p.key} value={p.key}>{p.name}</option>)}</select><button className="btn-ghost" disabled={busy || !bk} onClick={() => A('set_batter', { key: bk })}>Set</button></div>}
    <div className="grid grid-cols-2 gap-2"><button className="btn-ghost text-red" disabled={busy || ['done', 'abandoned'].includes(x.status)} onClick={() => confirm('Abandon the match (no result)?') && A('abandon')}>Abandon</button>
      <button className="btn-ghost" disabled={busy} onClick={() => { const w = prompt(`Winner? Type ${x.team_a} or ${x.team_b}`); if (w) A('result', { winner: w.toUpperCase(), text: prompt('Result text', `${w} won`) || `${w} won` }); }}>Set result</button></div>
  </div></div>;
}

function WhoPlays({ s, id, act, busy }: any) {
  const x = s.match, c = x.test_ctl || {}, myTeam = s.role.test_team;
  const label = (t: string) => { const v = c[t]; if (!v) return '🤖 Computer';
    if (v.who !== 'all') return (v.uid && t === myTeam ? 'You play ' : 'An admin plays ') + (s.xi.find((p: any) => p.key === v.who)?.name || nice(v.who)) + ' · 🤖 computer captains';
    if (!v.uid) return '⏳ Waiting for an admin'; return t === myTeam ? '🧢 You (captain + all players)' : '🧢 An admin'; };
  const canJoin = x.mode === 'split' && c[x.team_b] && !c[x.team_b].uid && !myTeam && !['done', 'abandoned'].includes(x.status);
  return <div className="card p-3 text-[12.5px] space-y-1">{[x.team_a, x.team_b].map((t: string) => <div key={t} className="flex justify-between gap-2"><b>{nice(t)}</b><span className="text-right text-sub">{label(t)}</span></div>)}
    {canJoin && <button className="btn-gold mt-2 w-full" disabled={busy} onClick={() => act(() => mp.join(id))}>🤝 Play as {nice(x.team_b)}</button>}
    {!myTeam && !canJoin && <p className="text-mute">You are watching this test match.</p>}</div>;
}

// ───────── the toss: the calling captain picks Heads or Tails, then the coin flips on screen ─────────
const COIN_CSS = `
.lcl-coin{position:relative;width:132px;height:132px;transform-style:preserve-3d;margin:0 auto}
.lcl-coin .f{position:absolute;inset:0;border-radius:50%;backface-visibility:hidden;display:grid;place-items:center;text-align:center;
  box-shadow:inset 0 0 0 6px rgba(255,255,255,.35),inset 0 0 0 10px rgba(0,0,0,.12),0 10px 24px rgba(0,0,0,.35)}
.lcl-coin .h{background:radial-gradient(circle at 35% 30%,#fff3b0,#f5c542 45%,#b8860b)}
.lcl-coin .t{background:radial-gradient(circle at 35% 30%,#fdf6d8,#e6b93a 45%,#8f6a0c);transform:rotateY(180deg)}
.lcl-coin .f b{display:block;font-size:40px;line-height:1;color:#5a3d00;font-weight:900}
.lcl-coin .f i{display:block;font-style:normal;font-size:11px;letter-spacing:.18em;color:#5a3d00;font-weight:800;margin-top:4px}
@keyframes lcl-flip-h{0%{transform:translateY(0) rotateY(0)}45%{transform:translateY(-120px) rotateY(1080deg)}100%{transform:translateY(0) rotateY(1800deg)}}
@keyframes lcl-flip-t{0%{transform:translateY(0) rotateY(0)}45%{transform:translateY(-120px) rotateY(1080deg)}100%{transform:translateY(0) rotateY(1980deg)}}
@keyframes lcl-wobble{0%,100%{transform:rotateY(-18deg)}50%{transform:rotateY(18deg)}}
.lcl-coin.wait{animation:lcl-wobble 2.4s ease-in-out infinite}
.lcl-coin.fh{animation:lcl-flip-h 2.6s cubic-bezier(.2,.7,.3,1) forwards}
.lcl-coin.ft{animation:lcl-flip-t 2.6s cubic-bezier(.2,.7,.3,1) forwards}
.lcl-coin.sh{transform:rotateY(0)} .lcl-coin.st{transform:rotateY(180deg)}
@media (prefers-reduced-motion: reduce){.lcl-coin.fh,.lcl-coin.ft,.lcl-coin.wait{animation:none}.lcl-coin.ft{transform:rotateY(180deg)}}`;
function Coin({ mode }: { mode: 'wait' | 'fh' | 'ft' | 'sh' | 'st' }) {
  return <><style>{COIN_CSS}</style><div className="py-3" style={{ perspective: 600 }}><div className={`lcl-coin ${mode}`}>
    <div className="f h"><span><b>H</b><i>HEADS</i></span></div><div className="f t"><span><b>T</b><i>TAILS</i></span></div></div></div></>;
}
function TossBox({ s, id, act, busy, cap, adm }: any) {
  const x = s.match; const seen = useRef<string | null>(null); const [flipping, setFlipping] = useState(false);
  useEffect(() => {      // flip once when the result arrives (or on opening the page within a minute of the toss)
    if (!x.toss_coin || seen.current === x.toss_coin + x.id) return; seen.current = x.toss_coin + x.id;
    if (Date.now() - Date.parse(x.updated_at) < 60e3) { setFlipping(true); const t = setTimeout(() => setFlipping(false), 2700); return () => clearTimeout(t); }
  }, [x.toss_coin, x.id]);
  const left = Math.max(0, Math.round((Date.parse(x.updated_at) + 60e3 - Date.now()) / 1000));
  if (!x.toss_winner) { const caller = cap === x.toss_caller;
    return <div className="card p-4 text-center"><Coin mode="wait" />
      <b className="block text-[15px]">🪙 {nice(x.toss_caller)} to call the toss</b>
      {caller ? <><p className="text-[12.5px] text-mute">Heads or Tails? {left > 0 ? `${left}s left` : ''}</p>
        <div className="mt-3 grid grid-cols-2 gap-2"><button className="btn-gold h-14 text-[17px]" disabled={busy} onClick={() => act(() => mp.call(id, 'heads'))}>Heads</button><button className="btn-gold h-14 text-[17px]" disabled={busy} onClick={() => act(() => mp.call(id, 'tails'))}>Tails</button></div></>
        : <p className="text-[12.5px] text-mute">Waiting for the {nice(x.toss_caller)} captain to call Heads or Tails… If no one calls within a minute, the website calls for them.</p>}
    </div>; }
  const winCap = cap === x.toss_winner || adm;
  return <div className="card p-4 text-center"><Coin mode={flipping ? (x.toss_coin === 'heads' ? 'fh' : 'ft') : (x.toss_coin === 'tails' ? 'st' : 'sh')} />
    {flipping ? <b className="block text-[15px]">{nice(x.toss_caller)} called {String(x.toss_call || '').toUpperCase()}…</b> : <>
      <p className="text-[13px] text-sub">{nice(x.toss_caller)} called <b>{String(x.toss_call || '').toUpperCase()}</b> — it's <b className="text-gold">{String(x.toss_coin || '').toUpperCase()}</b>!</p>
      <b className="mt-1 block text-[18px] text-gold">🎉 {nice(x.toss_winner)} won the toss</b>
      {winCap ? <div className="mt-3 grid grid-cols-2 gap-2"><button className="btn-gold" disabled={busy} onClick={() => act(() => mp.toss(id, 'bat'))}>🏏 Bat first</button><button className="btn-ghost" disabled={busy} onClick={() => act(() => mp.toss(id, 'bowl'))}>🎯 Bowl first</button></div>
        : <p className="mt-1 text-[12.5px] text-mute">Waiting for their captain to choose to bat or bowl…</p>}</>}
  </div>;
}

// a team player stands in when the captain hasn't answered (the captain can always take it back)
function TakeCap({ s, id, act, busy }: any) {
  const t = s.role.can_take, back = s.role.team === t && !s.role.acting && (s.match.acting || {})[t];
  return <div className="card border-gold/60 bg-gold/10 p-3 text-[13px]">
    <b className="block text-[14px]">🧢 {back ? `Someone is leading ${nice(t)} for you` : `Your captain hasn't answered`}</b>
    <p className="text-sub">{back ? 'Take back the captaincy to make the decisions yourself.' : `Any ${nice(t)} player can lead the team for this match: toss, Playing VI, bowlers and batters. The captain can take it back at any time.`}</p>
    <button className="btn-gold mt-2 w-full" disabled={busy} onClick={() => act(() => mp.takeCap(id, t))}>{back ? '🧢 Take back captaincy' : `🧢 Lead ${nice(t)} now`}</button></div>;
}

// the captain (or the stand-in) hands the captaincy to a teammate, even while online
function HandOver({ s, id, act, busy, team }: any) {
  const [list, setList] = useState<{ key: string; name: string; captain: boolean }[] | null>(null), [k, setK] = useState('');
  useEffect(() => { mp.teammates(id).then(setList).catch(() => setList([])); }, [id, s.role.acting]);
  return <div className="space-y-2 border-t border-line pt-3"><b className="text-[13.5px]">🧢 Hand over the captaincy</b>
    <p className="text-[11.5px] text-mute">Give a teammate control of {nice(team)} for this match — toss, Playing VI, bowlers, batters and changes. {s.role.acting ? 'You are the stand-in captain now.' : 'You can take it back any time.'}</p>
    {list && !list.length ? <p className="text-[12px] text-mute">No teammate with a linked account yet.</p> :
      <div className="flex gap-2"><select className="select min-w-0 flex-1" value={k} onChange={e => setK(e.target.value)}><option value="">Pick a teammate…</option>{(list || []).map(p => <option key={p.key} value={p.key}>{p.name}{p.captain ? ' (captain)' : ''}</option>)}</select>
        <button className="btn-gold btn-sm" disabled={busy || !k} onClick={() => confirm('Hand over the captaincy for this match?') && act(async () => { await mp.giveCap(id, team, k); setK(''); })}>Hand over</button></div>}</div>;
}

// ───────── tabs, quick bar, "your turn" bar ─────────
type RTab = 'live' | 'card' | 'chat' | 'cap' | 'ump' | 'teams';
function RoomTabs({ tab, setTab, s, cap, adm }: any) {
  const x = s.match; const T: [RTab, string][] = [['live', '🎙️ Live'], ['card', '📋 Score'], ['chat', '💬 Chat']];
  if (cap || adm) T.push(['cap', '🧢 Captain']);
  T.push(['ump', '🧑‍⚖️ Umpire']);
  if (x.test && !['scheduled', 'toss', 'xi'].includes(x.status)) T.push(['teams', '👥 Teams']);
  return <div className="no-scrollbar sticky top-[60px] z-20 -mx-3 flex gap-1 overflow-x-auto bg-bg/95 px-3 py-1.5 backdrop-blur">{T.map(([k, l]) =>
    <button key={k} onClick={() => setTab(k)} className={`shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${tab === k ? 'bg-gold text-deep' : 'bg-card2 text-sub'}`}>{l}</button>)}</div>;
}
function QuickBar({ s, id, act, busy, cap, setTab }: any) {
  const x = s.match, [pushOn, setPushOn] = useState<boolean | null>(null), [msg, setMsg] = useState('');
  useEffect(() => { push.here().then(setPushOn).catch(() => setPushOn(false)); }, []);
  const over = ['done', 'abandoned'].includes(x.status);
  const B = (p: any) => <button {...p} className={`shrink-0 rounded-xl border border-line bg-card px-3 py-2 text-left text-[12px] font-semibold leading-tight ${p.className || ''}`} />;
  return <div className="space-y-1.5"><div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">
    {!over && pushOn === false && <B className="border-gold/60" onClick={async () => { try { setMsg(await push.enable()); setPushOn(true); } catch (e: any) { setMsg(e.message); } }}>🔔 Phone alerts<br /><span className="font-normal text-mute">"your turn" pop-ups</span></B>}
    {!over && <B className={s.role.following ? 'border-gold bg-gold/10' : ''} disabled={busy} onClick={() => act(async () => { await mp.follow(id, !s.role.following); if (!s.role.following && pushOn === false) setMsg('Also tap 🔔 Phone alerts so the live score can pop up on this device.'); })}>
      📲 Live score pop-up<br /><span className="font-normal text-mute">{s.role.following ? '✓ on — tap to stop' : 'on my phone'}</span></B>}
    <PopOut s={s} B={B} />
    <B onClick={() => setTab('ump')}>🧑‍⚖️ Report<br /><span className="font-normal text-mute">to the umpire</span></B>
    {cap && !over && <B onClick={() => setTab('cap')}>🧢 Captain<br /><span className="font-normal text-mute">subs · hold · hand over</span></B>}
  </div>{msg && <p className="text-[12px] text-sub">{msg}</p>}</div>;
}
// desktop: a small always-on-top live score window (Document Picture-in-Picture)
function PopOut({ s, B }: any) {
  const w = useRef<any>(null); const [open, setOpen] = useState(false);
  const html = () => { const x = s.match, i = (t: string) => s.innings.find((z: any) => z.bat_team === t); const last = [...s.balls].reverse().find((b: any) => b.k !== 'note');
    const row = (t: string) => { const z = i(t); return `<div class="r"><b>${nice(t)}</b><span>${z ? z.runs + '/' + z.wkts + ' <small>(' + overs(z.balls) + ')</small>' : '—'}</span></div>`; };
    return `<div class="w"><div class="h">🔴 LIVE · LCL match room</div>${row(x.team_a)}${row(x.team_b)}<div class="c">${x.result?.text ? '🏆 ' + resultText(x.result.text) : (last?.c || 'Waiting for play…')}</div></div>`; };
  useEffect(() => { if (w.current && !w.current.closed) w.current.document.body.innerHTML = html(); });
  if (!(window as any).documentPictureInPicture) return null;
  const go = async () => { if (open && w.current) { w.current.close(); return; }
    const pw = await (window as any).documentPictureInPicture.requestWindow({ width: 340, height: 170 }); w.current = pw; setOpen(true);
    const st = pw.document.createElement('style'); st.textContent = 'body{margin:0;font-family:system-ui,sans-serif;background:#0b1226;color:#fff}.w{padding:10px 12px}.h{font-size:11px;color:#f5c542;font-weight:700;margin-bottom:6px}.r{display:flex;justify-content:space-between;font-size:16px;padding:3px 0}.r span{color:#f5c542;font-weight:800}small{color:#aab;font-weight:400}.c{margin-top:6px;font-size:12px;color:#cdd}';
    pw.document.head.append(st); pw.document.body.innerHTML = html(); pw.document.body.onclick = () => window.focus();
    pw.addEventListener('pagehide', () => { setOpen(false); w.current = null; }); };
  return <B onClick={go}>📺 {open ? 'Close pop-out' : 'Pop-out score'}<br /><span className="font-normal text-mute">small window on top</span></B>;
}
// a bar that follows you down the page when it's your turn
function TurnBar({ s, cap, nm, left }: any) {
  const x = s.match, now = s.now, inn = s.innings.find((i: any) => i.inns === x.inns), mine = (k: string | null) => !!k && (s.role.controls || []).includes(k);
  let what = '';
  if (x.status === 'toss' && !x.toss_winner && cap === x.toss_caller) what = 'Call the toss';
  else if (x.status === 'toss' && x.toss_winner && cap === x.toss_winner) what = 'Choose bat or bowl';
  else if (x.status === 'xi' && cap && !s.xi.some((p: any) => p.team === cap)) what = 'Submit your Playing VI';
  else if (x.status === 'live' && now && inn) {
    if (now.status === 'name_bowler' && cap === inn.bowl_team) what = `Name the bowler for over ${now.over}`;
    else if (!inn.batter && cap === inn.bat_team && ['name_bowler', 'bowl', 'name_batter'].includes(now.status)) what = 'Name the next batter';
    else if (now.status === 'bowl' && mine(now.bowler)) what = now.fh_extra ? 'Bowl the Free Hit ball' : now.rebowl ? 'Bowl the rest of the over' : `Bowl over ${now.over} (${nm(now.bowler)})`;
    else if (now.status === 'bat' && mine(inn.batter)) what = now.fh_extra ? 'Bat the Free Hit ball' : `Bat now (${nm(inn.batter)})`;
  }
  const [seen, setSeen] = useState(true);
  useEffect(() => { const el = document.getElementById('mr-act'); if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.intersectionRatio >= 0.4), { rootMargin: '-80px 0px 0px 0px', threshold: [0, 0.2, 0.4, 0.6, 1] }); io.observe(el); return () => io.disconnect(); }, []);
  if (!what || seen) return null;
  return createPortal(<button onClick={() => document.getElementById('mr-act')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
    className="fixed inset-x-3 top-[68px] z-40 mx-auto flex max-w-[560px] items-center justify-between gap-2 rounded-2xl bg-gold px-4 py-2.5 text-left text-deep shadow-xl">
    <b className="text-[14px]">🎯 Your turn: {what} ↑</b>{x.status === 'live' && <span className="score text-[18px]">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}</button>, document.body);   // on <body>: the page's animated wrapper would break position:fixed
}
// report a problem: everyone can write, the admins (umpires) read and decide
function Umpire({ s, id, act, busy }: any) {
  const [L, setL] = useState<any[]>([]), [txt, setTxt] = useState(''), [dec, setDec] = useState<Record<number, string>>({}), adm = s.role.admin;
  const load = () => mp.reports(id).then(r => setL(r || [])).catch(() => { });
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [id]);
  return <div className="space-y-3"><div className="card card-pad space-y-2">
    <b className="block text-[14px]">🧑‍⚖️ Report a problem to the umpire</b>
    <p className="text-[12px] text-mute">Network trouble, a wrong result, a rule question — the admins get an alert, check it and post their decision here and in the commentary. The captain can also ⏸️ Hold the match in the Captain tab.</p>
    <textarea className="input min-h-[72px]" maxLength={500} value={txt} onChange={e => setTxt(e.target.value)} placeholder="What happened? (e.g. my bowler lost network in over 3)" />
    <button className="btn-gold w-full" disabled={busy || txt.trim().length < 3} onClick={() => act(async () => { await mp.report(id, txt); setTxt(''); await load(); })}>Send to the umpire</button></div>
    {L.length > 0 && <div className="card divide-y divide-line">{L.map(r => <div key={r.id} className="space-y-1 p-3 text-[13px]">
      <div className="flex justify-between gap-2"><b>{r.mine ? 'You' : r.name}</b><span className={`text-[11.5px] ${r.status === 'open' ? 'text-gold' : 'text-pitch'}`}>{r.status === 'open' ? '⏳ waiting for the umpire' : '✅ decided'}</span></div>
      <p className="text-sub">{r.body}</p>
      {r.decision && <p className="rounded-lg bg-card2 p-2"><b>🧑‍⚖️ Decision:</b> {r.decision}</p>}
      {adm && r.status === 'open' && <div className="flex gap-2"><input className="input min-w-0 flex-1" value={dec[r.id] || ''} onChange={e => setDec({ ...dec, [r.id]: e.target.value })} placeholder="Your decision…" />
        <button className="btn-gold btn-sm" disabled={busy || (dec[r.id] || '').trim().length < 3} onClick={() => act(async () => { await mp.decide(r.id, dec[r.id]); await load(); })}>Decide</button></div>}
    </div>)}</div>}</div>;
}
// admin teams: who is on each side, join buttons, and which players each admin plays
function Sides({ s, id, act, busy }: any) {
  const x = s.match; const [S, setS] = useState<any>({});
  useEffect(() => { const f = () => mp.sides(id).then(setS).catch(() => { }); f(); const t = setInterval(f, 5000); return () => clearInterval(t); }, [id, x.status]);
  if (x.mode !== 'squad') return <WhoPlays s={s} id={id} act={act} busy={busy} />;
  const inMatch = Object.values(S).some((v: any) => v.people.some((p: any) => p.me)), open = ['scheduled', 'toss', 'xi'].includes(x.status);
  return <div className="card p-3 space-y-3 text-[13px]">{[x.team_a, x.team_b].map((t: string) => { const v = S[t] || { size: 0, people: [] }; const free = v.size - v.people.length;
    return <div key={t}><div className="flex items-center justify-between"><b className="text-[14px]">{nice(t)}</b><span className="text-[11.5px] text-mute">{v.people.length}/{v.size} admins</span></div>
      {v.people.map((p: any, n: number) => <div key={n} className="flex justify-between gap-2 text-[12.5px]"><span>{p.captain ? '🧢 ' : '🏏 '}{p.me ? 'You' : p.name}</span><span className="truncate text-right text-mute">{p.players.length ? p.players.join(', ') : '—'}</span></div>)}
      {open && !inMatch && free > 0 && <button className="btn-gold btn-sm mt-1 w-full" disabled={busy} onClick={() => act(() => mp.joinSide(id, t))}>🤝 Join {nice(t)} ({free} place{free > 1 ? 's' : ''} left)</button>}</div>; })}
    <p className="text-[11.5px] text-mute">The first admin of a side is its captain. The Playing VI is shared out: player 1 → admin 1, player 2 → admin 2, and so on.</p></div>;
}
