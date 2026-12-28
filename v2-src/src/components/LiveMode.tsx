import { Link, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { LIVE_HIDE, liveWord, useLive } from '../lib/live';
import { useAuth } from '../lib/auth';

const ICON = { quiz: '🧠', auction: '🔨', match: '🏏' } as const;
const onIt = (path: string, to: string) => path === to || path.startsWith(to + '/');

// 1) the red LIVE bar on every page
export function LiveBar() {
  const l = useLive(), loc = useLocation();
  if (!l || onIt(loc.pathname, l.to) || (l.kind === 'quiz' && loc.pathname.startsWith('/quiz'))) return null;
  return <Link to={l.to} className="sticky top-16 z-30 -mx-3 -mt-4 mb-3 flex items-center justify-center gap-2 bg-red px-4 py-2 text-center text-[13.5px] font-bold text-white shadow-lg sm:-mx-5">
    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-white" /> {ICON[l.kind]} {l.label} ›</Link>;
}

// 2) home page: the live event is the first big card
export function LiveHomeCard() {
  const l = useLive();
  if (!l) return null;
  return <Link to={l.to} className="block overflow-hidden rounded-3xl border-2 border-red bg-[linear-gradient(120deg,#4a0f1f,#0b1328)] p-5 text-center text-white shadow-glow">
    <div className="text-[12px] font-extrabold uppercase tracking-[.3em] text-red">● Live now</div>
    <div className="mt-2 text-[46px] leading-none">{ICON[l.kind]}</div>
    <b className="mt-2 block font-disp text-[26px] uppercase leading-tight">{l.title}</b>
    <span className="btn-gold mt-4 inline-flex">{l.kind === 'quiz' ? 'Join the quiz' : 'Watch live'} ›</span></Link>;
}

// 3) extras pause for fans while something is live; 4) admins see everything
export function LiveGate({ children }: { children: ReactNode }) {
  const l = useLive(), loc = useLocation(), { isAdmin } = useAuth();
  const first = loc.pathname.split('/')[1] || '';
  if (!l || isAdmin || !LIVE_HIDE.includes(first)) return <>{children}</>;
  return <div className="card card-pad mx-auto mt-6 max-w-md text-center">
    <div className="text-[44px]">{ICON[l.kind]}</div>
    <b className="mt-2 block text-[18px]">Back after {liveWord(l)} 🙂</b>
    <p className="mt-1 text-[13.5px] text-sub">{l.title} is live right now, so this page is resting for a few minutes. It opens again as soon as it ends.</p>
    <Link to={l.to} className="btn-gold mt-4 inline-flex">{l.kind === 'quiz' ? 'Join the quiz' : 'Watch live'} ›</Link>
  </div>;
}
