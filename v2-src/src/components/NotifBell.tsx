import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api, type Notif } from '../lib/supabase';

// The bell in the top bar: tap for the latest alerts, with "Mark all read" right there.
export default function NotifBell({ unread }: { unread: number }) {
  const [open, setOpen] = useState(false), [list, setList] = useState<Notif[] | null>(null), [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; api.notifs(6).then(setList).catch(() => setList([]));
    const out = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc); };
  }, [open]);
  const allRead = async () => { setBusy(true); try { await api.notifMark(null, 'read'); setList(l => (l || []).map(n => ({ ...n, read: true }))); window.dispatchEvent(new Event('lcl:notifs')); } finally { setBusy(false); } };
  const ago = (t: string) => { const m = Math.round((Date.now() - Date.parse(t)) / 6e4); return m < 1 ? 'now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  return <div ref={box} className="relative">
    <button onClick={() => setOpen(!open)} aria-expanded={open} className="relative grid h-10 w-10 place-items-center rounded-xl text-sub hover:bg-card2" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
      <Bell size={20} />{unread > 0 && <span className="absolute right-1 top-1 grid min-w-[18px] h-[18px] place-items-center rounded-full bg-red px-1 text-[10px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && <div className="fixed inset-x-2 top-[calc(62px+var(--sat))] z-[60] overflow-hidden rounded-2xl border border-line bg-card shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[360px]">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <b className="text-[14px]">Notifications{unread ? ` · ${unread} unread` : ''}</b>
        <button className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-gold hover:bg-card2 disabled:opacity-50" disabled={busy || !(list || []).some(n => !n.read) && !unread} onClick={allRead}><CheckCheck size={16} />Mark all read</button>
      </div>
      <div className="max-h-[55vh] overflow-y-auto">
        {list === null ? <div className="p-4 text-[13px] text-mute">Loading…</div> : !list.length ? <div className="p-4 text-[13px] text-mute">No notifications yet.</div>
          : list.map(n => <Link key={n.id} to="/notifications" onClick={() => setOpen(false)} className={`block border-b border-line/60 px-4 py-2.5 hover:bg-card2 ${n.read ? '' : 'bg-gold/5'}`}>
            <span className="flex items-start gap-2"><span className="min-w-0 flex-1"><span className={`block truncate text-[13.5px] ${n.read ? 'font-medium text-sub' : 'font-bold'}`}>{n.title}</span><span className="block truncate text-[12px] text-mute">{n.body}</span></span>
              {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold" />}</span>
            <span className="text-[11px] text-mute">{ago(n.created_at)}</span></Link>)}
      </div>
      <Link to="/notifications" onClick={() => setOpen(false)} className="block py-3 text-center text-[13.5px] font-semibold text-gold hover:bg-card2">See all notifications ›</Link>
    </div>}
  </div>;
}
