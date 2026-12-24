import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { c4, fx, mineNow, type Wallet } from '../lib/games';

// shared wallet state for the top bar chip and the Home card
export function useWallet() {
  const [w, setW] = useState<Wallet | null>(null), loc = useLocation(), [, tick] = useState(0), [wt, setWt] = useState(0);
  useEffect(() => { const f = () => setWt(x => x + 1); addEventListener('lcl-wallet', f); return () => removeEventListener('lcl-wallet', f); }, []);
  useEffect(() => { let dead = false; fx.wallet().then(x => { if (!dead) setW(x); }).catch(() => { }); return () => { dead = true; }; }, [loc.pathname, loc.search, wt]);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 60e3); return () => clearInterval(t); }, []);
  return w;
}
export async function claimGold(): Promise<number | null> {
  const r = await fx.claim(); dispatchEvent(new Event('lcl-wallet')); return r ? +(r.bonus || 0) : null;
}

// Gold balance in the top bar. When at least 1 gold is waiting in the mine it turns into a "Claim" button (one tap claims).
export default function GoldChip() {
  const w = useWallet(), [busy, setBusy] = useState(false), [got, setGot] = useState<number | null>(null);
  if (!w) return null;
  const mn = mineNow(w), ready = !!mn && mn.got >= 1;
  if (got != null) return <span className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-pitch bg-pitch/15 px-2.5 text-[13px] font-bold text-pitch">✓ +{(+got).toFixed(2)}</span>;
  if (ready) return <button disabled={busy} aria-label={`Claim ${c4(mn!.got)} gold`} onClick={async () => { setBusy(true); try { const g = await claimGold(); if (g != null) { setGot(g); setTimeout(() => setGot(null), 3500); } } finally { setBusy(false); } }}
    className="relative inline-flex h-9 animate-[pulse_1.6s_ease-in-out_infinite] items-center gap-1 whitespace-nowrap rounded-full border-2 border-gold bg-gold px-2.5 text-[12.5px] font-extrabold text-[#1a1203] shadow-glow">
    <span className="text-[15px] leading-none">🪙</span>{busy ? 'Claiming…' : <>Claim +{(+mn!.got).toFixed(2)}</>}
    <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-red" />
  </button>;
  return <Link to="/fantasy?tab=gold" aria-label={`Gold coins: ${c4(w.coins)}`}
    className="relative inline-flex h-9 items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-2.5 text-[13px] font-bold text-gold transition hover:bg-gold/20">
    <span className="text-[15px] leading-none">🪙</span><span className="tabular-nums">{(+w.coins).toFixed(2)}</span>
    {mn && <span className="absolute inset-x-3 bottom-[3px] h-[3px] overflow-hidden rounded-full bg-gold/15" title={`${(+mn.got).toFixed(2)} of 1 gold mined — Claim appears at 1`}><span className="block h-full rounded-full bg-gold" style={{ width: `${Math.min(100, mn.got * 100)}%` }} /></span>}
  </Link>;
}

// Home: a card while gold is waiting in the mine
export function GoldReadyCard() {
  const w = useWallet(), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const mn = mineNow(w);
  if (msg) return <div className="card flex items-center gap-3 border-pitch/50 bg-pitch/10 p-3.5"><span className="text-[26px]">✅</span><b className="text-[14px]">{msg}</b></div>;
  if (!w || !mn || mn.got < 1) return null;
  return <div className="card flex items-center gap-3 border-gold bg-gradient-to-r from-gold/25 to-gold/5 p-3.5 shadow-glow">
    <span className="text-[30px] leading-none">⛏️</span>
    <span className="min-w-0 flex-1"><b className="block text-[15px]">{mn.full ? 'Your gold mine is full!' : 'Free gold is ready!'}</b>
      <span className="block text-[12.5px] text-sub">{(+mn.got).toFixed(2)} gold waiting{mn.full ? ' — claim it so the mine starts again' : ' — tap Claim to add it to your coins'}</span></span>
    <button className="btn-gold btn-sm shrink-0" disabled={busy} onClick={async () => { setBusy(true); try { const g = await claimGold(); setMsg(g != null ? `+${(+g).toFixed(2)} gold claimed! Mining starts again now.` : 'Claimed.'); setTimeout(() => setMsg(''), 5000); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } }}>{busy ? 'Claiming…' : `🪙 Claim ${(+mn.got).toFixed(2)}`}</button>
  </div>;
}
