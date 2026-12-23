import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useData, type Fixture } from '../lib/data';
import { dfmt } from '../lib/format';
import { quick, useQuickResults } from '../lib/more';

// Admins: matches waiting for a scorecard, with a quick result form (winner, margin, Player of the Match).
// Fans see the result and get one alert at once; the full scorecard and all points follow within a week.
export default function QuickResultAdmin({ awaiting }: { awaiting: Fixture[] }) {
  const { Q, reload } = useQuickResults();
  if (!awaiting.length) return null;
  return <div className="card card-pad border-gold/40">
    <div className="font-semibold">Matches waiting for a scorecard</div>
    <p className="text-[12px] text-mute">Enter the quick result on match night: fans see it at once. Points and Gold still come with the scorecard.</p>
    <div className="mt-2 divide-y divide-line/60">{awaiting.map(f => <Row key={f.id} f={f} q={Q[f.id]} done={reload} />)}</div>
  </div>;
}

function Row({ f, q, done }: { f: Fixture; q?: any; done: () => void }) {
  const { s09 } = useData();
  const [open, setOpen] = useState(false), [w, setW] = useState<string>(q?.winner || ''), [how, setHow] = useState(''), [potm, setPotm] = useState(q?.potm || ''), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const players = (s09?.teams || []).filter((t: any) => [f.a, f.b].map(x => x.toUpperCase().replace('GAINTS', 'GIANTS')).includes(String(t.name).toUpperCase().replace('GAINTS', 'GIANTS'))).flatMap((t: any) => (t.players || []).map((p: any) => p.name));
  const wName = w === f.a ? f.A.name : w === f.b ? f.B.name : '';
  const text = w === 'tie' ? 'Match tied' : w === 'nr' ? 'No result' : wName ? `${wName} won${how.trim() ? ' ' + how.trim().replace(/^won\s+/i, '') : ''}` : '';
  const save = async () => { setBusy(true); setMsg(''); try { await quick.set(f.id, w === 'tie' || w === 'nr' ? null : w, text, potm); setOpen(false); done(); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  return <div className="py-2">
    <div className="flex items-center gap-2"><span className="min-w-0 flex-1 text-[13.5px] text-sub">{dfmt(f.date)} · {f.A.name} v {f.B.name}{q && <b className="block text-[12.5px] text-gold">🏁 {q.text}{q.potm ? ` · POTM ${q.potm}` : ''}</b>}</span>
      <button className={q ? 'btn-ghost btn-sm' : 'btn-gold btn-sm'} onClick={() => setOpen(!open)}>{open ? 'Close' : q ? 'Change' : 'Enter result'}</button></div>
    {open && <div className="mt-2 space-y-2 rounded-xl bg-card2 p-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[[f.a, `${f.A.name} won`], [f.b, `${f.B.name} won`], ['tie', 'Tied'], ['nr', 'No result']].map(([k, l]) => <button key={k} type="button" onClick={() => setW(k)} className={`chip !h-auto min-h-9 !justify-center !py-1.5 text-center ${w === k ? '!border-gold !bg-gold/15 !text-gold' : ''}`}>{l}</button>)}</div>
      {wName && <input className="input" placeholder="Margin, e.g. by 5 wickets / by 12 runs" value={how} maxLength={60} onChange={e => setHow(e.target.value)} />}
      <input className="input" list={`potm-${f.id}`} placeholder="Player of the Match (optional)" value={potm} maxLength={60} onChange={e => setPotm(e.target.value)} />
      <datalist id={`potm-${f.id}`}>{players.map((n: string) => <option key={n} value={n} />)}</datalist>
      {text && <div className="text-[12.5px] text-sub">Fans will see: <b className="text-ink">{text}{potm.trim() ? ` · Player of the Match: ${potm.trim()}` : ''}</b></div>}
      <div className="flex gap-2"><button className="btn-gold btn-sm" disabled={busy || !text} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : null}{q ? 'Save change' : 'Publish result'}</button>
        {q && <button className="btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); try { await quick.clear(f.id); setOpen(false); done(); } catch (e: any) { setMsg(e.message); } setBusy(false); }}>Remove</button>}</div>
      {msg && <div className="text-[12.5px] text-red">{msg}</div>}
      {!q && <p className="text-[11.5px] text-mute">Publishing sends one alert to every fan. Changing it later does not send another.</p>}
    </div>}
  </div>;
}
