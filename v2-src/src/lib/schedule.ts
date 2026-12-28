// LCL rule: a team's two matches must be at least 23 hours apart.
export const MIN_GAP_H = 23;
export type Fx = { id: string; a: string; b: string; at: number; title?: string };
const norm = (t: string) => (t || '').trim().toUpperCase().replace('GIANTS', 'GAINTS');
// every pair of matches of the same team that are closer than 23 hours
export function gapClashes(list: Fx[]) {
  const by = new Map<string, Fx[]>(), out: { team: string; a: Fx; b: Fx; h: number }[] = [];
  for (const f of list) if (f.at && !isNaN(f.at)) for (const t of [f.a, f.b]) { const k = norm(t); if (!k) continue; by.set(k, [...(by.get(k) || []), f]); }
  for (const [team, L] of by) { L.sort((x, y) => x.at - y.at); for (let i = 1; i < L.length; i++) { const h = (L[i].at - L[i - 1].at) / 36e5; if (h < MIN_GAP_H && L[i].id !== L[i - 1].id) out.push({ team, a: L[i - 1], b: L[i], h }); } }
  return out;
}
// clashes for one match being added or edited
export function gapFor(m: { id?: string; a: string; b: string; at: number }, list: Fx[]) {
  if (!m.at || isNaN(m.at)) return [];
  const mine = [norm(m.a), norm(m.b)].filter(Boolean);
  return list.filter(f => f.id !== m.id && f.at && Math.abs(f.at - m.at) < MIN_GAP_H * 36e5 && (mine.includes(norm(f.a)) || mine.includes(norm(f.b))))
    .map(f => ({ f, h: Math.abs(f.at - m.at) / 36e5, team: mine.find(t => t === norm(f.a) || t === norm(f.b))! }));
}
export const hrs = (h: number) => h < 1 ? `${Math.round(h * 60)} min` : `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`;
