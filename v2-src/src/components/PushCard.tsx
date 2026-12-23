import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { push, PUSH } from '../lib/manage';

// Turn phone notifications on or off for this device.
export default function PushCard() {
  const [on, setOn] = useState<boolean | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  useEffect(() => { push.here().then(setOn).catch(() => setOn(false)); }, []);
  const iosNeedsApp = PUSH.ios && !PUSH.standalone();
  const enable = () => { setBusy(true); setMsg(null); push.enable().then(t => { setOn(true); setMsg({ t }); }).catch(e => setMsg({ t: e.message, bad: true })).finally(() => setBusy(false)); };
  return <div className="card card-pad space-y-2.5">
    <div className="flex items-center gap-3"><BellRing size={22} className={on ? 'text-gold' : 'text-mute'} /><div className="min-w-0 flex-1"><b className="block text-[14.5px]">Phone notifications</b><span className="text-[12px] text-mute">{on == null ? 'Checking…' : on ? 'On for this device ✓' : 'Off on this device'}</span></div>
      {on ? <button className="btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); await push.off().catch(() => { }); setOn(false); setMsg({ t: 'Notifications turned off on this device.' }); setBusy(false); }}>Turn off</button>
        : <button className="btn-gold btn-sm" disabled={busy || on == null} onClick={enable}>{busy ? 'Turning on…' : 'Turn on'}</button>}</div>
    {on && <button className="text-[12.5px] font-semibold text-sub underline" onClick={() => push.test().then(() => setMsg({ t: 'Test sent — it should arrive in a few seconds 📲' })).catch(e => setMsg({ t: e.message, bad: true }))}>Send me a test notification</button>}
    {!on && iosNeedsApp && <p className="text-[12px] text-mute">📱 On iPhone: tap <b>Share → Add to Home Screen</b>, open LCL from your Home Screen, then tap Turn on.</p>}
    <p className="text-[11.5px] text-mute">Match reminders, results, fantasy locks, gold and rewards — choose which ones below.</p>
    {msg && <p className={`text-[13px] ${msg.bad ? 'text-red' : 'text-gold'}`}>{msg.t}</p>}
  </div>;
}
