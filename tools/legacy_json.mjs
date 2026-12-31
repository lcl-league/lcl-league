// Writes data/legacy.json — the LCL Legacy Hub: milestone speed rankings, Hall of Fame, History Book,
// recent achievements (Breaking News candidates for admins) and per-player legacy data (badges, milestones).
// Rules: everything comes from match-by-match scorecards in date order; career totals come from verified STUMPS totals.
// A player whose scorecards do not cover his whole career in a format is NOT ranked there (never estimated).
import fs from 'fs';
import { batted, bowled, crossed, ranked } from './legacy_core.mjs';
const ROOT = new URL('..', import.meta.url).pathname;
const { LCL } = await import(new URL('../v2-src/src/engine/lcl.js', import.meta.url));
const M = LCL.build(JSON.parse(fs.readFileSync(ROOT + 'data/league.json')));

// a tournament's champion: the one the owner set, else the winner of its final (from the final's scorecard)
{ const fin = new Map(); M.matches.forEach(m => { if (m._tour && !m._tour.series && m._final && m._winner && (!fin.has(m._tour.key) || String(m.date) > String(fin.get(m._tour.key).date))) fin.set(m._tour.key, m); });
  M.matches.forEach(m => { if (m._tour && !m._tour.champion && fin.has(m._tour.key)) m._tour.champion = fin.get(m._tour.key)._winner.name; }); }
const P = [...M.players.values()];
const day = d => String(d || '').slice(0, 10);
const lastDate = M.matches.map(m => day(m.date)).filter(Boolean).sort().pop();
const from60 = new Date(Date.parse(lastDate) - 60 * 864e5).toISOString().slice(0, 10);
const nice = t => String(t || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace('Gaints', 'Giants').replace(/\bLcl\b/, 'LCL');
const fmtN = n => Number(n).toLocaleString('en-IN');

// formats the rankings are kept for (scope ids from the engine)
const SCOPES = [
  { id: 'career', label: 'All LCL cricket' }, { id: 'comp:LCL', label: 'LCL (league)' },
  { id: 'fmt:T20', label: 'T20I' }, { id: 'fmt:ODI', label: 'ODI' }, { id: 'fmt:Test', label: 'Test' }, { id: 'fmt:T10', label: 'T10I' },
  { id: 'comp:The Hundred', label: 'The Hundred' },
];
const inScope = (id, x) => {
  const m = x.m, intl = m._cat === 'International', dom = m._cat === 'Domestic', v = id.slice(id.indexOf(':') + 1);
  if (id === 'career') return true;
  if (id.startsWith('fmt:')) return intl && m.format === v;
  if (id.startsWith('comp:')) return dom && (m._tour.league || LCL.FMT_NAME(m.format)) === v;
  return false;
};
// the milestones tracked (spec), and which of them get a "fastest to" ranking
const STEPS = {
  r: [100, 250, 500, 750, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000], rEvery: 1000,
  w: [10, 25, 50, 75, 100, 125, 150, 175, 200, 250, 300, 350, 400, 450, 500], wEvery: 100,
  m: [10, 25, 50, 75, 100, 150, 200, 250, 300], mEvery: 100,
  f50: [1, 5, 10, 25, 50], f100: [1, 5, 10, 15, 20, 25], s6: [50, 100, 150, 200, 250, 300, 350, 400, 450, 500], s6Every: 100, f4: [50, 100, 250, 500], w5: [1, 2, 5, 10], w3: [1], potm: [10, 25, 50],
};
const SPEED = { r: [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 6000, 7000, 8000, 9000, 10000], w: [25, 50, 75, 100, 125, 150, 175, 200, 250, 300, 350, 400], s6: [50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000], f100: [5, 10, 15, 20] };
const LAB = { r: 'runs', w: 'wickets', m: 'matches', f50: 'fifties', f100: 'centuries', s6: 'sixes', f4: 'fours', w5: 'five-wicket hauls', w3: 'three-wicket hauls', potm: 'Player of the Match awards' };
const ONE = { f50: 'fifty', f100: 'century', w5: 'five-wicket haul', w3: 'three-wicket haul' };
const UNIT = { r: 'innings', w: 'bowling innings', s6: 'innings', f100: 'innings' };
const stepsOf = (stat, upto) => { const a = [...(STEPS[stat] || [])]; const ev = STEPS[stat + 'Every']; if (ev) for (let t = a[a.length - 1] + ev; t <= upto; t += ev) a.push(t); return a; };
const label = (stat, t) => t === 1 && ONE[stat] ? 'first ' + ONE[stat] : `${fmtN(t)} ${LAB[stat]}`;

// ---- replay every player's scorecards in date order (only where his history in that format is complete) ----
const teamOf = p => { const l = p.matches.filter(x => x.team && x.m._cat === 'Domestic').slice(-1)[0] || p.matches.slice(-1)[0]; return l && l.team ? nice(l.team.name) : ''; };
const reach = {};           // reach[scope][stat][t] = [{k, n, v (innings/matches), date, mid}]
const incomplete = {};      // incomplete[scope] = count of players not ranked
const playerLegacy = {};    // per player: career totals, milestones with dates
const add = (sc, stat, t, row) => { ((reach[sc] ||= {})[stat] ||= {})[t] ||= []; reach[sc][stat][t].push(row); };
for (const p of P) {
  const scopes = LCL.playerScopes(M, p);
  const xsAll = p.matches.filter(x => !x.m.lite && x.m.date).sort((a, b) => String(a.m.date).localeCompare(String(b.m.date)) || String(a.m.id).localeCompare(String(b.m.id)));
  for (const S of SCOPES) {
    const o = scopes.find(s => s.id === S.id); if (!o || !o.s || !o.s.m) continue;
    const xs = xsAll.filter(x => inScope(S.id, x));
    const complete = o.src !== 'stumps' || xs.length >= o.s.m;
    if (!complete) { incomplete[S.id] = (incomplete[S.id] || 0) + 1; continue; }
    const c = { r: 0, w: 0, m: 0, f50: 0, f100: 0, s6: 0, f4: 0, w5: 0, w3: 0, potm: 0 }, inn = { bat: 0, bowl: 0 };
    const hit = (stat, before, after, v, x) => { for (const t of crossed(stepsOf(stat, after), before, after)) add(S.id, stat, t, { k: p.key, n: p.name, s: p.slug, team: teamOf(p), v, date: day(x.m.date), mid: x.m.id }); };
    for (const x of xs) {
      const bm = c.m; c.m++; hit('m', bm, c.m, c.m, x);
      for (const { e } of x.bat) { if (!batted(e)) continue; inn.bat++;
        for (const [st, d] of [['r', e.r || 0], ['s6', e.s6 || 0], ['f4', e.f4 || 0], ['f50', (e.r || 0) >= 50 && (e.r || 0) < 100 ? 1 : 0], ['f100', (e.r || 0) >= 100 ? 1 : 0]]) { const b = c[st]; c[st] += d; hit(st, b, c[st], inn.bat, x); } }
      for (const { e } of x.bowl) { if (!bowled(e)) continue; inn.bowl++;
        for (const [st, d] of [['w', e.w || 0], ['w5', (e.w || 0) >= 5 ? 1 : 0], ['w3', (e.w || 0) >= 3 ? 1 : 0]]) { const b = c[st]; c[st] += d; hit(st, b, c[st], st === 'w' ? inn.bowl : c.m, x); } }
      if (x.potm) { const b = c.potm; c.potm++; hit('potm', b, c.potm, c.m, x); }
    }
  }
}
// rank: fewest innings first, equal innings share a place (1, 1, 3)
const speed = {};
for (const S of SCOPES) for (const [stat, ts] of Object.entries(SPEED)) for (const t of ts) {
  const rows = (reach[S.id]?.[stat]?.[t]) || []; if (!rows.length) continue;
  ((speed[S.id] ||= {})[stat + ':' + t] = { stat, t, title: `Fastest to ${label(stat, t)}`, unit: UNIT[stat], rows: ranked(rows).slice(0, 50), achievers: rows.length });
}

// ---- Hall of Fame (all-time records) per scope ----
const TOT = []; // [{k,n,s,team,scope,s:stats}]
for (const p of P) for (const o of LCL.playerScopes(M, p)) if (SCOPES.some(S => S.id === o.id)) TOT.push({ k: p.key, n: p.name, slug: p.slug, team: teamOf(p), scope: o.id, st: o.s });
const top = (scope, f, desc = true, min = () => true) => TOT.filter(t => t.scope === scope && min(t.st) && f(t.st) != null && !isNaN(f(t.st))).sort((a, b) => desc ? f(b.st) - f(a.st) : f(a.st) - f(b.st)).slice(0, 5);
const records = [];
const scorecardBest = (scope, pick) => { let best = null; for (const p of P) for (const x of p.matches) { if (x.m.lite || !inScope(scope, x)) continue; for (const v of pick(x)) if (v && (!best || v.cmp(best) > 0)) best = { ...v, k: p.key, n: p.name, slug: p.slug, date: day(x.m.date), mid: x.m.id, tour: x.m._tour?.raw }; } return best; };
for (const S of SCOPES) {
  const R = (group, title, rows, val, extra = {}) => rows.length && records.push({ scope: S.id, scopeLabel: S.label, group, title, holders: rows.map(r => ({ k: r.k, n: r.n, s: r.slug, team: r.team, value: val(r.st) })), ...extra });
  R('Batting legends', 'Most career runs', top(S.id, s => s.r), s => fmtN(s.r) + ' runs');
  R('Batting legends', 'Highest individual score', top(S.id, s => s.hs), s => s.hs + (s.hsNo ? '*' : ''));
  R('Batting legends', 'Most centuries', top(S.id, s => s.f100).filter(r => r.st.f100 > 0), s => s.f100 + (s.f100 === 1 ? ' hundred' : ' hundreds'));
  R('Batting legends', 'Most fifties', top(S.id, s => s.f50).filter(r => r.st.f50 > 0), s => s.f50 + ' fifties');
  R('Batting legends', 'Most sixes', top(S.id, s => s.s6), s => fmtN(s.s6) + ' sixes');
  R('Batting legends', 'Most fours', top(S.id, s => s.f4), s => fmtN(s.f4) + ' fours');
  R('Bowling legends', 'Most career wickets', top(S.id, s => s.w), s => fmtN(s.w) + ' wickets');
  R('Bowling legends', 'Best bowling figures', TOT.filter(t => t.scope === S.id && t.st.bw > 0).sort((a, b) => b.st.bw - a.st.bw || a.st.br - b.st.br).slice(0, 5), s => `${s.bw}/${s.br}`);
  R('Bowling legends', 'Most five-wicket hauls', top(S.id, s => s.w5).filter(r => r.st.w5 > 0), s => s.w5 + ' five-fors');
  R('Bowling legends', 'Best bowling average (min 25 wickets)', top(S.id, s => s.rc / s.w, false, s => s.w >= 25 && s.rc > 0), s => (s.rc / s.w).toFixed(2));
  R('Bowling legends', 'Best economy rate (min 20 overs)', top(S.id, s => s.rc / s.balls * 6, false, s => s.balls >= 120 && s.rc > 0), s => (s.rc / s.balls * 6).toFixed(2));
  R('Tournament legends', 'Most Player of the Match awards', top(S.id, s => s.potm).filter(r => r.st.potm > 0), s => s.potm + ' awards');
  R('Tournament legends', 'Most matches', top(S.id, s => s.m), s => fmtN(s.m) + ' matches');
  // team records from scorecards (every match since 2020)
  const teamInn = []; for (const m of M.matches) { if (m.lite || !m.date || !inScope(S.id, { m })) continue; (m.innings || []).forEach((i, n) => teamInn.push({ m, i, n, team: nice(i._team?.name || i.team), won: m._winner && nice(m._winner.name) === nice(i._team?.name || i.team) })); }
  const tr = (title, rows, val) => rows.length && records.push({ scope: S.id, scopeLabel: S.label, group: 'Team records', title, holders: rows.map(r => ({ team: r.team, value: val(r), date: day(r.m.date), mid: r.m.id, tour: r.m._tour?.raw })) });
  tr('Highest team total', teamInn.filter(t => t.i.total != null).sort((a, b) => b.i.total - a.i.total).slice(0, 5), t => `${t.i.total}/${t.i.wkts ?? ''}`.replace(/\/$/, ''));
  // all out = every batter but one dismissed (works for any team size, e.g. LCL sides with fewer players)
  const allOut = t => t.i.wkts != null && (t.m._cat === 'International' ? t.i.wkts >= 10 : t.i.wkts >= 5 && t.i.wkts >= (t.i.batting || []).filter(b => !b.placeholder).length - 1);
  tr('Lowest all-out team total', teamInn.filter(t => t.i.total != null && allOut(t)).sort((a, b) => a.i.total - b.i.total).slice(0, 5), t => `${t.i.total}/${t.i.wkts ?? ''}`.replace(/\/$/, ''));
  tr('Highest successful chase', teamInn.filter(t => t.won && t.n === 1 && t.m.innings.length === 2 && t.i.total != null).sort((a, b) => b.i.total - a.i.total).slice(0, 5), t => `${t.i.total}/${t.i.wkts ?? ''}`.replace(/\/$/, ''));
  const wins = M.matches.filter(m => !m.lite && m.date && inScope(S.id, { m }) && m.result && m._winner);
  const byRuns = wins.filter(m => m.result.type === 'runs').sort((a, b) => b.result.margin - a.result.margin).slice(0, 5);
  if (byRuns.length) records.push({ scope: S.id, scopeLabel: S.label, group: 'Team records', title: 'Biggest victory (runs)', holders: byRuns.map(m => ({ team: nice(m._winner.name), value: `won by ${m.result.margin} runs`, date: day(m.date), mid: m.id, tour: m._tour?.raw })) });
  // most consecutive victories
  const streak = {}; const best = {}; for (const m of M.matches.filter(m => !m.lite && m.date && inScope(S.id, { m }) && m._teams).sort((a, b) => String(a.date).localeCompare(String(b.date)))) for (const t of m._teams) { const nm = nice(t.name); const w = m._winner && nice(m._winner.name) === nm; streak[nm] = w ? (streak[nm] || 0) + 1 : 0; if (w && streak[nm] > (best[nm]?.n || 0)) best[nm] = { n: streak[nm], date: day(m.date) }; }
  const bs = Object.entries(best).sort((a, b) => b[1].n - a[1].n).slice(0, 5);
  if (bs.length) records.push({ scope: S.id, scopeLabel: S.label, group: 'Team records', title: 'Most consecutive victories', holders: bs.map(([team, v]) => ({ team, value: v.n + ' wins in a row', date: v.date })) });

  // ---- more records (owner's list, 31 Dec 2026): all from scorecards in this scope ----
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const ovs = b => `${Math.floor(b / 6)}.${b % 6}`;
  const PI = []; for (const p of P) for (const x of p.matches) { if (x.m.lite || !x.m.date || !inScope(S.id, x)) continue; PI.push({ p, x }); }
  const opp = x => (x.m._teams || []).find(t => x.team && t.name !== x.team.name);
  const H = (p, x, value) => ({ k: p.key, n: p.name, s: p.slug, team: teamOf(p), value, date: day(x.m.date), mid: x.m.id, tour: x.m._tour?.raw, vs: opp(x) ? nice(opp(x).name) : '' });
  const add = (group, title, holders, extra = {}) => holders.length && records.push({ scope: S.id, scopeLabel: S.label, group, title, holders, ...extra });
  // record history: every time the record was broken, oldest first (from scorecards)
  const progress = (evs, better) => { let best = null; const out = []; evs.sort((a, b) => a.date.localeCompare(b.date)).forEach(e => { if (!best || better(e, best)) { best = e; out.push(e); } }); return out.reverse().slice(0, 6).map(e => ({ n: e.n, value: e.value, date: e.date })); };
  // innings records
  const bats = [], spells = [];
  PI.forEach(({ p, x }) => { x.bat.forEach(({ e }) => { if (e.b != null && (e.r || 0) >= 6 * (e.s6 || 0) + 4 * (e.f4 || 0)) bats.push({ p, x, e }); });   // skip innings whose boundaries add up to more than the runs (a scorecard error)
  x.bowl.forEach(({ e }) => { if (e.balls) spells.push({ p, x, e }); }); });
  const hsAll = bats.map(({ p, x, e }) => ({ ...H(p, x, `${e.r}${e.out ? '' : '*'} (${e.b})`), r: e.r, b: e.b }));
  const hsRec = records.find(r => r.scope === S.id && r.title === 'Highest individual score'); if (hsRec) hsRec.hist = progress(hsAll.slice(), (a, b) => a.r > b.r);
  const bfAll = spells.map(({ p, x, e }) => ({ ...H(p, x, `${e.w}/${e.r}`), w: e.w, r: e.r }));
  const bfRec = records.find(r => r.scope === S.id && r.title === 'Best bowling figures'); if (bfRec) bfRec.hist = progress(bfAll.slice(), (a, b) => a.w > b.w || (a.w === b.w && a.r < b.r));
  const s6i = bats.filter(b => (b.e.s6 || 0) > 0).map(({ p, x, e }) => ({ ...H(p, x, `${e.s6} sixes (${e.r} off ${e.b})`), s6: e.s6, r: e.r }));
  add('Batting legends', 'Most sixes in an innings', s6i.slice().sort((a, b) => b.s6 - a.s6 || b.r - a.r).slice(0, 5), { hist: progress(s6i.slice(), (a, b) => a.s6 > b.s6) });
  add('Batting legends', 'Highest strike rate in a 50+ innings', bats.filter(b => b.e.r >= 50 && b.e.b > 0).map(({ p, x, e }) => ({ ...H(p, x, `${(e.r / e.b * 100).toFixed(1)} (${e.r} off ${e.b})`), sr: e.r / e.b })).sort((a, b) => b.sr - a.sr).slice(0, 5));
  add('Bowling legends', 'Most economical spell (min 2 overs)', spells.filter(b => b.e.balls >= 12).map(({ p, x, e }) => ({ ...H(p, x, `${(e.r / e.balls * 6).toFixed(2)} (${e.w}/${e.r} in ${ovs(e.balls)} ov)`), ec: e.r / e.balls, w: e.w })).sort((a, b) => a.ec - b.ec || b.w - a.w).slice(0, 5));
  // career batting average and strike rate (official totals where STUMPS has them)
  R('Batting legends', 'Best batting average (min 20 innings)', top(S.id, s => s.r / (s.inn - s.no), true, s => s.inn >= 20 && s.inn - s.no > 0), s => (s.r / (s.inn - s.no)).toFixed(2));
  R('Batting legends', 'Best career strike rate (min 500 balls)', top(S.id, s => s.r / s.b * 100, true, s => s.b >= 500), s => (s.r / s.b * 100).toFixed(1));
  // captaincy
  const cap = new Map(); PI.forEach(({ p, x }) => { if (!x.captain) return; const c = cap.get(p.key) || { p, m: 0, w: 0 }; c.m++; if (x.m._winner && x.team && x.m._winner.name === x.team.name) c.w++; cap.set(p.key, c); });
  add('Tournament legends', 'Most wins as captain', [...cap.values()].filter(c => c.w > 0).sort((a, b) => b.w - a.w || a.m - b.m).slice(0, 5).map(c => ({ k: c.p.key, n: c.p.name, s: c.p.slug, team: teamOf(c.p), value: `${c.w} wins in ${c.m}` })));
  // one season / one tournament edition
  const ed = new Map(); PI.forEach(({ p, x }) => { const t = x.m._tour; if (!t) return; const k = p.key + '|' + t.key; const c = ed.get(k) || { p, t, r: 0, w: 0, s6: 0, last: '' }; x.bat.forEach(({ e }) => { c.r += e.r || 0; c.s6 += e.s6 || 0; }); x.bowl.forEach(({ e }) => { c.w += e.w || 0; }); if (day(x.m.date) > c.last) c.last = day(x.m.date); ed.set(k, c); });
  const edName = c => c.t.raw || c.t.name;
  const one = S.id.startsWith('comp:') ? 'season' : 'tournament';
  for (const [st, lab] of [['r', 'runs'], ['w', 'wickets'], ['s6', 'sixes']]) add('Season & tournament records', `Most ${lab} in one ${one}`, [...ed.values()].filter(c => c[st] > 0).sort((a, b) => b[st] - a[st]).slice(0, 5).map(c => ({ k: c.p.key, n: c.p.name, s: c.p.slug, team: teamOf(c.p), value: `${fmtN(c[st])} ${lab}`, tour: edName(c), date: c.last })));
  // partnerships (Test, ODI, T20 scorecards have the fall of wickets in batting order)
  const parts = []; M.matches.forEach(m => { if (m.lite || !m.date || !inScope(S.id, { m })) return; (m.innings || []).forEach(inn => LCL.partnerships(inn).forEach(pt => { if (pt.a && pt.b && pt.runs > 0) parts.push({ m, pt, team: nice(inn._team?.name || inn.team) }); })); });
  if (parts.length) {
    const PV = q => ({ n: `${q.pt.a.name} & ${q.pt.b.name}`, team: q.team, value: `${q.pt.runs}${q.pt.unbroken ? '*' : ''} (${q.pt.balls} balls)`, date: day(q.m.date), mid: q.m.id, tour: q.m._tour?.raw, runs: q.pt.runs });
    const all = parts.map(PV);
    add('Partnerships', 'Highest partnership', all.slice().sort((a, b) => b.runs - a.runs).slice(0, 5), { hist: progress(all.slice(), (a, b) => a.runs > b.runs) });
    const perW = []; for (let w = 1; w <= 10; w++) { const b = parts.filter(q => q.pt.wkt === w).sort((a, c) => c.pt.runs - a.pt.runs)[0]; if (b) perW.push({ ...PV(b), lab: ord(w) + ' wkt' }); }
    add('Partnerships', 'Highest partnership for each wicket', perW, { labelled: true });
  }
  // against each opponent (career only): most runs and most wickets v each team
  if (S.id === 'career') {
    const vs = new Map(); PI.forEach(({ p, x }) => { const o = opp(x); if (!o) return; const on = nice(o.name), k = on + '|' + p.key; const c = vs.get(k) || { on, p, r: 0, w: 0 }; x.bat.forEach(({ e }) => c.r += e.r || 0); x.bowl.forEach(({ e }) => c.w += e.w || 0); vs.set(k, c); });
    const byOpp = new Map(); vs.forEach(c => byOpp.set(c.on, (byOpp.get(c.on) || []).concat([c])));
    [...byOpp.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([on, cs]) => {
      const r = cs.slice().sort((a, b) => b.r - a.r)[0], w = cs.slice().sort((a, b) => b.w - a.w)[0];
      const hs = []; if (r && r.r > 0) hs.push({ k: r.p.key, n: r.p.name, s: r.p.slug, value: `${fmtN(r.r)} runs`, lab: 'Most runs' }); if (w && w.w > 0) hs.push({ k: w.p.key, n: w.p.name, s: w.p.slug, value: `${fmtN(w.w)} wickets`, lab: 'Most wickets' });
      add('Against each opponent', `v ${on}`, hs, { labelled: true });
    });
  }
}
// championships (from each tournament's champion)
const champs = {}; const tours = new Map(); for (const m of M.matches) if (m._tour && m._tour.champion) { const t = tours.get(m._tour.key) || { key: m._tour.key, name: m._tour.raw || m._tour.name, champion: nice(m._tour.champion), last: '', cat: m._cat }; if (day(m.date) > t.last) { t.last = day(m.date); t.mid = m.id; } tours.set(m._tour.key, t); }
for (const t of tours.values()) champs[t.champion] = (champs[t.champion] || 0) + 1;
const cs = Object.entries(champs).sort((a, b) => b[1] - a[1]).slice(0, 8);
if (cs.length) records.push({ scope: 'career', scopeLabel: 'All LCL cricket', group: 'Tournament legends', title: 'Most championships (teams)', holders: cs.map(([team, n]) => ({ team, value: n + (n === 1 ? ' title' : ' titles') })) });
// champion players: played for the champion team in that tournament
const champPlayers = {}; for (const p of P) for (const x of p.matches) { const t = tours.get(x.m._tour?.key); if (t && x.team && nice(x.team.name) === t.champion) (champPlayers[p.key] ||= new Set()).add(t.name); }
const cp = Object.entries(champPlayers).map(([k, s]) => ({ k, n: M.players.get(k).name, slug: M.players.get(k).slug, c: s.size })).sort((a, b) => b.c - a.c).slice(0, 5);
if (cp.length) records.push({ scope: 'career', scopeLabel: 'All LCL cricket', group: 'Tournament legends', title: 'Most championships (players)', holders: cp.map(r => ({ k: r.k, n: r.n, s: r.slug, value: r.c + (r.c === 1 ? ' title' : ' titles') })) });
// Player of the Tournament (finished tournaments only)
const pot = {}; for (const t of M.tours.values()) { let a = null; try { a = LCL.awards(M, t).list.find(x => x.id === 'pot' && !/so far/i.test(x.name)); } catch { } if (a?.p && t._champ) (pot[a.p.key] ||= { p: a.p, n: 0, tours: [] }) && (pot[a.p.key].n++, pot[a.p.key].tours.push(t.name)); }
const potTop = Object.values(pot).sort((a, b) => b.n - a.n).slice(0, 5);
if (potTop.length) records.push({ scope: 'career', scopeLabel: 'All LCL cricket', group: 'Tournament legends', title: 'Most Player of the Tournament awards', holders: potTop.map(o => ({ k: o.p.key, n: o.p.name, s: o.p.slug, value: o.n + (o.n === 1 ? ' award' : ' awards') })) });
const appear = P.map(p => ({ p, n: new Set(p.matches.filter(x => !x.m.lite).map(x => x.m._tour?.key)).size })).sort((a, b) => b.n - a.n).slice(0, 5);
records.push({ scope: 'career', scopeLabel: 'All LCL cricket', group: 'Tournament legends', title: 'Most tournament appearances (scorecards)', holders: appear.map(({ p, n }) => ({ k: p.key, n: p.name, s: p.slug, value: n + ' tournaments' })) });
// fastest-milestone records go into the Hall of Fame too
for (const S of SCOPES) for (const L of Object.values(speed[S.id] || {})) { const f = L.rows.filter(r => r.rank === 1); records.push({ scope: S.id, scopeLabel: S.label, group: L.stat === 'w' ? 'Bowling legends' : 'Batting legends', title: L.title, holders: f.map(r => ({ k: r.k, n: r.n, s: r.s, value: `${r.v} ${L.unit}`, date: r.date, mid: r.mid })) }); }

// ---- History Book: champions, record progressions, first-ever milestones ----
const history = [];
for (const t of tours.values()) if (t.last) history.push({ date: t.last, kind: 'champion', title: `${t.champion} win ${t.name}`, text: `🏆 ${t.champion} are the champions of ${t.name}.`, mid: t.mid, tour: t.name });
const progress = (scope, label2, items) => { let best = null; for (const it of items.sort((a, b) => a.date.localeCompare(b.date) || String(a.mid).localeCompare(String(b.mid)))) if (!best || it.val > best.val || (it.val === best.val && it.tie < best.tie)) { if (best) history.push({ date: it.date, kind: 'record', scope, title: `New ${label2} record: ${it.show}`, text: `🔥 ${it.who} set a new ${label2} record (${it.show}), beating ${best.show} by ${best.who}.`, k: it.k, mid: it.mid, prev: best.show }); best = it; } };
for (const S of SCOPES.filter(s => ['career', 'comp:LCL'].includes(s.id))) {
  const hs = [], bb = [], tt = [];
  for (const p of P) for (const x of p.matches) { if (x.m.lite || !x.m.date || !inScope(S.id, x)) continue;
    for (const { e } of x.bat) if (batted(e)) hs.push({ val: e.r, tie: 0, show: e.r + (e.out ? '' : '*'), who: p.name, k: p.key, date: day(x.m.date), mid: x.m.id });
    for (const { e } of x.bowl) if (bowled(e) && e.w > 0) bb.push({ val: e.w * 1000 - (e.r || 0), tie: 0, show: `${e.w}/${e.r}`, who: p.name, k: p.key, date: day(x.m.date), mid: x.m.id }); }
  for (const m of M.matches) if (!m.lite && m.date && inScope(S.id, { m })) (m.innings || []).forEach(i => i.total != null && tt.push({ val: i.total, tie: 0, show: `${i.total}`, who: nice(i.team || i._team?.name), date: day(m.date), mid: m.id }));
  const sl = S.id === 'career' ? 'LCL all-time' : 'LCL league';
  progress(S.id, `${sl} highest individual score`, hs); progress(S.id, `${sl} best bowling`, bb); progress(S.id, `${sl} highest team total`, tt);
}
// first to reach a career milestone — only when every player who has reached it has complete scorecards
for (const stat of ['r', 'w', 'm', 's6', 'f100']) for (const t of stepsOf(stat, 99999).filter(t => t >= (stat === 'r' ? 1000 : stat === 'w' ? 50 : stat === 'm' ? 100 : stat === 's6' ? 100 : 5))) {
  const rows = reach.career?.[stat]?.[t]; if (!rows?.length) continue;
  const all = TOT.filter(x => x.scope === 'career' && x.st[stat] >= t).length;
  if (all !== rows.length) continue;
  const f = [...rows].sort((a, b) => a.date.localeCompare(b.date))[0];
  history.push({ date: f.date, kind: 'first', title: `First ever to ${label(stat, t)}`, text: `🥇 ${f.n} became the first player in LCL history to reach ${label(stat, t)}.`, k: f.k, mid: f.mid });
}
history.sort((a, b) => b.date.localeCompare(a.date));

// ---- recent achievements → Breaking News candidates (admins approve before anything is public) ----
const events = [];
const posOf = (scope, stat, t, k) => { const rows = reach[scope]?.[stat]?.[t]; if (!rows) return null; const r = ranked(rows); const me = r.find(x => x.k === k); if (!me) return null; return { pos: me.rank, of: r.length, fastest: r[0].v, fastestBy: r[0].n, v: me.v, before: r.filter(x => x.date < me.date).length }; };
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
for (const S of SCOPES.filter(s => ['career', 'comp:LCL'].includes(s.id))) for (const [stat, byT] of Object.entries(reach[S.id] || {})) for (const [t, rows] of Object.entries(byT)) for (const r of rows) {
  if (r.date < from60) continue;
  if (S.id === 'comp:LCL' && reach.career?.[stat]?.[t]?.some(x => x.k === r.k && x.mid === r.mid)) continue;   // same moment in both: keep the career one
  const sp = SPEED[stat]?.includes(+t) ? posOf(S.id, stat, +t, r.k) : null;
  const where = S.id === 'career' ? '' : ' in the LCL league';
  events.push({ key: `ms:${S.id}:${stat}:${t}:${r.k}`, kind: sp && sp.pos <= 3 ? 'fastest' : 'milestone', date: r.date, k: r.k, n: r.n, s: r.s, team: r.team, mid: r.mid, scope: S.label,
    title: label(stat, +t).startsWith('first') ? `${r.n}: ${label(stat, +t)}${where}` : `${r.n} reaches ${label(stat, +t)}${where}`, stat, t: +t, v: r.v, unit: UNIT[stat] || 'matches', speed: sp });
}
for (const h of history) if (h.date >= from60 && h.kind !== 'champion') events.push({ key: `hb:${h.kind}:${h.title}`, kind: h.kind === 'first' ? 'first' : 'record', date: h.date, k: h.k, n: h.k ? M.players.get(h.k)?.name : null, mid: h.mid, title: h.title, text0: h.text });
for (const h of history) if (h.date >= from60 && h.kind === 'champion') events.push({ key: `ch:${h.tour}`, kind: 'champion', date: h.date, mid: h.mid, title: h.title, text0: h.text });
events.sort((a, b) => b.date.localeCompare(a.date));

// ---- History to Watch candidates (admin only; the public teaser never names the player) ----
// players who played in the last 120 days and are close to a milestone in all LCL cricket or the LCL league
const WMAX = { r: 100, w: 10, s6: 15, m: 5 };
const from120 = new Date(Date.parse(lastDate) - 120 * 864e5).toISOString().slice(0, 10);
const watch = [];
for (const p of P) {
  if (!p.matches.some(x => day(x.m.date) >= from120)) continue;
  for (const sc of LCL.playerScopes(M, p).filter(o => o.id === 'career' || o.id === 'comp:LCL')) {
    const S = SCOPES.find(z => z.id === sc.id);
    const complete = sc.src !== 'stumps' || p.matches.filter(x => !x.m.lite && inScope(sc.id, x)).length >= sc.s.m;
    const inn = { r: 0, s6: 0, w: 0 }; for (const x of p.matches) { if (x.m.lite || !inScope(sc.id, x)) continue; if (x.bat.some(e => batted(e.e || e))) { inn.r++; inn.s6++; } if (x.bowl.some(e => bowled(e.e || e))) inn.w++; }
    for (const stat of ['r', 'w', 's6', 'm']) {
      const cur = sc.s[stat] || 0, next = stepsOf(stat, cur + WMAX[stat] + 1).find(t => t > cur); if (!next) continue;
      const need = next - cur; if (need > WMAX[stat]) continue;
      const L = speed[sc.id]?.[stat + ':' + next]; const done = reach[sc.id]?.[stat]?.[next]?.length || 0;
      let hook = null;
      if (!done) hook = 'first';
      else if (complete && L && inn[stat] != null && inn[stat] + 1 <= L.rows[0].v) hook = 'fastest';
      else if (complete && L && inn[stat] != null) { const pos = L.rows.filter(r => r.v < inn[stat] + 1).length + 1; if (pos <= 5) hook = 'top' + pos; }
      watch.push({ k: p.key, n: p.name, s: p.slug, team: teamOf(p), scope: sc.id, scopeLabel: S?.label || sc.id, stat, cur, next, need, hook, inn: complete ? inn[stat] ?? null : null, achievers: done });
    }
  }
}

// ---- ready-made announcement drafts (Supabase picks these up every 10 minutes; an admin only checks and approves) ----
const NOTABLE = { r: 1000, w: 100, m: 100, s6: 100, f4: 250, f100: 1, w5: 1, potm: 25, f50: 10 };
const notable = e => e.kind !== 'milestone' || (NOTABLE[e.stat] != null && e.t >= NOTABLE[e.stat]);
const TAGS = '\n\n#LCL #LegendaryCricketLeague #LCLLegacy';
function eventText(e) {
  if (e.kind === 'record' || e.kind === 'first' || e.kind === 'champion') return `${e.kind === 'champion' ? '🏆 *CHAMPIONS*' : '🚨 *BREAKING NEWS*'}\n\n${e.text0 || e.title}${TAGS}`;
  const sp = e.speed, unit = e.unit || 'innings';
  let l = `*${e.n}*${e.team ? ` (${e.team})` : ''} ${e.title.replace(e.n + ' ', '').replace(/^: /, 'brings up the ')}!`;
  if (sp) l += sp.pos === 1 ? `\n\n⚡ The *FASTEST EVER* — only ${e.v} ${unit}.` : `\n\n📊 Got there in ${e.v} ${unit} — the *${ord(sp.pos)} fastest* of ${sp.of} players to reach it (record: ${sp.fastestBy}, ${sp.fastest} ${unit}).`;
  return `${e.kind === 'fastest' ? '⚡ *BREAKING NEWS* ⚡' : '🏏 *LCL MILESTONE*'}\n\n${l}\n\nCongratulations from the whole LCL family! 👏${TAGS}`;
}
const from14 = new Date(Date.parse(lastDate) - 14 * 864e5).toISOString().slice(0, 10);
const drafts = events.filter(e => e.date >= from14 && notable(e)).map(e => ({ key: e.key, date: e.date, kind: e.kind === 'champion' ? 'tournament' : e.kind, title: e.title, body: eventText(e), player_key: e.k || null,
  card: { k: e.k, n: e.n, s: e.s, team: e.team, stat: e.stat, t: e.t, scope: e.scope } }));
const ONE1 = { r: 'run', w: 'wicket', s6: 'six', m: 'match' }, LAB1 = { r: 'runs', w: 'wickets', s6: 'sixes', m: 'matches' };
const watchDrafts = watch.filter(w => w.hook).map(w => {
  const what = `${fmtN(w.next)} ${LAB1[w.stat]}${w.scope === 'career' ? ' in LCL cricket' : ' in the LCL league'}`;
  const hook = w.hook === 'first' ? `could become the *FIRST EVER* to reach ${what}` : w.hook === 'fastest' ? `could become the *FASTEST EVER* to reach ${what}` : `could join the ${ord(+w.hook.slice(3))} fastest ever to reach ${what}`;
  const need = `${w.need} ${w.need === 1 ? ONE1[w.stat] : LAB1[w.stat]}`;
  return { key: `watch:${w.scope}:${w.stat}:${w.next}:${w.k}`, stat: w.stat, need: w.need, title: `Someone is ${need} away from history`,
    body: `🚨 *HISTORY TO WATCH* 🚨\n\nOne LCL player ${hook}.\n\nHe needs just *${need}* more. 👀\n\nWho do you think it is? Drop your guess below! ⬇️${TAGS}`, player_key: w.k, card: { k: w.k, n: w.n, team: w.team, stat: w.stat, next: w.next, scope: w.scope, need: w.need } };
});

// ---- per-player legacy: career totals for badges, rankings held, titles ----
const players = {};
for (const p of P) {
  const car = LCL.playerScopes(M, p).find(o => o.id === 'career'); if (!car) continue;
  const fastest = []; for (const S of SCOPES) for (const L of Object.values(speed[S.id] || {})) { const me = L.rows.find(r => r.k === p.key); if (me && me.rank <= 3) fastest.push({ scope: S.label, title: L.title, rank: me.rank, v: me.v, unit: L.unit }); }
  const ms = []; for (const [stat, byT] of Object.entries(reach.career || {})) for (const [t, rows] of Object.entries(byT)) { const me = rows.find(r => r.k === p.key); if (me) ms.push({ stat, t: +t, label: label(stat, +t), date: me.date, v: me.v, unit: UNIT[stat] || (stat === 'm' ? 'matches' : stat === 'w5' || stat === 'w3' || stat === 'potm' ? 'matches' : 'innings'), mid: me.mid, pos: SPEED[stat]?.includes(+t) ? posOf('career', stat, +t, p.key)?.pos : null }); }
  const complete = car.src !== 'stumps' || p.matches.filter(x => !x.m.lite).length >= car.s.m;
  const recs = records.filter(r => r.holders[0]?.k === p.key).map(r => `${r.title} (${r.scopeLabel})`);
  if (!ms.length && !fastest.length && !recs.length && car.s.r < 1000 && car.s.w < 100 && !champPlayers[p.key]) { players[p.key] = { st: pick(car.s), complete }; continue; }
  players[p.key] = { st: pick(car.s), complete, fastest, records: recs, titles: [...(champPlayers[p.key] || [])], pot: pot[p.key]?.tours || [], ms: ms.sort((a, b) => a.date.localeCompare(b.date)) };
}
function pick(s) { return { m: s.m, r: s.r, w: s.w, f50: s.f50, f100: s.f100, s6: s.s6, f4: s.f4, w5: s.w5, potm: s.potm }; }

// equal values share a place (1, 1, 3)
records.forEach(r => { if (r.labelled) return; let prev = null, rk = 0; r.holders.forEach((h, i) => { if (h.value !== prev) rk = i + 1; h.rk = rk; prev = h.value; }); });
fs.writeFileSync(ROOT + 'data/legacy.json', JSON.stringify({ updated: new Date().toISOString(), lastDate, scopes: SCOPES, incomplete, speed, records, history, events, players, watch, drafts, watchDrafts }));
fs.writeFileSync(ROOT + 'data/legacy_drafts.json', JSON.stringify({ updated: new Date().toISOString(), drafts, watchDrafts }));   // small file for the Supabase autopilot (57/60)
console.log(`legacy.json: ${Object.values(speed).reduce((a, s) => a + Object.keys(s).length, 0)} speed lists, ${records.length} records, ${history.length} history entries, ${events.length} recent achievements, incomplete careers per format:`, incomplete);
