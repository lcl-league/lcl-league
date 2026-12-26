import { sb, fastRpc } from './supabase';
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
// test build only: a recording can show any saved match state (window.__mpDemo)
const demo = () => (TEST ? (window as any).__mpDemo : null);
const sample = async (m: number) => {
  if (demo()) { const d = JSON.parse(JSON.stringify(demo())); d.server_time = new Date().toISOString(); if (d.now) d.now.deadline = new Date(Date.now() + ((window as any).__mpLeft ?? 100) * 1000).toISOString(); return d; } const s: any = JSON.parse(JSON.stringify((m === 71 ? await import('./testdata/mp71.json') : await import('./testdata/mp69.json')).default)); s.server_time = new Date().toISOString(); s.role.controls = s.now ? [s.now.batter, s.now.bowler] : []; if (s.now) s.now.deadline = new Date(Date.now() + 100e3).toISOString(); return s; };

// LCL Match Portal (supabase/portal/*.sql). Admins only while it is being tested.
const ok = <T,>(r: { data: any; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };
const rpc = async <T,>(fn: string, a: any = {}) => ok<T>(await sb.rpc(fn, a));
// time-critical calls skip the sign-in queue (see fastRpc)
const frpc = async <T,>(fn: string, a: any = {}) => ok<T>(await fastRpc(fn, a, 8000));
export type MPBall = { i: number; o: number; b: number; bat: string | null; bowl: string | null; bw: number | null; bt: number | null; r: number; x: number; w: boolean; k: string; fh: boolean; c: string; at: string };
export type MPState = {
  match: any; format: any; role: { admin: boolean; captain_of: string | null; team: string | null; player: string | null; controls?: string[]; test_team?: string | null; can_take?: string | null; acting?: string | null; following?: boolean; chat_team?: string | null };
  xi: { team: string; slot: number; key: string; name: string; linked: boolean; active: boolean; came_by: string | null }[];
  changes: any[]; left: Record<string, { sub: number; impact: number }>;
  innings: { inns: number; bat_team: string; bowl_team: string; runs: number; wkts: number; balls: number; extras: number; batter: string | null; free_hit: boolean; over_no: number; done: boolean }[];
  now: null | { over: number; status: string; bowler: string | null; ball_next: number; called_at: string; deadline: string; bowled: boolean | null; powerplay: boolean; batter: string | null; free_hit: boolean; changes: number; bat_changes: number; bat_blocked: string[]; my_over?: string | null; fh_extra?: boolean; rebowl?: boolean; rebowl_why?: 'wicket' | 'batter'; last_bowler?: string | null; stage_secs?: number; bat_in?: boolean | null; my_bat?: string | null };
  bowler_overs: Record<string, number>; out: string[]; balls: MPBall[]; server_time: string; extra?: any;
};
export const mp = {
  list: async () => TEST ? [{ id: 71, title: 'Test match', team_a: 'TEAM X', team_b: 'TEAM Y', start_at: new Date().toISOString(), status: 'live', test: true }, { id: 69, title: 'Test match', team_a: 'TEAM X', team_b: 'TEAM Y', start_at: new Date().toISOString(), status: 'done', test: true, result: { text: 'TEAM Y won by 6 wickets' } }] : rpc<any[] | null>('mp_list'),
  get: async (m: number) => TEST ? sample(m) as Promise<MPState> : frpc<MPState | null>('mp_get', { m }),
  create: (p: any) => rpc<number>('mp_create', { p }),
  auto: (m: number) => TEST ? Promise.resolve('idle') : rpc<string>('mp_auto', { m }),
  join: (m: number) => rpc('mp_join', { m }),
  call: (m: number, c: 'heads' | 'tails') => rpc('mp_toss_call', { m, p_call: c }),
  giveCap: (m: number, team: string, key: string) => rpc('mp_give_cap', { m, p_team: team, p_key: key }),
  teammates: (m: number) => rpc<{ key: string; name: string; captain: boolean }[]>('mp_teammates', { m }),
  follow: (m: number, on: boolean) => rpc<boolean>('mp_follow_set', { m, p_on: on }),
  report: (m: number, body: string) => rpc<number>('mp_report', { m, p_body: body }),
  reports: (m: number) => TEST ? Promise.resolve((window as any).__mpReports || []) : rpc<{ id: number; name: string; mine: boolean; body: string; at: string; status: string; decision: string | null }[]>('mp_reports_get', { m }),
  decide: (id: number, text: string) => rpc('mp_decide', { p_id: id, p_decision: text }),
  sides: (m: number) => TEST ? Promise.resolve({}) : rpc<Record<string, { size: number; people: { name: string; captain: boolean; me: boolean; players: string[] }[] }>>('mp_sides', { m }),
  joinSide: (m: number, team: string) => rpc('mp_join_side', { m, p_team: team }),
  extra: (m: number) => TEST ? Promise.resolve((window as any).__mpExtra || null) : frpc<any>('mp_extra', { m }),
  ready: (m: number, on: boolean) => rpc('mp_ready_set', { m, p_on: on }),
  potm: (m: number, key: string) => rpc('mp_potm_vote', { m, p_key: key }),
  toStats: (m: number, on: boolean) => rpc('mp_to_stats', { m, p_on: on }),
  net: (m: number) => rpc('mp_net', { m }),
  nudge: (m: number) => TEST ? Promise.resolve(null) : rpc('mp_nudge', { m }),
  here: (m: number) => TEST ? Promise.resolve(null) : frpc('mp_here', { m }),
  liveNow: () => TEST ? Promise.resolve((window as any).__mpLive || []) : rpc<{ id: number; test: boolean; team_a: string; team_b: string; status: string; start_at: string; score: string | null }[] | null>('mp_live_now'),
  umps: (ids: string[]) => TEST ? Promise.resolve(JSON.parse(localStorage.getItem('lcl.test.umps') || '{}')) : rpc<Record<string, { team: string | null; umps: { key: string; name: string }[] }>>('admin_fixture_umps', { p_ids: ids }),
  umpsSet: async (f: string, team: string, umps: { key: string; name: string }[]) => { if (TEST) { const o = JSON.parse(localStorage.getItem('lcl.test.umps') || '{}'); o[f] = { team, umps }; localStorage.setItem('lcl.test.umps', JSON.stringify(o)); return; } await rpc('admin_fixture_umps_set', { p_fixture: f, p_team: team, p_umps: umps }); },
  board: () => TEST ? Promise.resolve((window as any).__mpBoard || []) : rpc<any[] | null>('mp_umpire_board'),
  takeCap: (m: number, team: string) => rpc('mp_take_cap', { m, p_team: team }),
  toss: (m: number, c: 'bat' | 'bowl') => rpc('mp_toss_choose', { m, p_choice: c }),
  xi: (m: number, team: string, p: { key: string; name: string }[]) => rpc('mp_set_xi', { m, p_team: team, p }),
  name: (m: number, role: 'batter' | 'bowler', key: string) => frpc('mp_name', { m, p_role: role, p_key: key }),
  rename: (m: number, role: 'batter' | 'bowler', key: string) => rpc('mp_rename', { m, p_role: role, p_key: key }),
  bowl: (m: number, d: string) => frpc('mp_bowl', { m, p_digits: d }),
  bat: (m: number, d: string) => frpc<{ runs: number; out: boolean }>('mp_bat', { m, p_digits: d }),
  change: (m: number, team: string, kind: 'sub' | 'impact', out: string, inn: string, name: string) => rpc('mp_change', { m, p_team: team, p_kind: kind, p_out: out, p_in: inn, p_in_name: name }),
  hold: (m: number, reason: string) => rpc('mp_hold', { m, p_reason: reason }),
  admin: (m: number, action: string, p: any = {}) => rpc('mp_admin', { m, p_action: action, p }),
  chatState: async (m: number) => TEST ? { public: true, why: null as string | null } :  rpc<{ public: boolean; why: string | null } | null>('mp_chat_state', { m }),
  chat: async (m: number, room: string, after = 0) => TEST && (window as any).__mpChat ? (window as any).__mpChat[room] || [] : TEST ? [{ id: 1, name: 'VIPIN', mine: false, body: 'Good luck both teams!', at: new Date().toISOString() }] :  rpc<{ id: number; name: string; mine: boolean; body: string; at: string }[] | null>('mp_chat_get', { m, p_room: room, p_after: after }),
  say: (m: number, room: string, body: string) => rpc('mp_chat_send', { m, p_room: room, p_body: body }),
};
// the bowling pattern for an over, as the engine checks it
export function bowlHint(d: string, pp: boolean): string | null {
  if (!/^[12346]{6}$/.test(d)) return d.length === 6 ? 'Use only 1, 2, 3, 4 and 6.' : null;
  const c: Record<string, number> = {}; [...d].forEach(x => c[x] = (c[x] || 0) + 1); const v = Object.values(c).sort((a, b) => b - a);
  if (pp) return v.join(',') === '2,1,1,1,1' ? null : 'Powerplay: one digit twice, every other digit once (e.g. 662341).';
  return v[0] > 2 ? 'No digit more than twice in an over.' : null;
}
export const overs = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;
