import { gapClashes, gapFor, hrs, MIN_GAP_H, type Fx } from '../lib/schedule';

const nice = (t: string) => t.replace(/\b\w+/g, w => w[0] + w.slice(1).toLowerCase());
const when = (n: number) => new Date(n).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// warning under a date box: this team already plays within 23 hours
export function GapWarn({ m, list }: { m: { id?: string; a: string; b: string; at: number }; list: Fx[] }) {
  const c = gapFor(m, list);
  if (!c.length) return null;
  return <div className="mt-1 rounded-lg border border-red/40 bg-red/10 px-2.5 py-1.5 text-[12.5px] font-semibold text-red">⏱️ Less than {MIN_GAP_H} hours between matches:
    {c.slice(0, 3).map((x, i) => <div key={i} className="font-normal">{nice(x.team)} also plays {nice(x.f.a)} v {nice(x.f.b)} on {when(x.f.at)} ({hrs(x.h)} apart)</div>)}</div>;
}

// admins: the whole schedule checked at once
export function GapCheck({ list }: { list: Fx[] }) {
  const c = gapClashes(list.filter(f => f.at > Date.now() - 864e5));
  return <div className={`card card-pad text-[13px] ${c.length ? 'border-red/50' : ''}`}><div className="eyebrow">⏱️ Schedule gap check · at least {MIN_GAP_H} hours between a team's matches</div>
    {!c.length ? <p className="mt-1 text-pitch">✓ Every upcoming fixture is at least {MIN_GAP_H} hours after the same team's previous match.</p>
      : <div className="mt-2 space-y-1.5">{c.map((x, i) => <div key={i} className="rounded-xl bg-red/10 px-3 py-2"><b>{nice(x.team)}</b> — only <b className="text-red">{hrs(x.h)}</b> between {nice(x.a.a)} v {nice(x.a.b)} ({when(x.a.at)}) and {nice(x.b.a)} v {nice(x.b.b)} ({when(x.b.at)})</div>)}</div>}</div>;
}
