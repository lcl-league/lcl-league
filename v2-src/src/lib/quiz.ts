import { sb, fastRpc } from './supabase';
import { ANSWER, BREAK, REVEAL, type QQ } from './quizgen';

// Quiz Night: talks to Supabase (or runs a local demo with the same timing). All times are in this phone's clock.
export type Slot = { idx: number; session: number; kind: string; read: number; open: number; close: number };
export type Opt = { id: string; t: string; ml?: string };
export type QView = { idx: number; q: string; q_ml?: string | null; image?: string | null; options: Opt[] };
export type Reveal = { answer: string; choice: string | null; correct: boolean; points: number; away: boolean; right: number; answered: number; top: { name: string; points: number; me: boolean; gain?: number }[]; me: number };
export type Live = { online: number; joined: number; answered: number; names: string[]; rev?: number; paused?: boolean; cancelled?: boolean };
export type BoardRow = { name: string; player: string | null; points: number; correct: number; avg_ms: number; away: number; me: boolean };
export type QuizEvent = { id: number; title: string; starts: number; at?: number; ends: number; audience: string; sessions: { no: number; name: string }[]; prizes: number[]; rev?: number; paused?: boolean; cancelled?: boolean };
export type ReviewQ = { idx: number; session: number; kind: string; q: string; voided?: boolean; void_note?: string | null; q_ml?: string | null; reported?: boolean; image?: string | null; options: Opt[]; answer: string; mine: string | null; away: boolean; points: number; right: number; answered: number };
export interface Adapter {
  ev: QuizEvent; slots: Slot[]; eligible: boolean; demo?: boolean; more?: { id: number; title: string; starts: number; ends: number; at?: number }[];
  question(idx: number): Promise<QView>; answer(idx: number, id: string): Promise<void>; away(idx: number): Promise<void>;
  reveal(idx: number): Promise<Reveal>; board(): Promise<BoardRow[]>;
  join(take?: boolean): Promise<{ mine: boolean }>; live(idx: number | null): Promise<Live>; review(): Promise<ReviewQ[]>;
  refresh(): Promise<{ slots: Slot[]; ends: number; rev: number; paused: boolean; cancelled: boolean } | null>; report(idx: number, note: string): Promise<void>;
}
// one phone per player: each phone has its own id; the newest phone to join plays
export const DEVICE = (() => { try { let d = localStorage.getItem('lcl.quiz.device'); if (!d) { d = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('lcl.quiz.device', d); } return d; } catch { return 'x' + Math.random().toString(36).slice(2); } })();
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const ok = <T,>(r: { data: any; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };

// the next or current quiz from Supabase; null if none is scheduled (undefined if Quiz Night isn't installed)
export async function loadQuiz(): Promise<Adapter | null | undefined> {
  if (TEST) return null;
  const t0 = Date.now(); const r = await sb.rpc('quiz_next'); const t1 = Date.now();
  if (r.error) return /function|schema cache|does not exist/i.test(r.error.message) ? undefined : null;
  const d: any = r.data; if (!d?.event) return null;
  const off = Date.parse(d.server_now) - (t0 + t1) / 2;              // server clock minus this phone's clock
  const L = (iso: string) => Date.parse(iso) - off;
  const id = d.event.id;
  return {
    ev: { id, title: d.event.title, starts: L(d.event.starts_at), at: Date.parse(d.event.starts_at), ends: L(d.event.ends_at), audience: d.event.audience, sessions: d.event.sessions || [], prizes: (d.event.prizes || []).map(Number), rev: d.event.rev ?? 0, paused: !!d.event.paused, cancelled: !!d.event.cancelled },
    slots: (d.schedule || []).map((s: any) => ({ idx: s.idx, session: s.session, kind: s.kind, read: L(s.t_read), open: L(s.t_open), close: L(s.t_close) })),
    eligible: !!d.eligible,
    more: (d.more || []).map((x: any) => ({ id: x.id, title: x.title, starts: L(x.starts_at), ends: L(x.ends_at), at: Date.parse(x.starts_at) })),
    question: async idx => ok<QView>(await fastRpc('quiz_question', { p_event: id, p_idx: idx }, 5000)),
    answer: async (idx, c) => { ok(await fastRpc('quiz_answer', { p_event: id, p_idx: idx, p_choice: c, p_device: DEVICE })); },
    away: async idx => { await sb.rpc('quiz_away', { p_event: id, p_idx: idx }); },
    reveal: async idx => ok<Reveal>(await fastRpc('quiz_reveal', { p_event: id, p_idx: idx })),
    board: async () => ok<BoardRow[]>(await sb.rpc('quiz_board', { p_event: id })) || [],
    join: async (take = false) => { const r = await sb.rpc('quiz_join', { p_event: id, p_device: DEVICE, p_take: take }); return { mine: (r.data as any)?.mine !== false }; },
    review: async () => ok<ReviewQ[]>(await sb.rpc('quiz_review', { p_event: id })) || [],
    live: async idx => { const r = await fastRpc('quiz_live', { p_event: id, p_idx: idx }); return (r.data as any) || { online: 0, joined: 0, answered: 0, names: [] }; },
    // admins paused, resumed or cancelled: read the timetable again
    refresh: async () => { const a0 = Date.now(), r = await sb.rpc('quiz_schedule', { p_event: id }), a1 = Date.now(); if (r.error || !r.data) return null; const x: any = r.data;
      const o = Date.parse(x.server_now) - (a0 + a1) / 2, LL = (iso: string) => Date.parse(iso) - o;
      return { slots: (x.schedule || []).map((s: any) => ({ idx: s.idx, session: s.session, kind: s.kind, read: LL(s.t_read), open: LL(s.t_open), close: LL(s.t_close) })), ends: LL(x.ends_at), rev: x.rev, paused: !!x.paused, cancelled: !!x.cancelled }; },
    report: async (idx, note) => { ok(await sb.rpc('quiz_report', { p_event: id, p_idx: idx, p_note: note || null })); },
  };
}

// a demo that runs only on this phone, with the same timing rules (nothing is saved)
export function demoAdapter(qs: QQ[], me = 'You', startIn = 8000, title = 'Demo — LCL Quiz Night'): Adapter {
  const slots: Slot[] = []; let t = Date.now() + startIn;
  qs.forEach((q, i) => { if (i && qs[i - 1].session !== q.session) t += Math.min(BREAK, 15) * 1000; const read = t, open = read + q.read_secs * 1000, close = open + ANSWER * 1000; slots.push({ idx: i, session: q.session, kind: q.kind, read, open, close }); t = close + REVEAL * 1000; });
  const ans: Record<number, { c: string | null; pts: number; away: boolean }> = {};
  const bots = ['Fasal', 'Sabir', 'Vipin', 'Althaf'].map((n, k) => ({ name: n, skill: 0.75 - k * 0.12, pts: 0 }));
  const closed = () => slots.filter(s => Date.now() >= s.close).map(s => s.idx);
  const botPts = (idx: number) => bots.forEach(b => { if ((b as any)['q' + idx] === undefined) { const right = Math.random() < b.skill; const p = right ? 100 + Math.round(Math.random() * 80) : 0; (b as any)['q' + idx] = p; b.pts += p; } });
  const mine = () => closed().reduce((s, i) => s + (ans[i]?.pts || 0), 0);
  const last = () => { const c = closed(); return c.length ? c[c.length - 1] : -1; };
  const top = () => { closed().forEach(botPts); const L = last(); return [...bots.map(b => ({ name: b.name, points: b.pts, me: false, gain: (b as any)['q' + L] || 0 })), { name: me, points: mine(), me: true, gain: ans[L]?.pts || 0 }].sort((a, b) => b.points - a.points); };
  const nextEnd = slots.length ? slots[slots.length - 1].close + REVEAL * 1000 : Date.now();
  return {
    demo: true, eligible: true, slots,
    ev: { id: 0, title, starts: slots[0]?.read ?? Date.now(), ends: nextEnd, audience: /^Practice/.test(title) ? 'practice' : 'demo', sessions: /^Practice/.test(title) ? [{ no: 1, name: 'Practice' }, { no: 2, name: 'Practice' }] : [{ no: 1, name: 'LCL' }, { no: 2, name: 'Real cricket' }], prizes: [50, 30, 20] },
    question: async idx => { const s = slots[idx]; if (Date.now() < s.read - 300) throw new Error('not yet'); const q = qs[idx]; return { idx, q: q.q, q_ml: q.q_ml, image: q.image, options: q.options.slice().sort(() => Math.random() - 0.5) }; },
    answer: async (idx, c) => { const s = slots[idx]; if (Date.now() < s.open || Date.now() > s.close + 1500 || ans[idx]?.away) return; const right = c === qs[idx].answer; ans[idx] = { c, away: false, pts: right ? 100 + Math.round(100 * Math.max(0, s.close - Date.now()) / (s.close - s.open)) : 0 }; },
    away: async idx => { ans[idx] = { c: ans[idx]?.c ?? null, pts: 0, away: true }; },
    reveal: async idx => { const a = ans[idx]; const T = top(); return { answer: qs[idx].answer, choice: a?.c ?? null, correct: !!a && !a.away && a.c === qs[idx].answer, points: a?.pts || 0, away: !!a?.away, right: [...bots.map(b => (b as any)['q' + idx] > 0), !!a && !a.away && a.c === qs[idx].answer].filter(Boolean).length, answered: 5, top: T, me: mine() }; },
    board: async () => top().map(r => ({ name: r.name, player: null, points: r.points, correct: 0, avg_ms: 0, away: 0, me: r.me })),
    join: async () => ({ mine: true }),
    refresh: async () => null, report: async () => { },
    review: async () => qs.map((q, i) => ({ idx: i, session: q.session, kind: q.kind, q: q.q, q_ml: q.q_ml, image: q.image, options: q.options, answer: q.answer, mine: ans[i]?.c ?? null, away: !!ans[i]?.away, points: ans[i]?.pts || 0, right: 3, answered: 5 })),
    live: async idx => { const s = idx == null ? null : slots[idx]; const frac = s ? Math.min(1, Math.max(0, (Date.now() - s.open) / (s.close - s.open))) : 0; return { online: 5, joined: 5, answered: Math.round(frac * 4) + (ans[idx ?? -1] ? 1 : 0), names: [me, ...bots.map(b => b.name)] }; },
  };
}

// admin
export const quizAdmin = {
  async events(): Promise<any[] | undefined> { if (TEST) return T_EVENTS(); const r = await sb.rpc('admin_quiz_events'); if (r.error) return /function|schema cache|does not exist/i.test(r.error.message) ? undefined : []; return (r.data as any) || []; },
  async bankCount(): Promise<number> { if (TEST) return 105; const r = await sb.rpc('admin_quiz_bank_count'); return r.error ? 0 : +(r.data as any) || 0; },
  async bank(n: number, cat = 'cricket'): Promise<any[]> { if (TEST) return []; return ok<any[]>(await sb.rpc('admin_quiz_bank_pick', { p_n: n, p_cat: cat })) || []; },
  // admins: add questions from a private file (never stored on GitHub)
  async importBank(rows: any[]): Promise<Record<string, number>> { const r = await sb.rpc('admin_quiz_bank_import', { p: rows }); if (r.error) throw new Error(/admin_quiz_bank_import/.test(r.error.message) ? 'Run "41 quiz import.sql" in Supabase first.' : r.error.message); return (r.data as any) || {}; },
  async bankCounts(): Promise<Record<string, number>> { if (TEST) return { cricket: 202, football: 59, kerala: 45, india: 51 }; const r = await sb.rpc('admin_quiz_bank_counts'); return r.error ? {} : (r.data as any) || {}; },
  async create(p: any): Promise<number> { return ok<number>(await sb.rpc('admin_quiz_create', { p })); },
  async remove(id: number) { ok(await sb.rpc('admin_quiz_delete', { p_id: id })); },
  async results(id: number): Promise<BoardRow[]> { if (TEST) return T_BOARD; return ok<BoardRow[]>(await sb.rpc('quiz_board', { p_event: id })) || []; },
  // during a quiz
  async pause(id: number) { if (TEST) return; ok(await sb.rpc('admin_quiz_pause', { p_event: id })); },
  async resume(id: number) { if (TEST) return; ok(await sb.rpc('admin_quiz_resume', { p_event: id })); },
  async cancel(id: number) { if (TEST) return; ok(await sb.rpc('admin_quiz_cancel', { p_event: id })); },
  // after a quiz: prizes, fair play, reported questions
  async pay(id: number, action: 'hold' | 'release' | 'now') { if (TEST) return; ok(await sb.rpc('admin_quiz_pay', { p_event: id, p_action: action })); },
  async summary(id: number): Promise<any | null> { if (TEST) return null; const r = await sb.rpc('admin_quiz_summary', { p_event: id }); if (r.error) return /function|schema cache|does not exist/i.test(r.error.message) ? { missing: true } : null; return r.data; },
  async fairplay(id: number): Promise<FairRow[]> { if (TEST) return T_FAIR; return ok<FairRow[]>(await sb.rpc('admin_quiz_fairplay', { p_event: id })) || []; },
  async dq(id: number, user: string, on: boolean, reason?: string) { if (TEST) return; ok(await sb.rpc('admin_quiz_dq', { p_event: id, p_user: user, p_on: on, p_reason: reason || null })); },
  async reports(): Promise<ReportRow[] | undefined> { if (TEST) return T_REPORTS; const r = await sb.rpc('admin_quiz_reports'); if (r.error) return /function|schema cache|does not exist/i.test(r.error.message) ? undefined : []; return (r.data as any) || []; },
  async fix(id: number, idx: number, action: 'answer' | 'void' | 'drop' | 'dismiss', answer?: string) { if (TEST) return; ok(await sb.rpc('admin_quiz_fix', { p_event: id, p_idx: idx, p_action: action, p_answer: answer || null })); },
  // before a quiz: check the questions and swap any of them
  async questions(id: number): Promise<(QQ & { idx: number; started: boolean })[]> { if (TEST) return DEMO_CRICKET.map((q, i) => ({ ...q, idx: i, started: false })); return ok<any[]>(await sb.rpc('admin_quiz_questions', { p_event: id })) || []; },
  async swap(id: number, idx: number) { if (TEST) return; ok(await sb.rpc('admin_quiz_swap', { p_event: id, p_idx: idx })); },
  // weekly repeat
  async repeatGet(): Promise<Repeat | undefined> { if (TEST) return { enabled: false, weekday: 5, at_time: '20:00:00', tz: 'Asia/Kolkata', title: 'LCL Quiz Night', counts: { cricket: 40 }, prizes: [6, 4, 2, 0.1234] }; const r = await sb.rpc('admin_quiz_repeat_get'); return r.error ? undefined : (r.data as any); },
  async repeatSet(x: Repeat) { if (TEST) return; ok(await sb.rpc('admin_quiz_repeat_set', { p: x })); },
};
export type FairRow = { id: string; name: string; player: string | null; points: number; answered: number; correct: number; away: number; avg_ms: number; fastest_ms: number; very_fast: number; phones_changed: number; dq: boolean };
export type ReportRow = { event_id: number; idx: number; title: string; paid: boolean; kind: string; q: string; options: Opt[]; answer: string; reports: number; notes: { name: string; note: string | null }[]; picks: Record<string, number>; in_bank: boolean };
export type Repeat = { enabled: boolean; weekday: number; at_time: string; tz: string; title: string; counts: Record<string, number>; prizes: number[] };
export type QuizResult = { id: number; title: string; at: string; questions: number; players: number; prizes: number[]; top: { name: string; player: string | null; key: string | null; points: number }[] };
export type MonRow = { idx: number; session: number; t_read: string; t_close: string; voided: boolean; q: string; answered: number; right: number; away: number };
export type Period = { name: string; player: string | null; points: number; quizzes: number; wins: number; podiums: number; me: boolean };
export type FbNight = { night: string; count: number; avg: number; players: number; stars: Record<string, number>; comments: { name: string; stars: number; comment: string; at: string }[] };
export type Entry = { fee: number; players: number; pot: number; winners: number; entered: boolean; open: boolean; coins: number | null; pass_end: string | null; week: number; month: number; year: number; champion?: boolean };
export const quizPublic = {
  // paid quizzes: entry, pot and passes (null when the quiz has no entry fee or the feature isn't installed)
  async entry(id: number): Promise<Entry | null> { if (TEST) return { fee: 2, players: 37, pot: 74, winners: 14, entered: false, open: true, coins: 12, pass_end: null, week: 25.2, month: 90, year: 730 }; const r = await sb.rpc('quiz_entry', { p_event: id }); if (r.error || !r.data) return null; const d: any = r.data; return Number(d.fee) > 0 ? { ...d, fee: +d.fee, pot: +d.pot, week: +d.week, month: +d.month, year: +d.year, coins: d.coins == null ? null : +d.coins } : null; },
  async enter(id: number): Promise<Entry> { const d: any = ok(await sb.rpc('quiz_enter', { p_event: id })); return { ...d, fee: +d.fee, pot: +d.pot, week: +d.week, month: +d.month, year: +d.year, coins: d.coins == null ? null : +d.coins }; },
  async champions(): Promise<{ week: string; name: string; player: string | null; points: number }[]> { if (TEST) return [{ week: '2027-01-01', name: 'Sabir', player: 'Sabir', points: 4210 }]; const r = await sb.rpc('quiz_champions'); return r.error ? [] : (r.data as any[]) || []; },
  async passBuy(kind: 'week' | 'month' | 'year'): Promise<{ starts: string; ends: string; price: number }> { return ok(await sb.rpc('quiz_pass_buy', { p_kind: kind })); },
  async fbPending(): Promise<{ night: string; quizzes: number } | null> { if (TEST) return { night: '2026-12-26', quizzes: 3 }; const r = await sb.rpc('quiz_feedback_pending'); return r.error ? null : (r.data as any) || null; },
  // has this fan ever sent a rating with a comment? (then the next-day pop-up stops; the Quiz page card stays)
  async fbEver(): Promise<boolean> { if (TEST) return false; try { if (localStorage.getItem('lcl.rate.done')) return true; } catch { /* */ } const r = await sb.rpc('quiz_feedback_ever'); return !r.error && !!r.data; },
  async fbSend(night: string, stars: number, comment: string) { if (TEST) return; ok(await sb.rpc('quiz_feedback_send', { p_night: night, p_stars: stars, p_comment: comment || null })); try { if (comment) localStorage.setItem('lcl.rate.done', '1'); } catch { /* */ } },
  async fbAdmin(): Promise<FbNight[]> { if (TEST) return [{ night: '2026-12-26', count: 5, avg: 4.4, players: 14, stars: { 5: 3, 4: 1, 3: 1, 2: 0, 1: 0 }, comments: [{ name: 'Sabir', stars: 5, comment: 'Super fun!', at: new Date().toISOString() }] }]; const r = await sb.rpc('admin_quiz_feedback'); return r.error ? [] : (r.data as any) || []; },
  async period(from: Date, to: Date): Promise<Period[]> { if (TEST) return T_BOARD.map(r => ({ name: r.name, player: r.player, points: r.points, quizzes: 1, wins: 0, podiums: 0, me: r.me })); const r = await sb.rpc('quiz_board_period', { p_from: from.toISOString(), p_to: to.toISOString() }); return r.error ? [] : (r.data as any) || []; },
  // practice: real questions from finished quizzes, played on this phone only
  async practice(n = 12): Promise<QQ[]> { if (TEST) return DEMO_CRICKET; const r = await sb.rpc('quiz_practice', { p_n: n }); const L: any[] = r.error ? [] : (r.data as any) || [];
    return L.map(x => ({ session: 1, kind: x.kind || 'cricket', q: x.q, q_ml: x.q_ml, image: x.image || undefined, options: x.options, answer: x.answer, read_secs: 4 })); },
  async monitor(id: number): Promise<{ server_now: string; online: number; joined: number; rows: MonRow[] } | null> { if (TEST) return null; const r = await sb.rpc('admin_quiz_monitor', { p_event: id }); return r.error ? null : (r.data as any); },
  async season(): Promise<{ name: string; player: string | null; points: number; quizzes: number; wins: number; podiums: number; me: boolean }[]> { if (TEST) return T_BOARD.map((r, i) => ({ name: r.name, player: r.player, points: r.points, quizzes: 1, wins: i ? 0 : 1, podiums: i < 3 ? 1 : 0, me: r.me })); const r = await sb.rpc('quiz_season'); return r.error ? [] : (r.data as any) || []; },
  async results(): Promise<QuizResult[]> { if (TEST) return T_RESULTS; const r = await sb.rpc('quiz_results_public'); return r.error ? [] : (r.data as any) || []; },
  async honours(): Promise<{ player_key: string; title: string; at: string; rnk: number }[]> { if (TEST) return []; const r = await sb.rpc('quiz_honours'); return r.error ? [] : (r.data as any) || []; },
};

// a few sample real-cricket questions for the demo only (the real ones live in Supabase)
export const DEMO_CRICKET: QQ[] = [
  { session: 2, kind: 'cricket', q: 'How many balls are there in a normal over?', options: [{ id: 'a', t: '6' }, { id: 'b', t: '5' }, { id: 'c', t: '8' }], answer: 'a', read_secs: 3 },
  { session: 2, kind: 'cricket', q: 'Which ground is known as the "Home of Cricket"?', options: [{ id: 'a', t: 'MCG' }, { id: 'b', t: "Lord's" }, { id: 'c', t: 'Eden Gardens' }, { id: 'd', t: 'The Oval' }], answer: 'b', read_secs: 4 },
  { session: 2, kind: 'kerala', q: 'What is the state bird of Kerala?', q_ml: 'കേരളത്തിന്റെ സംസ്ഥാന പക്ഷി ഏതാണ്?', options: [{ id: 'a', t: 'Peacock', ml: 'മയിൽ' }, { id: 'b', t: 'Great hornbill', ml: 'മലമുഴക്കി വേഴാമ്പൽ' }, { id: 'c', t: 'Kingfisher', ml: 'പൊന്മാൻ' }, { id: 'd', t: 'Malabar trogon', ml: 'തീക്കാക്ക' }], answer: 'b', read_secs: 4 },
  { session: 2, kind: 'cricket', q: 'What does LBW stand for?', options: [{ id: 'a', t: 'Leg Behind Wicket' }, { id: 'b', t: 'Leg Before Wicket' }, { id: 'c', t: 'Left Bat Wide' }, { id: 'd', t: 'Leg Beside Wicket' }, { id: 'e', t: 'Last Ball Wicket' }], answer: 'b', read_secs: 3 },
];

// sample data for the local test build only (never used on the live site)
const T_EVENTS = () => { const n = Date.now(), iso = (t: number) => new Date(t).toISOString();
  return [
    { id: 3, title: 'LCL Quiz Night', starts_at: iso(n + 26 * 36e5), ends_at: iso(n + 26 * 36e5 + 11 * 6e4), audience: 'all', questions: 40, players: 0, sessions: [{ no: 1, name: 'Real cricket' }], prizes: [6, 4, 2, 0.1234], paid_at: null, paused: false, cancelled: false, pay_hold: false, auto: true, reports: 0 },
    { id: 2, title: 'Admin test — LCL Quiz Night', starts_at: iso(n - 2 * 6e4), ends_at: iso(n + 6 * 6e4), audience: 'admins', questions: 30, players: 5, sessions: [{ no: 1, name: 'Real cricket' }], prizes: [], paid_at: null, paused: false, cancelled: false, pay_hold: false, auto: false, reports: 0 },
    { id: 1, title: 'LCL Quiz Night', starts_at: iso(n - 20 * 6e4), ends_at: iso(n - 10 * 6e4), audience: 'all', questions: 40, players: 18, sessions: [{ no: 1, name: 'Real cricket' }], prizes: [6, 4, 2, 0.1234], paid_at: null, paused: false, cancelled: false, pay_hold: false, auto: false, reports: 1 },
  ]; };
const T_BOARD: BoardRow[] = [['Sabir', 'Sabir', 3420, 2100], ['Vipin', 'Vipin', 3180, 2650], ['Fasal', null, 2990, 2400], ['Althaf', 'Althaf', 2610, 3100], ['Nihal', null, 2200, 3300]].map(([name, player, points, avg], i) => ({ name: name as string, player: player as string | null, points: points as number, correct: 18 - i * 2, avg_ms: avg as number, away: i === 3 ? 1 : 0, me: false }));
const T_FAIR: FairRow[] = [
  { id: 'u1', name: 'Sabir', player: 'Sabir', points: 3420, answered: 20, correct: 18, away: 0, avg_ms: 2100, fastest_ms: 1400, very_fast: 0, phones_changed: 0, dq: false },
  { id: 'u2', name: 'Vipin', player: 'Vipin', points: 3180, answered: 20, correct: 16, away: 0, avg_ms: 2650, fastest_ms: 1300, very_fast: 0, phones_changed: 0, dq: false },
  { id: 'u3', name: 'Fasal', player: null, points: 2990, answered: 19, correct: 15, away: 0, avg_ms: 900, fastest_ms: 600, very_fast: 9, phones_changed: 1, dq: false },
  { id: 'u4', name: 'Althaf', player: 'Althaf', points: 2610, answered: 20, correct: 14, away: 2, avg_ms: 3100, fastest_ms: 1800, very_fast: 0, phones_changed: 0, dq: false }];
const T_REPORTS: ReportRow[] = [{ event_id: 1, idx: 7, title: 'LCL Quiz Night', paid: false, kind: 'cricket', q: 'Who has scored the most runs in men’s ODI cricket?', options: [{ id: 'a', t: 'Sachin Tendulkar' }, { id: 'b', t: 'Virat Kohli' }, { id: 'c', t: 'Kumar Sangakkara' }, { id: 'd', t: 'Ricky Ponting' }], answer: 'a', reports: 2, notes: [{ name: 'Vipin', note: 'Please check — I think this changed recently' }, { name: 'Nihal', note: null }], picks: { a: 11, b: 5, c: 1, d: 1 }, in_bank: true }];
const T_RESULTS: QuizResult[] = [{ id: 1, title: 'LCL Quiz Night', at: new Date(Date.now() - 864e5).toISOString(), questions: 40, players: 18, prizes: [6, 4, 2, 0.1234], top: T_BOARD.map(r => ({ name: r.name, player: r.player, key: null, points: r.points })) }];
