import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { REASON } from '../lib/games';
import { dfmt } from '../lib/format';
import { goldReport } from '../lib/more';
import { Section } from './ui';

// Admins: where Gold comes from and where it goes, who holds the most, top inviters, and quiet new accounts holding Gold.
export default function GoldReport() {
  const [days, setDays] = useState(30), [R, setR] = useState<any>(null), [open, setOpen] = useState(false), [err, setErr] = useState('');
  useEffect(() => { if (!open) return; setR(null); goldReport(days).then(setR).catch(e => setErr(e.message)); }, [open, days]);
  const c = (n: number) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 1 });
  const lab = (r: string) => (REASON as any)[r] || ({ support: '📣 Team support', shop: '✨ Profile looks', contest: '⚔️ Battle entry' } as any)[r] || r;
  return <Section title="🪙 Gold report" eyebrow="Admins" action={<button className="btn-ghost btn-sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>}>
    {!open ? <div className="card card-pad text-[13px] text-mute">How much Gold exists, where it came from, where it was spent, and accounts worth a look.</div>
      : err ? <div className="card card-pad text-[13px] text-red">{err}</div>
      : R === undefined ? <div className="card card-pad text-[13px] text-mute">Run <b>dec23_more.sql</b> in Supabase first.</div>
      : !R ? <div className="card card-pad"><Loader2 className="animate-spin" /></div>
      : <div className="space-y-3">
        <div className="flex gap-1">{[7, 30, 90].map(d => <button key={d} className={`chip !h-8 ${days === d ? '!border-gold !text-gold' : ''}`} onClick={() => setDays(d)}>Last {d} days</button>)}</div>
        <div className="grid grid-cols-3 gap-2">
          <div className="card p-3"><div className="score text-[24px] text-gold">{c(R.circulation)}</div><div className="text-[11px] uppercase text-mute">Gold held now</div></div>
          <div className="card p-3"><div className="score text-[24px] text-pitch">+{c(R.by_reason.reduce((a: number, r: any) => a + +r.in, 0))}</div><div className="text-[11px] uppercase text-mute">Created ({days} d)</div></div>
          <div className="card p-3"><div className="score text-[24px] text-red">−{c(R.by_reason.reduce((a: number, r: any) => a + +r.out, 0))}</div><div className="text-[11px] uppercase text-mute">Spent ({days} d)</div></div>
        </div>
        <div className="card overflow-hidden"><table className="tbl"><thead><tr><th className="l">Reason</th><th>In</th><th>Out</th><th>Times</th></tr></thead><tbody>{R.by_reason.map((r: any) => <tr key={r.reason}><td className="l">{lab(r.reason)}</td><td className="text-pitch">{+r.in ? '+' + c(r.in) : '–'}</td><td className="text-red">{+r.out ? '−' + c(r.out) : '–'}</td><td>{r.n}</td></tr>)}</tbody></table></div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="card p-3"><b className="text-[13px]">Biggest balances</b>{R.top.map((t: any, i: number) => <div key={i} className="mt-1 flex justify-between text-[13px]"><span className="truncate">{i + 1}. {t.name}</span><span className="text-gold">🪙{c(t.coins)}</span></div>)}</div>
          <div className="card p-3"><b className="text-[13px]">Top inviters ({days} d)</b>{R.inviters.length ? R.inviters.map((t: any, i: number) => <div key={i} className="mt-1 flex justify-between text-[13px]"><span className="truncate">{t.name}</span><span className="text-sub">{t.invited} invited · {t.rewarded} rewarded</span></div>) : <div className="mt-1 text-[12.5px] text-mute">No invites.</div>}</div>
        </div>
        <div className="card p-3"><b className="text-[13px]">New accounts holding Gold that never predicted or made a team</b><p className="text-[11.5px] text-mute">Could be extra accounts collecting free Gold. Check them in Management → Members.</p>
          {R.quiet.length ? R.quiet.map((t: any, i: number) => <div key={i} className="mt-1 flex justify-between text-[13px]"><span className="truncate">{t.name} · joined {dfmt(t.joined)}</span><span className="text-gold">🪙{c(t.coins)}</span></div>) : <div className="mt-1 text-[12.5px] text-mute">None — good.</div>}</div>
      </div>}
  </Section>;
}
