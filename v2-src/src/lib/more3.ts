import { LCL } from './data';
import { sb } from './supabase';

// Team of the Week, ranking moves, milestone watch, who-got-whom-out, umpire duties, playoff picks (supabase/dec24b.sql).
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const missing = (e: any) => /function|schema cache|does not exist|relation/i.test(String(e?.message || e));
const call = async <T,>(fn: string, args?: any): Promise<T | undefined> => { const { data, error } = await sb.rpc(fn, args); if (error) { if (missing(error)) return undefined; throw new Error(error.message); } return data as T; };
const day = (m: any) => String(m.date || '').slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// ---------- Team of the Week: 5 batters, 4 bowlers, 2 best remaining (same points as Team of the Tournament) ----------
export type XIRow = { p: any; team: any; r: number; b: number; w: number; rc: number; balls: number; bat: number; bowl: number; m: number; role: string; captain?: boolean };
export function teamOfWeek(M: any, from: string, to: string, league = 'LCL') {
  const pts = new Map<any, XIRow>();
  M.players.forEach((p: any) => p.matches.forEach((x: any) => {
    const d = day(x.m); if (d < from || d > to || x.m.lite) return;
    if (league && !(x.m._tour && x.m._tour.league === league)) return;
    const o = pts.get(p) || { p, team: null, r: 0, b: 0, w: 0, rc: 0, balls: 0, bat: 0, bowl: 0, m: 0, role: '' }; pts.set(p, o); o.m++;
    x.bat.forEach(({ e }: any) => { o.bat += e.r + e.f4 + 2 * e.s6; o.r += e.r; o.b += e.b; });
    x.bowl.forEach(({ e }: any) => { o.bowl += 25 * e.w + (e.dots || 0); o.w += e.w; o.rc += e.r; o.balls += e.balls || 0; });
    if (x.team) o.team = x.team;
  }));
  const all = [...pts.values()], xi: XIRow[] = [], used = new Set();
  // role follows the slot he was picked for, unless he did both jobs well (40+ runs and 4+ wickets)
  const take = (arr: XIRow[], n: number, role: string) => arr.filter(o => !used.has(o.p)).slice(0, n).forEach(o => { used.add(o.p); o.role = o.r >= 40 && o.w >= 4 ? 'All-rounder' : role; xi.push(o); });
  take(all.filter(o => o.r > 0).sort((a, b) => b.bat - a.bat), 5, 'Batter');
  take(all.filter(o => o.w > 0).sort((a, b) => b.bowl - a.bowl), 4, 'Bowler');
  take(all.slice().sort((a, b) => (b.bat + b.bowl) - (a.bat + a.bowl)), 11 - xi.length, 'All-rounder');
  const order: any = { Batter: 0, 'All-rounder': 1, Bowler: 2 };
  xi.sort((a, b) => order[a.role] - order[b.role] || (b.bat + b.bowl) - (a.bat + a.bowl));
  const best = xi.slice().sort((a, b) => (b.bat + b.bowl) - (a.bat + a.bowl))[0]; if (best) best.captain = true;
  const games = new Set(M.matches.filter((m: any) => !m.lite && day(m) >= from && day(m) <= to && (!league || m._tour?.league === league)).map((m: any) => m.id)).size;
  return { xi: xi.length >= 6 ? xi : [], games, from, to };
}
// the ranking week (Sunday–Saturday); if it had no matches, the latest earlier week that did (up to 8 weeks back)
export function latestTeamOfWeek(M: any, W: { asOf: string }, league = 'LCL') {
  for (let i = 0; i < 8; i++) { const to = addDays(W.asOf, -7 * i), from = addDays(to, -6), r = teamOfWeek(M, from, to, league); if (r.xi.length) return r; }
  return null;
}

// ---------- weekly ranking moves for every table ----------
const KIND: Record<string, string> = { bat: 'batting', bowl: 'bowling', ar: 'all-rounder' };
export type Move = { key: string; table: string; rank: number; prev: number | null };
export function weekMoves(M: any, cur: string, was: string): Move[] {
  const out: Move[] = [];
  LCL.formTables(M).forEach((T: any) => (['bat', 'bowl', 'ar'] as const).forEach(k => {
    const now = LCL.formRank(M, T.key, cur)[k] as any[], before = LCL.formRank(M, T.key, was)[k] as any[];
    const pm = new Map(before.map((r: any, i: number) => [r.p.key, i + 1]));
    now.slice(0, 100).forEach((r: any, i: number) => out.push({ key: r.p.key, table: `${T.label} ${KIND[k]}`, rank: i + 1, prev: pm.get(r.p.key) ?? null }));
  }));
  return out;
}
// one message per player: only tables where he moved or is new
export function moveTexts(moves: Move[]) {
  const by = new Map<string, string[]>();
  moves.forEach(m => { const d = m.prev == null ? null : m.prev - m.rank; if (d === 0) return;
    const t = `${m.table}: #${m.rank} ${d == null ? '(new in the table)' : d > 0 ? `(▲ up ${d})` : `(▼ down ${-d})`}`;
    by.set(m.key, [...(by.get(m.key) || []), t]); });
  return [...by.entries()].map(([k, l]) => ({ k, t: l.slice(0, 6).join('\n') }));
}
export const rankAlerts = {
  done: (week: string) => TEST ? Promise.resolve(true) : call<boolean>('rank_alerts_done', { p_week: week }),
  send: (week: string, rows: { k: string; t: string }[]) => TEST ? Promise.resolve(rows.length) : call<number>('rank_alerts_send', { p_week: week, p_rows: rows }),
};
// published Tuesday 10 PM India time = 16:30 UTC
export const rankPublishedNow = (W: { published: string }) => Date.now() >= Date.parse(W.published + 'T16:30:00Z');

// ---------- milestone watch: career totals (all formats, from STUMPS) close to a round number ----------
const MS: [string, string, number[], (n: number) => number][] = [
  ['runs', 'runs', [250, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7500, 10000], t => t >= 1000 ? 100 : 50],
  ['wkts', 'wickets', [25, 50, 75, 100, 150, 200, 250, 300, 400, 500], t => t >= 100 ? 10 : 5],
  ['matches', 'matches', [50, 100, 150, 200, 250, 300, 400, 500], () => 5],
  ['potm', 'Player of the Match awards', [5, 10, 15, 20, 25, 30, 40, 50], () => 1],
];
const careerMatches = (c: any) => Object.values(c?.fmt?.bat || {}).reduce((a: number, s: any) => a + (+String(s).split(',')[0] || 0), 0);
export type Near = { p: any; what: string; have: number; target: number; need: number };
export function milestoneWatch(M: any): Near[] {
  const out: Near[] = [];
  M.players.forEach((p: any) => { const c = p.career; if (!c) return;
    // the same Career totals as the player page: STUMPS totals + every scorecard uploaded since
    const k = LCL.playerScopes(M, p).find((o: any) => o.kind === 'career')?.s;
    const v: Record<string, number> = k ? { runs: k.r || 0, wkts: k.w || 0, potm: k.potm || 0, matches: k.m || 0 } : { runs: +c.runs || 0, wkts: +c.wkts || 0, potm: +c.potm || 0, matches: careerMatches(c) };
    MS.forEach(([k, label, ts, gap]) => { const t = ts.find(x => x > v[k]); if (t && v[k] > 0 && t - v[k] <= gap(t)) out.push({ p, what: label, have: v[k], target: t, need: t - v[k] }); });
  });
  return out.sort((a, b) => a.need / a.target - b.need / b.target || b.target - a.target);
}

// ---------- who got whom out (bowled, caught, lbw, stumped, hit wicket — the scorecard names the bowler) ----------
export type Dis = { bat: any; bowl: any; n: number; kinds: Record<string, number>; last: any };
export function dismissals(M: any): Dis[] {
  const map = new Map<string, Dis>();
  M.players.forEach((p: any) => p.matches.forEach((x: any) => x.bat.forEach(({ e }: any) => {
    if (!e.out || !e.bowler || e.kind === 'run out' || x.m.lite) return;
    const b = M.players.get(M.canonKey(e.bowler, x.m.date)); if (!b || b === p) return;
    const k = p.key + '|' + b.key, o = map.get(k) || { bat: p, bowl: b, n: 0, kinds: {}, last: x.m }; map.set(k, o);
    o.n++; o.kinds[e.kind] = (o.kinds[e.kind] || 0) + 1; if (String(x.m.date) > String(o.last.date)) o.last = x.m;
  })));
  return [...map.values()];
}
export const kindsText = (k: Record<string, number>) => Object.entries(k).sort((a, b) => b[1] - a[1]).map(([x, n]) => `${n} ${x}`).join(', ');

// ---------- umpire duties by team ----------
const IPL: Record<string, string> = { CSK: 'CHENNAI SUPER KINGS', MI: 'MUMBAI INDIANS', RCB: 'ROYAL CHALLENGERS BANGALORE', KKR: 'KOLKATA KNIGHT RIDERS', SRH: 'SUNRISERS HYDERABAD',
  DC: 'DELHI CAPITALS', RR: 'RAJASTHAN ROYALS', PBKS: 'PUNJAB KINGS', PK: 'PUNJAB KINGS', GT: 'GUJARAT TITANS', LSG: 'LUCKNOW SUPER GIANTS' };
const norm = (x: any) => String(x || '').toUpperCase().replace(/GAINTS/g, 'GIANTS').trim();
export function umpireTeam(M: any, u?: string) {
  const s = norm(u); if (!s) return null;
  const T = [...M.teams.values()] as any[];
  return T.find(t => norm(t.code) === s || norm(t.name) === s) || (IPL[s] ? T.find(t => norm(t.name) === IPL[s]) : null) || null;
}
export function umpireDuties(M: any, fixtures: any[]) {
  const by = new Map<string, { team: any; label: string; done: any[]; next: any[]; tours: Set<string> }>();
  fixtures.filter(f => f.umpire).forEach(f => {
    const t = umpireTeam(M, f.umpire), k = t ? t.name : norm(f.umpire);
    const o = by.get(k) || { team: t, label: t ? t.name : f.umpire, done: [], next: [], tours: new Set() }; by.set(k, o);
    (f.status === 'upcoming' ? o.next : o.done).push(f); if (f.T?.name || f.tournament) o.tours.add(f.T?.name || f.tournament);
  });
  const rows = [...by.values()]; rows.forEach(r => r.next.sort((a, b) => +(a.start || 0) - +(b.start || 0)));
  return rows.sort((a, b) => b.done.length - a.done.length || a.label.localeCompare(b.label));
}

// ---------- playoff picks ----------
export type Bracket = { lock: string | null; mine: { fin_a: string; fin_b: string; champ: string; score: number | null; paid: number | null } | null; members: number;
  champ: { team: string; n: number }[]; fin: { team: string; n: number }[]; result: { fin_a: string; fin_b: string; champ: string } | null;
  board: { name: string; me: boolean; fin_a: string; fin_b: string; champ: string; score: number | null; paid: number | null }[] | null };
const tk = 'lcl.test.bracket';
export const bracket = {
  state: (season: string): Promise<Bracket | undefined> => TEST ? Promise.resolve({ lock: new Date(Date.now() + 5 * 864e5).toISOString(), mine: JSON.parse(localStorage.getItem(tk) || 'null'), members: 14,
    champ: [{ team: 'GUJARAT TITANS', n: 6 }, { team: 'MUMBAI INDIANS', n: 4 }], fin: [{ team: 'GUJARAT TITANS', n: 9 }, { team: 'MUMBAI INDIANS', n: 7 }, { team: 'DELHI CAPITALS', n: 5 }], result: null, board: null })
    : call<Bracket>('bracket_state', { p_season: season }),
  pick: async (season: string, a: string, b: string, c: string) => { if (TEST) { localStorage.setItem(tk, JSON.stringify({ fin_a: a, fin_b: b, champ: c, score: null, paid: null })); return; } await call('bracket_pick', { p_season: season, p_a: a, p_b: b, p_champ: c }); },
  settle: (season: string, a: string, b: string, c: string) => TEST ? Promise.resolve(0) : call<number>('admin_bracket_settle', { p_season: season, p_a: a, p_b: b, p_champ: c }),
};

// ---------- Season in numbers (one tournament) ----------
export function seasonNumbers(M: any, tour: any) {
  const ms = tour.matches.filter((m: any) => !m.lite);
  let runs = 0, wkts = 0, s6 = 0, f4 = 0, fifty = 0, hund = 0, five = 0, balls = 0, ducks = 0;
  let hs: any = null, bb: any = null, hiT: any = null, loT: any = null;
  ms.forEach((m: any) => m.innings.forEach((inn: any) => {
    runs += inn.total || 0; wkts += inn.wkts || 0; balls += inn.balls || 0;
    if (!hiT || inn.total > hiT.inn.total) hiT = { inn, m };
    if (inn.wkts >= 10 || inn.allOut) { if (!loT || inn.total < loT.inn.total) loT = { inn, m }; }
    (inn.batting || []).forEach((e: any) => { if (e.placeholder) return; s6 += e.s6; f4 += e.f4; if (e.r >= 100) hund++; else if (e.r >= 50) fifty++; if (e.out && e.r === 0 && e.b > 0) ducks++;
      if (!hs || e.r > hs.e.r || (e.r === hs.e.r && e.b < hs.e.b)) hs = { e, m, team: inn._team }; });
    (inn.bowling || []).forEach((e: any) => { if (e.w >= 5) five++; if (!bb || e.w > bb.e.w || (e.w === bb.e.w && e.r < bb.e.r)) bb = { e, m, team: inn._opp }; });
  }));
  const P = (n: string, d: any) => M.players.get(M.canonKey(n, d)) || null;
  return { matches: ms.length, runs, wkts, s6, f4, fifty, hund, five, ducks, rr: balls ? runs / balls * 6 : 0,
    hs: hs && { p: P(hs.e.name, hs.m.date), name: hs.e.name, r: hs.e.r, b: hs.e.b, out: hs.e.out, team: hs.team },
    bb: bb && { p: P(bb.e.name, bb.m.date), name: bb.e.name, w: bb.e.w, r: bb.e.r, team: bb.team },
    hiT: hiT && { team: hiT.inn._team, total: hiT.inn.total, wkts: hiT.inn.wkts, m: hiT.m }, loT: loT && { team: loT.inn._team, total: loT.inn.total, m: loT.m } };
}
