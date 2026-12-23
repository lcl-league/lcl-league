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
    {on && <button className="text-[12.5px] font-semibold text-sub underline" onClick={() => push.test().then(t => setMsg({ t })).catch(e => setMsg({ t: e.message, bad: true }))}>Send me a test notification</button>}
    {!on && PUSH.ios && <IphoneGuide installed={!iosNeedsApp} />}
    <p className="text-[11.5px] text-mute">Match reminders, results, fantasy locks, gold and rewards — choose which ones below.</p>
    {msg && <p className={`text-[13px] ${msg.bad ? 'text-red' : 'text-gold'}`}>{msg.t}</p>}
  </div>;
}

// iPhone: notifications only work from the Home Screen app (iOS 16.4 or later), opened from Safari
function IphoneGuide({ installed }: { installed: boolean }) {
  const ua = navigator.userAgent, v = /OS (\d+)_(\d+)/.exec(ua), old = v ? +v[1] < 16 || (+v[1] === 16 && +v[2] < 4) : false;
  const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|CriOS|FxiOS|EdgiOS/i.test(ua);
  const steps: [string, string, boolean][] = [
    ['🧭', 'Open this page in Safari', !inApp],
    ['⬆️', 'Tap the Share button at the bottom of Safari', installed],
    ['➕', 'Choose “Add to Home Screen”, then “Add”', installed],
    ['📱', 'Close Safari and open LCL from its new Home Screen icon', installed],
    ['🔔', 'Tap “Turn on” above, then “Allow”', false],
    ['✅', 'Tap “Send me a test notification” to check it works', false]];
  return <div className="rounded-xl bg-card2 p-3">
    <b className="text-[13px]">📱 iPhone: 6 quick steps</b>
    {old && <p className="mt-1 text-[12px] text-red">This iPhone needs iOS 16.4 or newer for notifications. Update it in Settings → General → Software Update.</p>}
    {inApp && <p className="mt-1 text-[12px] text-gold">You opened LCL inside another app. Tap ••• or the compass icon and choose “Open in Safari” first.</p>}
    <ol className="mt-2 space-y-1.5">{steps.map(([i, t, done], k) => <li key={k} className={`flex items-center gap-2.5 text-[13px] ${done ? 'text-mute line-through' : ''}`}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-card text-[14px]">{i}</span><span><b className="mr-1">{k + 1}.</b>{t}</span></li>)}</ol>
  </div>;
}
