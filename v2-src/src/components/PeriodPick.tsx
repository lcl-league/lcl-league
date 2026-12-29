import { useMemo } from 'react';
import { useData } from '../lib/data';

// Year and month filter used on every statistics page (values: 'all' or '2025' / '01'…'12')
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function useYears(): string[] {
  const { M } = useData();
  return useMemo(() => M ? [...new Set(M.matches.map((m: any) => String(m.date || '').slice(0, 4)).filter((y: string) => /^\d{4}$/.test(y)))].sort().reverse() as string[] : [], [M]);
}
export function PeriodPick({ year, month, set, className = '' }: { year: string; month: string; set: (year: string, month: string) => void; className?: string }) {
  const years = useYears();
  return <>
    <select aria-label="Year" className={`select ${className}`} value={year} onChange={e => set(e.target.value, e.target.value === 'all' ? 'all' : month)}><option value="all">All years</option>{years.map(y => <option key={y} value={y}>{y}</option>)}</select>
    <select aria-label="Month" className={`select ${className}`} value={month} onChange={e => set(year, e.target.value)}><option value="all">All months</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}</select>
  </>;
}
export const inPeriod = (date: any, year: string, month: string) => { const d = String(date || ''); return (year === 'all' || d.slice(0, 4) === year) && (month === 'all' || d.slice(5, 7) === month); };
