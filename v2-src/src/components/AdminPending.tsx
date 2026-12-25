import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
import { sb } from '../lib/supabase';
import { useAuth } from '../lib/auth';

// Admins only: a pop-up whenever members are waiting for an admin (link requests, profile updates, feedback,
// Arena reports, quiz answer reports…), and a small bell chip until everything is handled (supabase/dec25f.sql).
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
type Item = { k: string; n: number; at: string; label: string; go: string };
const K = 'lcl.admin.pending.seen', SNOOZE = 'lcl.admin.pending.snooze';
const PL: Record<string, string> = { links: 'Player link requests', edits: 'Profile / photo updates', same: '"Same player?" answers', feedback: 'New feedback messages', arena: 'Arena reports', disputed: 'Challenges to decide', quiz: 'Quiz answer reports' };
const sig = (L: Item[]) => L.map(x => `${x.k}:${x.n}:${x.at}`).join('|');

export function AdminPending() {
  const { isAdmin } = useAuth(); const loc = useLocation();
  const [L, setL] = useState<Item[]>([]), [pop, setPop] = useState(false); const busy = useRef(false);
  const load = async () => {
    if (busy.current) return; busy.current = true;
    try {
      const r: Item[] = TEST ? [{ k: 'links', n: 1, at: new Date().toISOString(), label: 'Player link request', go: '/admin?go=links' }, { k: 'feedback', n: 2, at: new Date().toISOString(), label: 'New feedback', go: '/admin?go=feedback' }]
        : await sb.rpc('admin_pending').then(x => (x.error ? [] : (x.data as any) || []));
      setL(r);
      let seen = '', snooze = 0; try { seen = localStorage.getItem(K) || ''; snooze = +(localStorage.getItem(SNOOZE) || 0); } catch { /* */ }
      // pop up for anything new, or again after a 2-hour snooze if it's still waiting
      if (r.length && (sig(r) !== seen || Date.now() > snooze)) setPop(true);
    } finally { busy.current = false; }
  };
  useEffect(() => {
    if (!isAdmin) return;
    load(); const iv = setInterval(load, 90_000); const f = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', f); return () => { clearInterval(iv); document.removeEventListener('visibilitychange', f); };
  }, [isAdmin]);
  useEffect(() => { if (isAdmin && loc.pathname === '/admin') setTimeout(load, 4000); }, [loc.pathname]);
  if (!isAdmin || !L.length) return null;
  const onAdmin = loc.pathname === '/admin';
  const total = L.reduce((a, x) => a + x.n, 0);
  const later = () => { try { localStorage.setItem(K, sig(L)); localStorage.setItem(SNOOZE, String(Date.now() + 2 * 3600e3)); } catch { /* */ } setPop(false); };
  return <>
    {(!pop || onAdmin) && <button onClick={() => onAdmin ? document.getElementById('a-' + (L[0]?.go.split('go=')[1] || 'links'))?.scrollIntoView({ behavior: 'smooth' }) : setPop(true)} className="fixed left-1/2 top-[66px] z-[70] -translate-x-1/2 rounded-full border border-red/60 bg-red px-3.5 py-1.5 text-[12.5px] font-bold text-white shadow-lg" aria-label="Admin tasks waiting">
      <Bell size={13} className="-mt-0.5 mr-1 inline" />{total} waiting for an admin</button>}
    {pop && !onAdmin && <div role="dialog" aria-modal="true" aria-label="Waiting for an admin" className="fixed inset-0 z-[95] grid place-items-center bg-black/65 p-4 backdrop-blur-sm" onClick={later}>
      <div className="w-full max-w-sm rounded-3xl border border-line bg-card p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between"><div><div className="text-[11px] font-bold uppercase tracking-widest text-red">Admins only</div><b className="text-[19px]">🔔 {total} waiting for you</b></div>
          <button aria-label="Close" onClick={later} className="text-mute"><X size={20} /></button></div>
        <div className="mt-3 space-y-2">{L.map(x => <Link key={x.k} to={x.go} onClick={() => { later(); }} className="flex items-center gap-3 rounded-xl bg-card2 px-3 py-2.5 hover:bg-gold/15">
          <span className="grid h-8 min-w-8 place-items-center rounded-full bg-red px-2 text-[13px] font-bold text-white">{x.n}</span>
          <span className="min-w-0 flex-1 text-[14px] font-semibold">{x.n > 1 ? PL[x.k] || x.label : x.label}<span className="block text-[11.5px] font-normal text-mute">latest {new Date(x.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></span>
          <span className="text-gold">›</span></Link>)}</div>
        <div className="mt-4 flex gap-2"><Link to="/admin" onClick={later} className="btn-gold flex-1">Open admin page</Link><button className="btn-ghost" onClick={later}>Later</button></div>
        <p className="mt-2 text-[11px] text-mute">Only admins see this. It comes back when something new arrives, or in 2 hours if it's still waiting.</p>
      </div></div>}
  </>;
}
