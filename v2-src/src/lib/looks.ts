import { useEffect, useState, type CSSProperties } from 'react';
import { sb } from './supabase';

// The bigger Gold shop: frames, titles, name colours, badges, banners, chat bubbles and team fan packs;
// gifts, selling back, trades and a showcase on player pages. Looks only — never an advantage in a game.
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
export type Kind = 'frame' | 'title' | 'color' | 'badge' | 'banner' | 'bubble' | 'pack';
export type Item = { item: string; kind: Kind; name: string; price: number; meta: any; hidden: boolean; stock?: number | null; left?: number | null; requests?: number; my_request?: boolean };
export type Auction = { id: number; item: string; copies: number; min_bid: number; ends: string; status: 'open' | 'done'; bids: number; top: { name: string; amount: number; me: boolean; won: boolean | null }[]; mine: number | null; my_won: boolean | null };
export type Worn = Partial<Record<Exclude<Kind, 'pack'>, string | null>> & { showcase?: boolean };
export type Trade = { id: number; mine: boolean; who: string; give: string; want: string; note: string | null; status: string; at: string };
export type Mine = { auctions?: Auction[]; settings?: { requests_needed: number; copies: number; hours: number }; catalog: Item[]; owned: string[]; came: Record<string, string>; worn: Worn | null; trades: Trade[]; gifts: { from: string; item: string; note: string | null; at: string }[] };
export type Showcase = { user: string; name: string; me: boolean; show: boolean; worn: Worn; items: string[] } | null;
export const KINDS: { k: Kind; label: string; icon: string; hint: string }[] = [
  { k: 'pack', label: 'Team fan packs', icon: '🛡️', hint: 'Frame + fan title + name colour in your team\'s colours — cheaper together' },
  { k: 'frame', label: 'Photo frames', icon: '🖼️', hint: 'A glowing ring around your photo' },
  { k: 'title', label: 'Titles', icon: '🏷️', hint: 'A title under your name' },
  { k: 'color', label: 'Name colours', icon: '🎨', hint: 'Your name in colour' },
  { k: 'badge', label: 'Badges', icon: '⭐', hint: 'A small icon next to your name, also in chat' },
  { k: 'banner', label: 'Profile banners', icon: '🌅', hint: 'The background of your profile header' },
  { k: 'bubble', label: 'Chat bubbles', icon: '💬', hint: 'How your messages look in the Challenge Arena chat' },
];

// ── how each item looks (from its meta) ──
export const frameStyle = (m: any): CSSProperties | undefined => m?.ring ? { boxShadow: `0 0 0 3px ${m.ring}${m.ring2 ? `, 0 0 0 6px ${m.ring2}` : ''}, 0 0 22px ${m.ring}aa` } : undefined;
export const nameStyle = (m: any): CSSProperties | undefined => m?.grad ? { backgroundImage: m.grad, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' } : m?.hex ? { color: m.hex } : undefined;
export const bannerStyle = (m: any): CSSProperties | undefined => m?.bg ? { background: m.bg } : undefined;
export const bubbleStyle = (m: any): CSSProperties | undefined => m?.bg ? { background: m.bg, boxShadow: `inset 0 0 0 1px ${m.ring}` } : undefined;

// ── data ──
const ok = <T,>(r: { data: any; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };
const missing = (e: any) => /function|schema cache|does not exist/i.test(e?.message || '');
let cache: Promise<Mine | undefined> | null = null;
const T_CAT: Item[] = [
  ['pack_csk', 'pack', 'Chennai Super Kings fan pack', 18, { c1: '#f9cd05', c2: '#1c3f94', code: 'CSK', items: ['frame_t_csk', 'title_t_csk', 'color_t_csk'] }], ['frame_t_csk', 'frame', 'CSK fan frame', 6, { ring: '#f9cd05', ring2: '#1c3f94', pack: 'pack_csk' }, true],
  ['title_t_csk', 'title', 'CSK Ultra', 6, { pack: 'pack_csk' }, true], ['color_t_csk', 'color', 'CSK colours', 6, { hex: '#f9cd05', pack: 'pack_csk' }, true],
  ['frame_gold', 'frame', 'Gold frame', 10, { ring: '#f5b942' }], ['frame_rainbow', 'frame', 'Rainbow frame', 30, { ring: '#ff5bd1', ring2: '#5cc8ff' }], ['title_superfan', 'title', 'Super Fan', 10, {}], ['title_goat', 'title', 'Stadium GOAT', 35, {}],
  ['color_gold', 'color', 'Gold name', 8, { hex: '#f5b942' }], ['color_rainbow', 'color', 'Rainbow name', 25, { hex: '#ff7ab8', grad: 'linear-gradient(90deg,#ff5c5c,#f5b942,#4fdc8b,#5cc8ff,#b98cff)' }],
  ['badge_fire', 'badge', 'On Fire', 6, { emoji: '🔥' }], ['badge_crown', 'badge', 'Crown', 15, { emoji: '👑' }], ['badge_elephant', 'badge', 'Kerala Tusker', 12, { emoji: '🐘' }],
  ['banner_stadium', 'banner', 'Stadium Night', 12, { bg: 'linear-gradient(135deg,#0b1a3d,#1d3f8f 55%,#0b1a3d)' }], ['banner_sunset', 'banner', 'Sunset', 12, { bg: 'linear-gradient(135deg,#ff7a45,#ff3d77 50%,#6a2c91)' }], ['banner_galaxy', 'banner', 'Galaxy', 18, { bg: 'radial-gradient(circle at 30% 30%,#7b2ff7,#1b1035 60%,#05030f)' }],
  ['bubble_gold', 'bubble', 'Gold bubble', 8, { bg: 'rgba(245,185,66,.22)', ring: '#f5b942' }], ['bubble_neon', 'bubble', 'Neon bubble', 10, { bg: 'rgba(196,91,255,.2)', ring: '#c45bff' }],
].map(([item, kind, name, price, meta, hidden]) => ({ item, kind, name, price, meta, hidden: !!hidden, stock: hidden ? null : 15, left: item === 'badge_crown' ? 0 : item === 'title_goat' ? 0 : item === 'banner_galaxy' ? 2 : hidden ? null : 9, requests: item === 'title_goat' ? 3 : 0, my_request: false } as Item));
const T_AUC: Auction[] = [{ id: 1, item: 'badge_crown', copies: 3, min_bid: 15, ends: new Date(Date.now() + 31 * 36e5).toISOString(), status: 'open', bids: 4, top: [{ name: 'Vipin', amount: 32, me: false, won: null }, { name: 'Ajmal', amount: 25, me: false, won: null }, { name: 'Shafi', amount: 18, me: false, won: null }, { name: 'Subi', amount: 16, me: false, won: null }], mine: null, my_won: null }];
const tget = (): Mine => { try { return JSON.parse(localStorage.getItem('lcl.test.mine') || 'null') || { catalog: T_CAT, owned: [], came: {}, worn: {}, trades: [], gifts: [], auctions: T_AUC, settings: { requests_needed: 5, copies: 3, hours: 48 } }; } catch { return { catalog: T_CAT, owned: [], came: {}, worn: {}, trades: [], gifts: [] }; } };
const tset = (m: Mine) => localStorage.setItem('lcl.test.mine', JSON.stringify(m));
const rpc = async <T,>(fn: string, a: any = {}) => ok<T>(await sb.rpc(fn, a));

export const looks = {
  async mine(fresh = false): Promise<Mine | undefined> {
    if (TEST) return tget();
    if (fresh || !cache) cache = (async () => { const r = await sb.rpc('my_looks'); if (r.error) { if (missing(r.error)) return undefined; throw new Error(r.error.message); } const d = r.data as Mine; if (!d.catalog?.[0] || !('meta' in d.catalog[0])) return undefined; return d; })();
    return cache;
  },
  async buy(item: string) {
    if (TEST) { const m = tget(); const c = m.catalog.find(x => x.item === item)!; const parts = c.kind === 'pack' ? c.meta.items : [item]; parts.forEach((i: string) => { if (!m.owned.includes(i)) m.owned.push(i); const k = m.catalog.find(x => x.item === i)!.kind as any; m.worn = { ...(m.worn || {}), [k]: (m.worn as any)?.[k] || i }; }); if (c.kind !== 'pack') (m.worn as any)[c.kind] = item; tset(m); return; }
    await rpc('looks_buy', { p_item: item }); cache = null;
  },
  async wear(kind: string, item: string | null) { if (TEST) { const m = tget(); m.worn = { ...(m.worn || {}), [kind]: item }; tset(m); return; } await rpc('looks_wear', { p_kind: kind, p_item: item }); cache = null; },
  async sell(item: string) { if (TEST) { const m = tget(); m.owned = m.owned.filter(x => x !== item); Object.keys(m.worn || {}).forEach(k => { if ((m.worn as any)[k] === item) (m.worn as any)[k] = null; }); tset(m); return; } await rpc('looks_sell', { p_item: item }); cache = null; },
  async gift(item: string, to: string, note: string) { if (TEST) return; await rpc('looks_gift', { p_item: item, p_to: to, p_note: note || null }); cache = null; },
  async offer(to: string, give: string, want: string, note: string) { if (TEST) { const m = tget(); m.trades.unshift({ id: Date.now(), mine: true, who: 'Test member', give, want, note, status: 'open', at: new Date().toISOString() }); tset(m); return; } await rpc('looks_trade_offer', { p_to: to, p_give: give, p_want: want, p_note: note || null }); cache = null; },
  async answer(id: number, accept: boolean) { if (TEST) { const m = tget(); m.trades = m.trades.map(t => t.id === id ? { ...t, status: accept ? 'accepted' : t.mine ? 'cancelled' : 'declined' } : t); tset(m); return; } await rpc('looks_trade_answer', { p_id: id, p_accept: accept }); cache = null; },
  async request(item: string, on = true) { if (TEST) { const m = tget(); m.catalog = m.catalog.map(c => c.item === item ? { ...c, my_request: on, requests: (c.requests || 0) + (on ? 1 : -1) } : c); tset(m); return; } await rpc('looks_request', { p_item: item, p_on: on }); cache = null; },
  async bid(id: number, amount: number) { if (TEST) { const m = tget(); m.auctions = (m.auctions || []).map(a => a.id === id ? { ...a, mine: amount, bids: a.bids + (a.mine ? 0 : 1), top: [...a.top.filter(t => !t.me), { name: 'You', amount, me: true, won: null }].sort((x, y) => y.amount - x.amount) } : a); tset(m); return; } await rpc('looks_bid', { p_auction: id, p_amount: amount }); cache = null; },
  async members(q: string): Promise<{ id: string; name: string; player: string | null }[]> { if (TEST) return q.length < 2 ? [] : [{ id: 't1', name: 'Test member', player: 'Vipin' }, { id: 't2', name: 'Another fan', player: null }]; return (await rpc<any[]>('looks_members', { p_q: q })) || []; },
  async itemsOf(u: string): Promise<string[]> { if (TEST) return ['badge_crown', 'banner_sunset']; return (await rpc<string[]>('looks_items_of', { p_user: u })) || []; },
  async showcase(key: string): Promise<Showcase> { if (TEST) { const m = tget(); return m.owned.length ? { user: 'me', name: 'You', me: true, show: m.worn?.showcase !== false, worn: m.worn || {}, items: m.owned } : null; } const r = await sb.rpc('looks_showcase', { p_key: key }); return r.error ? null : r.data as Showcase; },
  async setShowcase(on: boolean) { if (TEST) { const m = tget(); m.worn = { ...(m.worn || {}), showcase: on }; tset(m); return; } await rpc('looks_showcase_set', { p_on: on }); cache = null; },
  async of(ids: string[]): Promise<Record<string, Worn>> { if (TEST || !ids.length) return {}; const r = await sb.rpc('looks_of2', { p_ids: ids }); return r.error ? {} : (r.data || {}); },
};
export const sellValue = (c: Item, cat: Item[]) => Math.round((c.meta?.pack ? (cat.find(x => x.item === c.meta.pack)?.price || 0) / 3 : c.price) * 0.5 * 100) / 100;
export function useCatalog() { const [C, setC] = useState<Item[] | null>(null); useEffect(() => { looks.mine().then(m => setC(m?.catalog || [])).catch(() => setC([])); }, []); return C; }
export const metaOf = (cat: Item[] | null | undefined, item?: string | null) => item && cat ? cat.find(c => c.item === item)?.meta || null : null;
export const nameOf = (cat: Item[] | null | undefined, item?: string | null) => item && cat ? cat.find(c => c.item === item)?.name || null : null;
export function useMine() { const [L, setL] = useState<Mine | undefined | null>(null); useEffect(() => { const f = () => looks.mine().then(setL).catch(() => setL(undefined)); f(); window.addEventListener('lcl-wallet', f); return () => window.removeEventListener('lcl-wallet', f); }, []); return L; }
