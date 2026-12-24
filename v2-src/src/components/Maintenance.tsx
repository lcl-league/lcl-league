import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { R } from '../lib/root';
import { useMyLink } from './PlayerLink';

// Planned maintenance inside the app (data/maintenance.json with "app": true).
// Admins use everything. Members: only the pages in "allow" stay open (Challenge Arena and the profile page,
// where a member who isn't linked yet can ask to link). Everything else shows the maintenance screen.
type Cfg = { from: string; to: string; cancelled?: boolean; app?: boolean; title?: string; message?: string; message_ml?: string; wish?: string; wish_ml?: string; allow?: string[] };
let cfgP: Promise<Cfg | null> | null = null;
const loadCfg = () => (cfgP ||= fetch(R + 'data/maintenance.json?t=' + Math.floor(Date.now() / 60000), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null));
export function useMaint() {
  const [c, setC] = useState<Cfg | null>(null), [now, setNow] = useState(Date.now());
  useEffect(() => { loadCfg().then(setC); const iv = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(iv); }, []);
  const on = !!c && c.app && !c.cancelled && now >= Date.parse(c.from) && now < Date.parse(c.to);
  return { cfg: c, on, left: c ? Date.parse(c.to) - now : 0 };
}
const hms = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')); };
const istTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function Snow() {
  return <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">{Array.from({ length: 18 }, (_, i) =>
    <span key={i} className="lcl-snow absolute text-white/70" style={{ left: `${(i * 53) % 100}%`, top: '-20px', fontSize: 8 + (i * 7) % 12, animationDelay: `${(i * 0.7) % 9}s`, animationDuration: `${8 + (i * 3) % 7}s` }}>❄</span>)}</div>;
}

function Countdown({ left }: { left: number }) {
  const [h, m, s] = hms(left);
  return <div className="flex justify-center gap-2">{[[h, 'HOURS'], [m, 'MIN'], [s, 'SEC']].map(([v, l]) =>
    <div key={l} className="min-w-[78px] rounded-2xl border border-white/15 bg-white/10 px-3 py-2"><div className="score text-[34px] leading-none text-white">{v}</div><div className="mt-1 text-[10px] font-bold tracking-widest text-white/60">{l}</div></div>)}</div>;
}

// full screen for closed pages
export function MaintScreen({ cfg, left, linked }: { cfg: Cfg; left: number; linked: boolean }) {
  return <div className="relative -mx-3 -mt-4 min-h-[calc(100dvh-140px)] overflow-hidden bg-gradient-to-b from-[#0a1a3a] via-[#0b1230] to-[#14081f] px-5 pb-28 pt-10 text-center text-white sm:-mx-5">
    <Snow />
    <div className="relative mx-auto max-w-md space-y-5">
      <div className="text-[64px] leading-none">🎄</div>
      <h1 className="font-display text-[30px] font-black uppercase leading-tight text-[#f5c542]">{cfg.wish || 'Merry Christmas!'}</h1>
      <p className="text-[16px] font-semibold">{cfg.wish_ml || 'LCL കുടുംബത്തിന്റെ ക്രിസ്മസ് ആശംസകൾ 🎁'}</p>
      <p className="text-[14.5px] leading-relaxed text-white/80">{cfg.message || 'We are upgrading the LCL website. Everything opens again at 11:00 AM India time.'}</p>
      {cfg.message_ml && <p className="text-[13.5px] leading-relaxed text-white/70">{cfg.message_ml}</p>}
      <div><div className="mb-2 text-[11px] font-bold tracking-widest text-white/60">OPENS IN</div><Countdown left={left} /><div className="mt-2 text-[12px] text-white/60">{istTime(cfg.to)} IST</div></div>
      <div className="space-y-2.5 pt-2">
        <Link to="/arena" className="btn-gold w-full text-[15px]">🔥 Try the new Challenge Arena — open now</Link>
        {!linked && <Link to="/profile" className="btn-ghost w-full border-white/30 text-white">👤 Link your player profile</Link>}
      </div>
      <p className="text-[12px] text-white/50">🎅 Thank you for being part of the Legendary Cricket League family.</p>
    </div>
  </div>;
}

// thin strip on the pages that stay open
export function MaintStrip({ cfg, left, linked }: { cfg: Cfg; left: number; linked: boolean }) {
  const [h, m] = hms(left);
  return <div className="mb-3 rounded-xl border border-[#f5c542]/40 bg-gradient-to-r from-[#0a1a3a] to-[#2a0f1f] px-3 py-2 text-[12.5px] text-white">
    🎄 <b>Merry Christmas from the LCL family!</b> The website is under maintenance until {istTime(cfg.to)} IST ({h}h {m}m).
    {linked ? ' The Challenge Arena is open for everyone to try now.' : ' Link your player profile below while you wait — and try the Challenge Arena.'}
  </div>;
}

// decides what a member sees during maintenance
export function MaintGate({ children }: { children: React.ReactNode }) {
  const { isAdmin, session } = useAuth(); const { cfg, on, left } = useMaint(); const { link, ready } = useMyLink(); const loc = useLocation();
  if (!on || !cfg || isAdmin || !session) return <>{children}</>;
  const linked = link?.status === 'approved';
  const allow = cfg.allow || ['/arena', '/profile', '/notifications'];
  const open = allow.some(a => loc.pathname === a || loc.pathname.startsWith(a + '/'));
  if (!open && ready && !link && loc.pathname === '/') return <Navigate to="/profile" replace />;   // not linked: straight to the link area
  if (!open) return <MaintScreen cfg={cfg} left={left} linked={linked} />;
  return <><MaintStrip cfg={cfg} left={left} linked={linked} />{children}</>;
}
