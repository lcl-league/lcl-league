import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X, MoreVertical, PlusSquare } from 'lucide-react';
import { LOGO } from './ui';

// "Install LCL app": Android/desktop Chrome get the real install prompt (caught by pwa.js);
// iPhone gets the two Safari steps; everything else gets the browser-menu step.
const standalone = () => { try { return matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true; } catch { return false; } };
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const SNOOZE = 'lcl2.installSnooze';

export function useInstall() {
  const [prompt, setPrompt] = useState<any>(() => (window as any).__lclInstall || null);
  const [installed, setInstalled] = useState(standalone);
  useEffect(() => {
    const on = () => setPrompt((window as any).__lclInstall || null);
    const done = () => { setInstalled(true); setPrompt(null); };
    document.addEventListener('lcl-installable', on); window.addEventListener('appinstalled', done);
    return () => { document.removeEventListener('lcl-installable', on); window.removeEventListener('appinstalled', done); };
  }, []);
  return { prompt, installed, ios: isIOS() };
}

function Steps({ ios, onClose }: { ios: boolean; onClose: () => void }) {
  return createPortal(<div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-3 sm:items-center" onClick={onClose}>
    <div className="card card-pad w-full max-w-sm space-y-4" onClick={e => e.stopPropagation()}>
      <div className="flex items-center gap-3"><img src={LOGO} alt="" className="h-12 w-12 rounded-xl" /><div className="flex-1"><div className="font-disp text-[22px] font-bold uppercase leading-none">Install LCL</div><div className="text-[12.5px] text-mute">Opens from your home screen like an app</div></div><button onClick={onClose} aria-label="Close" className="text-mute"><X size={20} /></button></div>
      {ios ? <ol className="space-y-3 text-[14px]">
        <li className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold/15 font-bold text-gold">1</span><span>In Safari, tap the <b>Share</b> button <Share size={16} className="inline text-blue" /> at the bottom.</span></li>
        <li className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold/15 font-bold text-gold">2</span><span>Scroll down and tap <b>Add to Home Screen</b> <PlusSquare size={16} className="inline" />.</span></li>
        <li className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold/15 font-bold text-gold">3</span><span>Tap <b>Add</b>. Open LCL from the new icon to get match alerts.</span></li>
      </ol> : <ol className="space-y-3 text-[14px]">
        <li className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold/15 font-bold text-gold">1</span><span>Open the browser menu <MoreVertical size={16} className="inline" /> (top right).</span></li>
        <li className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold/15 font-bold text-gold">2</span><span>Tap <b>Install app</b> or <b>Add to Home screen</b>.</span></li>
      </ol>}
      <button className="btn-gold w-full" onClick={onClose}>Got it</button>
    </div>
  </div>, document.body);
}

export function InstallButton({ className = '', label = 'Install LCL app' }: { className?: string; label?: string }) {
  const { prompt, installed, ios } = useInstall();
  const [help, setHelp] = useState(false);
  if (installed) return null;
  const go = async () => { if (prompt) { prompt.prompt(); try { await prompt.userChoice; } catch { /* */ } (window as any).__lclInstall = null; } else setHelp(true); };
  return <>
    <button onClick={go} className={className}><Download size={18} />{label}</button>
    {help && <Steps ios={ios} onClose={() => setHelp(false)} />}
  </>;
}

// Home page banner, shown until installed or closed (comes back after 14 days)
export function InstallBanner() {
  const { prompt, installed, ios } = useInstall();
  const [hide, setHide] = useState(() => { try { return Date.now() < +(localStorage.getItem(SNOOZE) || 0); } catch { return false; } });
  const [help, setHelp] = useState(false);
  const mobile = typeof window !== 'undefined' && (matchMedia('(pointer: coarse)').matches || window.innerWidth < 768);
  if (installed || hide || (!mobile && !prompt)) return null;
  const close = () => { try { localStorage.setItem(SNOOZE, String(Date.now() + 14 * 864e5)); } catch { /* */ } setHide(true); };
  const go = async () => { if (prompt) { prompt.prompt(); try { const c = await prompt.userChoice; if (c?.outcome === 'accepted') setHide(true); } catch { /* */ } } else setHelp(true); };
  return <>
    <div className="card flex items-center gap-3 border-gold/40 bg-gold/10 p-3">
      <img src={LOGO} alt="" className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1"><div className="text-[14px] font-semibold">Get the LCL app</div><div className="text-[12px] text-sub">One tap from your home screen, with match alerts.</div></div>
      <button className="btn-gold btn-sm shrink-0" onClick={go}><Download size={14} />Install</button>
      <button className="shrink-0 text-mute" onClick={close} aria-label="Not now"><X size={18} /></button>
    </div>
    {help && <Steps ios={ios} onClose={() => setHelp(false)} />}
  </>;
}
