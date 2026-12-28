import { sb, friendly } from './supabase';

// International trade window (supabase/trade_window.sql). In a trial window an admin can act as any player ("as").
export type TWin = { id: number; name: string; status: 'setup' | 'open' | 'closed'; trial: boolean; min_release: number; opens_at: string | null; closes_at: string | null };
export type TTeam = { team: string; captain: string | null; vc: string | null; wallet: number | null; held: number | null; released: number; squad: number };
export type TPlayer = { k: string; name: string; team: string; home: string; price: number; role: string | null; info?: { m12?: number; r12?: number; w12?: number; sr12?: number | null; econ12?: number | null; last?: string } };
export type TListing = { id: number; k: string; from_team: string; kind: 'release' | 'self'; status: 'pending' | 'listed' | 'rejected' | 'sold' | 'withdrawn'; price: number; by_key: string | null; created_at: string };
export type TOffer = { id: number; listing: number; k: string; to_team: string; price: number; status: 'player' | 'admin' | 'approved' | 'declined' | 'expired' | 'cancelled' | 'rejected'; by_key: string | null; created_at: string; expires_at: string };
export type TSwap = { id: number; from_team: string; to_team: string; give: string[]; gets: string[]; diff: number; status: 'captain' | 'players' | 'admin' | 'approved' | 'declined' | 'cancelled' | 'expired' | 'rejected'; by_key: string | null; created_at: string; expires_at: string; ok: Record<string, boolean> };
export type TEvent = { id: number; kind: string; k: string | null; from_team: string | null; to_team: string | null; price: number | null; text: string; at: string };
export type TState = { admin: boolean; me: string | null; myteam: string | null; win?: TWin; windows: { id: number; name: string; trial: boolean; status: string }[];
  teams: TTeam[]; players: TPlayer[]; listings: TListing[]; offers: TOffer[]; offerCount: Record<string, number>; events: TEvent[]; seeall?: boolean; capteam?: string | null };

const TEST = import.meta.env.VITE_TEST_AUTH === '1';
async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (TEST) { const demo = (window as any).__tradeDemo; if (fn === 'trade_state') return (demo || (await import('./tradeFixture.json')).default) as any; if (fn === 'trade_trial_admins') return {} as any; if (fn === 'trade_swaps') return (demo?.swaps || []) as any; return 'Test mode: nothing saved.' as any; }
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(/function .* does not exist|schema cache/i.test(error.message) ? (/swap/.test(fn) ? 'Swaps are not set up yet — run 52 trade swaps.sql in Supabase.' : 'The trade window is not set up yet — run 47 trade window.sql in Supabase.') : friendly(error.message));
  return data as T;
}
export const trade = {
  // before any window exists the server sends only {admin, windows}: fill in the empty lists
  state: (win: number | null, as: string | null) => rpc<TState>('trade_state', { p_win: win, p_as: as }).then(x => ({ me: null, myteam: null, windows: [], teams: [], players: [], listings: [], offers: [], offerCount: {}, events: [], ...((x || {}) as any) }) as TState),
  list: (win: number, k: string, as: string | null) => rpc<string>('trade_list', { p_win: win, p_k: k, p_as: as }),
  unlist: (id: number, as: string | null) => rpc<void>('trade_unlist', { p_listing: id, p_as: as }),
  buy: (id: number, as: string | null) => rpc<string>('trade_buy', { p_listing: id, p_as: as }),
  cancel: (id: number, as: string | null) => rpc<void>('trade_cancel', { p_offer: id, p_as: as }),
  answer: (id: number, yes: boolean, as: string | null) => rpc<void>('trade_answer', { p_offer: id, p_yes: yes, p_as: as }),
  trialAdmins: (win: number) => rpc<Record<string, { id: string; name: string; me: boolean }>>('trade_trial_admins', { p_win: win }).catch(() => ({} as Record<string, { id: string; name: string; me: boolean }>)),
  leavers: (win: number, n: number) => rpc<number>('admin_trade_trial_leavers', { p_win: win, p_n: n }),
  swaps: (win: number, as: string | null) => rpc<TSwap[]>('trade_swaps', { p_win: win, p_as: as }).catch(() => [] as TSwap[]),
  swapsReady: () => rpc<TSwap[]>('trade_swaps', { p_win: 0, p_as: null }).then(() => true, (e: Error) => !/not set up/.test(e.message)),
  swapPropose: (win: number, give: string[], get: string[], as: string | null) => rpc<string>('trade_swap_propose', { p_win: win, p_give: give, p_get: get, p_as: as }),
  swapCaptain: (id: number, yes: boolean, as: string | null) => rpc<void>('trade_swap_captain', { p_swap: id, p_yes: yes, p_as: as }),
  swapPlayer: (id: number, yes: boolean, k: string | null, as: string | null) => rpc<void>('trade_swap_player', { p_swap: id, p_yes: yes, p_k: k, p_as: as }),
  swapCancel: (id: number, as: string | null) => rpc<void>('trade_swap_cancel', { p_swap: id, p_as: as }),
  decideSwap: (id: number, ok: boolean) => rpc<void>('admin_trade_swap', { p_swap: id, p_ok: ok }),
  save: (p: any) => rpc<number>('admin_trade_save', { p }),
  status: (win: number, s: string) => rpc<void>('admin_trade_status', { p_win: win, p_status: s }),
  decideListing: (id: number, ok: boolean) => rpc<void>('admin_trade_listing', { p_listing: id, p_ok: ok }),
  decideOffer: (id: number, ok: boolean) => rpc<void>('admin_trade_offer', { p_offer: id, p_ok: ok }),
};
