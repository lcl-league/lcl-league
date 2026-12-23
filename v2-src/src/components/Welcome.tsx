import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { c4, rewards, visit } from '../lib/games';
import { mg, push } from '../lib/manage';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';

// Once per visit: pay any reward-pool share that is due, then show gifts from the LCL admin and pop-up notices.
type Pop = { kind: 'pool'; amount: number } | { kind: 'gift'; rows: { id: number; kind: string; coins: number; message: string | null }[] } | { kind: 'notice'; rows: { id: number; title: string; body: string; starts_at: string }[] };
export default function Welcome() {
  const [q, setQ] = useState<Pop[]>([]);
  const { isAdmin } = useAuth(), { s09 } = useData();
  // admins: copy new S09 fixtures from the website into predictions and fantasy (as the old games page did)
  useEffect(() => { if (!isAdmin || !s09 || sessionStorage.getItem('lcl.fsync')) return; sessionStorage.setItem('lcl.fsync', '1'); mg.syncFixtures(s09).catch(() => sessionStorage.removeItem('lcl.fsync')); }, [isAdmin, s09]);
  // keep this phone linked for notifications (only where the fan turned them on)
  useEffect(() => { push.sync(); }, []);
  useEffect(() => { if (sessionStorage.getItem('lcl.welcome')) return; sessionStorage.setItem('lcl.welcome', '1');
    (async () => { const out: Pop[] = [];
      await visit.celebrate().catch(() => 0);
      const got = await rewards.claim().catch(() => 0); if (got > 0) out.push({ kind: 'pool', amount: got });
      const gs = await visit.gifts().catch(() => []); if (gs.length) out.push({ kind: 'gift', rows: gs });
      const ns = (await visit.notices().catch(() => [])).filter(n => n.show); if (ns.length) out.push({ kind: 'notice', rows: ns });
      setQ(out); })(); }, []);
  const p = q[0]; if (!p) return null;
  const next = () => setQ(x => x.slice(1));
  const icon = (k: string) => k === 'birthday' ? '🎂' : k === 'anniversary' ? '💍' : '🎁';
  return createPortal(<div className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
    <div className="card max-h-[85vh] w-full max-w-sm overflow-y-auto p-5 text-center page-enter">
      {p.kind === 'pool' && <><div className="text-[54px] leading-none">🎁</div><h3 className="score mt-2 text-[26px] uppercase">Reward pool share!</h3><p className="mt-2 text-[14px] text-sub">Your share of a reward pool has arrived.</p><div className="score mt-3 text-[34px] text-gold">+🪙 {c4(p.amount)}</div><button className="btn-gold mt-4 w-full" onClick={next}>Great! 🙌</button></>}
      {p.kind === 'gift' && <>{p.rows.map(g => <div key={g.id} className="mb-4"><div className="text-[54px] leading-none">{icon(g.kind)}</div><h3 className="score mt-2 text-[24px] uppercase">{g.kind === 'birthday' ? 'Happy Birthday!' : g.kind === 'anniversary' ? 'Happy Anniversary!' : 'A gift for you!'}</h3>{g.message && <p className="mt-2 text-[14px] text-sub">{g.message}</p>}<div className="score mt-2 text-[30px] text-gold">+🪙 {c4(g.coins)}</div></div>)}
        <p className="text-[11.5px] text-mute">From the Legendary Cricket League family 🏏</p><button className="btn-gold mt-3 w-full" onClick={() => { visit.giftsSeen(p.rows.map(g => g.id)); next(); }}>Thank you! 🙏</button></>}
      {p.kind === 'notice' && (() => {
        // a link in a notice turns the card into a button that opens it (e.g. a player's YouTube channel)
        const URL_RE = /https?:\/\/[^\s)]+/;
        const go = (url: string) => { visit.noticeMark(p.rows.map(n => n.id), 'read'); window.open(url, '_blank', 'noopener'); next(); };
        const yt = (u: string) => /youtu\.?be/i.test(u);
        const first = p.rows.map(n => URL_RE.exec(n.body)?.[0]).find(Boolean);
        return <><h3 className="score text-[24px] uppercase">🔔 From the LCL team</h3><div className="mt-3 space-y-3 text-left">{p.rows.map(n => { const url = URL_RE.exec(n.body)?.[0]; const body = url ? n.body.replace(url, '').replace(/\n{3,}/g, '\n\n').trim() : n.body;
          const inner = <><b className="text-[14.5px]">{n.title}</b>{body && <p className="mt-1 whitespace-pre-wrap text-[13.5px] text-sub">{body}</p>}
            {url && <span className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-bold ${yt(url) ? 'bg-[#ff0000] text-white' : 'bg-gold text-[#1a1200]'}`}>{yt(url) ? '▶ Open on YouTube' : 'Open link ↗'}</span>}
            <span className="mt-1 block text-[11px] text-mute">{new Date(n.starts_at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></>;
          return url ? <button key={n.id} type="button" onClick={() => go(url)} className="block w-full rounded-xl bg-card2 p-3 text-left ring-gold/60 transition hover:ring-2">{inner}</button> : <div key={n.id} className="rounded-xl bg-card2 p-3">{inner}</div>; })}</div>
        <div className="mt-4 grid grid-cols-2 gap-2"><button className="btn-ghost btn-sm" onClick={() => { visit.noticeMark(p.rows.map(n => n.id), 'later'); next(); }}>Remind me later</button>{first ? <button className="btn-gold btn-sm" onClick={() => go(first)}>{yt(first) ? '▶ Subscribe' : 'Open ↗'}</button> : <button className="btn-gold btn-sm" onClick={() => { visit.noticeMark(p.rows.map(n => n.id), 'read'); next(); }}>Got it ✓</button>}</div></>; })()}
    </div></div>, document.body);
}
