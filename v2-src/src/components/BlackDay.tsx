import { useState } from 'react';
import { BLACK_DAY, isBlackDay } from '../lib/memorial';

// the whole website on the Black Day
export function BlackDayScreen({ admin }: { admin: boolean }) {
  const [, force] = useState(0);
  const years = new Date().getFullYear() - BLACK_DAY.since;
  return <div className="fixed inset-0 z-[100] grid place-items-center overflow-auto bg-black px-6 py-10 text-center text-white">
    <div className="max-w-md">
      <div className="text-[64px] leading-none">🕯️</div>
      <div className="mt-6 text-[13px] font-bold uppercase tracking-[.3em] text-white/50">22 August · LCL Black Day</div>
      <h1 className="mt-3 font-disp text-[40px] font-extrabold uppercase leading-tight">In loving memory of {BLACK_DAY.name}</h1>
      <p className="mt-2 text-[14px] font-semibold text-white/60">{BLACK_DAY.teams}</p>
      <p className="text-[13px] text-white/40">{BLACK_DAY.career}</p>
      <p className="mt-4 text-[16px] text-white/70">{years > 0 ? `${years} year${years === 1 ? '' : 's'} since he left us — 22 August ${BLACK_DAY.since}.` : `He left us on 22 August ${BLACK_DAY.since}.`}</p>
      <p className="mt-1 text-[16px] text-white/70">ആദരാഞ്ജലികൾ 🤍</p>
      <p className="mt-6 text-[14px] text-white/50">In his memory there are no matches, quizzes or programmes today. The LCL family will be back tomorrow.</p>
      {admin && <button className="mt-10 text-[12px] text-white/30 underline" onClick={() => { try { sessionStorage.setItem('lcl.blackday.admin', new Date().toDateString()); } catch { /* */ } force(x => x + 1); location.reload(); }}>Admins: continue to the website</button>}
    </div>
  </div>;
}
export const blackDayPassed = () => { try { return sessionStorage.getItem('lcl.blackday.admin') === new Date().toDateString(); } catch { return false; } };

// admins: a warning next to any date picker that lands on the Black Day
export function BlackDayWarn({ at }: { at: string | number | Date | null | undefined }) {
  if (!isBlackDay(at)) return null;
  return <p className="mt-1 rounded-lg border border-red/40 bg-red/10 px-2.5 py-1.5 text-[12.5px] font-semibold text-red">🖤 22 August is LCL Black Day (in memory of {BLACK_DAY.name}) — no matches or programmes on this day. Please choose another date.</p>;
}
