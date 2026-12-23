const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const DAY = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');

export const fx = (n: number | null | undefined, d = 2) => (n == null || !isFinite(n) ? '–' : n.toFixed(d));
export const n0 = (n: number | null | undefined) => (n == null || !isFinite(n as number) ? '–' : Math.round(n as number).toLocaleString('en-IN'));

export function dfmt(iso?: string | null, withYear = true) {
  if (!iso) return '–';
  if (!/^\d{4}-\d\d-\d\d/.test(String(iso))) return 'Date TBD';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${+d} ${MON[+m - 1]}${withYear ? ' ' + y : ''}`;
}
export function dday(iso?: string | null) {
  if (!iso || !/^\d{4}-\d\d-\d\d/.test(iso)) return '';
  const d = new Date(iso.slice(0, 10) + 'T12:00:00');
  return DAY[d.getDay()];
}
// times in the league are India time (IST); show them in the viewer's own zone
export function tfmt(d: Date) { return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return dfmt(iso);
}
export const initials = (s?: string | null) => String(s || '?').trim().split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase() || '?';
export const titleCase = (s: string) => s.toLowerCase().replace(/\bgaints\b/g, 'giants').replace(/\b[a-z]/g, c => c.toUpperCase());
export const plural = (n: number, w: string, p = w + 's') => `${n.toLocaleString('en-IN')} ${n === 1 ? w : p}`;

// LCL uses only three roles: Batter, Bowler, All-rounder (older 'Wicket-keeper' entries show as Batter)
export const cleanRole = (r?: string | null) => !r ? r : /keeper/i.test(r) ? 'Batter' : r;
