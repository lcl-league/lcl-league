// Live mode: is a quiz, an auction or a real Match Room match on right now? One shared poll for the whole app.
import { useEffect, useState } from 'react';
import { loadQuiz } from './quiz';
import { auctionApi } from './auction';
import { mp } from './portal';

export type Live = { kind: 'quiz' | 'auction' | 'match'; title: string; to: string; label: string } | null;
let cur: Live = null, timer: any = null, nextQuizAt = 0;
const subs = new Set<(l: Live) => void>();
const pageOf: Record<string, string> = { quiz: 'the quiz', auction: 'the auction', match: 'the match' };
export const liveWord = (l: Live) => (l ? pageOf[l.kind] : '');

async function check() {
  let found: Live = null;
  try { const a = await loadQuiz(); if (a?.ev) { const now = Date.now(); nextQuizAt = a.ev.starts;
      if (now >= a.ev.starts - 2 * 60e3 && now <= a.ev.ends + 60e3) found = { kind: 'quiz', title: a.ev.title, to: '/quiz', label: 'Quiz is LIVE now — tap to join' }; } } catch { /* */ }
  if (!found) try { const L = await auctionApi.list(); const x = (L || []).find((y: any) => y.status === 'live' && y.mode === 'real');
    if (x) found = { kind: 'auction', title: (x as any).title || 'Auction', to: `/auction-center/${x.id}`, label: 'Auction is LIVE now — tap to watch' }; } catch { /* */ }
  if (!found) try { const L = await mp.liveNow(); const z = (L || []).find((y: any) => !y.test && ['toss', 'xi', 'live', 'break'].includes(y.status));
    if (z) found = { kind: 'match', title: `${z.team_a} v ${z.team_b}`, to: `/match-room/${z.id}`, label: `${z.team_a} v ${z.team_b} is LIVE — tap to watch` }; } catch { /* */ }
  if (JSON.stringify(found) !== JSON.stringify(cur)) { cur = found; subs.forEach(f => f(cur)); }
  // check often around quiz time, otherwise once a minute
  const soon = nextQuizAt && Math.abs(nextQuizAt - Date.now()) < 15 * 60e3;
  timer = setTimeout(check, cur || soon ? 20e3 : 60e3);
}

export function useLive(): Live {
  const [l, setL] = useState<Live>(cur);
  useEffect(() => { subs.add(setL); if (!timer) { timer = 1; setTimeout(check, 1500); } setL(cur); return () => { subs.delete(setL); }; }, []);
  return l;
}

// pages that pause for fans while something is live (admins always see everything)
export const LIVE_HIDE = ['spend', 'arena', 'studio', 'leagues', 'records', 'hall-of-fame', 'trophy-cabinets', 'trophies', 'wrapped', 'compare', 'ducks', 'streaks', 'milestones', 'milestone-watch', 'captains', 'family'];
