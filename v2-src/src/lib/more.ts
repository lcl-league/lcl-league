import { useEffect, useState } from 'react';
import { sb } from './supabase';

// Quick results, team support, profile looks, Gold report and team availability (supabase/dec23_more.sql).
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const ok = <T,>(r: { data: T; error: any }) => { if (r.error) throw new Error(r.error.message); return r.data; };
const missing = (e: any) => /function|schema cache|does not exist|relation/i.test(String(e?.message || e));
const tget = (k: string, d: any) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const tset = (k: string, v: any) => localStorage.setItem(k, JSON.stringify(v));

// ---------- quick results ----------
export type QuickResult = { match_id: string; winner: string | null; text: string; potm: string | null; set_at: string };
let qr: Promise<Record<string, QuickResult>> | null = null;
export const quick = {
  all(): Promise<Record<string, QuickResult>> {
    if (TEST) return Promise.resolve(tget('t.qr', {}));
    return qr ||= (async () => { const { data, error } = await sb.rpc('quick_results'); if (error) { qr = null; return {}; } const o: Record<string, QuickResult> = {}; (data as QuickResult[] || []).forEach(r => { o[r.match_id] = r; }); return o; })();
  },
  async set(match: string, winner: string | null, text: string, potm: string) { qr = null; if (TEST) { tset('t.qr', { ...tget('t.qr', {}), [match]: { match_id: match, winner, text, potm: potm || null, set_at: new Date().toISOString() } }); return; } ok(await sb.rpc('admin_quick_result', { p_match: match, p_winner: winner, p_text: text, p_potm: potm || null })); },
  async clear(match: string) { qr = null; if (TEST) { const o = tget('t.qr', {}); delete o[match]; tset('t.qr', o); return; } ok(await sb.rpc('admin_quick_result_clear', { p_match: match })); },
};
export function useQuickResults() {
  const [Q, setQ] = useState<Record<string, QuickResult>>({}); const [v, setV] = useState(0);
  useEffect(() => { let dead = false; quick.all().then(x => !dead && setQ(x)).catch(() => { }); return () => { dead = true; }; }, [v]);
  return { Q, reload: () => setV(x => x + 1) };
}

// ---------- team support + looks ----------
export type Board = { teams: { team: string; total: number; fans: number; top: { id: string; name: string; amt: number }[] }[]; mine: Record<string, number>; today: number };
export type LookItem = { item: string; kind: 'frame' | 'title' | 'color'; name: string; price: number };
export type MyLooks = { catalog: LookItem[]; owned: string[]; worn: { frame: string | null; title: string | null; color: string | null } | null };
const T_CAT: LookItem[] = [['frame_gold', 'frame', 'Gold frame', 10], ['frame_fire', 'frame', 'Fire frame', 15], ['frame_ocean', 'frame', 'Ocean frame', 15], ['frame_neon', 'frame', 'Neon frame', 20],
  ['title_superfan', 'title', 'Super Fan', 10], ['title_12th', 'title', '12th Man', 15], ['title_captain', 'title', "Captain's Pick", 20], ['title_legend', 'title', 'LCL Legend Fan', 25],
  ['color_gold', 'color', 'Gold name', 8], ['color_sky', 'color', 'Sky name', 8], ['color_pink', 'color', 'Pink name', 8], ['color_green', 'color', 'Green name', 8]].map(([item, kind, name, price]) => ({ item, kind, name, price } as LookItem));
export const shop = {
  async board(): Promise<Board | undefined> { if (TEST) return tget('t.board', { teams: [], mine: {}, today: 0 }); const { data, error } = await sb.rpc('support_board'); if (error) { if (missing(error)) return undefined; throw new Error(error.message); } return data as Board; },
  async support(team: string, amount: number) {
    if (TEST) { const b: Board = tget('t.board', { teams: [], mine: {}, today: 0 }); const t = b.teams.find(x => x.team === team) || (b.teams.push({ team, total: 0, fans: 1, top: [{ id: 't', name: 'You', amt: 0 }] }), b.teams[b.teams.length - 1]); t.total += amount; t.top[0].amt += amount; b.mine[team] = (b.mine[team] || 0) + amount; b.today += amount; b.teams.sort((a, c) => c.total - a.total); tset('t.board', b); return; }
    ok(await sb.rpc('support_team', { p_team: team, p_amount: amount }));
  },
  async looks(): Promise<MyLooks | undefined> { if (TEST) return tget('t.looks', { catalog: T_CAT, owned: [], worn: null }); const { data, error } = await sb.rpc('my_looks'); if (error) { if (missing(error)) return undefined; throw new Error(error.message); } return data as MyLooks; },
  async buy(item: string) { if (TEST) { const L: MyLooks = tget('t.looks', { catalog: T_CAT, owned: [], worn: null }); const c = T_CAT.find(x => x.item === item)!; L.owned.push(item); L.worn = { ...(L.worn || { frame: null, title: null, color: null }), [c.kind]: item }; tset('t.looks', L); return; } ok(await sb.rpc('looks_buy', { p_item: item })); worn = null; },
  async wear(kind: string, item: string | null) { if (TEST) { const L: MyLooks = tget('t.looks', { catalog: T_CAT, owned: [], worn: null }); L.worn = { ...(L.worn || { frame: null, title: null, color: null }), [kind]: item }; tset('t.looks', L); return; } ok(await sb.rpc('looks_wear', { p_kind: kind, p_item: item })); worn = null; },
};
let worn: Promise<MyLooks | undefined> | null = null;
export function useMyLooks() { const [L, setL] = useState<MyLooks | undefined | null>(null); useEffect(() => { (worn ||= shop.looks().catch(() => undefined)).then(setL); }, []); return L; }
export const TITLE_OF = (item?: string | null) => T_CAT.find(x => x.item === item)?.name || null;
export const FRAME: Record<string, string> = { frame_gold: 'ring-4 ring-[#f5b942] shadow-[0_0_22px_rgba(245,185,66,.7)]', frame_fire: 'ring-4 ring-[#ff6a2b] shadow-[0_0_24px_rgba(255,90,30,.75)]', frame_ocean: 'ring-4 ring-[#36b6ff] shadow-[0_0_22px_rgba(54,182,255,.7)]', frame_neon: 'ring-4 ring-[#c45bff] shadow-[0_0_26px_rgba(196,91,255,.8)]' };
export const COLOR: Record<string, string> = { color_gold: 'text-[#f5b942]', color_sky: 'text-[#5cc8ff]', color_pink: 'text-[#ff7ab8]', color_green: 'text-[#4fdc8b]' };

// ---------- Gold report ----------
export const goldReport = async (days = 30): Promise<any> => { if (TEST) return { days, circulation: 1234.5, holders: 87, by_reason: [{ reason: 'mining', in: 520, out: 0, n: 300 }, { reason: 'contest', in: 0, out: 210, n: 120 }, { reason: 'win', in: 160, out: 0, n: 40 }], top: [{ name: 'Fasal', coins: 210.5 }], inviters: [], quiet: [] };
  const { data, error } = await sb.rpc('admin_gold_report', { p_days: days }); if (error) { if (missing(error)) return undefined; throw new Error(error.message); } return data; };

// ---------- team room ----------
export type Room = { team: string | null; me?: { player: string; key: string } | null; matches?: { id: string; a: string; b: string; start: string; title: string }[];
  squad?: { name: string; captain: boolean; jersey: number | null }[]; members?: { id: string; player: string; key: string }[]; avail?: { match: string; id: string; status: 'yes' | 'no' | 'maybe'; note: string | null; at: string }[] };
export const team = {
  async room(t?: string): Promise<Room | undefined> {
    if (TEST) { const s = Date.now() + 2 * 864e5; return tget('t.room', { team: 'MUMBAI INDIANS', me: { player: 'Fahad', key: 'fahad' }, matches: [{ id: 's9-test', a: 'MUMBAI INDIANS', b: 'DELHI CAPITALS', start: new Date(s).toISOString(), title: 'LCL S09 · Match 40' }],
      squad: [{ name: 'Fahad', captain: true, jersey: 7 }, { name: 'Safreen', captain: false, jersey: 9 }, { name: 'Anas', captain: false, jersey: 11 }], members: [{ id: 't', player: 'Fahad', key: 'fahad' }, { id: 'u2', player: 'Safreen', key: 'safreen' }], avail: [{ match: 's9-test', id: 'u2', status: 'no', note: 'Travelling', at: new Date().toISOString() }] }); }
    const { data, error } = await sb.rpc('team_room', { p_team: t || null }); if (error) { if (missing(error)) return undefined; throw new Error(error.message); } return data as Room;
  },
  async avail(match: string, status: string, note: string) {
    if (TEST) { const r = (await team.room())!; r.avail = [...(r.avail || []).filter(a => !(a.match === match && a.id === 't')), { match, id: 't', status: status as any, note, at: new Date().toISOString() }]; tset('t.room', r); return; }
    ok(await sb.rpc('set_availability', { p_match: match, p_status: status, p_note: note }));
  },
};
