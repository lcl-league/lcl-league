import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { dfmt } from '../lib/format';
import { badgesOf, DEFAULT_BADGES, legacyApi, loadLegacy, type Badge, type LegacyData, type LPost } from '../lib/legacy';

// ---------- small pieces used on the home page and player profiles ----------
export function LegacyHomeCard(): ReactNode {
  const [p, setP] = useState<LPost[] | null>(null);
  useEffect(() => { legacyApi.pub().then(x => setP(x.posts)); }, []);
  if (!p?.length) return null;
  const top = p.find(x => x.featured) || p[0];
  return <Link to={top.kind === 'watch' ? '/legacy?tab=watch' : '/legacy'} className="card block p-4 hover:border-gold/60">
    <p className="text-[11px] font-bold uppercase tracking-wider text-gold">{top.kind === 'watch' ? '👀 History to watch' : top.featured ? '⭐ Achievement of the week' : '🚨 Breaking news'}</p>
    <b className="mt-1 block text-[15px]">{top.title}</b><span className="mt-1 inline-block text-[12px] font-semibold text-gold">Open the Legacy Hub →</span></Link>;
}
export function PlayerLegacy({ k }: { k: string }) {
  const [d, setD] = useState<LegacyData | null>(null), [defs, setDefs] = useState<Badge[]>(DEFAULT_BADGES);
  useEffect(() => { loadLegacy().then(setD).catch(() => { }); legacyApi.pub().then(x => x.settings.badges?.length && setDefs(x.settings.badges)); }, []);
  const p = d?.players[k]; if (!p) return null;
  const bs = badgesOf(p, defs); const fast = (p.fastest || []).filter(f => f.rank <= 3);
  if (!bs.length && !fast.length && !p.records?.length && !p.ms?.length) return null;
  return <div className="card space-y-3 p-4">
    <div className="flex items-center justify-between"><b className="text-[15px]">🏛️ Legacy</b><Link to="/legacy" className="text-[12px] font-semibold text-gold">Legacy Hub →</Link></div>
    {bs.length > 0 && <div className="flex flex-wrap gap-1.5">{bs.map(b => <span key={b.id} className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[12px] font-semibold">{b.icon} {b.name}</span>)}</div>}
    {fast.length > 0 && <div className="text-[12.5px]"><p className="font-semibold text-mute">Fastest ever</p>{fast.map((f, i) => <p key={i}>{f.rank === 1 ? '🥇' : f.rank === 2 ? '🥈' : '🥉'} {f.title} ({f.scope}) — {f.v} {f.unit}</p>)}</div>}
    {!!p.records?.length && <div className="text-[12.5px]"><p className="font-semibold text-mute">Records held</p>{p.records.slice(0, 6).map((r, i) => <p key={i}>📜 {r}</p>)}</div>}
    {!!p.ms?.length && <div className="text-[12.5px]"><p className="font-semibold text-mute">Career milestones</p><div className="mt-1 flex flex-wrap gap-1.5">{p.ms.slice(-12).reverse().map((m, i) => <span key={i} className="rounded-full border border-line px-2 py-0.5 text-[11.5px]">{m.label} · {dfmt(m.date)}</span>)}</div></div>}
    {!p.complete && <p className="text-[11px] text-mute">Some early matches only have totals, so this player is not in the fastest-ever rankings.</p>}
  </div>;
}
