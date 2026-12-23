// Match predictions and fantasy scoring: same rules and maths as the old games page (account.js).
// The website (data/s09.json) gives squads, results and points; Supabase only stores each member's picks.
import { sb, friendly } from './supabase';

const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const ok = (r: any): any => { const { data, error } = r; if (error) throw new Error(friendly(error.message)); return data; };

export type PMatch = { match_id: string; team_a: string; team_b: string; starts_at: string; open: boolean; title?: string | null; playing?: number | null };
export type Pick = { match_id: string; pick: string; potm: string | null; top_bat: string | null; top_bowl: string | null };
export type FanPick = Pick & { who: string; name: string; is_me: boolean };
export type FanTeam = { match_id: string; who: string; name: string; is_me: boolean; players: string[]; subs?: string[]; captain: string; vice: string; team_no?: number };
export type Result = { match: string; ids: string[]; date: string; a: string; b: string; winner: string | null; text: string; potm: string | null; top_bat: string[]; top_bowl: string[]; points: Record<string, number> };

export const GOLD_FROM = Date.parse('2026-12-06T00:00:00+05:30');
const FLEX_FROM = Date.parse('2026-12-09T00:00:00+05:30'), LOCK_EARLY = 30 * 60e3;
export const lockAt = (m: PMatch) => { const t = Date.parse(m.starts_at); return t >= GOLD_FROM ? t - LOCK_EARLY : t; };
export const isOpen = (m: PMatch) => m.open && Date.now() < lockAt(m);
const PH_TEAM = /winner|loser|table\s*\d|\b\d+(st|nd|rd|th)\b|\btbd\b/i;
export const realMatch = (m: PMatch) => !PH_TEAM.test(m.team_a + ' ' + m.team_b);
export const tcase = (t: string) => String(t || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

export function indexFeed(feed: any) {
  const team: Record<string, any> = {}, player: Record<string, any> = {}, result: Record<string, Result> = {};
  (feed.teams || []).forEach((t: any) => { team[t.name] = t; t.players.forEach((p: any) => { player[p.id] = { ...p, team: t.name, code: t.code }; }); });
  (feed.results || []).forEach((r: Result) => r.ids.forEach(id => { result[id] = r; }));
  const AL = feed.aliases || {};
  const pid = (id: string | null) => !id || player[id] ? id : AL[id] || id;
  return { team, player, result, pid, rules: feed.rules, fxById: Object.fromEntries((feed.fixtures || []).map((f: any) => [f.id, f])) };
}
export type Ix = ReturnType<typeof indexFeed>;

export const pname = (ix: Ix, id?: string | null) => (id && ix.player[id]?.name) || (id ? id.replace(/\b\w/g, c => c.toUpperCase()) : '—');
export const tcode = (ix: Ix, name: string) => ix.team[name]?.code || name;

export function predPoints(ix: Ix, row: Pick | undefined, r: Result | undefined) {
  if (!row || !r) return null; const R = ix.rules.predict, out = { total: 0, parts: [] as string[] };
  const add = (good: any, pts: number, label: string) => { if (good) { out.total += pts; out.parts.push(`${label} +${pts}`); } };
  add(r.winner && row.pick === r.winner, R.winner, 'Winner');
  add(r.potm && row.potm === r.potm, R.potm, 'POTM');
  add(row.top_bat && r.top_bat.includes(row.top_bat), R.top_bat, 'Top scorer');
  add(row.top_bowl && r.top_bowl.includes(row.top_bowl), R.top_bowl, 'Top wickets');
  return out;
}
export function fantasyPoints(ix: Ix, row: FanTeam, r: Result) {
  const R = ix.rules.fantasy, played = (id: string) => r.points[id] != null;
  const bench = (row.subs || []).filter(played), each: { id: string; pts: number }[] = [], used = new Set<string>(), tm = (id: string) => ix.player[id]?.team;
  const bySide = Date.parse(String(r.date || '').slice(0, 16) + ':00+05:30') >= FLEX_FROM;
  const subFor = (id: string) => bench.find(x => !used.has(x) && (!bySide || !tm(id) || !tm(x) || tm(x) === tm(id)));
  row.players.forEach(id => {
    const s = played(id) ? null : subFor(id);
    if (!s) { const m = id === row.captain ? R.captain : id === row.vice ? R.vice : 1; each.push({ id, pts: Math.round((r.points[id] || 0) * m * 10) / 10 }); }
    else { used.add(s); each.push({ id: s, pts: Math.round((r.points[s] || 0) * 10) / 10 }); }
  });
  return Math.round(each.reduce((a, x) => a + x.pts, 0) * 10) / 10;
}
export type BoardRow = { who: string; name: string; me: boolean; pts: number; n: number; best: number };
export function seasonTotals(ix: Ix, gp: FanPick[], gf: FanTeam[]) {
  const pred: Record<string, BoardRow> = {}, fan: Record<string, BoardRow> = {};
  const bump = (o: Record<string, BoardRow>, r: { who: string; name: string; is_me: boolean }, pts: number) => { const x = o[r.who] = o[r.who] || { who: r.who, name: r.name, me: r.is_me, pts: 0, n: 0, best: 0 }; x.pts += pts; x.n++; x.best = Math.max(x.best, pts); };
  gp.forEach(r => { const res = ix.result[r.match_id]; if (res) bump(pred, r, predPoints(ix, r, res)!.total); });
  const bestF: Record<string, { r: FanTeam; p: number }> = {};
  gf.forEach(r => { const res = ix.result[r.match_id]; if (!res) return; const k = r.who + '|' + r.match_id, p = fantasyPoints(ix, r, res); if (!bestF[k] || p > bestF[k].p) bestF[k] = { r, p }; });
  Object.values(bestF).forEach(({ r, p }) => bump(fan, r, p));
  const rank = (o: Record<string, BoardRow>) => Object.values(o).sort((a, b) => b.pts - a.pts || b.best - a.best);
  return { pred: rank(pred), fan: rank(fan) };
}
export const seasonShares = (n: number) => { const t = n * (n + 1) / 2; return Array.from({ length: n }, (_, i) => (n - i) / t); };

export type Games = { ix: Ix; season: string; ms: PMatch[]; mine: Record<string, Pick>; tally: Record<string, Record<string, number>>; gp: FanPick[]; gf: FanTeam[]; coins: { name: string; coins: number; is_me: boolean }[] | null };

export async function loadGames(feed: any): Promise<Games> {
  const ix = indexFeed(feed);
  const fixP = (r: any) => ({ ...r, potm: ix.pid(r.potm), top_bat: ix.pid(r.top_bat), top_bowl: ix.pid(r.top_bowl) });
  const fixF = (r: any) => ({ ...r, players: r.players.map(ix.pid), subs: (r.subs || []).map(ix.pid), captain: ix.pid(r.captain), vice: ix.pid(r.vice) });
  let ms: PMatch[], mineP: Pick[], tl: any[], gp: FanPick[], gf: FanTeam[], coins: any[] | null;
  if (TEST) {
    ms = (feed.fixtures || []).map((f: any) => ({ match_id: f.id, team_a: f.a, team_b: f.b, starts_at: f.start, open: true, title: f.title }));
    feed.results.forEach((r: Result) => { if (!ms.some(m => r.ids.includes(m.match_id))) ms.push({ match_id: r.ids[0], team_a: r.a, team_b: r.b, starts_at: r.date + ':00+05:30', open: false }); });
    const recent = feed.results.slice(-6);
    gp = recent.flatMap((r: Result, i: number) => [['t', 'Vipin', true], ['u2', 'Fasal', false], ['u3', 'Rafi', false]].map(([who, name, me], k) => ({ match_id: r.ids[0], who, name, is_me: me, pick: (i + k) % 2 ? r.a : r.b, potm: r.potm, top_bat: r.top_bat[k % r.top_bat.length] || null, top_bowl: k === 1 ? r.top_bowl[0] : null }))) as any;
    mineP = gp.filter(x => x.is_me); tl = []; gf = []; coins = [{ name: 'Vipin', coins: 12.5, is_me: true }, { name: 'Fasal', coins: 8.25, is_me: false }];
  } else {
    [ms, mineP, tl, gp, gf, coins] = await Promise.all([
      sb.from('prediction_matches').select('*').gte('starts_at', '2026-12-01T00:00:00Z').order('starts_at').then(ok),
      sb.auth.getSession().then(s => sb.from('predictions').select('match_id,pick,potm,top_bat,top_bowl').eq('user_id', s.data.session?.user?.id || '')).then(ok),
      sb.rpc('prediction_tally').then(r => r.data || []),
      sb.rpc('games_predictions').then(r => r.data || []),
      sb.rpc('games_fantasy').then(r => r.data || []),
      sb.rpc('coins_board').then(r => r.error ? null : r.data || [])
    ]);
  }
  const tally: Games['tally'] = {}; (tl || []).forEach((r: any) => { (tally[r.match_id] = tally[r.match_id] || {})[r.pick] = +r.votes; });
  const s9 = (ms || []).filter(m => (ix.fxById[m.match_id] || ix.result[m.match_id]) && realMatch(m));
  return { ix, season: feed.season || 'S09', ms: s9, mine: Object.fromEntries((mineP || []).map(fixP).map((r: Pick) => [r.match_id, r])), tally, gp: (gp || []).map(fixP), gf: (gf || []).map(fixF), coins };
}

export async function savePick(p: Pick) {
  if (TEST) { await new Promise(r => setTimeout(r, 300)); return; }
  const uid = (await sb.auth.getSession()).data.session?.user?.id;
  ok(await sb.from('predictions').upsert({ ...p, user_id: uid, updated_at: new Date().toISOString() }));
}
