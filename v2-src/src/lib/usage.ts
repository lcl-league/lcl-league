import { sb } from './supabase';

// Page usage (supabase/dec24d.sql): one count per page view, and one "member" per page per day per device. No names are sent.
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const ID = /^(players|teams|matches|tournaments|grounds|studio)$/;
export function pagePath(pathname: string, search: string) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'auction-center' && parts[1] && !['new', 'training'].includes(parts[1])) parts[1] = '*';
  else if (ID.test(parts[0] || '') && parts[1]) parts.splice(1, parts.length - 1, '*');
  const tab = new URLSearchParams(search).get('tab');
  return ('/' + parts.join('/') + (tab ? '/' + tab : '')).toLowerCase().slice(0, 60);
}
let last = '';
export function trackPage(path: string) {
  if (TEST || path === last) return; last = path;
  const day = new Date().toISOString().slice(0, 10), k = 'lcl.pv.' + day;
  let seen: string[] = []; try { seen = JSON.parse(localStorage.getItem(k) || '[]'); } catch { /* */ }
  const first = !seen.includes(path);
  if (first) { try { Object.keys(localStorage).filter(x => x.startsWith('lcl.pv.') && x !== k).forEach(x => localStorage.removeItem(x)); localStorage.setItem(k, JSON.stringify([...seen, path].slice(-200))); } catch { /* */ } }
  sb.rpc('track_page', { p_path: path, p_first: first }).then(() => { }, () => { });
}
export type Usage = { since: string | null; rows: { path: string; views: number; members: number; before: number | null }[]; daily: { day: string; views: number; members: number }[] };
export async function pageUsage(days: number): Promise<Usage | undefined> {
  if (TEST) return { since: '2026-12-24', rows: [{ path: '/', views: 420, members: 61, before: 380 }, { path: '/rankings', views: 210, members: 44, before: 150 }, { path: '/players/*', views: 190, members: 39, before: 200 }, { path: '/play', views: 120, members: 30, before: 90 }, { path: '/ducks', views: 3, members: 2, before: 0 }], daily: [] };
  const { data, error } = await sb.rpc('page_usage', { p_days: days });
  if (error) { if (/function|schema cache|does not exist/i.test(error.message)) return undefined; throw new Error(error.message); }
  return data as Usage;
}
