import { useState } from 'react';

// small bar chart with a tap/hover readout
export function MiniBars({ items, label, color }: { items: { v: number; t: string }[]; label: string; color: string }) {
  const [hi, setHi] = useState<number | null>(null);
  const max = Math.max(1, ...items.map(i => i.v));
  const total = items.reduce((s, i) => s + i.v, 0);
  const cur = hi != null ? items[hi] : null;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-[12.5px]"><span className="font-bold uppercase tracking-wider text-mute">{label}</span><span className="text-sub">{cur ? <><b className="text-ink">{cur.v}</b> · {cur.t}</> : <>Total <b className="text-ink">{total}</b> in {items.length} matches</>}</span></div>
      <div className="flex h-28 items-end gap-[3px]" onMouseLeave={() => setHi(null)}>
        {items.map((it, i) => <button key={i} type="button" aria-label={`${it.v} ${label.toLowerCase()}, ${it.t}`} onMouseEnter={() => setHi(i)} onFocus={() => setHi(i)} onClick={() => setHi(i)}
          className="group relative flex-1 h-full flex items-end"><span className="block w-full rounded-t-[4px] transition-all" style={{ height: `${Math.max(3, it.v / max * 100)}%`, background: color, opacity: hi == null || hi === i ? 1 : .35 }} /></button>)}
      </div>
    </div>
  );
}

// horizontal bar list
export function HBars({ rows }: { rows: { label: string; v: number; sub?: string }[] }) {
  const max = Math.max(1, ...rows.map(r => r.v));
  return <div className="space-y-2.5">{rows.map((r, i) => <div key={i}><div className="flex justify-between text-[13px]"><span className="truncate">{r.label}</span><span className="tabular-nums font-semibold">{r.v}{r.sub ? <span className="font-normal text-mute"> {r.sub}</span> : ''}</span></div><div className="mt-1 h-2 rounded-full bg-card2"><div className="h-2 rounded-full bg-gradient-to-r from-gold to-[#ffd98a]" style={{ width: `${r.v / max * 100}%` }} /></div></div>)}</div>;
}
