import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { bannerStyle, bubbleStyle, frameStyle, KINDS, looks, nameStyle, useCatalog, type Showcase } from '../lib/looks';
import { Avatar } from './ui';

// A player's page: the looks and collection of the member linked to that player (if he shows it)
export function PlayerShowcase({ p }: { p: any }) {
  const [S, setS] = useState<Showcase | undefined>(undefined); const C = useCatalog();
  useEffect(() => { looks.showcase(p.key).then(setS).catch(() => setS(null)); }, [p.key]);
  if (!S || !C || (!S.items.length && !Object.values(S.worn || {}).some(Boolean))) return null;
  const it = (k?: string | null) => C.find(c => c.item === k);
  const w = S.worn || {};
  return <div className="card overflow-hidden">
    <div className="h-16" style={bannerStyle(it(w.banner)?.meta) || { background: 'linear-gradient(135deg,rgb(var(--card2)),rgb(var(--card)))' }} />
    <div className="flex gap-3 px-4"><span className="relative z-10 -mt-7 shrink-0 self-start rounded-full" style={frameStyle(it(w.frame)?.meta)}><Avatar p={p} size={58} /></span>
      <div className="min-w-0 pt-2"><b className="block truncate text-[16px]" style={nameStyle(it(w.color)?.meta)}>{S.name} {it(w.badge)?.meta?.emoji || ''}</b>
        {w.title && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-gold">{it(w.title)?.name}</span>}</div></div>
    <div className="p-4 pt-3">
      <div className="eyebrow">✨ {S.me ? 'Your' : `${S.name.split(' ')[0]}'s`} collection · {S.items.length} item{S.items.length === 1 ? '' : 's'}</div>
      {S.show || S.me ? <div className="mt-2 flex flex-wrap gap-1.5">{S.items.map(k => { const c = it(k); if (!c) return null; const ic = KINDS.find(x => x.k === c.kind)?.icon;
        return <span key={k} className="inline-flex items-center gap-1 rounded-full bg-card2 px-2.5 py-1 text-[12px]" style={c.kind === 'bubble' ? bubbleStyle(c.meta) : undefined}>{c.kind === 'badge' ? c.meta.emoji : ic} <span style={c.kind === 'color' ? nameStyle(c.meta) : undefined}>{c.name}</span></span>; })}</div>
        : <p className="mt-1 text-[12.5px] text-mute">Keeps the collection private.</p>}
      <p className="mt-2 text-[11.5px] text-mute">{S.me ? <>{S.show ? 'Everyone can see this. ' : 'Only you see this list. '}<Link to="/spend?tab=mine" className="text-gold">Manage my items ›</Link></> : <><Link to="/spend" className="text-gold">Gold shop ›</Link> · send a gift or offer a trade there.</>}</p>
    </div></div>;
}
