import { useCallback, useEffect, useRef, useState } from 'react';
import { sb } from './supabase';

// LCL Auction Center: every price, countdown and rule is decided by Supabase; phones only show it.
// Live updates come by Supabase Realtime (instant) with polling as a backup, so a lost connection always recovers.
export type ATeam = { id: number; code: string; name: string; budget: number; spent: number; left: number; players: number; captains: { user_id: string; name: string; online: boolean }[] };
export type ALot = { id: number; ord: number; round: number; player_key: string | null; name: string; photo: string | null; note: string | null; base_price: number; status: string; price: number | null; team_id: number | null; opened_at?: string; ends_at: string | null; closed_at: string | null; next_bid?: number; bids?: number };
export type ABid = { id: number; team_id: number; amount: number; at: string; cancelled: boolean; reason: string | null };
export type AState = {
  server_now: string; rev: number;
  auction: { id: number; name: string; mode: 'real' | 'mock'; status: 'draft' | 'waiting' | 'live' | 'completed'; paused: boolean; paused_left_ms: number | null; starts_at: string | null; unit: string;
    countdown_secs: number; increment: number; base_price: number; budget: number; max_squad: number; min_squad: number; auto_next: boolean; announcement: string | null; announcement_at: string | null;
    lot_closed_at: string | null; started_at: string | null; completed_at: string | null };
  lot: ALot | null; leaves: number[]; bids: ABid[]; last: { id: number; name: string; player_key: string | null; photo: string | null; status: string; price: number | null; team_id: number | null; closed_at: string } | null;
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
  async state(id: number): Promise<AState> { return ok<AState>(await sb.rpc('auction_state', { p_auction: id })); },
  async tick(id: number): Promise<AState> { return ok<AState>(await sb.rpc('auction_tick', { p_auction: id })); },
  async ping(id: number) { await sb.rpc('auction_ping', { p_auction: id }); },
  async bid(id: number, lot: number, client: string) { return ok<any>(await sb.rpc('auction_bid', { p_auction: id, p_lot: lot, p_client: client })); },
  async leave(id: number, lot: number) { return ok<any>(await sb.rpc('auction_leave', { p_auction: id, p_lot: lot })); },
  async lots(id: number): Promise<ALot[]> { return ok<ALot[]>(await sb.rpc('auction_lots', { p_auction: id })) || []; },
  async history(id: number): Promise<{ bids: any[]; log: any[] }> { return ok<any>(await sb.rpc('auction_history', { p_auction: id })); },
  // admins
  async save(p: any): Promise<number> { return ok<number>(await sb.rpc('admin_auction_save', { p })); },
  async detail(id: number): Promise<any> { return ok<any>(await sb.rpc('admin_auction_detail', { p_auction: id })); },
  async members(q: string): Promise<{ user_id: string; name: string; mobile: string; player: string | null }[]> { return ok<any>(await sb.rpc('admin_auction_members', { q })) || []; },
  async act(id: number, action: string, p: any = {}) { return ok<any>(await sb.rpc('admin_auction_action', { p_auction: id, p_action: action, p })); },
};

// one tap = one id, so a double tap or a retry after a lost connection can never place two bids
export const clientId = () => (crypto as any).randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2));

// the live auction on this phone: state + server clock + presence + the countdown heartbeat
export function useAuction(id: number) {
  const [st, setSt] = useState<AState | null>(null), [err, setErr] = useState(''), [rt, setRt] = useState(false);
  const off = useRef(0), rev = useRef(-1), me = useRef<AState['me']>(undefined);
  const take = useCallback((s: AState | null, t0?: number, t1?: number) => {
    if (!s) return;
    if (s.me) me.current = s.me;
    if (t0 && t1) off.current = Date.parse(s.server_now) - (t0 + t1) / 2;
    if (s.rev < rev.current) return;   // never go back to an older picture
    rev.current = s.rev; setSt({ ...s, me: s.me || me.current });
  }, []);
  const load = useCallback(async () => { const t0 = Date.now(); try { const s = await auctionApi.state(id); take(s, t0, Date.now()); setErr(''); } catch (e: any) { setErr(nice(e.message)); } }, [id, take]);
  useEffect(() => { rev.current = -1; setSt(null); load(); }, [id]);
  // instant updates (Realtime); polling keeps going slowly as a backup, faster if Realtime is down
  useEffect(() => {
    if (TEST) return;
    const ch = sb.channel('auction-' + id).on('postgres_changes' as any, { event: '*', schema: 'public', table: 'lcl_auction_live', filter: `auction_id=eq.${id}` }, (p: any) => { if (p?.new?.state) take(p.new.state); })
      .subscribe((s: string) => setRt(s === 'SUBSCRIBED'));
    return () => { sb.removeChannel(ch); };
  }, [id, take]);
  useEffect(() => { const t = setInterval(load, rt ? 6000 : 1500); const v = () => { if (document.visibilityState === 'visible') load(); }; document.addEventListener('visibilitychange', v); window.addEventListener('online', load);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); window.removeEventListener('online', load); }; }, [rt, load]);
  useEffect(() => { if (TEST) return; auctionApi.ping(id).catch(() => { }); const t = setInterval(() => auctionApi.ping(id).catch(() => { }), 10000); return () => clearInterval(t); }, [id]);
  // the countdown: when time is up (or the next player is due) ask the server to move on
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, []);
  const ticking = useRef(0);
  const serverNow = now + off.current;
  useEffect(() => {
    if (!st || st.auction.status !== 'live' || st.auction.paused) return;
    const end = st.lot?.status === 'live' && st.lot.ends_at ? Date.parse(st.lot.ends_at) : null;
    const nextDue = st.auction.auto_next && st.auction.lot_closed_at && st.lot?.status !== 'live' ? Date.parse(st.auction.lot_closed_at) + 7000 : null;
    const due = (end && serverNow >= end + 150) || (nextDue && serverNow >= nextDue + 150);
    if (due && Date.now() - ticking.current > 1500) { ticking.current = Date.now(); setTimeout(() => { const t0 = Date.now(); auctionApi.tick(id).then(s => take(s, t0, Date.now())).catch(() => { }); }, Math.random() * 400); }
  }, [serverNow, st]);
  const left = st?.auction.paused ? (st.auction.paused_left_ms ?? 0) : st?.lot?.status === 'live' && st.lot.ends_at ? Math.max(0, Date.parse(st.lot.ends_at) - serverNow) : 0;
  return { st, err, live: rt, reload: load, take, left, serverNow };
}

// little sounds made in the browser: a bid "tick", a warning beep and the hammer
let AC: AudioContext | null = null;
export function tone(f: number, ms: number, type: OscillatorType = 'sine', vol = 0.1) { try { AC = AC || new (window.AudioContext || (window as any).webkitAudioContext)(); const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; o.connect(g); g.connect(AC.destination); const t = AC.currentTime; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000); o.start(t); o.stop(t + ms / 1000); } catch { /* no sound */ } }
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
