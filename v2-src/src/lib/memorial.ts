// LCL Black Day: 22 August every year, in memory of our Ajmal (passed away 22 Aug 2026).
// On that day only, the whole website turns black and every programme is on hold. It is not shown anywhere else.
export const BLACK_DAY = { md: '08-22', name: 'Ajmal', since: 2026, teams: 'Australia · Kolkata Knight Riders', career: '313 matches · 4,124 runs · Super Legend' };
const pad = (n: number) => String(n).padStart(2, '0');
// is this date (viewer's own calendar day) the Black Day?
export const isBlackDay = (d: Date | string | number | null | undefined) => { if (d == null || d === '') return false; const x = new Date(d); return !isNaN(+x) && `${pad(x.getMonth() + 1)}-${pad(x.getDate())}` === BLACK_DAY.md; };
export const blackDayToday = () => isBlackDay(new Date());
