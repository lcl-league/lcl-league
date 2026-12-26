import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { mp, overs } from '../lib/portal';
import { isMl, mtr, useMt } from '../lib/portali18n';
import { useLangSetting } from '../lib/lang';
import { matchRoomPoster } from '../lib/rankposter';
import { sharePng } from '../lib/quizposter';

const nice = (s: string | null | undefined) => String(s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/ Lcl\b/g, '').replace(/Gaints/g, 'Giants');
export const resultText = (t: string | null | undefined) => String(t || '').replace(/[A-Z][A-Z ]*[A-Z]/g, w => nice(w));

// ───────── the digit keypad (match room + practice) ─────────
export function Keypad({ n, label, tip, start = '', sendText = 'Send', keys = ['1', '2', '3', '4', '6'], onSend, onCancel, busy }: { n: number; keys?: string[]; label: string; tip?: string; start?: string; sendText?: string; onSend: (d: string) => void; onCancel?: () => void; busy: boolean }) {
  const T = useMt();
  const [d, setD] = useState<string[]>(() => Array.from({ length: n }, (_, i) => start[i] || '')), [cur, setCur] = useState(() => Math.min(start.length, n - 1));
  useEffect(() => { setD(Array.from({ length: n }, (_, i) => start[i] || '')); setCur(Math.min(start.length, n - 1)); }, [n, start]);
  const put = (k: string) => { const x = [...d]; x[cur] = k; setD(x); const e = x.findIndex((v, i) => !v && i > cur); setCur(e >= 0 ? e : x.findIndex(v => !v) >= 0 ? x.findIndex(v => !v) : Math.min(cur + 1, n - 1)); };
  const del = () => { const x = [...d]; if (x[cur]) x[cur] = ''; else if (cur > 0) { x[cur - 1] = ''; setCur(cur - 1); } setD(x); };
  const full = d.every(Boolean), left = d.filter(v => !v).length;
  return <div className="space-y-2.5"><b className="block text-[14px]">{label}</b>
    <div className="flex justify-center gap-1.5">{d.map((v, i) => <button key={i} onClick={() => setCur(i)} aria-label={`Ball ${i + 1}`}
      className={`relative grid h-12 w-11 place-items-center rounded-xl text-[24px] font-black ${i === cur ? 'ring-2 ring-gold ring-offset-2 ring-offset-card' : ''} ${v ? 'bg-gold text-deep' : 'border border-dashed border-line text-mute'}`}>
      {v}<span className="absolute -bottom-4 text-[9.5px] font-semibold text-mute">{i + 1}</span></button>)}</div>
    <p className="pt-2 text-center text-[11.5px] text-mute">{T('Tap a box to change that ball.')}</p>
    <div className="grid grid-cols-3 gap-2">{keys.map(k => <button key={k} className="btn-ghost h-12 text-[22px] font-bold" onClick={() => put(k)}>{k}</button>)}<button className={`btn-ghost h-12 ${keys.length % 3 === 2 ? '' : 'col-span-3'}`} onClick={del} aria-label="Delete">{T('⌫ Delete')}</button></div>
    {tip && <p className="text-[11.5px] text-mute">💡 {tip}</p>}
    <div className="flex gap-2">{onCancel && <button className="btn-ghost" onClick={onCancel}>{T('Cancel')}</button>}
      <button className="btn-gold flex-1" disabled={busy || !full} onClick={() => onSend(d.join(''))}>{full ? `${T(sendText)} ${d.join(' ')}` : isMl() ? `ഇനി ${left} എണ്ണം കൂടി` : `Enter ${left} more`}</button></div>
    <p className="text-[11px] text-mute">{T('🔒 Only you see these digits. Nobody else sees them until each ball is played.')}</p></div>;
}

// ───────── 📘 rules card (English / Malayalam) ─────────
const RULES: [string, string, string, string][] = [
  ['🎯', 'Bowling & batting', 'The bowler types 6 secret digits (1 2 3 4 6). Then the batter types his 6. Same digit on a ball = OUT. Any other digit = that many runs. The batter may also play 0 (a safe dot ball).',
    'ബൗളർ 6 രഹസ്യ അക്കങ്ങൾ (1 2 3 4 6) ടൈപ്പ് ചെയ്യുന്നു. പിന്നെ ബാറ്റർ തന്റെ 6 അക്കങ്ങൾ. ഒരു പന്തിൽ അതേ അക്കം = ഔട്ട്. മറ്റേതെങ്കിലും അക്കം = അത്രയും റൺസ്. ബാറ്റർക്ക് 0 (സുരക്ഷിത ഡോട്ട് ബോൾ) കളിക്കാം.'],
  ['⚡', 'Powerplay (overs 1–2)', 'One digit exactly twice and every other digit once: 662341 (6 balls), 66213 (5), 6621 (4), 626 (3). With 2 balls left: two different digits (62). 1 ball: any digit.',
    'ഒരു അക്കം കൃത്യം രണ്ടുതവണ, ബാക്കി ഓരോന്നും ഒരുതവണ: 662341 (6 പന്ത്), 66213 (5), 6621 (4), 626 (3). 2 പന്ത് ബാക്കി: രണ്ട് വ്യത്യസ്ത അക്കങ്ങൾ (62). 1 പന്ത്: ഏത് അക്കവും.'],
  ['🔢', 'Other overs', 'No digit more than twice in the over (e.g. 661224).', 'ഒരു ഓവറിൽ ഒരു അക്കവും രണ്ടിൽ കൂടുതൽ തവണ പാടില്ല (ഉദാ: 661224).'],
  ['🚫', 'No-ball over', 'Breaking the over rule, or the same bowler bowling two overs in a row, makes it a no-ball over: +1 run, the batter can\'t be out and scores his digits — then one extra FREE HIT ball.',
    'ഓവർ നിയമം തെറ്റിച്ചാൽ, അല്ലെങ്കിൽ ഒരേ ബൗളർ തുടർച്ചയായി രണ്ട് ഓവർ എറിഞ്ഞാൽ, അത് നോ-ബോൾ ഓവർ: +1 റൺ, ബാറ്റർ ഔട്ടാകില്ല, തന്റെ അക്കങ്ങൾ സ്കോർ ചെയ്യുന്നു — പിന്നെ ഒരു അധിക ഫ്രീ ഹിറ്റ് പന്ത്.'],
  ['🟢', 'Free Hit ball', 'One digit each. Same digit = not out, no run. Different = the batter scores his digit. It doesn\'t count as one of the 6 balls.',
    'ഓരോരുത്തരും ഒരു അക്കം. അതേ അക്കം = ഔട്ടല്ല, റൺ ഇല്ല. വ്യത്യസ്തം = ബാറ്റർ തന്റെ അക്കം സ്കോർ ചെയ്യും. ഇത് 6 പന്തുകളിൽ ഒന്നായി കണക്കാക്കില്ല.'],
  ['🧢', 'Captains: 45 seconds', 'Name the bowler or batter within 45 seconds. If not, the website picks the next player in the line-up: after the last over\'s bowler (skipping anyone who can\'t bowl, then back to the top), or after the batter who was out. Up to 5 bowlers in an innings.',
    'ബൗളറെയോ ബാറ്ററെയോ 45 സെക്കൻഡിനുള്ളിൽ തിരഞ്ഞെടുക്കുക. ഇല്ലെങ്കിൽ ലൈനപ്പിലെ അടുത്ത കളിക്കാരനെ വെബ്സൈറ്റ് തിരഞ്ഞെടുക്കും: കഴിഞ്ഞ ഓവർ എറിഞ്ഞയാൾക്ക് ശേഷമുള്ളയാൾ (എറിയാൻ പറ്റാത്തവരെ ഒഴിവാക്കി, പിന്നെ മുകളിൽ നിന്ന്), അല്ലെങ്കിൽ ഔട്ടായ ബാറ്റർക്ക് ശേഷമുള്ളയാൾ. ഒരു ഇന്നിംഗ്സിൽ പരമാവധി 5 ബൗളർമാർ.'],
  ['🔁', 'After a wicket', 'The captain names the next batter (45 s), then the bowler types again for the balls left (or keeps the same) while the new batter types.', 'ക്യാപ്റ്റൻ അടുത്ത ബാറ്ററെ നിശ്ചയിക്കുന്നു (45 സെ), പിന്നെ പുതിയ ബാറ്റർ ടൈപ്പ് ചെയ്യുമ്പോൾ ബൗളർ ബാക്കി പന്തുകൾക്ക് വീണ്ടും ടൈപ്പ് ചെയ്യുന്നു (അല്ലെങ്കിൽ അതേപടി വയ്ക്കുന്നു).'],
  ['⏱️', 'Time: 1 + 1 + 1 minutes, together', 'The bowler and the batter type at the same time, on one clock. Each side sees its own calls. Bowler late: penalty runs + Free Hit. Batter late: the balls left are dots and he is out (Hit Wicket) on the last ball. Free Hit ball missed by the bowler = 6 runs to the batter.',
    'ബൗളറും ബാറ്ററും ഒരേ സമയം, ഒരേ ക്ലോക്കിൽ ടൈപ്പ് ചെയ്യുന്നു. ഓരോ ടീമും സ്വന്തം വിളികൾ കാണും. ബൗളർ വൈകിയാൽ: പെനാൽറ്റി റൺസ് + ഫ്രീ ഹിറ്റ്. ബാറ്റർ വൈകിയാൽ: ബാക്കി പന്തുകൾ ഡോട്ട്, അവസാന പന്തിൽ ഹിറ്റ് വിക്കറ്റ്. ഫ്രീ ഹിറ്റ് പന്ത് ബൗളർ വിട്ടാൽ = ബാറ്ററിന് 6 റൺസ്.'],
  ['🔀', 'Changes before the final call', 'Until the final call the captain can change the batter or bowler for another line-up player, or bring in a Substitute / Impact Player in his place. The clock starts again for both.',
    'അവസാന വിളിക്ക് മുമ്പ് ക്യാപ്റ്റന് ബാറ്ററെയോ ബൗളറെയോ ലൈനപ്പിലെ മറ്റൊരാളായി മാറ്റാം, അല്ലെങ്കിൽ പകരം സബ്സ്റ്റിറ്റ്യൂട്ട് / ഇംപാക്ട് പ്ലെയറെ കൊണ്ടുവരാം. രണ്ടുപേർക്കും ക്ലോക്ക് വീണ്ടും തുടങ്ങും.'],
  ['⚡', 'Tie = Super Over', 'A tied match goes to a Super Over: 1 over, 2 wickets, one bowler, Powerplay bowling rule. The team that batted second bats first. Tied again? Another Super Over (up to 5).',
    'ടൈ ആയാൽ സൂപ്പർ ഓവർ: 1 ഓവർ, 2 വിക്കറ്റ്, ഒരു ബൗളർ, പവർപ്ലേ ബൗളിംഗ് നിയമം. രണ്ടാമത് ബാറ്റ് ചെയ്ത ടീം ആദ്യം ബാറ്റ് ചെയ്യും. വീണ്ടും ടൈ ആയാൽ വീണ്ടും സൂപ്പർ ഓവർ (5 വരെ).'],
  ['🔄', 'Subs & Impact Player', '2 subs (only a player who hasn\'t batted or bowled) + 1 Impact Player (any player). A player who goes out can\'t come back. Max 2 overs per bowler.',
    '2 സബ് (ബാറ്റോ ബൗളോ ചെയ്യാത്ത കളിക്കാരനെ മാത്രം) + 1 ഇംപാക്ട് പ്ലെയർ (ഏത് കളിക്കാരനെയും). പുറത്തുപോയ കളിക്കാരന് തിരികെ വരാനാവില്ല. ഒരു ബൗളർക്ക് പരമാവധി 2 ഓവർ.'],
  ['🧑‍⚖️', 'Problems', 'The captain can ⏸️ Hold the match. Anyone can report to the umpire; the admins decide.', 'ക്യാപ്റ്റന് ⏸️ മത്സരം നിർത്തിവയ്ക്കാം. ആർക്കും അമ്പയറോട് പരാതിപ്പെടാം; അഡ്മിൻമാർ തീരുമാനിക്കും.'],
];
export function RulesCard() {
  const l = useLangSetting(), ml = l === 'ml';
  return <div className="card divide-y divide-line">{RULES.map(([ic, h, en, mlt]) => <div key={h} className="flex gap-3 p-3"><span className="text-[22px] leading-none">{ic}</span>
    <div className="min-w-0"><b className="block text-[13.5px]">{h}</b><p className="text-[12.5px] leading-relaxed text-sub">{ml ? mlt : en}</p></div></div>)}
    <p className="p-3 text-[11.5px] text-mute">{ml ? 'മുഴുവൻ നിയമങ്ങളും നിയമപുസ്തകത്തിൽ.' : 'Full rules in the Rule Book.'} <Link to="/rules" className="text-gold">📘 Rule Book ›</Link></p></div>;
}

// ───────── ✅ "I'm ready" check-in ─────────
export function ReadyCard({ s, id, act, busy }: any) {
  const T = useMt(), e = s.extra; const x = s.match;
  if (!e?.can_ready || ['done', 'abandoned'].includes(x.status)) return null;
  const soon = Date.parse(x.start_at) - Date.now() < 15 * 60e3;
  if (!soon && !e.me_ready && x.status === 'scheduled') return null;
  if (x.status === 'live' && e.me_ready) return null;
  return <div className={`card p-3 text-[13px] ${e.me_ready ? 'border-pitch/50' : 'border-gold/60 bg-gold/10'}`}>
    {e.me_ready ? <div className="flex items-center justify-between gap-2"><b>{T("✅ You're checked in")}</b><span className="text-[12px] text-mute">{e.ready_count}/{e.people_count} {T('ready')}</span></div>
      : <><b className="block text-[14px]">{T('Check in for this match')}</b><p className="text-sub">{T('Tap when you are online and ready to play, so your captain picks players who are here.')}</p>
        <div className="mt-2 flex items-center gap-2"><button className="btn-gold flex-1" disabled={busy} onClick={() => act(() => mp.ready(id, true))}>{T("✅ I'm ready")}</button><span className="text-[12px] text-mute">{e.ready_count}/{e.people_count} {T('ready')}</span></div></>}
  </div>;
}
export const readyMark = (s: any, key: string) => !s.extra ? '' : ((s.extra.online || []).includes(key) ? '🟢 ' : '') + ((s.extra.ready_keys || []).includes(key) ? '✅ ' : '⏳ ');
// my own team's players who have the match room open right now (only that team's players see this)
export function OnlineLine({ s }: { s: any }) {
  const e = s.extra; if (!e?.online_team || !['scheduled', 'toss', 'xi', 'live', 'break', 'hold'].includes(s.match.status)) return null;
  const T = mtr, on: string[] = e.online || [], nm = (k: string) => s.xi.find((p: any) => p.key === k)?.name || k.replace(/\b\w/g, (c: string) => c.toUpperCase());
  return <div className="card px-3 py-2 text-[12.5px]"><b className="text-pitch">🟢 {T('Online in your team')} ({on.length})</b>{on.length ? ': ' + on.map(nm).join(', ') : ' — ' + T('nobody else right now')}
    <span className="block text-[11px] text-mute">{T('Only your team sees this. 🟢 also shows next to names when the captain picks players.')}</span></div>;
}

// ───────── 🏅 Player of the Match + 📸 poster ─────────
export function PotmCard({ s, id, act, busy }: any) {
  const T = useMt(), p = s.extra?.potm; const x = s.match; const [sharing, setSharing] = useState(false);
  if (x.status !== 'done' || !p) return null;
  const poster = async () => {
    setSharing(true);
    try {
      const sc = (t: string) => { const i = s.innings.find((z: any) => z.bat_team === t); return i ? `${i.runs}/${i.wkts} (${overs(i.balls)})` : '—'; };
      const top = [...(p.players || [])].sort((a: any, b: any) => b.runs - a.runs)[0], bw = [...(p.players || [])].sort((a: any, b: any) => b.wkts - a.wkts)[0];
      const blob = await matchRoomPoster({ a: nice(x.team_a), b: nice(x.team_b), sa: sc(x.team_a), sb: sc(x.team_b), result: resultText(x.result?.text), test: x.test,
        bat: top && top.runs ? `${top.name} ${top.runs}` : '', bowl: bw && bw.wkts ? `${bw.name} ${bw.wkts} wkt${bw.wkts > 1 ? 's' : ''}` : '', potm: p.winner?.name });
      await sharePng(blob, `lcl-match-${x.id}.png`, `${nice(x.team_a)} v ${nice(x.team_b)} — ${resultText(x.result?.text)}`);
    } finally { setSharing(false); }
  };
  const mins = Math.max(0, Math.round((Date.parse(p.closes) - Date.now()) / 60e3));
  return <div className="card card-pad space-y-2">
    <div className="flex items-center justify-between gap-2"><b className="text-[14px]">{T('🏅 Player of the Match')}</b><span className="text-[11.5px] text-mute">{p.open ? (isMl() ? `വോട്ട് ${mins} മിനിറ്റ് കൂടി` : `voting · ${mins} min left`) : (isMl() ? 'വോട്ടിംഗ് കഴിഞ്ഞു' : 'voting closed')} · {p.total} {isMl() ? 'വോട്ട്' : 'votes'}</span></div>
    {p.winner && <p className="rounded-lg bg-gold/10 p-2 text-[13.5px]">🏅 <b>{p.winner.name}</b> <span className="text-mute">({nice(p.winner.team)} · {p.winner.runs} runs · {p.winner.wkts} wkts{p.winner.by === 'votes' ? ` · ${p.winner.votes} votes` : (isMl() ? ' · പ്രകടനം കൊണ്ട്' : ' · picked by performance')})</span></p>}
    {p.open && <div className="grid grid-cols-2 gap-1.5">{(p.players || []).slice(0, 12).map((q: any) => <button key={q.key} disabled={busy} onClick={() => act(() => mp.potm(id, q.key))}
      className={`rounded-xl border px-2 py-1.5 text-left text-[12px] ${p.mine === q.key ? 'border-gold bg-gold/15' : 'border-line'}`}><b className="block truncate">{q.name}</b><span className="text-mute">{q.runs}r · {q.wkts}w · {q.votes}🗳️{p.mine === q.key ? ' · ' + T('✓ your vote') : ''}</span></button>)}</div>}
    <button className="btn-gold w-full" disabled={sharing} onClick={poster}>{T('📸 Share the result poster')}</button></div>;
}

// ───────── 🧑‍⚖️ umpire dashboard (admins) ─────────
export function UmpireBoard() {
  const [L, setL] = useState<any[] | null>(null);
  useEffect(() => { const f = () => mp.board().then(x => setL(x || [])).catch(() => setL([])); f(); const t = setInterval(f, 20000); return () => clearInterval(t); }, []);
  if (L === null || !L.length) return null;
  const st: Record<string, string> = { scheduled: '🗓️', toss: '🪙', xi: '📝', live: '🔴', hold: '⏸️', break: '☕', done: '🏁' };
  return <div className="card divide-y divide-line">{L.map(x => <Link key={x.id} to={`/match-room/${x.id}`} className={`block px-3 py-2.5 hover:bg-card2 ${x.status === 'hold' || x.reports ? 'bg-red/5' : ''}`}>
    <div className="flex items-center justify-between gap-2"><b className="truncate text-[13.5px]">{st[x.status] || ''} {nice(x.team_a)} v {nice(x.team_b)}</b><span className="text-[11px] text-mute">{x.test ? '🧪 test' : 'real'}</span></div>
    <div className="text-[12px] text-sub">{x.score || new Date(x.start_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</div>
    <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
      {x.status === 'hold' && <span className="rounded-full bg-gold px-2 py-0.5 font-bold text-deep">⏸️ on hold</span>}
      {x.reports > 0 && <span className="rounded-full bg-red px-2 py-0.5 font-bold text-white">🚩 {x.reports} report{x.reports > 1 ? 's' : ''}</span>}
      {x.timeouts > 0 && <span className="rounded-full bg-card2 px-2 py-0.5">⏱️ {x.timeouts} timeout{x.timeouts > 1 ? 's' : ''}</span>}
      {x.noballs > 0 && <span className="rounded-full bg-card2 px-2 py-0.5">🚫 {x.noballs} no-ball over{x.noballs > 1 ? 's' : ''}</span>}
      {x.nets > 0 && <span className="rounded-full bg-card2 px-2 py-0.5">📶 {x.nets} net-issue claim{x.nets > 1 ? 's' : ''}</span>}
      {x.people > 0 && <span className="rounded-full bg-card2 px-2 py-0.5">✅ {x.ready}/{x.people} ready</span>}
      {x.status === 'done' && !x.test && <span className="rounded-full bg-card2 px-2 py-0.5">{x.to_stats ? '📊 in the stats' : '📊 waiting for approval'}</span>}
    </div></Link>)}</div>;
}

// ───────── 🎓 practice room: one over against the computer, nothing is saved ─────────
const PP = (d: string) => { const c: Record<string, number> = {}; [...d].forEach(k => c[k] = (c[k] || 0) + 1); const v = Object.values(c).sort((a, b) => b - a); return v[0] === 2 && v.slice(1).every(n => n === 1); };
const rndOver = () => { const d = ['1', '2', '3', '4', '6'].sort(() => Math.random() - .5); return [...d, d[0]].sort(() => Math.random() - .5).join(''); };
const rndBat = (n: number) => Array.from({ length: n }, () => '012346'[Math.floor(Math.random() * 6)]).join('');
type PBall = { b: number; bw: string; bt: string; r: number; w: boolean; nb?: boolean; fh?: boolean };
export function Practice() {
  const T = useMt(), ml = isMl();
  const [mode, setMode] = useState<'pick' | 'bat' | 'bowl'>('pick'), [step, setStep] = useState(0), [shown, setShown] = useState<PBall[]>([]), [res, setRes] = useState<PBall[] | null>(null), [fh, setFh] = useState<'none' | 'bowl' | 'bat' | 'done'>('none');
  const comp = useRef(''), mine = useRef(''); const tmr = useRef<any>(null);
  useEffect(() => () => clearTimeout(tmr.current), []);
  const reset = (m: any) => { setMode(m); setStep(0); setShown([]); setRes(null); setFh('none'); comp.current = m === 'bat' ? rndOver() : ''; };
  const play = (bowl: string, bat: string, nb: boolean) => {
    const out: PBall[] = []; for (let i = 0; i < 6; i++) { const bw = bowl[i], bt = bat[i]; const w = !nb && bw === bt; out.push({ b: i + 1, bw, bt, w, r: w ? 0 : +bt, nb }); if (w) break; }
    setRes(out); setShown([]); out.forEach((b, i) => { tmr.current = setTimeout(() => setShown(x => [...x, b]), 700 * (i + 1)); });
    tmr.current = setTimeout(() => { setStep(2); if (nb) setFh(mode === 'bowl' ? 'bowl' : 'bat'); }, 700 * out.length + 500);
  };
  const Coach = ({ t }: { t: string }) => <div className="rounded-xl border border-gold/50 bg-gold/10 p-3 text-[13px]">🧑‍🏫 {t}</div>;
  const Balls = () => <div className="flex flex-wrap justify-center gap-1.5">{shown.map(b => <div key={b.b} className="text-center"><div className="text-[10px] text-mute">{b.bw} v {b.bt}</div>
    <span className={`grid h-10 w-10 place-items-center rounded-full text-[14px] font-black ${b.w ? 'bg-red text-white' : b.nb ? 'bg-gold/70 text-deep' : b.r >= 4 ? 'bg-gold text-deep' : 'bg-card2'}`}>{b.w ? 'W' : b.r + (b.nb ? 'nb' : '')}</span></div>)}</div>;
  const total = (res || []).reduce((a, b) => a + b.r, 0) + ((res || [])[0]?.nb ? 1 : 0);
  if (mode === 'pick') return <div className="space-y-3">
    <Coach t={ml ? 'ഇത് പരിശീലനം മാത്രം — ഒന്നും സേവ് ചെയ്യില്ല. കമ്പ്യൂട്ടറിനെതിരെ ഒരു ഓവർ കളിച്ചുനോക്കൂ.' : 'This is only practice — nothing is saved. Play one over against the computer and see how it works.'} />
    <div className="grid grid-cols-2 gap-2"><button className="btn-gold h-16 text-[15px]" onClick={() => reset('bat')}>🏏 {T('Practise batting')}</button><button className="btn-gold h-16 text-[15px]" onClick={() => reset('bowl')}>🎯 {T('Practise bowling')}</button></div>
    <RulesCard /></div>;
  const again = <div className="grid grid-cols-2 gap-2"><button className="btn-gold" onClick={() => reset(mode)}>🔁 {T('Try again')}</button><button className="btn-ghost" onClick={() => reset(mode === 'bat' ? 'bowl' : 'bat')}>{mode === 'bat' ? '🎯 ' + T('Practise bowling') : '🏏 ' + T('Practise batting')}</button></div>;
  if (mode === 'bat') return <div className="space-y-3">
    {step === 0 && <><Coach t={ml ? 'കമ്പ്യൂട്ടർ ബൗളർ തന്റെ 6 അക്കങ്ങൾ രഹസ്യമായി ടൈപ്പ് ചെയ്തു. ഇനി നിങ്ങളുടെ 6 അക്കങ്ങൾ ടൈപ്പ് ചെയ്യൂ. അവന്റെ അതേ അക്കം വന്നാൽ ഔട്ട്!' : 'The computer bowler has typed his 6 digits in secret. Now type your 6 digits. If one matches his on the same ball, you are OUT!'} />
      <div className="card card-pad"><Keypad n={6} busy={false} keys={['0', '1', '2', '3', '4', '6']} label={ml ? '🏏 നിങ്ങൾ ബാറ്റ് ചെയ്യുന്നു — 6 പന്തുകൾ' : '🏏 You bat — 6 balls'} sendText="Bat" tip={T('Same digit as the bowler on a ball = out. Any other digit = that many runs. 0 = a safe dot ball (no run).')} onSend={d => { mine.current = d; setStep(1); play(comp.current, d, false); }} /></div></>}
    {step >= 1 && <div className="card card-pad space-y-3 text-center"><b className="block">{ml ? 'ബൗളർ' : 'Bowler'} {step === 2 ? comp.current.split('').join(' ') : '• • • • • •'} · {ml ? 'നിങ്ങൾ' : 'You'} {mine.current.split('').join(' ')}</b><Balls />
      {step === 2 && <p className="text-[15px]"><b className="text-gold">{total} {ml ? 'റൺസ്' : total === 1 ? 'run' : 'runs'}</b>{res?.some(b => b.w) ? (ml ? ` — ${res.length}-ാം പന്തിൽ ഔട്ട് (രണ്ടുപേരും ${res[res.length - 1].bt})` : ` — OUT on ball ${res.length} (both picked ${res[res.length - 1].bt})`) : (ml ? ' — ഔട്ടാകാതെ!' : ' — not out!')}</p>}</div>}
    {step === 2 && <><Coach t={ml ? 'യഥാർത്ഥ മത്സരത്തിൽ വിക്കറ്റ് വീണാൽ, അടുത്ത ബാറ്റർ ബാക്കി പന്തുകൾ കളിക്കും. പവർപ്ലേയിൽ ബൗളർമാർ ഒരു അക്കം രണ്ടുതവണ ഉപയോഗിക്കണം — ആ അക്കം ഊഹിക്കാൻ ശ്രമിക്കൂ!' : 'In a real match, after a wicket the next batter plays the balls left. In the Powerplay the bowler must use one digit twice — try to guess which!'} />{again}</>}
  </div>;
  return <div className="space-y-3">
    {step === 0 && <><Coach t={ml ? 'ഇത് പവർപ്ലേ ഓവർ: ഒരു അക്കം രണ്ടുതവണ, ബാക്കി ഓരോന്നും ഒരുതവണ (ഉദാ: 662341). നിയമം തെറ്റിച്ചാൽ എന്ത് സംഭവിക്കുമെന്ന് കാണാനും ശ്രമിക്കാം!' : 'This is a Powerplay over: one digit twice and every other digit once (e.g. 6 6 2 3 4 1). You can also break the rule on purpose to see what happens!'} />
      <div className="card card-pad"><Keypad n={6} busy={false} label={ml ? '🎯 നിങ്ങൾ ബൗൾ ചെയ്യുന്നു — ഓവർ 1 ⚡ പവർപ്ലേ' : '🎯 You bowl — over 1 ⚡ Powerplay'} sendText="Bowl" onSend={d => { mine.current = d; comp.current = rndBat(6); setStep(1); play(d, comp.current, !PP(d)); }} /></div></>}
    {step >= 1 && <div className="card card-pad space-y-3 text-center"><b className="block">{ml ? 'നിങ്ങൾ' : 'You'} {mine.current.split('').join(' ')} · {ml ? 'ബാറ്റർ' : 'Batter'} {step === 2 ? comp.current.split('').join(' ') : '• • • • • •'}</b><Balls />
      {step === 2 && <p className="text-[15px]">{res?.[0]?.nb ? <b className="text-gold">🚫 {ml ? `നോ-ബോൾ ഓവർ! +1 റൺ, ബാറ്റർ ഔട്ടായില്ല — ആകെ ${total}` : `No-ball over! +1 run, the batter couldn't be out — ${total} in all`}</b>
        : <><b className="text-gold">{total} {ml ? 'റൺസ് വഴങ്ങി' : total === 1 ? 'run given' : 'runs given'}</b>{res?.some(b => b.w) ? (ml ? ' — വിക്കറ്റ്! 🎯' : ' — WICKET! 🎯') : ''}</>}</p>}</div>}
    {fh === 'bowl' && <div className="card card-pad"><Keypad n={1} busy={false} label={ml ? '🟢 ഫ്രീ ഹിറ്റ് പന്ത് ബൗൾ ചെയ്യൂ (1 അക്കം)' : '🟢 Now bowl the FREE HIT ball (1 digit)'} sendText="Bowl" tip={ml ? 'നോ-ബോൾ ഓവറിന് ശേഷം ഒരു അധിക പന്ത്. ബാറ്റർക്ക് ഇതിൽ ഔട്ടാകാനാവില്ല.' : 'After a no-ball over you bowl one extra ball. The batter can\'t be out on it.'}
      onSend={d => { const bt = rndBat(1); const r = d === bt ? 0 : +bt; setShown(x => [...x, { b: 7, bw: d, bt, r, w: false, fh: true }]); setRes(x => [...(x || []), { b: 7, bw: d, bt, r, w: false, fh: true }]); setFh('done'); }} /></div>}
    {step === 2 && fh !== 'bowl' && <><Coach t={res?.[0]?.nb ? (ml ? 'യഥാർത്ഥ മത്സരത്തിൽ ഇത് ചെലവേറിയതാണ്! പവർപ്ലേ നിയമം പാലിക്കൂ.' : 'In a real match this is costly! Keep to the Powerplay rule.') : (ml ? 'നന്നായി! യഥാർത്ഥ മത്സരത്തിൽ ബാറ്റർ ടൈപ്പ് ചെയ്യുന്നതുവരെ നിങ്ങൾക്ക് അക്കങ്ങൾ മാറ്റാം.' : 'Well bowled! In a real match you can change your digits until the batter plays.')} />{again}</>}
  </div>;
}
