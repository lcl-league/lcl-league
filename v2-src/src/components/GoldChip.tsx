import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { c4, fx, mineNow, type Wallet } from '../lib/games';

// Gold balance in the top bar: one tap to the Gold page. Glows when there is mined gold to claim.
export default function GoldChip() {
  const [w, setW] = useState<Wallet | null>(null), loc = useLocation(), [, tick] = useState(0);
  const [wt, setWt] = useState(0); useEffect(() => { const f = () => setWt(x => x + 1); addEventListener('lcl-wallet', f); return () => removeEventListener('lcl-wallet', f); }, []);
  useEffect(() => { let dead = false; fx.wallet().then(x => { if (!dead) setW(x); }).catch(() => { }); return () => { dead = true; }; }, [loc.pathname, loc.search, wt]);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 60e3); return () => clearInterval(t); }, []);
  if (!w) return null;
  const mn = mineNow(w), ready = !!mn && mn.got >= 1;
  return <Link to="/fantasy?tab=gold" aria-label={`Gold coins: ${c4(w.coins)}${ready ? ', gold ready to claim' : ''}`}
    className={`relative inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-[13px] font-bold transition ${ready ? 'border-gold bg-gold/20 text-gold shadow-glow' : 'border-gold/40 bg-gold/10 text-gold hover:bg-gold/20'}`}>
    <span className="text-[15px] leading-none">🪙</span><span className="tabular-nums">{(+w.coins).toFixed(2)}</span>
    {ready && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-red animate-pulseDot" />}
  </Link>;
}
