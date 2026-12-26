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
export const tcase = (t: string) => String(t || '').toLowerCase().replace(/\bgaints\b/g, 'giants').replace(/\b\w/g, c => c.toUpperCase());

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

// ---------------- fantasy team builder ----------------
// team shape per match: before 6 Dec 2026 → 6 players, max 4 from one team; from 6 Dec → playing 6/10/11 + 2 subs, at least 40% from each team
export function fxRule(ix: Ix, m: PMatch) {
  const R = ix.rules.fantasy;
  if (!m || Date.parse(m.starts_at) < GOLD_FROM) return { size: R.size as number, subs: 0, maxOne: R.max_one_team as number, minEach: 0, total: R.size as number };
  const fx = ix.fxById[m.match_id] || {}, fm = String(fx.format || fx.type || '');
  const size = Number(m.playing) > 6 ? Number(m.playing) : +fx.playing || (/T10/i.test(fm) ? 10 : /T20|ODI|Test/i.test(fm) ? 11 : R.size);
  const total = size + 2, minEach = Math.floor(total * 0.4);
  return { size, subs: 2, maxOne: total - minEach, minEach, total };
}
export type Draft = { players: string[]; subs: string[]; c: string; vc: string };
// what happens when a player is tapped: returns the new draft or an error message
export function tapPlayer(ix: Ix, m: PMatch, d: Draft, id: string): Draft | string {
  const R = fxRule(ix, m), tm = (x: string) => ix.player[x]?.team, all = [...d.players, ...d.subs], t = tm(id);
  if (d.players.includes(id)) return { ...d, players: d.players.filter(x => x !== id), c: d.c === id ? '' : d.c, vc: d.vc === id ? '' : d.vc };
  if (d.subs.includes(id)) return { ...d, subs: d.subs.filter(x => x !== id) };
  if (all.length >= R.total) return `Your team is full — tap a picked player to take him out first.`;
  if (all.filter(x => tm(x) === t).length >= R.maxOne) return R.subs ? `At least ${R.minEach} players must come from each team (max ${R.maxOne} from one team).` : `At most ${R.maxOne} players from one team.`;
  if (d.players.length < R.size && R.subs && d.players.filter(x => tm(x) === t).length >= R.maxOne - 1) return `At most ${R.maxOne - 1} of your playing ${R.size} from one team — each team also gets 1 sub.`;
  if (d.players.length < R.size) return { ...d, players: [...d.players, id] };
  if (d.subs.some(x => tm(x) === t)) return `Your 2 subs must be from different teams.`;
  return { ...d, subs: [...d.subs, id] };
}
export function draftState(ix: Ix, m: PMatch, d: Draft) {
  const R = fxRule(ix, m), all = [...d.players, ...d.subs], sides = [m.team_a, m.team_b].map(t => ix.team[t]).filter(Boolean);
  const per = (name: string) => all.filter(id => ix.player[id]?.team === name).length;
  const short = sides.filter((t: any) => per(t.name) < R.minEach), subTm = d.subs.map(id => ix.player[id]?.team), sameSubs = d.subs.length === 2 && subTm[0] === subTm[1];
  const need = R.size - d.players.length, needS = R.subs - d.subs.length;
  const hint = need > 0 ? `Pick ${need} more player${need === 1 ? '' : 's'}` : needS > 0 ? (d.subs.length ? `Now pick Sub 2 from ${tcode(ix, sides.find((t: any) => t.name !== subTm[0])?.name || '')}` : 'Now pick 2 subs (1 from each team)') : sameSubs ? 'Subs must be from different teams' : short.length ? `Need at least ${R.minEach} from ${tcode(ix, (short[0] as any).name)}` : !d.c && !d.vc ? 'Tap C and VC on 2 players' : !d.c ? 'Tap C to choose a captain' : !d.vc ? 'Tap VC to choose a vice-captain' : '';
  return { R, sides, per, ready: !hint && d.c !== d.vc, hint };
}
let ROLE: { f: any; t: Record<string, { b: number; bb: number }> } | null = null;
export function roleOf(feed: any, id: string) {
  if (!ROLE || ROLE.f !== feed) { const t: Record<string, { b: number; bb: number }> = {}; (feed.results || []).forEach((r: any) => Object.entries(r.lines || {}).forEach(([k, l]: any) => { const o = t[k] = t[k] || { b: 0, bb: 0 }; o.b += l.b || 0; o.bb += l.balls || 0; })); ROLE = { f: feed, t }; }
  const o = ROLE.t[id]; if (!o) return 'Batters';
  return o.bb >= 12 && o.b >= 8 ? 'All-rounders' : o.bb >= 12 ? 'Bowlers' : 'Batters';
}
export function fantasyDetail(ix: Ix, row: { players: string[]; subs?: string[]; captain: string; vice: string }, r: Result) {
  const R = ix.rules.fantasy, played = (id: string) => r.points[id] != null;
  const bench = (row.subs || []).filter(played), each: { id: string; base: number; m: number; pts: number; for?: string }[] = [], used = new Set<string>(), tm = (id: string) => ix.player[id]?.team;
  const bySide = Date.parse(String(r.date || '').slice(0, 16) + ':00+05:30') >= Date.parse('2026-12-09T00:00:00+05:30');
  const subFor = (id: string) => bench.find(x => !used.has(x) && (!bySide || !tm(id) || !tm(x) || tm(x) === tm(id)));
  row.players.forEach(id => { const s = played(id) ? null : subFor(id);
    if (!s) { const base = r.points[id] || 0, m = id === row.captain ? R.captain : id === row.vice ? R.vice : 1; each.push({ id, base, m, pts: Math.round(base * m * 10) / 10 }); }
    else { used.add(s); const base = r.points[s] || 0; each.push({ id: s, base, m: 1, pts: Math.round(base * 10) / 10, for: id }); } });
  return { total: Math.round(each.reduce((a, x) => a + x.pts, 0) * 10) / 10, each };
}

export type MyTeam = { match_id: string; team_no: number; players: string[]; subs: string[]; captain: string; vice: string };
export type Wallet = { coins: number; diamonds?: number; next_bonus_at?: string; mine_rate?: number | null; mine_cap?: number; mine_from?: string; bonus?: number };
const tstore = (k: string, v?: any) => { if (v === undefined) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } } localStorage.setItem(k, JSON.stringify(v)); };
export const fx = {
  async myTeams(ix: Ix): Promise<MyTeam[]> {
    const rows: any[] = TEST ? (tstore('t.fx') || []) : await sb.auth.getSession().then(s => sb.from('fantasy_match_teams').select('*').eq('user_id', s.data.session?.user?.id || '')).then(ok);
    return (rows || []).map(r => ({ ...r, team_no: r.team_no || 1, players: r.players.map(ix.pid), subs: (r.subs || []).map(ix.pid), captain: ix.pid(r.captain), vice: ix.pid(r.vice) }));
  },
  async save(t: MyTeam) {
    if (TEST) { const a = (tstore('t.fx') || []).filter((x: any) => !(x.match_id === t.match_id && x.team_no === t.team_no)); tstore('t.fx', [...a, t]); return; }
    const uid = (await sb.auth.getSession()).data.session?.user?.id;
    const row: any = { match_id: t.match_id, team_no: t.team_no, players: t.players, ...(t.subs.length ? { subs: t.subs } : {}), captain: t.captain, vice: t.vice, user_id: uid, updated_at: new Date().toISOString() };
    const res = await sb.from('fantasy_match_teams').upsert(row, { onConflict: 'user_id,match_id,team_no' });
    if (res.error && /team_no|no unique or exclusion constraint/i.test(res.error.message || '') && row.team_no === 1) { delete row.team_no; ok(await sb.from('fantasy_match_teams').upsert(row)); return; }
    ok(res);
  },
  async remove(mid: string, no: number) { if (TEST) { tstore('t.fx', (tstore('t.fx') || []).filter((x: any) => !(x.match_id === mid && x.team_no === no))); return; } ok(await sb.rpc('delete_team', { p_match: mid, p_team: no })); },
  async pickStats(mid: string): Promise<Record<string, { sel: number; cap: number; vc: number }> & { n?: number }> {
    if (TEST) return { n: 0 } as any;
    const rows: any[] = ok(await sb.rpc('pick_stats', { p_match: mid })) || []; const o: any = { n: 0 }; rows.forEach(r => { o[r.player] = r; o.n = r.teams; }); return o;
  },
  async wallet(): Promise<Wallet | null> { if (TEST) return { coins: 12.5, diamonds: 0, mine_rate: 0.2083, mine_cap: 10, mine_from: new Date(Date.now() - 5.5 * 36e5).toISOString() }; const r = await sb.rpc('my_wallet'); return r.error ? null : ((r.data as any) || [])[0] || null; },
  async claim(): Promise<Wallet | null> { if (TEST) return { coins: 13.54, bonus: 1.0415, mine_rate: 0.2083, mine_cap: 10, mine_from: new Date().toISOString() }; return ((ok(await sb.rpc('claim_bonus')) as any) || [])[0] || null; },
  async coinLog(): Promise<{ reason: string; delta: number; code?: string; created_at?: string; at?: string }[]> { if (TEST) return [{ reason: 'mining', delta: 1.0415 }, { reason: 'contest', delta: -1, code: 'ABC123' }, { reason: 'welcome', delta: 10 }]; const r = await sb.rpc('my_coin_log'); return (r.data as any) || []; }
};
export const REASON: Record<string, string> = { auction_guess: '🔮 Auction guess', support: '📣 Team support', shop: '✨ Gold shop', shop_sell: '♻️ Sold back an item', shop_bid: '🔨 Shop auction bid / refund', quiz: '🧠 Quiz Night prize', birthday: '🎂 Birthday reward', anniversary: '💍 Anniversary reward', gift: '🎁 Gift from LCL', contest: '⚔️ Contest entry', welcome: '🎁 Welcome coins', bonus: '⏰ Login bonus', mining: '⛏ Gold mining', compensation: '⚠️ Compensation reward', christmas: '🎄 Christmas reward', newyear: '🎆 New Year reward', leaderboard: '🏆 Season prize', event: '🎉 Event reward', challenge: '🤝 Challenge entry', refund: '↩️ Refund', win: '🏆 Battle won', referral: '🎁 Invite reward' };
export const mineNow = (w: Wallet | null) => { if (!w || w.mine_rate == null) return null; const rate = +w.mine_rate, cap = +(w.mine_cap || 10), from = Date.parse(w.mine_from || String(Date.now())), hrs = Math.floor(Math.max(0, Date.now() - from) / 36e5), got = Math.min(cap, Math.round(hrs * rate * 1e4) / 1e4), full = got >= cap; return { rate, cap, got, full, next: full ? 0 : from + (hrs + 1) * 36e5 - Date.now() }; };
export const c4 = (n: number) => (Math.round((+n || 0) * 1e4) / 1e4).toFixed(4);

// ---------------- gold battles & private challenges (all payouts happen in the database) ----------------
export type CStatus = { size: number; fee: number | null; open_id: number | null; open_no: number | null; open_filled: number; open_fans?: number | null; contests: number; mine: number; in_open: boolean };
export type CMine = { contest_id: number; match_id: string; size: number; fee: number | null; no: number | null; members: number; is_private: boolean; code: string | null; name: string; who: string; is_me: boolean; team_no: number | null; settled?: boolean };
export const payout = (n: number, fee: number) => { const k = Math.max(1, Math.floor(n / 2)), t = k * (k + 1) / 2; return Array.from({ length: k }, (_, i) => Math.floor(0.75 * n * fee * (k - i) / t * 1e4) / 1e4); };
export const TIERS = (size: number) => +size === 2 ? [2, 4, 6, 10, 50] : [1, 3, 5, 10, 50];
export const teamCap = (size: number) => Math.min(+size - 1, 4);
export const C_NAMES: Record<number, string> = { 2: '🤜 2-player battle', 3: '⚔️ 3-player battle', 5: '🔥 5-player battle', 10: '🏟️ 10-player league', 100: '👑 LCL Battle' };
export const feeFor = (m: PMatch) => Date.parse(m.starts_at) >= GOLD_FROM ? 1 : 0;
async function rpcT(fn: string, args: any, t: number, fee: number | null = null) {
  const r = await sb.rpc(fn, { ...args, p_team: t, ...(fee != null ? { p_fee: fee } : {}) });
  if (r.error && t === 1 && (fee == null || fee <= 1) && /PGRST202|Could not find the function|p_team/i.test((r.error.code || '') + ' ' + (r.error.message || ''))) return sb.rpc(fn, args);
  return r;
}
const tct = () => tstore('t.ct') || [];
export const ct = {
  async status(mid: string): Promise<CStatus[]> {
    if (TEST) { const mine = tct(); return [2, 3, 5, 10].flatMap(size => TIERS(size).map(fee => { const m = mine.filter((x: any) => x.size === size && x.fee === fee); return { size, fee, open_id: m.length ? 1 : fee === 1 ? 9 : null, open_no: 1, open_filled: m.length ? 2 : fee === 1 ? 1 : 0, open_fans: m.length ? 2 : 1, contests: m.length ? 1 : 0, mine: m.length, in_open: !!m.length }; })); }
    return ok(await sb.rpc('contest_status', { p_match: mid })) || [];
  },
  async mine(): Promise<CMine[]> { if (TEST) return tct().flatMap((x: any) => [{ ...x, name: 'Vipin', who: 't', is_me: true }, { ...x, name: 'Fasal', who: 'u2', is_me: false, team_no: 1 }]); return ok(await sb.rpc('my_contests')) || []; },
  async join(mid: string, size: number, t: number, fee: number | null) { if (TEST) { tstore('t.ct', [...tct(), { contest_id: Date.now(), match_id: mid, size, fee, no: 1, members: 2, is_private: false, code: null, team_no: t }]); return; } ok(await rpcT('join_contest', { p_match: mid, p_size: size }, t, fee)); },
  async create(mid: string, size: number, t: number, fee: number | null): Promise<string> { if (TEST) { const code = 'K7D3QX'; tstore('t.ct', [...tct(), { contest_id: Date.now(), match_id: mid, size, fee, no: null, members: 1, is_private: true, code, team_no: t }]); return code; } return ok(await rpcT('create_challenge', { p_match: mid, p_size: size }, t, fee)); },
  async joinCode(code: string, t: number): Promise<string> { if (TEST) return ''; return ok(await rpcT('join_challenge', { p_code: code }, t)); },
  async info(code: string): Promise<{ match_id: string; creator: string; fee: number; size: number } | null> { if (TEST) return null; const r = await sb.rpc('challenge_info', { p_code: code }); return ((r.data as any) || [])[0] || null; },
  async leave(id: number, t: number | null): Promise<number> {
    if (TEST) { tstore('t.ct', tct().filter((x: any) => x.contest_id !== id)); return 1; }
    if (t) { const { data, error } = await sb.rpc('leave_contest', { p_contest: id, p_team: t }); if (!error) return +(data as any) || 0; if (!/function|schema cache|does not exist/i.test(error.message)) throw new Error(friendly(error.message)); }
    return +(ok(await sb.rpc('leave_contest', { p_contest: id }))) || 0;
  },
  async switchTeam(id: number, t: number) { if (TEST) return; ok(await sb.rpc('switch_contest_team', { p_contest: id, p_team: t })); }
};

// ---------------- reward pools ----------------
export type Pool = { id: string; title: string; kind: string; status: string; amount: number; enabled: boolean; start_day?: string; end_day?: string; pay_day?: string; note?: string; fans: number; entries: number; my_entries: number; my_paid: number | null; my_projected: number; weighted?: boolean; paid_fans?: number; paid_total?: number };
export const rewards = {
  async pools(): Promise<Pool[] | null> { if (TEST) return [{ id: 'xmas', title: '🎄 Christmas reward', kind: 'event', status: 'upcoming', amount: 100, enabled: true, start_day: '2026-12-25', end_day: '2026-12-25', pay_day: '2026-12-26', fans: 0, entries: 0, my_entries: 0, my_paid: null, my_projected: 0 }, { id: 'nl', title: '🗓️ Daily login pool', kind: 'event', status: 'open', amount: 20, enabled: true, start_day: '2026-12-20', end_day: '2026-12-24', pay_day: '2026-12-25', fans: 14, entries: 40, my_entries: 3, my_paid: null, my_projected: 1.5, weighted: true }]; const { data, error } = await sb.rpc('rewards_overview'); if (error) return null; return (data as any) || []; },
  async feed(): Promise<{ name: string; reason: string; amount: number }[]> { if (TEST) return [{ name: 'Rafi', reason: 'win', amount: 2.25 }]; const { data } = await sb.rpc('reward_feed'); return (data as any) || []; },
  async claim(): Promise<number> { if (TEST) return 0; const { data, error } = await sb.rpc('claim_pools'); return error ? 0 : +(data as any) || 0; },
  async fans(id: string): Promise<{ name: string; entries: number; paid: number | null }[]> { if (TEST) return [{ name: 'Vipin', entries: 3, paid: null }]; return ok(await sb.rpc('pool_fans', { p_id: id })) || []; }
};

// ---------------- Top 4 pick ----------------
export type T4Settings = { open?: boolean; season?: string; teams?: string[]; lock_at?: string; result?: string[] };
export const top4 = {
  async settings(): Promise<T4Settings> { if (TEST) return { open: true, season: 'S09', teams: ['CHENNAI SUPER KINGS', 'DELHI CAPITALS', 'GUJARAT TITANS', 'KOLKATA KNIGHT RIDERS', 'LUCKNOW SUPER GAINTS', 'MUMBAI INDIANS', 'PUNJAB KINGS', 'RAJASTHAN ROYALS', 'ROYAL CHALLENGERS BANGALORE', 'SUNRISERS HYDERABAD'], lock_at: '2026-12-14T18:00:00+05:30', result: [] }; return (ok(await sb.from('app_settings').select('value').eq('key', 'top4').maybeSingle()) as any)?.value || { open: false }; },
  async mine(season: string): Promise<{ picks: string[] } | null> { if (TEST) return { picks: ['GUJARAT TITANS', 'DELHI CAPITALS', 'MUMBAI INDIANS', 'SUNRISERS HYDERABAD'] }; const s = await sb.auth.getSession(); return ok(await sb.from('top4_picks').select('*').eq('user_id', s.data.session?.user?.id || '').eq('season', season).maybeSingle()); },
  async board(season: string): Promise<{ name: string; is_me: boolean; picks: string[]; correct?: number; exact?: number; score?: number }[]> { if (TEST) return [{ name: 'Vipin', is_me: true, picks: ['GUJARAT TITANS', 'DELHI CAPITALS', 'MUMBAI INDIANS', 'SUNRISERS HYDERABAD'] }, { name: 'Fasal', is_me: false, picks: ['MUMBAI INDIANS', 'GUJARAT TITANS', 'CHENNAI SUPER KINGS', 'DELHI CAPITALS'] }]; return ok(await sb.rpc('top4_board', { p_season: season })) || []; },
  async tally(season: string): Promise<{ team: string; n: number; members: number }[]> { if (TEST) return []; return ok(await sb.rpc('top4_tally', { p_season: season })) || []; },
  async save(season: string, picks: string[]) { if (TEST) return; const s = await sb.auth.getSession(); ok(await sb.from('top4_picks').upsert({ user_id: s.data.session?.user?.id, season, picks, updated_at: new Date().toISOString() })); }
};

// ---------------- feedback & survey ----------------
export const SURVEY_Q: [string, string][] = [['overall', 'Overall website rating'], ['fantasy', 'Fantasy experience'], ['prediction', 'Prediction experience'], ['auction', 'Auction experience'], ['performance', 'Website speed & performance']];
export type FB = { id: number; kind: string; rating: number | null; message: string; status: string; reply: string | null; created_at: string; name?: string };
export const feedback = {
  async send(kind: string, message: string, rating: number | null) { if (TEST) { tstore('t.fb', [{ id: Date.now(), kind, message, rating, status: 'new', reply: null, created_at: new Date().toISOString() }, ...(tstore('t.fb') || [])]); return; } ok(await sb.rpc('feedback_submit', { p_kind: kind, p_message: message, p_rating: rating })); },
  async mine(): Promise<FB[] | null> { if (TEST) return tstore('t.fb') || []; const { data, error } = await sb.rpc('my_feedback'); if (error) return /function|schema cache|does not exist/i.test(error.message) ? null : []; return (data as any) || []; },
  async all(): Promise<FB[] | null> { if (TEST) return [{ id: 1, name: 'Fasal', kind: 'idea', rating: 5, message: 'Please add live ball-by-ball for our matches', status: 'new', reply: null, created_at: new Date().toISOString() }]; const { data, error } = await sb.rpc('admin_feedback'); if (error) return /function|schema cache|does not exist/i.test(error.message) ? null : []; return (data as any) || []; },
  async set(id: number, status: string, reply?: string) { if (TEST) return; ok(await sb.rpc('admin_feedback_set', { p_id: id, p_status: status, p_reply: reply || null })); },
  async surveyMine(): Promise<any> { if (TEST) return {}; const { data, error } = await sb.rpc('survey_mine'); return error ? {} : (data || {}); },
  async surveySend(a: any) { if (TEST) return; ok(await sb.rpc('survey_submit', { p_answers: a })); },
  async surveyAll(): Promise<{ name: string; answers: any }[]> { if (TEST) return [{ name: 'Fasal', answers: { overall: 9, fantasy: 8, comments: 'Great site!' } }]; return ok(await sb.rpc('admin_survey')) || []; }
};

// ---------------- admin tools ----------------
export const admin = {
  async scQueue(): Promise<any[]> { if (TEST) return [{ id: 1, file_name: 'Match Report RR v LSG.pdf', created_at: new Date().toISOString(), removed: false }]; return ok(await sb.rpc('scorecard_queue')) || []; },
  async scUpload(file: File) { if (TEST) return; const path = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.pdf'; const up = await sb.storage.from('scorecards').upload(path, file, { contentType: 'application/pdf', upsert: false }); if (up.error) throw new Error(up.error.message); return ok(await sb.rpc('admin_scorecard_add', { p_path: path, p_name: file.name })); },
  async scRemove(id: number) { if (TEST) return; ok(await sb.rpc('admin_scorecard_remove', { p_id: id })); },
  async poolSet(id: string, amount: number, enabled: boolean) { if (TEST) return; ok(await sb.rpc('admin_pool_set', { p_id: id, p_amount: amount, p_enabled: enabled })); },
  async poolAdd(o: { title: string; amount: number; start: string; end: string; pay: string; weighted: boolean; note: string }) { if (TEST) return; ok(await sb.rpc('admin_pool_add', { p_title: o.title, p_kind: 'event', p_amount: o.amount, p_start: o.start, p_end: o.end, p_pay: o.pay, p_weighted: o.weighted, p_note: o.note })); },
  async paySeason(id: string, whos: string[]): Promise<number> { if (TEST) return whos.length; return +(ok(await sb.rpc('admin_pay_season', { p_id: id, p_whos: whos })) || 0); },
  async noticeAdd(title: string, body: string, ends: string | null) { if (TEST) return; ok(await sb.rpc('admin_notice_add', { p_kind: 'update', p_title: title, p_body: body, p_ends: ends })); },
  async gift(user: string, coins: number, kind: string, msg: string) { if (TEST) return; ok(await sb.rpc('admin_gift', { p_user: user, p_coins: coins, p_kind: kind, p_message: msg })); }
};

// ---------------- on sign-in: celebration pools, pool shares, gifts, notices ----------------
export const visit = {
  async celebrate() { if (TEST) return 0; const r = await sb.rpc('celebrate_today'); return r.error ? 0 : +(r.data as any) || 0; },
  async gifts(): Promise<{ id: number; kind: string; coins: number; message: string | null }[]> { if (TEST) return []; const r = await sb.rpc('my_gifts'); return r.error ? [] : (r.data as any) || []; },
  async giftsSeen(ids: number[]) { if (TEST) return; await sb.rpc('gifts_seen', { p_ids: ids }); },
  async notices(): Promise<{ id: number; title: string; body: string; starts_at: string; show: boolean; unread: boolean }[]> { if (TEST) return localStorage.getItem('t.nt') ? JSON.parse(localStorage.getItem('t.nt')!) : []; const r = await sb.rpc('my_notices'); return r.error ? [] : (r.data as any) || []; },
  async noticeMark(ids: number[], state: string) { if (TEST) return; await sb.rpc('notice_mark', { p_ids: ids, p_state: state }); }
};
