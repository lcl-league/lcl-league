import { LCL, photoOf, type Model } from './data';

// Makes LCL quiz questions from the league's own scorecards: seasons, champions, caps, matches, players' stats and photos.
// Players with a linked account (the quiz players) are picked first, so the questions are about the people playing.
export type QQ = { session: number; kind: string; round?: string; q: string; q_ml?: string | null; image?: string; options: { id: string; t: string; ml?: string }[]; answer: string; read_secs: number; level?: number; tag?: string };

const shuffle = <T,>(a: T[]) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];
export const readSecs = (q: string, image?: string) => Math.min(7, Math.max(3, Math.round(2 + q.split(/\s+/).length / 4))) + (image ? 1 : 0);
// options: the answer + distractors (3 to 5 in all, never a duplicate)
function make(q: string, answer: string, wrong: string[], extra: Partial<QQ> = {}, n = 4): QQ | null {
  const w = shuffle(uniq(wrong).filter(x => x.toLowerCase() !== answer.toLowerCase())).slice(0, n - 1);
  if (w.length < 2) return null;
  const ids = 'abcde', opts = shuffle([answer, ...w]).map((t, i) => ({ id: ids[i], t }));
  return { session: 1, kind: 'lcl', q, options: opts, answer: opts.find(o => o.t === answer)!.id, read_secs: readSecs(q, extra.image), ...extra };
}
const tc = (s: string) => String(s || '').toLowerCase().replace(/\bgaints\b/g, 'giants').replace(/\b\w/g, c => c.toUpperCase());
const short = (name: string) => name.replace(/^Legendary Cricket League /i, 'LCL ');
const day = (d: string) => new Date(d.slice(0, 10) + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// Malayalam for the LCL questions (player, team and tournament names stay in English letters)
const ML_LCL: [RegExp, (...m: string[]) => string][] = [
  [/^Which team won (.+)\?$/, (_, t) => `${t} നേടിയ ടീം ഏത്?`],
  [/^Who scored the most runs in (.+)\?$/, (_, t) => `${t}-ൽ ഏറ്റവും കൂടുതൽ റൺസ് നേടിയത് ആര്?`],
  [/^Who took the most wickets in (.+)\?$/, (_, t) => `${t}-ൽ ഏറ്റവും കൂടുതൽ വിക്കറ്റ് നേടിയത് ആര്?`],
  [/^Who was Player of the Tournament in (.+)\?$/, (_, t) => `${t}-ലെ പ്ലെയർ ഓഫ് ദി ടൂർണമെന്റ് ആര്?`],
  [/^Who was Player of the Match in (.+)\?$/, (_, v) => `${v} മത്സരത്തിലെ പ്ലെയർ ഓഫ് ദി മാച്ച് ആര്?`],
  [/^Who won (.+)\?$/, (_, v) => `${v} മത്സരം ജയിച്ചത് ആര്?`],
  [/^Who top-scored for (.+?) in (.+)\?$/, (_, t, v) => `${v} മത്സരത്തിൽ ${t}-ന്റെ ടോപ് സ്കോറർ ആര്?`],
  [/^In the last 12 months, who has scored the most runs: (.+)\?$/, (_, l) => `കഴിഞ്ഞ 12 മാസത്തിൽ ഇവരിൽ ആരാണ് ഏറ്റവും കൂടുതൽ റൺസ് നേടിയത്: ${l}?`],
  [/^In the last 12 months, who has taken the most wickets: (.+)\?$/, (_, l) => `കഴിഞ്ഞ 12 മാസത്തിൽ ഇവരിൽ ആരാണ് ഏറ്റവും കൂടുതൽ വിക്കറ്റ് നേടിയത്: ${l}?`],
  [/^In the last 12 months, who has hit the most sixes: (.+)\?$/, (_, l) => `കഴിഞ്ഞ 12 മാസത്തിൽ ഇവരിൽ ആരാണ് ഏറ്റവും കൂടുതൽ സിക്സർ അടിച്ചത്: ${l}?`],
  [/^In the last 12 months, who has won the most Player of the Match awards: (.+)\?$/, (_, l) => `കഴിഞ്ഞ 12 മാസത്തിൽ ഇവരിൽ ആരാണ് ഏറ്റവും കൂടുതൽ പ്ലെയർ ഓഫ് ദി മാച്ച് നേടിയത്: ${l}?`],
  [/^Which team does (.+) play for in Season 9\?$/, (_, p) => `സീസൺ 9-ൽ ${p} ഏത് ടീമിനു വേണ്ടിയാണ് കളിക്കുന്നത്?`],
  [/^Who is this LCL player\?$/, () => 'ഈ LCL താരം ആര്?'],
];
export const lclMl = (q: string) => { for (const [re, f] of ML_LCL) { const m = q.match(re); if (m) return f(...m); } return null; };

export function makeLclQuestions(M: Model, s09: any, linkedKeys: string[], n: number): QQ[] {
  const lastOf = (t: any) => (t.matches || []).reduce((a: string, m: any) => (m.date || '') > a ? m.date : a, '');
  const tours = [...M.tours.values()].filter((t: any) => lastOf(t).slice(0, 10) >= new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)).sort((a: any, b: any) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  // only matches of the last 12 months (every LCL tournament: seasons, World Cups, Tests…)
  const CUT = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  const lclMatches = (p: any) => p.matches.filter((x: any) => x.m._tour && !x.m.lite && (x.m.date || '') >= CUT);
  const stat = (p: any) => { const o = { m: 0, r: 0, w: 0, s6: 0, f4: 0, potm: 0 }; lclMatches(p).forEach((x: any) => { o.m++; if (x.potm) o.potm++; x.bat.forEach(({ e }: any) => { o.r += e.r || 0; o.s6 += e.s6 || 0; o.f4 += e.f4 || 0; }); x.bowl.forEach(({ e }: any) => { o.w += e.w || 0; }); }); return o; };
  const players = ([...M.players.values()] as any[]).filter(p => lclMatches(p).length >= 3 && !/\d/.test(p.name));   // skip look-alike names such as "Noufal 2020"
  const S = new Map(players.map(p => [p, stat(p)]));
  const linked = new Set(linkedKeys);
  const focus = shuffle(players.filter(p => linked.has(p.key))).concat(shuffle(players.filter(p => !linked.has(p.key) && (p.last?.m?.date || '') >= '2026-01-01')));
  const teamOf = (p: any) => { for (const t of (s09?.teams || [])) for (const x of (t.players || [])) if ((x.keys || []).some((k: string) => M.canonKey(k) === p.key) || M.canonKey(x.name) === p.key) return t.name; return null; };
  const teams = uniq((s09?.teams || []).map((t: any) => tc(t.name)));
  const abs = (u: string | null) => u ? new URL(u, location.href).href : undefined;
  const out: QQ[] = []; const push = (x: QQ | null, tag: string) => { if (x && !out.some(o => o.q === x.q)) out.push({ ...x, tag, q_ml: lclMl(x.q), options: x.options.map(o => o.t === 'Match tied' ? { ...o, ml: 'മത്സരം സമനില' } : o) }); };

  // seasons: champions, caps, Player of the Tournament
  shuffle(tours.filter((t: any) => t._champ)).slice(0, 4).forEach((t: any) => push(make(`Which team won ${short(t.name)}?`, tc(t._champ.name), uniq(t.matches.flatMap((m: any) => m._teams.map((x: any) => tc(x.name))))), 'champ'));
  shuffle(tours.filter((t: any) => t._champ)).slice(0, 4).forEach((t: any) => {
    let a: any = null; try { a = LCL.awards(M, t); } catch { return; }
    const top = (k: string) => LCL.aggregate(M, { cat: 'all', fmt: 'all', tour: t.key, team: 'all' }).sort((x: any, y: any) => k === 'r' ? y.bat.r - x.bat.r : y.bowl.w - x.bowl.w).slice(0, 8).map((r: any) => r.p.name);
    const orange = a.list.find((x: any) => x.id === 'orange'), purple = a.list.find((x: any) => x.id === 'purple'), pot = a.list.find((x: any) => x.id === 'pot');
    if (orange?.p) push(make(`Who scored the most runs in ${short(t.name)}?`, orange.p.name, top('r')), 'cap');
    if (purple?.p) push(make(`Who took the most wickets in ${short(t.name)}?`, purple.p.name, top('w')), 'cap');
    if (pot?.p && !/so far/i.test(pot.name)) push(make(`Who was Player of the Tournament in ${short(t.name)}?`, pot.p.name, top('r').concat(top('w'))), 'pot');
  });
  // recent matches of the current season
  shuffle(tours.flatMap((t: any) => t.matches || []).filter((m: any) => !m.lite && m.potm && m._winner && (m.date || '') >= CUT)).slice(0, 8).forEach((m: any) => {
    const vs = `${tc(m._teams[0].name)} v ${tc(m._teams[1].name)} (${day(m.date)})`;
    const inMatch = uniq(m.innings.flatMap((i: any) => i.batting.map((e: any) => e.name)));
    push(make(`Who was Player of the Match in ${vs}?`, m.potm, inMatch), 'potm');
    push(make(`Who won ${vs}?`, tc(m._winner.name), [...m._teams.map((t: any) => tc(t.name)), 'Match tied'], {}, 3), 'won');
    const inn = m.innings[Math.floor(Math.random() * m.innings.length)];
    const bats = inn.batting.slice().sort((a: any, b: any) => b.r - a.r);
    if (bats.length >= 3 && bats[0].r > bats[1].r) push(make(`Who top-scored for ${tc(inn._team.name)} in ${vs}?`, bats[0].name, bats.slice(1).map((e: any) => e.name)), 'topscore');
  });
  // the players themselves: their stats, team and photo
  focus.slice(0, 40).forEach((p: any, i: number) => {
    const s = S.get(p)!; const others = shuffle(players.filter(x => x !== p)).slice(0, 30);
    const kind = i % 6;
    if (kind === 0) { const four = [p, ...others.slice(0, 3)]; const srt = four.slice().sort((a, b) => S.get(b)!.r - S.get(a)!.r), best = srt[0]; if (S.get(srt[0])!.r > S.get(srt[1])!.r) push(make(`In the last 12 months, who has scored the most runs: ${shuffle(four.map(x => x.name)).join(', ')}?`, best.name, four.filter(x => x !== best).map(x => x.name)), 'career'); }
    if (kind === 1 && s.w > 0) { const four = [p, ...others.filter(x => S.get(x)!.w > 0).slice(0, 3)]; const srt = four.slice().sort((a, b) => S.get(b)!.w - S.get(a)!.w), best = srt[0]; if (S.get(srt[0])!.w > S.get(srt[1])!.w) push(make(`In the last 12 months, who has taken the most wickets: ${shuffle(four.map(x => x.name)).join(', ')}?`, best.name, four.filter(x => x !== best).map(x => x.name)), 'career'); }
    if (kind === 2 && s.s6 > 0) { const four = [p, ...others.filter(x => S.get(x)!.s6 > 0).slice(0, 3)]; const srt = four.slice().sort((a, b) => S.get(b)!.s6 - S.get(a)!.s6), best = srt[0]; if (S.get(srt[0])!.s6 > S.get(srt[1])!.s6) push(make(`In the last 12 months, who has hit the most sixes: ${shuffle(four.map(x => x.name)).join(', ')}?`, best.name, four.filter(x => x !== best).map(x => x.name)), 'career6'); }
    if (kind === 3) { const pot = others.filter(x => S.get(x)!.potm !== s.potm); const four = [p, ...pot.slice(0, 3)]; const srt = four.slice().sort((a, b) => S.get(b)!.potm - S.get(a)!.potm), best = srt[0]; if (S.get(srt[0])!.potm > S.get(srt[1])!.potm) push(make(`In the last 12 months, who has won the most Player of the Match awards: ${shuffle(four.map(x => x.name)).join(', ')}?`, best.name, four.filter(x => x !== best).map(x => x.name)), 'careerPotm'); }
    if (kind === 4) { const t = teamOf(p); if (t) push(make(`Which team does ${p.name} play for in Season 9?`, tc(t), teams, {}, 4), 'team'); }
    if (kind === 5) { const ph = photoOf(M, p); if (ph) push(make('Who is this LCL player?', p.name, others.filter(x => photoOf(M, x)).map(x => x.name), { image: abs(ph) }, 4), 'photo'); }
  });
  // variety: at most 3 of a kind, photos at most 3
  const cap: Record<string, number> = { photo: 3 }; const count: Record<string, number> = {}; const pick: QQ[] = [];
  for (const x of shuffle(out)) { const t = x.tag || ''; if ((count[t] || 0) >= (cap[t] ?? 3)) continue; count[t] = (count[t] || 0) + 1; pick.push(x); if (pick.length >= n) break; }
  return pick.map(x => ({ ...x, session: 1, kind: 'lcl' }));
}

// rounds a quiz can have: LCL (made from our scorecards) and the private question bank's categories
export const ROUNDS: [string, string][] = [['lcl', 'LCL (last 12 months)'], ['cricket', 'Real cricket'], ['football', 'Football'], ['kerala', 'Kerala GK'], ['india', 'India GK'], ['movies', 'Malayalam movies'], ['songs', 'Malayalam songs'], ['cinema', 'Bollywood & Tamil'], ['world', 'World GK'], ['sports', 'Other sports'], ['maths', 'Quick maths'], ['lclq', 'LCL (saved for daily quizzes)']];
export const roundName = (k: string) => ROUNDS.find(r => r[0] === k)?.[1] || k;
// combined rounds for the planner: each mixes questions evenly from its categories
export const GROUPS: [string, string, string[]][] = [['lcl', '🏏 LCL (last 12 months)', ['lcl']], ['g_sports', '🏆 Sports', ['cricket', 'football', 'sports']],
  ['g_cinema', '🎬 Cinema & Music', ['movies', 'songs', 'cinema']], ['g_gk', '🧠 General Knowledge', ['kerala', 'india', 'world']], ['maths', '🧮 Quick maths', ['maths']]];
// split n questions as evenly as possible over the parts (extra ones go to random parts)
export const splitEven = (n: number, parts: string[]) => { const base = Math.floor(n / parts.length), extra = [...parts].sort(() => Math.random() - 0.5).slice(0, n % parts.length); return parts.map(p => [p, base + (extra.includes(p) ? 1 : 0)] as [string, number]); };
// questions from the private bank (Supabase): options re-shuffled, correct option kept
export function fromBank(rows: { q: string; q_ml?: string | null; options: { id: string; t: string; ml?: string }[]; answer: string; level?: number; category?: string }[], kind = 'cricket', session = 2): QQ[] {
  return rows.map(r => { const ans = r.options.find(o => o.id === r.answer)!.t; const opts = shuffle(r.options).map((o, i) => ({ id: 'abcde'[i], t: o.t, ...(o.ml ? { ml: o.ml } : {}) }));
    return { session, kind: r.category || kind, q: r.q, q_ml: r.q_ml || null, options: opts, answer: opts.find(o => o.t === ans)!.id, read_secs: readSecs(r.q), level: r.level, tag: kind }; });
}

// timing of a quiz, in seconds (same rules as the server)
export const ANSWER = 8, REVEAL = 10, BREAK = 45;
export const breakFor = (qs: QQ[]) => new Set(qs.map(q => q.session)).size > 2 ? 30 : BREAK;
export const durationOf = (qs: QQ[]) => { const b = breakFor(qs); return qs.reduce((s, q, i) => s + q.read_secs + ANSWER + REVEAL + (i && qs[i - 1].session !== q.session ? b : 0), 0); };
