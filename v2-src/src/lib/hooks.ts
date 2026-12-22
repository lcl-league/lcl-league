import { useMemo } from 'react';
import { LCL, useData, type Model, type Tour } from './data';

// the tournament being played now: the one with the newest fixture still to come, else the newest result
export function currentTour(M: Model, fixtures: any[]): Tour | null {
  const next = fixtures.find(f => (f.status === 'upcoming' || f.status === 'live' || f.status === 'awaiting') && f.T);
  if (next) return next.T;
  const last = M.matches[M.matches.length - 1];
  return last ? last._tour : null;
}
export const lastDate = (t: Tour) => t.matches.reduce((a: string, m: any) => (m.date || '') > a ? m.date : a, '');
export const firstDate = (t: Tour) => t.matches.reduce((a: string, m: any) => !a || (m.date || '') < a ? m.date : a, '');
export const toursByDate = (M: Model) => [...M.tours.values()].sort((a: Tour, b: Tour) => lastDate(b).localeCompare(lastDate(a)));

export function useSeasonLeaders(t: Tour | null) {
  const { M } = useData();
  return useMemo(() => {
    if (!M || !t) return { runs: [], wkts: [], six: [], mvp: [] };
    const agg = LCL.aggregate(M, { tour: t.key });
    return {
      runs: agg.filter((r: any) => r.bat.r > 0).sort((a: any, b: any) => b.bat.r - a.bat.r),
      wkts: agg.filter((r: any) => r.bowl.w > 0).sort((a: any, b: any) => b.bowl.w - a.bowl.w || a.bowl.r - b.bowl.r),
      six: agg.filter((r: any) => r.bat.s6 > 0).sort((a: any, b: any) => b.bat.s6 - a.bat.s6),
      mvp: agg.map((r: any) => ({ ...r, mvp: r.bat.r + 20 * r.bowl.w + 15 * r.potm })).sort((a: any, b: any) => b.mvp - a.mvp)
    };
  }, [M, t]);
}

export const FORMATS = ['Test', 'ODI', 'T20', 'T10', '100 Ball', 'Club'] as const;
export const fmtName = (f: string) => ({ Club: 'LCL league', '100 Ball': 'The Hundred', T20: 'T20I' } as any)[f] || f;
