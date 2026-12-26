import { useCallback, useEffect, useRef, useState } from 'react';
import { sb, fastRpc, SB_URL } from './supabase';
import { voiceLang } from './auctioni18n';

// LCL Auction Center: every price, countdown and rule is decided by Supabase; phones only show it.
// Live updates come by Supabase Realtime (instant) with polling as a backup, so a lost connection always recovers.
export type ATeam = { id: number; code: string; name: string; budget: number; spent: number; left: number; players: number; rtm_left?: number; timeouts_left?: number; retained?: number; max_bid?: number; captains: { user_id: string; name: string; online: boolean; seen?: boolean }[] };
export type ALot = { id: number; ord: number; round: number; player_key: string | null; name: string; photo: string | null; note: string | null; base_price: number; status: string; price: number | null; team_id: number | null; opened_at?: string; ends_at: string | null; closed_at: string | null; next_bid?: number; bids?: number;
  set_no?: number; set_name?: string | null; prev_team?: string | null; prev_price?: number | null; prev_unit?: string | null; retained?: boolean; rtm_used?: boolean };
export type ABid = { id: number; team_id: number; amount: number; at: string; cancelled: boolean; reason: string | null };
export type AState = {
  server_now: string; rev: number;
  auction: { id: number; name: string; mode: 'real' | 'mock'; status: 'draft' | 'waiting' | 'live' | 'completed'; paused: boolean; paused_left_ms: number | null; starts_at: string | null; unit: string;
    countdown_secs: number; increment: number; base_price: number; budget: number; max_squad: number; min_squad: number; auto_next: boolean; announcement: string | null; announcement_at: string | null;
    lot_closed_at: string | null; started_at: string | null; completed_at: string | null;
    sets?: { name: string; price: number }[]; retain_max?: number; rtm_cards?: number; rtm_secs?: number; timeouts_per_team?: number; timeout_secs?: number;
    timeout_team?: number | null; timeout_until?: string | null; guess_gold?: number; guess_secs?: number };
  lot: ALot | null; leaves: number[]; bids: ABid[]; guesses?: Record<string, number>;
  last: { id: number; name: string; player_key: string | null; photo: string | null; status: string; price: number | null; team_id: number | null; closed_at: string; prev_price?: number | null; prev_unit?: string | null; rtm_used?: boolean; set_name?: string | null; base_price?: number; retained?: boolean } | null;
  teams: ATeam[]; counts: { total: number; sold: number; unsold: number; pending: number; spent: number };
  upcoming: { id: number; name: string; base_price: number; player_key: string | null }[]; watching: number;
  me?: { team_id: number | null; admin: boolean };
};
export type AListItem = { id: number; name: string; mode: 'real' | 'mock'; status: string; paused: boolean; starts_at: string | null; unit: string; teams: number; players: number; sold: number; completed_at: string | null; my_team: string | null };

const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const ok = <T,>(r: { data: any; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };
const missing = (m: string) => /function|schema cache|does not exist/i.test(m);
// server messages start with a code ("LEFT: ..."): show only the words
export const nice = (m: string) => String(m || '').replace(/^[A-Z_]+:\s*/, '');
export const money = (n: number | null | undefined, unit = 'points') => n == null ? '–' : `${Number(n).toLocaleString('en-IN')}${unit ? ' ' + unit : ''}`;

export const auctionApi = {
  async list(): Promise<AListItem[] | undefined> { if (TEST) return []; const r = await sb.rpc('auction_list'); if (r.error) return missing(r.error.message) ? undefined : []; return (r.data as any) || []; },
  async state(id: number): Promise<AState> { return ok<AState>(await fastRpc('auction_state', { p_auction: id }, 8000)); },
  async tick(id: number): Promise<AState> { return ok<AState>(await fastRpc('auction_tick', { p_auction: id }, 8000)); },
  async ping(id: number) { await sb.rpc('auction_ping', { p_auction: id }); },
  // a bid goes straight to the database (no sign-in queue); the same tap id makes retries safe (never two bids)
  async bid(id: number, lot: number, client: string) { let r: any = null; for (let i = 0; i < 4; i++) { r = await fastRpc('auction_bid', { p_auction: id, p_lot: lot, p_client: client }, 6000); if (!r.error || !/^(timeout|network)$/.test(r.error.message)) break; await new Promise(z => setTimeout(z, 300)); } return ok<any>(r); },
  async leave(id: number, lot: number) { return ok<any>(await sb.rpc('auction_leave', { p_auction: id, p_lot: lot })); },
  async rtm(id: number, lot: number, use: boolean) { return ok<any>(await sb.rpc('auction_rtm', { p_auction: id, p_lot: lot, p_use: use })); },
  async timeout(id: number) { return ok<any>(await sb.rpc('auction_timeout', { p_auction: id })); },
  async guess(id: number, lot: number, team: number) { return ok<any>(await sb.rpc('auction_guess', { p_auction: id, p_lot: lot, p_team: team })); },
  async mine(id: number): Promise<{ guesses: Record<string, { team_id: number; paid: number | null }>; targets: Record<string, number> }> { if (TEST) return { guesses: {}, targets: {} }; const r = await sb.rpc('auction_mine', { p_auction: id }); return (r.data as any) || { guesses: {}, targets: {} }; },
  async target(id: number, lot: number, max: number | null) { ok(await sb.rpc('auction_target', { p_auction: id, p_lot: lot, p_max: max })); },
  async lots(id: number): Promise<ALot[]> { return ok<ALot[]>(await sb.rpc('auction_lots', { p_auction: id })) || []; },
  async history(id: number): Promise<{ bids: any[]; log: any[] }> { return ok<any>(await sb.rpc('auction_history', { p_auction: id })); },
  // admins
  async save(p: any): Promise<number> { return ok<number>(await sb.rpc('admin_auction_save', { p })); },
  async detail(id: number): Promise<any> { return ok<any>(await sb.rpc('admin_auction_detail', { p_auction: id })); },
  async members(q: string): Promise<{ user_id: string; name: string; mobile: string; player: string | null }[]> { return ok<any>(await sb.rpc('admin_auction_members', { q })) || []; },
  async act(id: number, action: string, p: any = {}) { return ok<any>(await sb.rpc('admin_auction_action', { p_auction: id, p_action: action, p })); },
};

export const REACTS = ['🔥', '👏', '😱', '😂', '💰', '❤️'];

// one tap = one id, so a double tap or a retry after a lost connection can never place two bids
export const clientId = () => (crypto as any).randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2));

// the live auction on this phone: state + server clock + presence + the countdown heartbeat
export function useAuction(id: number) {
  const [st, setSt] = useState<AState | null>(null), [err, setErr] = useState(''), [rt, setRt] = useState(false);
  const off = useRef(0), rev = useRef(-1), me = useRef<AState['me']>(undefined), pushSeen = useRef(false), miss = useRef(0), [ms, setMs] = useState<number | null>(null), [, bump] = useState(0);
  const take = useCallback((s: AState | null, t0?: number, t1?: number) => {
    if (!s) return;
    if (s.me) me.current = s.me;
    if (t0 && t1) off.current = Date.parse(s.server_now) - (t0 + t1) / 2;
    if (s.rev < rev.current) return;   // never go back to an older picture
    rev.current = s.rev; setSt({ ...s, me: s.me || me.current });
  }, []);
  const load = useCallback(async () => { const t0 = Date.now(); try { const s = await auctionApi.state(id); setMs(Date.now() - t0);
    // asking found a newer picture than the live push gave us: the push is not working, ask more often
    if (rev.current >= 0 && s.rev > rev.current && pushSeen.current) { miss.current++; if (miss.current >= 2) { pushSeen.current = false; bump(x => x + 1); } }
    take(s, t0, Date.now()); setErr(''); } catch (e: any) { setErr(nice(e.message)); } }, [id, take]);
  useEffect(() => { rev.current = -1; setSt(null); load(); }, [id]);
  // instant updates (Realtime); polling keeps going slowly as a backup, faster if Realtime is down
  // emoji reactions travel over the same live channel (nothing is saved)
  const chRef = useRef<any>(null), [reacts, setReacts] = useState<{ k: number; e: string; x: number }[]>([]);
  const addReact = useCallback((e: string) => { const k = Math.random(); setReacts(r => [...r.slice(-24), { k, e, x: 8 + Math.random() * 84 }]); setTimeout(() => setReacts(r => r.filter(z => z.k !== k)), 3200); }, []);
  const lastReact = useRef(0);
  const react = useCallback((e: string) => { if (Date.now() - lastReact.current < 900) return; lastReact.current = Date.now(); addReact(e); try { chRef.current?.send({ type: 'broadcast', event: 'react', payload: { e } }); } catch { /* */ } }, [addReact]);
  useEffect(() => {
    if (TEST) return;
    const ch = sb.channel('auction-' + id).on('broadcast' as any, { event: 'state' }, (p: any) => { const s = p?.payload; if (s && typeof s.rev === 'number') { if (!pushSeen.current) { pushSeen.current = true; miss.current = 0; bump(x => x + 1); } take(s); } })
      .on('broadcast' as any, { event: 'react' }, (p: any) => { const e = p?.payload?.e; if (typeof e === 'string' && REACTS.includes(e)) addReact(e); })
      .subscribe((s: string) => setRt(s === 'SUBSCRIBED'));
    chRef.current = ch;
    return () => { chRef.current = null; sb.removeChannel(ch); };
  }, [id, take]);
  const slow = rt && pushSeen.current;
  useEffect(() => { const t = setInterval(load, slow ? 8000 + Math.floor(Math.random() * 2000) : rt ? 3000 : 2000); const v = () => { if (document.visibilityState === 'visible') load(); }; document.addEventListener('visibilitychange', v); window.addEventListener('online', load);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); window.removeEventListener('online', load); }; }, [rt, slow, load]);
  useEffect(() => { if (TEST) return; auctionApi.ping(id).catch(() => { }); const t = setInterval(() => auctionApi.ping(id).catch(() => { }), 12000); return () => clearInterval(t); }, [id]);
  // the countdown: when time is up (or the next player is due) ask the server to move on
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, []);
  const ticking = useRef(0);
  const serverNow = now + off.current;
  useEffect(() => {
    if (!st || st.auction.status !== 'live') return;
    if (st.auction.paused) {   // a team's timeout ends by itself
      if (st.auction.timeout_until && serverNow >= Date.parse(st.auction.timeout_until) + 150 && Date.now() - ticking.current > 1500) { ticking.current = Date.now(); auctionApi.tick(id).then(s => take(s)).catch(() => { }); }
      return;
    }
    const end = (st.lot?.status === 'live' || st.lot?.status === 'rtm') && st.lot.ends_at ? Date.parse(st.lot.ends_at) : null;
    const nextDue = st.auction.auto_next && st.auction.lot_closed_at && st.lot?.status !== 'live' ? Date.parse(st.auction.lot_closed_at) + 7000 : null;
    const due = (end && serverNow >= end + 150) || (nextDue && serverNow >= nextDue + 150);
    if (due && Date.now() - ticking.current > 1500) { ticking.current = Date.now(); const lead = !!(st.me?.admin || st.me?.team_id); setTimeout(() => { const t0 = Date.now(); auctionApi.tick(id).then(s => take(s, t0, Date.now())).catch(() => { }); }, lead ? Math.random() * 400 : 1500 + Math.random() * 2500); }
  }, [serverNow, st]);
  const left = st?.auction.paused ? (st.auction.paused_left_ms ?? 0) : (st?.lot?.status === 'live' || st?.lot?.status === 'rtm') && st.lot.ends_at ? Math.max(0, Date.parse(st.lot.ends_at) - serverNow) : 0;
  return { st, err, live: rt, push: rt && pushSeen.current, ms, reload: load, take, left, serverNow, reacts, react };
}

// little sounds made in the browser: a bid "tick", a warning beep and the hammer (shared sound system: lib/sound.ts)
import { tone } from './sound';
export { tone };
export const sounds = {
  bid: () => { tone(880, 90, 'triangle', 0.08); setTimeout(() => tone(1175, 120, 'triangle', 0.08), 90); },
  warn: () => tone(660, 120, 'square', 0.05),
  sold: () => { tone(392, 160, 'sawtooth', 0.07); setTimeout(() => tone(523, 160, 'sawtooth', 0.07), 160); setTimeout(() => tone(784, 380, 'triangle', 0.09), 320); },
  unsold: () => tone(196, 420, 'sine', 0.08),
};

// export to Excel (CSV opens straight in Excel)
export function downloadCsv(name: string, rows: (string | number | null)[][]) {
  const esc = (v: any) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

// the auctioneer's voice on the TV screen (the browser's own speech, no files)
export function say(text: string) { try { const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; u.pitch = 1; u.lang = voiceLang(); const v = speechSynthesis.getVoices().find(x => x.lang?.toLowerCase().startsWith(u.lang.slice(0, 2))); if (v) u.voice = v; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* no voice */ } }
// change from the last auction's price (only when both are in the same money)
export function change(price: number | null | undefined, prev: number | null | undefined, unit: string, prevUnit?: string | null) {
  if (!price || !prev || (prevUnit && prevUnit !== unit)) return null; const p = Math.round(100 * (price - prev) / prev); return (p > 0 ? '+' : '') + p + '%';
}

// admins: simulate many watchers for 60 s (reads + "I'm here" + time checks — no bids, nothing changes)
export async function rehearse(id: number, n: number, onUpdate: (r: { done: number; err: number; lat: number[]; rps: number; run: boolean }) => void) {
  const k = Object.keys(localStorage).find(x => /^sb-.*-auth-token$/.test(x)); const tok = k ? JSON.parse(localStorage.getItem(k) || '{}').access_token : '';
  if (!tok) throw new Error('Sign in again first.');
  const H = { apikey: 'sb_publishable_hy_BLGeyceUp1kid2i-sJA_kuqEPirp', Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
  const st = { done: 0, err: 0, lat: [] as number[], rps: 0, run: true }, t0 = Date.now(), end = t0 + 60000;
  const call = async (fn: string) => { const a = performance.now(); try { const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: H, body: JSON.stringify({ p_auction: id }) }); await r.text(); if (!r.ok) st.err++; } catch { st.err++; } st.done++; st.lat.push(performance.now() - a); };
  const one = async () => { await new Promise(z => setTimeout(z, Math.random() * 8000)); let q = 0; while (Date.now() < end) { await call('auction_state'); if (q % 3 === 0) await call('auction_tick'); if (q % 2 === 0) await call('auction_ping'); q++; await new Promise(z => setTimeout(z, 8000 + Math.random() * 2000)); } };
  const tk = setInterval(() => onUpdate({ ...st, lat: st.lat.slice(), rps: Math.round(st.done / ((Date.now() - t0) / 1000)) }), 1000);
  await Promise.all(Array.from({ length: n }, one)); clearInterval(tk);
  onUpdate({ ...st, run: false, lat: st.lat.slice(), rps: Math.round(st.done / ((Date.now() - t0) / 1000)) });
}
export const pct = (L: number[], p: number) => { if (!L.length) return 0; const s = L.slice().sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]); };
