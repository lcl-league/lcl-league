import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BellRing, Share2, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { push, PUSH } from '../lib/manage';
import { useMyPlayer } from './MyPlayer';
import { R } from '../lib/root';

const SITE = 'https://lcl-league.github.io/lcl-league/';

// Profile: how complete is my LCL profile, and what to do next
export function ProfileBoost() {
  const { profile, photo } = useAuth(); const { link, p } = useMyPlayer(); const [pushOn, setPushOn] = useState<boolean | null>(null);
  useEffect(() => { push.here().then(setPushOn).catch(() => setPushOn(false)); }, []);
  if (!profile) return null;
  const steps: [boolean, string, string, string][] = [
    [!!p, '🔗 Link your player profile', link?.status === 'pending' ? 'Waiting for an admin to approve' : 'Unlocks the Challenge Arena, Quiz and your own stats', '/profile?go=link'],
    [!!(photo || (p as any)?.photo), '📸 Add your photo', 'Tap your picture at the top of this page', '/profile'],
    [!!profile.team, '🛡️ Pick your favourite team', 'For match-day alerts and fan wars', '/settings'],
    [pushOn === true, '🔔 Turn on phone alerts', 'Match reminders, challenges and results', '/profile?go=push'],
  ];
  const done = steps.filter(s => s[0]).length, pc = Math.round(done / steps.length * 100);
  const share = `🏏 Join me on the LCL website — scores, stats, predictions, fantasy, quiz and the new 🔥 Challenge Arena!\n${SITE}`;
  return <div className="card card-pad space-y-3">
    {pc < 100 && <>
      <div className="flex items-center justify-between"><b className="text-[14.5px]">Your profile is {pc}% complete</b><span className="text-[12px] text-mute">{done}/{steps.length}</span></div>
      <div className="h-2 rounded-full bg-card2"><div className="h-2 rounded-full bg-gold" style={{ width: `${pc}%` }} /></div>
      <div className="space-y-1.5">{steps.filter(s => !s[0]).map(([, t, d, to]) => <Link key={t} to={to} className="flex items-center gap-3 rounded-xl bg-card2 px-3 py-2 hover:bg-gold/15"><span className="min-w-0 flex-1"><b className="block text-[13.5px]">{t}</b><span className="text-[11.5px] text-mute">{d}</span></span><span className="text-gold">›</span></Link>)}</div>
    </>}
    <div className={`flex items-center gap-3 ${pc < 100 ? 'border-t border-line pt-3' : ''}`}><Share2 size={20} className="text-gold" /><span className="min-w-0 flex-1"><b className="block text-[13.5px]">Invite a friend or family member</b><span className="text-[11.5px] text-mute">They can follow scores, predict and play the quiz</span></span>
      <a className="btn-gold btn-sm" href={'https://wa.me/?text=' + encodeURIComponent(share)} target="_blank" rel="noreferrer">💬 Invite</a></div>
  </div>;
}

// once a week: members without phone alerts on this device get a friendly prompt
export function PushNudge() {
  const { profile } = useAuth(); const loc = useLocation(); const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const K = 'lcl.pushnudge.at';
  useEffect(() => {
    if (!profile) return;
    let last = 0; try { last = +(localStorage.getItem(K) || 0); } catch { /* */ }
    if (Date.now() - last < 7 * 864e5) return;
    if (PUSH.perm() === 'denied') return;
    const t = setTimeout(() => push.here().then(on => { if (!on && document.visibilityState === 'visible') setShow(true); }).catch(() => { }), 25000);
    return () => clearTimeout(t);
  }, [profile?.id]);
  if (!show || /^\/(profile|settings|admin)/.test(loc.pathname)) return null;
  const close = () => { try { localStorage.setItem(K, String(Date.now())); } catch { /* */ } setShow(false); };
  const iosApp = PUSH.ios && !PUSH.standalone();
  const on = () => { setBusy(true); setMsg(''); push.enable().then(t => { setMsg(t); setTimeout(close, 1800); }).catch(e => setMsg(e.message)).finally(() => setBusy(false)); };
  return <div className="fixed inset-x-3 bottom-[84px] z-[60] mx-auto max-w-md rounded-2xl border border-gold/50 bg-card p-3.5 shadow-2xl">
    <div className="flex items-start gap-3"><BellRing size={24} className="mt-0.5 shrink-0 text-gold" />
      <div className="min-w-0 flex-1"><b className="block text-[14.5px]">Don't miss a match!</b><span className="text-[12.5px] text-sub">Turn on phone alerts for match reminders, results and challenges. You choose which ones.</span></div>
      <button aria-label="Close" onClick={close} className="text-mute"><X size={18} /></button></div>
    <div className="mt-2.5 flex gap-2">{iosApp ? <Link to="/profile?go=push" onClick={close} className="btn-gold flex-1">📱 How to on iPhone</Link> : <button className="btn-gold flex-1" disabled={busy} onClick={on}>{busy ? 'Turning on…' : '🔔 Turn on alerts'}</button>}
      <button className="btn-ghost" onClick={close}>Not now</button></div>
    {msg && <p className="mt-1.5 text-[12.5px] text-gold">{msg}</p>}
  </div>;
}
export const _r = R;
