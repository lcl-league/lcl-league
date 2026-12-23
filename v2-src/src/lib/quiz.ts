import { sb } from './supabase';
import { ANSWER, BREAK, REVEAL, type QQ } from './quizgen';

// Quiz Night: talks to Supabase (or runs a local demo with the same timing). All times are in this phone's clock.
export type Slot = { idx: number; session: number; kind: string; read: number; open: number; close: number };
export type QView = { idx: number; q: string; image?: string | null; options: { id: string; t: string }[] };
export type Reveal = { answer: string; choice: string | null; correct: boolean; points: number; away: boolean; right: number; answered: number; top: { name: string; points: number; me: boolean; gain?: number }[]; me: number };
export type Live = { online: number; joined: number; answered: number; names: string[] };
export type BoardRow = { name: string; player: string | null; points: number; correct: number; avg_ms: number; away: number; me: boolean };
export type QuizEvent = { id: number; title: string; starts: number; ends: number; audience: string; sessions: { no: number; name: string }[] };
export interface Adapter {
  ev: QuizEvent; slots: Slot[]; eligible: boolean; demo?: boolean;
  question(idx: number): Promise<QView>; answer(idx: number, id: string): Promise<void>; away(idx: number): Promise<void>;
  reveal(idx: number): Promise<Reveal>; board(): Promise<BoardRow[]>;
  join(): Promise<void>; live(idx: number | null): Promise<Live>;
}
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
    ev: { id, title: d.event.title, starts: L(d.event.starts_at), ends: L(d.event.ends_at), audience: d.event.audience, sessions: d.event.sessions || [] },
    slots: (d.schedule || []).map((s: any) => ({ idx: s.idx, session: s.session, kind: s.kind, read: L(s.t_read), open: L(s.t_open), close: L(s.t_close) })),
    eligible: !!d.eligible,
    question: async idx => ok<QView>(await sb.rpc('quiz_question', { p_event: id, p_idx: idx })),
    answer: async (idx, c) => { ok(await sb.rpc('quiz_answer', { p_event: id, p_idx: idx, p_choice: c })); },
    away: async idx => { await sb.rpc('quiz_away', { p_event: id, p_idx: idx }); },
    reveal: async idx => ok<Reveal>(await sb.rpc('quiz_reveal', { p_event: id, p_idx: idx })),
    board: async () => ok<BoardRow[]>(await sb.rpc('quiz_board', { p_event: id })) || [],
    join: async () => { await sb.rpc('quiz_join', { p_event: id }); },
    live: async idx => { const r = await sb.rpc('quiz_live', { p_event: id, p_idx: idx }); return (r.data as any) || { online: 0, joined: 0, answered: 0, names: [] }; },
  };
}

// a demo that runs only on this phone, with the same timing rules (nothing is saved)
export function demoAdapter(qs: QQ[], me = 'You', startIn = 8000): Adapter {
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
    ev: { id: 0, title: 'Demo — LCL Quiz Night', starts: slots[0]?.read ?? Date.now(), ends: nextEnd, audience: 'demo', sessions: [{ no: 1, name: 'LCL' }, { no: 2, name: 'Real cricket' }] },
    question: async idx => { const s = slots[idx]; if (Date.now() < s.read - 300) throw new Error('not yet'); const q = qs[idx]; return { idx, q: q.q, image: q.image, options: q.options.slice().sort(() => Math.random() - 0.5) }; },
    answer: async (idx, c) => { const s = slots[idx]; if (Date.now() < s.open || Date.now() > s.close + 1500 || ans[idx]?.away) return; const right = c === qs[idx].answer; ans[idx] = { c, away: false, pts: right ? 100 + Math.round(100 * Math.max(0, s.close - Date.now()) / (s.close - s.open)) : 0 }; },
    away: async idx => { ans[idx] = { c: ans[idx]?.c ?? null, pts: 0, away: true }; },
    reveal: async idx => { const a = ans[idx]; const T = top(); return { answer: qs[idx].answer, choice: a?.c ?? null, correct: !!a && !a.away && a.c === qs[idx].answer, points: a?.pts || 0, away: !!a?.away, right: [...bots.map(b => (b as any)['q' + idx] > 0), !!a && !a.away && a.c === qs[idx].answer].filter(Boolean).length, answered: 5, top: T, me: mine() }; },
    board: async () => top().map(r => ({ name: r.name, player: null, points: r.points, correct: 0, avg_ms: 0, away: 0, me: r.me })),
    join: async () => { },
    live: async idx => { const s = idx == null ? null : slots[idx]; const frac = s ? Math.min(1, Math.max(0, (Date.now() - s.open) / (s.close - s.open))) : 0; return { online: 5, joined: 5, answered: Math.round(frac * 4) + (ans[idx ?? -1] ? 1 : 0), names: [me, ...bots.map(b => b.name)] }; },
  };
}

// admin
export const quizAdmin = {
  async events(): Promise<any[] | undefined> { if (TEST) return []; const r = await sb.rpc('admin_quiz_events'); if (r.error) return /function|schema cache|does not exist/i.test(r.error.message) ? undefined : []; return (r.data as any) || []; },
  async bankCount(): Promise<number> { if (TEST) return 105; const r = await sb.rpc('admin_quiz_bank_count'); return r.error ? 0 : +(r.data as any) || 0; },
  async bank(n: number, cat = 'cricket'): Promise<any[]> { if (TEST) return []; return ok<any[]>(await sb.rpc('admin_quiz_bank_pick', { p_n: n, p_cat: cat })) || []; },
  async bankCounts(): Promise<Record<string, number>> { if (TEST) return { cricket: 202, football: 59, kerala: 45, india: 51 }; const r = await sb.rpc('admin_quiz_bank_counts'); return r.error ? {} : (r.data as any) || {}; },
  async create(p: any): Promise<number> { return ok<number>(await sb.rpc('admin_quiz_create', { p })); },
  async remove(id: number) { ok(await sb.rpc('admin_quiz_delete', { p_id: id })); },
  async results(id: number): Promise<BoardRow[]> { return ok<BoardRow[]>(await sb.rpc('quiz_board', { p_event: id })) || []; },
};

// a few sample real-cricket questions for the demo only (the real ones live in Supabase)
export const DEMO_CRICKET: QQ[] = [
  { session: 2, kind: 'cricket', q: 'How many balls are there in a normal over?', options: [{ id: 'a', t: '6' }, { id: 'b', t: '5' }, { id: 'c', t: '8' }], answer: 'a', read_secs: 3 },
  { session: 2, kind: 'cricket', q: 'Which ground is known as the "Home of Cricket"?', options: [{ id: 'a', t: 'MCG' }, { id: 'b', t: "Lord's" }, { id: 'c', t: 'Eden Gardens' }, { id: 'd', t: 'The Oval' }], answer: 'b', read_secs: 4 },
  { session: 2, kind: 'cricket', q: 'What does LBW stand for?', options: [{ id: 'a', t: 'Leg Behind Wicket' }, { id: 'b', t: 'Leg Before Wicket' }, { id: 'c', t: 'Left Bat Wide' }, { id: 'd', t: 'Leg Beside Wicket' }, { id: 'e', t: 'Last Ball Wicket' }], answer: 'b', read_secs: 3 },
];
