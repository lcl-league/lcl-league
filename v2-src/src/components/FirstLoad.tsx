import { useEffect, useState } from 'react';
import { useData } from '../lib/data';

// While the league data is still on its way (mostly the very first visit on a phone), show what is happening and how far along it is.
export default function FirstLoad() {
  const { M, error } = useData();
  const [got, setGot] = useState<number>((window as any).__lclGot || 0);
  useEffect(() => { const f = () => setGot((window as any).__lclGot || 0); window.addEventListener('lcl:dl', f); const i = setInterval(f, 400); return () => { window.removeEventListener('lcl:dl', f); clearInterval(i); }; }, []);
  if (M || error) return null;
  let total = 9e6; try { total = +(localStorage.getItem('lcl.dsize') || 0) || total; } catch { }
  const pct = Math.min(97, Math.round(got / total * 100)), first = !localStorage.getItem('lcl.dsize');
  return <div className="mb-4 rounded-2xl border border-gold/30 bg-gold/10 p-4">
    <div className="flex items-center gap-2 text-[14px] font-bold">🏏 {got ? (pct >= 97 ? 'Almost ready — setting up the stats…' : 'Getting the league ready…') : 'Connecting…'}<span className="ml-auto tabular-nums text-gold">{got ? pct + '%' : ''}</span></div>
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-card2"><div className="h-full rounded-full bg-gold transition-all duration-300" style={{ width: (got ? Math.max(4, pct) : 4) + '%' }} /></div>
    <p className="mt-2 text-[12.5px] text-sub">{first ? 'First visit: downloading every LCL match, player and record (about 1 MB). After this, the site opens instantly on this phone.' : 'Checking for new scorecards…'}</p>
  </div>;
}
