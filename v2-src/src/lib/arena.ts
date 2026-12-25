import { useEffect, useState } from 'react';
import { sb } from './supabase';

// LCL Challenge Arena: chat, challenges, supporters, results. Everything is decided in Supabase (supabase/arena.sql);
// the website only shows it. Friendly game: points have no cash value.
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const ok = <T,>(r: { data: any; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };
export const missing = (m: string) => /function|schema cache|does not exist/i.test(m || '');

export type Msg = { id: number; user: string; name: string; key: string | null; body: string | null; deleted: boolean; at: string; mine: boolean;
  reply: { id: number; name: string; body: string | null } | null; reacts: Record<string, number>; my_reacts: string[]; pending?: boolean; failed?: boolean;
  muted?: boolean; poll?: Poll | null; sys?: boolean };
export type Poll = { id: number; q: string; options: string[]; counts: Record<string, number>; mine: number | null; closes_at: string | null };
export type Room = { room: string; title: string; kind: string; at: string | null; last: { id: number; body: string; name: string; at: string } | null; unread: number };
export type Ch = { id: number; kind: 'player' | 'h2h' | 'team_total' | 'team' | 'custom'; status: string; statement: string;
  creator: string; creator_name: string; creator_key: string | null; opponent: string | null; opponent_name: string | null; opponent_key: string | null;
  match_id: string; team_a: string; team_b: string; team: string | null; player: string | null; player_name: string | null; player2: string | null; player2_name: string | null;
  metric: string | null; op: string | null; val: number | null; closes_at: string; created_at: string;
  outcome: boolean | null; actual: { text?: string; value?: number; value2?: number; result?: string } | null; winner: string | null; winner_name: string | null; void_reason: string | null; settled_at: string | null;
  sup_a: number; sup_b: number; comments: number; my_side: 'a' | 'b' | null; me: 'creator' | 'opponent' | null; heat?: number;
  starts_at?: string; supporters?: { side: 'a' | 'b'; name: string; key: string | null }[]; points?: { name: string; points: number; reason: string }[];
  open?: boolean; stake?: number; rematch_of?: number | null; pinned?: boolean };
export type BoardRow = { user: string; name: string; key: string | null; played: number; won: number; lost: number; predicted: number; made: number; support: number; streak: number; best: number; points: number };
export type Rival = { a: string; b: string; a_name: string; b_name: string; a_key: string | null; b_key: string | null; total: number; a_wins: number; b_wins: number; active: number; last_winner: string | null; last_at: string; mine: boolean };
export type Opts = { matches: { match_id: string; team_a: string; team_b: string; starts_at: string; title: string }[]; members: { id: string; name: string; key: string | null; team: string | null }[] };

export const STATUS: Record<string, [string, string]> = {
  pending: ['🟡', 'Waiting for an answer'], active: ['🟢', 'Active'], rejected: ['🔴', 'Rejected'], cancelled: ['⚪', 'Cancelled'], expired: ['⚪', 'Not answered in time'],
  awaiting: ['⏳', 'Waiting for the scorecard'], completed: ['🏆', 'Completed'], void: ['⚪', 'No result'], disputed: ['⚠️', 'Admin is checking']
};
export const REACTS = ['👍', '😂', '🔥', '👏', '😮', '❤️', '🏏', '😢'];
export const nice = (s: string | null | undefined) => String(s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/\bLcl\b/g, '').replace(/Gaints/g, 'Giants').replace(/\s+/g, ' ').trim();
export const SITE = 'https://lcl-league.github.io/lcl-league/';
export const shareChallenge = (c: Ch) => {
  const vs = c.opponent ? `${nice(c.creator_name)} vs ${nice(c.opponent_name)}` : `${nice(c.team_a)} vs ${nice(c.team_b)}`;
  const t = `🔥 LCL CHALLENGE ARENA 🔥\n\n⚔️ ${vs.toUpperCase()}\n\n🎯 Challenge: ${c.statement}!\n\n🏏 Match: ${nice(c.team_a)} v ${nice(c.team_b)}\n\n🔥 Who will win this challenge? Join the discussion on LCL!\n\n${SITE}#/arena/c/${c.id}`;
  window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener');
};

// ---------- test build (no database): a small sample so every screen can be looked at ----------
const now = Date.now(), iso = (m: number) => new Date(now + m * 6e4).toISOString();
const T_CH: Ch[] = [
  { id: 3, kind: 'player', status: 'active', statement: 'Sreeraj will score no more than 50 runs', creator: 't', creator_name: 'Fahad Lcl', creator_key: 'fahad lcl', opponent: 'u2', opponent_name: 'Sreeraj', opponent_key: 'sreeraj', match_id: 'm1', team_a: 'ROYAL CHALLENGERS BANGALORE', team_b: 'MUMBAI INDIANS', team: null, player: 'sreeraj', player_name: 'Sreeraj', player2: null, player2_name: null, metric: 'runs', op: 'lte', val: 50, closes_at: iso(150), created_at: iso(-60), outcome: null, actual: null, winner: null, winner_name: null, void_reason: null, settled_at: null, sup_a: 6, sup_b: 9, comments: 4, my_side: 'a', me: 'creator' },
  { id: 2, kind: 'team', status: 'active', statement: 'Royal Challengers Bangalore will beat Mumbai Indians', creator: 'u3', creator_name: 'Shamnas', creator_key: null, opponent: null, opponent_name: null, opponent_key: null, match_id: 'm1', team_a: 'ROYAL CHALLENGERS BANGALORE', team_b: 'MUMBAI INDIANS', team: 'ROYAL CHALLENGERS BANGALORE', player: null, player_name: null, player2: null, player2_name: null, metric: 'win', op: null, val: null, closes_at: iso(150), created_at: iso(-90), outcome: null, actual: null, winner: null, winner_name: null, void_reason: null, settled_at: null, sup_a: 15, sup_b: 22, comments: 35, my_side: null, me: null },
  { id: 1, kind: 'h2h', status: 'completed', statement: 'Fahad will score more runs than Sreeraj', creator: 't', creator_name: 'Fahad Lcl', creator_key: 'fahad lcl', opponent: 'u2', opponent_name: 'Sreeraj', opponent_key: 'sreeraj', match_id: 'm0', team_a: 'KOLKATA KNIGHT RIDERS', team_b: 'PUNJAB KINGS', team: null, player: 'fahad lcl', player_name: 'Fahad Lcl', player2: 'sreeraj', player2_name: 'Sreeraj', metric: 'runs', op: null, val: null, closes_at: iso(-2000), created_at: iso(-2200), outcome: true, actual: { text: 'Fahad: 40 runs, Sreeraj: 32 runs' }, winner: 't', winner_name: 'Fahad Lcl', void_reason: null, settled_at: iso(-1800), sup_a: 3, sup_b: 4, comments: 7, my_side: 'a', me: 'creator' }
];
const T_MSG: Msg[] = [
  { id: 1, user: 'u2', name: 'Sreeraj', key: 'sreeraj', body: 'Challenge accepted. Just wait and watch! 🔥', deleted: false, at: iso(-50), mine: false, reply: null, reacts: { '🔥': 3 }, my_reacts: [] },
  { id: 2, user: 'u3', name: 'Shamnas', key: null, body: "I'm supporting Sreeraj! 💪", deleted: false, at: iso(-40), mine: false, reply: null, reacts: {}, my_reacts: [] },
  { id: 3, user: 't', name: 'Fahad Lcl', key: 'fahad lcl', body: 'Sreeraj cannot score more than 50 today! 😂', deleted: false, at: iso(-30), mine: true, reply: { id: 1, name: 'Sreeraj', body: 'Challenge accepted. Just wait and watch! 🔥' }, reacts: { '😂': 2 }, my_reacts: ['😂'] }
];

export const arena = {
  async can(): Promise<boolean | undefined> { if (TEST) return true; const r = await sb.rpc('arena_can'); if (r.error) return missing(r.error.message) ? undefined : false; return !!r.data; },
  async rooms(): Promise<Room[]> { if (TEST) return [{ room: 'general', title: '💬 General chat', kind: 'general', at: null, last: { id: 3, body: 'Who is winning tonight?', name: 'Vipin', at: iso(-5) }, unread: 2 }, { room: 'match:m1', title: '🏏 Royal Challengers Bangalore v Mumbai Indians', kind: 'match', at: iso(150), last: null, unread: 0 }, { room: 'team:MUMBAI INDIANS', title: '🛡️ Mumbai Indians room', kind: 'team', at: null, last: null, unread: 0 }]; return ok<Room[]>(await sb.rpc('arena_rooms')) || []; },
  async messages(room: string, before?: number): Promise<Msg[]> { if (TEST) return before ? [] : T_MSG; return ok<Msg[]>(await sb.rpc('arena_messages_get', { p_room: room, p_before: before ?? null, p_limit: 40 })) || []; },
  async send(room: string, body: string, reply?: number | null): Promise<number> { if (TEST) return Date.now(); return ok<number>(await sb.rpc('arena_send', { p_room: room, p_body: body, p_reply: reply ?? null })); },
  async read(room: string, id: number) { if (TEST) return; await sb.rpc('arena_read', { p_room: room, p_id: id }); },
  async del(id: number) { if (TEST) return; ok(await sb.rpc('arena_delete', { p_id: id })); },
  async react(id: number, e: string) { if (TEST) return; ok(await sb.rpc('arena_react', { p_id: id, p_emoji: e })); },
  async report(id: number | null, reason: string, ch?: number) { if (TEST) return; ok(await sb.rpc('arena_report', { p_id: id, p_reason: reason, p_challenge: ch ?? null })); },
  async feed(filter = 'all', before?: number, user?: string, match?: string): Promise<Ch[]> { if (TEST) return filter === 'done' ? T_CH.filter(c => c.status === 'completed') : T_CH; return ok<Ch[]>(await sb.rpc('arena_feed', { p_filter: filter, p_before: before ?? null, p_user: user ?? null, p_match: match ?? null })) || []; },
  async get(id: number): Promise<Ch | null> { if (TEST) { const c = T_CH.find(x => x.id === id) || T_CH[0]; return { ...c, starts_at: c.closes_at, supporters: [{ side: 'a', name: 'Fahad Lcl', key: 'fahad lcl' }, { side: 'b', name: 'Sreeraj', key: 'sreeraj' }, { side: 'b', name: 'Shamnas', key: null }], points: [] }; } return ok<Ch>(await sb.rpc('arena_get', { p_id: id })); },
  async options(): Promise<Opts> { if (TEST) return { matches: [{ match_id: 'm1', team_a: 'ROYAL CHALLENGERS BANGALORE', team_b: 'MUMBAI INDIANS', starts_at: iso(150), title: 'Match 47' }], members: [{ id: 'u2', name: 'Sreeraj', key: 'sreeraj', team: 'MUMBAI INDIANS' }, { id: 'u3', name: 'Vipin', key: 'vipin', team: 'CHENNAI SUPER KINGS' }] }; return ok<Opts>(await sb.rpc('arena_options')); },
  async create(p: any): Promise<number> { if (TEST) return 3; return ok<number>(await sb.rpc('arena_create', { p })); },
  async respond(id: number, action: 'accept' | 'reject' | 'cancel'): Promise<string> { if (TEST) return action; return ok<string>(await sb.rpc('arena_respond', { p_id: id, p_action: action })); },
  async support(id: number, side: 'a' | 'b' | '') { if (TEST) return; ok(await sb.rpc('arena_support', { p_id: id, p_side: side })); },
  async board(): Promise<BoardRow[]> { if (TEST) return [{ user: 't', name: 'Fahad Lcl', key: 'fahad lcl', played: 5, won: 4, lost: 1, predicted: 2, made: 6, support: 12, streak: 3, best: 3, points: 60 }, { user: 'u2', name: 'Sreeraj', key: 'sreeraj', played: 5, won: 1, lost: 4, predicted: 3, made: 2, support: 20, streak: 0, best: 1, points: 25 }]; return ok<BoardRow[]>(await sb.rpc('arena_board')) || []; },
  async rivalries(): Promise<Rival[]> { if (TEST) return [{ a: 't', b: 'u2', a_name: 'Fahad Lcl', b_name: 'Sreeraj', a_key: 'fahad lcl', b_key: 'sreeraj', total: 15, a_wins: 9, b_wins: 6, active: 2, last_winner: 'Fahad Lcl', last_at: iso(-30), mine: true }]; return ok<Rival[]>(await sb.rpc('arena_rivalries')) || []; },
  async profile(key: string): Promise<any> { if (TEST) return { linked: true, user: 'u2', name: 'Sreeraj', me: false, can: true, stats: { played: 5, won: 1, lost: 4, points: 25, streak: 0, best: 1 }, rank: 2, recent: T_CH }; const r = await sb.rpc('arena_profile', { p_key: key }); if (r.error) return null; return r.data; },
  async search(q: string, status = '', kind = ''): Promise<Ch[]> { if (TEST) return T_CH.filter(c => (c.statement + c.creator_name + (c.opponent_name || '') + c.team_a + c.team_b).toLowerCase().includes(q.toLowerCase())); return ok<Ch[]>(await sb.rpc('arena_search', { p_q: q, p_status: status || null, p_kind: kind || null })) || []; },
  async highlights(): Promise<{ matches: Ch[]; week: Ch | null } | null> { if (TEST) return { matches: [T_CH[0]], week: T_CH[2] }; const r = await sb.rpc('arena_highlights'); return r.error ? null : r.data as any; },
  async activity(): Promise<{ title: string; body: string; url: string; at: string }[]> { if (TEST) return [{ title: '⚔️ Sreeraj challenged you!', body: '"Fahad will score fewer than 20 runs"', url: '#/arena/c/3', at: iso(-20) }]; const r = await sb.rpc('arena_activity'); return r.error ? [] : (r.data as any) || []; },
  async badges(user: string): Promise<string[]> { if (TEST) return ['first', 'five', 'rival']; const r = await sb.rpc('arena_badges', { u: user }); return r.error ? [] : (r.data as any) || []; },
  // who is in this room right now, and who is typing (Supabase Realtime presence; nothing is saved)
  presence(room: string, me: { id: string; name: string }, on: (online: string[], typing: string[]) => void) {
    if (TEST) { on([me.name, 'Sreeraj', 'Vipin'], []); return { typing: () => { }, off: () => { } }; }
    const typing = new Map<string, number>(); let online: string[] = [];
    const emit = () => { const now = Date.now(); typing.forEach((t, k) => { if (now - t > 4000) typing.delete(k); }); on(online, [...typing.keys()]); };
    const ch = sb.channel('arena-pres:' + room, { config: { presence: { key: me.id } } });
    ch.on('presence', { event: 'sync' }, () => { const st = ch.presenceState() as Record<string, any[]>; online = Object.values(st).map(v => v[0]?.name).filter(Boolean); emit(); })
      .on('broadcast', { event: 'typing' }, (p: any) => { if (p?.payload?.id !== me.id) { typing.set(p.payload.name, Date.now()); emit(); } })
      .subscribe(async (s: string) => { if (s === 'SUBSCRIBED') await ch.track({ name: me.name }); });
    const iv = setInterval(emit, 2000); let last = 0;
    return { typing: () => { const n = Date.now(); if (n - last > 2500) { last = n; ch.send({ type: 'broadcast', event: 'typing', payload: { id: me.id, name: me.name } }); } }, off: () => { clearInterval(iv); sb.removeChannel(ch); } };
  },
  async pollCreate(room: string, q: string, options: string[], hours = 24): Promise<number> { if (TEST) return 1; return ok<number>(await sb.rpc('arena_poll_create', { p_room: room, p_q: q, p_options: options, p_hours: hours })); },
  async pollVote(id: number, opt: number) { if (TEST) return; ok(await sb.rpc('arena_poll_vote', { p_poll: id, p_opt: opt })); },
  async mute(target: string, on: boolean) { if (TEST) return; ok(await sb.rpc('arena_mute', { p_target: target, p_on: on })); },
  async mutes(): Promise<{ target: string; name: string | null }[]> { if (TEST) return []; const r = await sb.rpc('arena_mutes_mine'); return r.error ? [] : (r.data as any) || []; },
  async fanwars(month?: string): Promise<{ team: string; points: number; fans: number; top: string | null }[]> { if (TEST) return [{ team: 'ROYAL CHALLENGERS BANGALORE', points: 60, fans: 3, top: 'Fahad Lcl' }, { team: 'MUMBAI INDIANS', points: 25, fans: 2, top: 'Sreeraj' }]; return ok<any>(await sb.rpc('arena_fanwars', { p_month: month ?? null })) || []; },
  async boardMonth(month: string): Promise<{ user: string; name: string; key: string | null; points: number; won: number; played: number; predicted: number }[]> { if (TEST) return [{ user: 't', name: 'Fahad Lcl', key: 'fahad lcl', points: 30, won: 2, played: 2, predicted: 0 }]; return ok<any>(await sb.rpc('arena_board_month', { p_month: month })) || []; },
  async champions(): Promise<{ month: string; user: string; name: string; key: string | null; points: number }[]> { if (TEST) return [{ month: '2026-11', user: 't', name: 'Fahad Lcl', key: 'fahad lcl', points: 30 }]; const r = await sb.rpc('arena_champions'); return r.error ? [] : (r.data as any) || []; },
  async daily(): Promise<{ open: Daily[]; recent: Daily[]; me: { right: number; played: number } | null; top: { name: string; right: number; played: number }[] } | null> {
    if (TEST) return { open: [{ id: 1, match_id: 'm1', player: 'sreeraj', player_name: 'Sreeraj', team: 'MUMBAI INDIANS', val: 30, statement: 'Sreeraj will score at least 30 runs', closes_at: iso(150), status: 'open', outcome: null, actual: null, agree: 6, disagree: 3, mine: null }], recent: [{ id: 0, match_id: 'm0', player: 'fahad lcl', player_name: 'Fahad Lcl', team: 'ROYAL CHALLENGERS BANGALORE', val: 25, statement: 'Fahad Lcl will score at least 25 runs', closes_at: iso(-1500), status: 'done', outcome: true, actual: 34, agree: 4, disagree: 5, mine: true }], me: { right: 3, played: 4 }, top: [{ name: 'Fahad Lcl', right: 3, played: 4 }] };
    const r = await sb.rpc('arena_daily_get'); return r.error ? null : r.data as any; },
  async dailyVote(id: number, agree: boolean) { if (TEST) return; ok(await sb.rpc('arena_daily_vote', { p_id: id, p_agree: agree })); },
  async h2h(other: string): Promise<{ name: string; me: number; them: number; total: number; active: number; last: { id: number; statement: string; winner: string } | null } | null> {
    if (TEST) return { name: 'Sreeraj', me: 5, them: 3, total: 8, active: 1, last: { id: 3, statement: 'Sreeraj will score fewer than 20 runs', winner: 'Fahad Lcl' } };
    const r = await sb.rpc('arena_h2h', { p_other: other }); return r.error ? null : r.data as any; },
  async prefs(): Promise<Record<string, boolean> | null> { if (TEST) return JSON.parse(localStorage.getItem('lcl.test.aprefs') || '{"challenges":true,"results":true,"mentions":true,"chat":true,"matchday":true,"weekly":true}'); const r = await sb.rpc('arena_prefs_get'); return r.error ? null : r.data as any; },
  async setPrefs(p: Record<string, boolean>): Promise<Record<string, boolean>> { if (TEST) { localStorage.setItem('lcl.test.aprefs', JSON.stringify(p)); return p; } return ok<any>(await sb.rpc('arena_prefs_set', { p })); },
  async hof(): Promise<any> { if (TEST) return { wins: { name: 'Fahad Lcl', key: 'fahad lcl', n: 7 }, points: { name: 'Fahad Lcl', key: 'fahad lcl', n: 120 }, streak: { name: 'Sreeraj', key: 'sreeraj', n: 4 }, caller: { name: 'Shamnas', key: null, n: 9, of: 11 }, doubles: { name: 'Sreeraj', key: 'sreeraj', n: 2 }, maker: { name: 'Fahad Lcl', key: 'fahad lcl', n: 14 }, upset: { id: 3, statement: 'Sreeraj will score fewer than 20 runs', name: 'Sreeraj', for: 2, against: 7 }, rivalry: { a: 'Fahad Lcl', b: 'Sreeraj', n: 6 } };
    const r = await sb.rpc('arena_hof'); return r.error ? null : r.data; },
  async teamNote(team: string): Promise<{ note: { body: string; at: string; by: string } | null; can: boolean; captain: string | null } | null> {
    if (TEST) return { note: { body: 'Practice at 7 PM tonight — playing XI will be posted here.', at: new Date().toISOString(), by: 'Fahad Lcl' }, can: true, captain: 'Aji P Jose' };
    const r = await sb.rpc('team_note_get', { p_team: team }); return r.error ? null : r.data as any; },
  async setTeamNote(team: string, body: string, alert = true) { if (TEST) return; ok(await sb.rpc('team_note_set', { p_team: team, p_body: body, p_alert: alert })); },
  async welcome(): Promise<string | null> { if (TEST) return '👋 Welcome to the LCL Challenge Arena! Keep it friendly.'; const r = await sb.rpc('arena_welcome'); return r.error ? null : (r.data as any); },
  async week(): Promise<any | null> { if (TEST) return { challenges: 6, decided: 4, messages: 40, top: { name: 'Fahad Lcl', points: 20 }, upset: { statement: 'Sreeraj will score fewer than 20 runs', winner: 'Sreeraj', for: 2, against: 7 }, rivalry: { a: 'Fahad Lcl', b: 'Sreeraj', n: 2 } }; const r = await sb.rpc('arena_week_get'); return r.error ? null : r.data; },
  async adminWelcome(t: string) { if (TEST) return; ok(await sb.rpc('arena_admin_welcome', { p_text: t })); },
  async admin(): Promise<any> { if (TEST) return { settings: { audience: 'admins', chat_on: true, challenges_on: true, pts_win: 10, pts_predict: 5, pts_streak3: 10, pts_streak5: 25, blocked_words: ['fool'] }, auto: { last_run: iso(-3), last_note: 'ok · 0 decided' }, counts: { messages: 12, messages_today: 5, challenges: 3, open: 2, members: 4 }, reports: [], review: [], bans: [] }; const r = await sb.rpc('arena_admin'); if (r.error) { if (missing(r.error.message)) return { missing: true }; throw new Error(r.error.message); } return r.data; },
  async adminDo(action: string, p: any = {}) { if (TEST) return; ok(await sb.rpc('arena_admin_do', { p_action: action, p })); },
  // live: any new or changed message in this room (the room is then reloaded through arena_messages_get)
  live(room: string, onChange: () => void, onStatus?: (s: string) => void) {
    if (TEST) { onStatus?.('SUBSCRIBED'); return () => { }; }
    const ch = sb.channel('arena-' + room + '-' + Math.random().toString(36).slice(2, 7))
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'arena_messages', filter: `room=eq.${room}` }, () => onChange())
      .subscribe((s: string) => onStatus?.(s));
    return () => { sb.removeChannel(ch); };
  }
};

// is the arena open for this member? (admins only while testing) — cached for the session
let canP: Promise<boolean | undefined> | null = null;
export function useArenaCan() {
  const [c, setC] = useState<boolean | undefined | null>(null);
  useEffect(() => { let dead = false; (canP ||= arena.can().catch(() => false)).then(v => { if (!dead) setC(v); }); return () => { dead = true; }; }, []);
  return c;
}
export const opWord = (op: string | null) => ({ gt: 'more than', gte: 'at least', lt: 'fewer than', lte: 'no more than' } as Record<string, string>)[op || ''] || '';
export const left = (iso: string) => { const ms = Date.parse(iso) - Date.now(); if (ms <= 0) return 'closed'; const m = Math.round(ms / 6e4); if (m < 60) return `${m} min left`; const h = Math.floor(m / 60); if (h < 48) return `${h} h ${m % 60} min left`; return `${Math.floor(h / 24)} days left`; };

export const BADGES: Record<string, [string, string]> = {
  champion: ['👑', 'Monthly Arena champion'], sharp: ['🎯', 'Sharpshooter — 5 right daily picks in a row'], hunter: ['🦆', 'Duck Hunter — 3 wins calling a low score'], starter: ['⚔️', 'First challenge thrown'],
  first: ['🥇', 'First challenge win'], five: ['🖐️', 'Five challenge wins'], ten: ['🔟', 'Ten challenge wins'],
  predictor: ['🎯', 'Prediction expert (10 right picks)'], rival: ['🤼', 'Rivalry champion'], unbeaten: ['🔥', 'Unbeaten — 5 wins in a row']
};

// quick challenge ideas for a match, from this season's scorecards (s09.json results): who is in form
export type Idea = { label: string; fill: Record<string, string> };
export function ideasFor(s09: any, a: string, b: string): Idea[] {
  if (!s09?.teams) return [];
  const up = (x: string) => String(x || '').toUpperCase().replace(/GIANTS/g, 'GAINTS');
  const teams = s09.teams.filter((t: any) => [up(a), up(b)].includes(up(t.name)));
  const st = new Map<string, { r: number; bi: number; w: number; wi: number; s6: number }>();
  (s09.results || []).forEach((res: any) => Object.entries(res.lines || {}).forEach(([id, l]: [string, any]) => {
    const x = st.get(id) || { r: 0, bi: 0, w: 0, wi: 0, s6: 0 }; if ('r' in l) { x.r += l.r || 0; x.bi++; x.s6 += l.s6 || 0; } if ('w' in l) { x.w += l.w || 0; x.wi++; } st.set(id, x); }));
  const r5 = (v: number) => Math.max(10, Math.round(v / 5) * 5);
  const out: Idea[] = [];
  const nm = (n: string) => nice(n);
  out.push({ label: `🛡️ ${nm(a)} will win`, fill: { type: 'team', team: a } }, { label: `🛡️ ${nm(b)} will win`, fill: { type: 'team', team: b } });
  const bats: { id: string; name: string; avg: number; team: string }[] = [], bowls: typeof bats = [], hit: typeof bats = [];
  teams.forEach((t: any) => (t.players || []).forEach((p: any) => { const x = st.get(p.id); if (!x) return;
    if (x.bi >= 2) bats.push({ id: p.id, name: p.name, avg: x.r / x.bi, team: t.name });
    if (x.wi >= 2) bowls.push({ id: p.id, name: p.name, avg: x.w / x.wi, team: t.name });
    if (x.bi >= 2) hit.push({ id: p.id, name: p.name, avg: x.s6 / x.bi, team: t.name }); }));
  bats.sort((p, q) => q.avg - p.avg); bowls.sort((p, q) => q.avg - p.avg); hit.sort((p, q) => q.avg - p.avg);
  [up(a), up(b)].forEach(T => { const p = bats.find(x => up(x.team) === T); if (p) out.push({ label: `🏏 ${nm(p.name)} will score at least ${r5(p.avg)}`, fill: { type: 'runs', player: p.id, op: 'gte', val: String(r5(p.avg)) } }); });
  if (bowls[0]) out.push({ label: `🎯 ${nm(bowls[0].name)} will take at least 2 wickets`, fill: { type: 'wickets', player: bowls[0].id, op: 'gte', val: '2' } });
  if (hit[0] && hit[0].avg >= 0.8) out.push({ label: `💥 ${nm(hit[0].name)} will hit at least 2 sixes`, fill: { type: 'sixes', player: hit[0].id, op: 'gte', val: '2' } });
  const ba = bats.find(x => up(x.team) === up(a)), bb = bats.find(x => up(x.team) === up(b));
  if (ba && bb) out.push({ label: `⚔️ ${nm(ba.name)} will outscore ${nm(bb.name)}`, fill: { type: 'h2h', player: ba.id, player2: bb.id, h2h: 'runs' } });
  return out;
}

// cricket sticker pack: sent as ':stk:<name>' and drawn here (the database only accepts these names)
export const STICKERS: Record<string, [string, string]> = {
  howzat: ['🙋', 'HOWZAT!'], six: ['💥', 'SIX!'], four: ['🏏', 'FOUR!'], bowled: ['🎯', 'BOWLED!'], duck: ['🦆', 'DUCK!'], catch: ['🧤', 'WHAT A CATCH!'],
  wicket: ['☝️', 'OUT!'], century: ['💯', 'CENTURY!'], fifty: ['5️⃣0️⃣', 'FIFTY!'], appeal: ['📢', 'APPEAL!'], dropped: ['🤦', 'DROPPED!'], umpire: ['🧑‍⚖️', 'UMPIRE!?'],
  trophy: ['🏆', 'CHAMPIONS!'], fire: ['🔥', 'ON FIRE!'], clap: ['👏', 'WELL PLAYED!']
};
export const sticker = (body: string | null) => { const m = /^:stk:([a-z]+)$/.exec(body || ''); return m && STICKERS[m[1]] ? STICKERS[m[1]] : null; };
export const thisMonth = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 7);
export const monthName = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export type Daily = { id: number; match_id: string; player: string; player_name: string; team: string | null; val: number; statement: string; closes_at: string; status: string; outcome: boolean | null; actual: number | null; agree: number; disagree: number; mine: boolean | null };
