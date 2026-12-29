import { busyPage } from '../lib/popups';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useMyLink } from './PlayerLink';

// Reminds members who haven't linked their player profile yet — once a day, until they send a link request.
// "I'm not an LCL player" stops it for good on this phone.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export default function LinkNudge() {
  const { session, isAdmin, profile } = useAuth();
  const { link, ready } = useMyLink();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const uid = session?.user?.id || '';
  const kDay = `lcl.linknudge.day.${uid}`, kNo = `lcl.linknudge.no.${uid}`;
  useEffect(() => {
    if (!uid || !ready || link === undefined) return;                        // not signed in / links not installed
    if (link && link.status !== 'rejected') return;                          // linked, or request waiting for approval
    const lp = (profile as any)?.lcl_player; if (lp === false || lp === null) return;   // a fan, or the sign-in question (PlayerGate) handles it
    try { if (localStorage.getItem(kNo) || localStorage.getItem(kDay) === today()) return; } catch { return; }
    let t = 0;
    const tryOpen = () => { if (busyPage() || document.querySelector('[role="dialog"][aria-modal="true"]')) { t = window.setTimeout(tryOpen, 2500); return; } try { localStorage.setItem(kDay, today()); } catch { /* */ } setOpen(true); };
    t = window.setTimeout(tryOpen, 2500);
    return () => clearTimeout(t);
  }, [uid, ready, link, (profile as any)?.lcl_player]);
  if (!open) return null;
  const close = () => setOpen(false);
  return createPortal(<div className="fixed inset-0 z-[85] grid place-items-center bg-black/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="ln-title" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="card w-full max-w-sm overflow-hidden text-center page-enter">
      <div className="bg-gradient-to-br from-gold/25 to-transparent px-5 pb-3 pt-6"><div className="text-[46px] leading-none">🔗🏏</div>
        <h2 id="ln-title" className="mt-2 font-disp text-[27px] font-bold uppercase leading-tight">Link your player profile</h2>
        <p className="mt-1 text-[13.5px] text-sub">{link?.status === 'rejected' ? 'Your last request wasn’t approved — please pick your player again.' : 'Are you an LCL player? Connect your account to your player in one minute.'}</p></div>
      <ul className="space-y-2 px-5 py-3 text-left text-[13.5px]">
        <li>🔔 Match-day alerts for <b>your</b> matches</li>
        <li>🧠 Take part in the LCL <b>Quiz</b> Night and win Gold</li>
        <li>📸 Update your own photo and details</li>
      </ul>
      <div className="space-y-2 px-5 pb-5">
        <button className="btn-gold w-full" onClick={() => { close(); nav('/profile'); setTimeout(() => document.querySelector('input[placeholder="Type your player name"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 900); }}>Link my profile now</button>
        <button className="btn-ghost w-full" onClick={close}>Later</button>
        {!isAdmin && <button className="text-[12px] text-mute underline" onClick={() => { try { localStorage.setItem(kNo, '1'); } catch { /* */ } close(); }}>I’m not an LCL player — don’t ask again</button>}
      </div>
    </div>
  </div>, document.body);
}
