// Writes data/milestones.json: milestones (career, international, each format, country, tournament, domestic, LCL, team,
// against each opponent) reached recently, players close to their next one, and team milestones.
// Read by the admin Milestones page, and by Supabase (every 10 min) to notify admins of new milestones.
// Run: node tools/milestones_json.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { LCL } = await import(join(ROOT, 'v2-src/src/engine/lcl.js'));
const league = JSON.parse(readFileSync(join(ROOT, 'data/league.json'), 'utf8'));
let s09 = null; try { s09 = JSON.parse(readFileSync(join(ROOT, 'data/s09.json'), 'utf8')); } catch { }
const M = LCL.build(league);

// a tournament's champion: the one the owner set, else the winner of its final (from the final's scorecard)
{ const fin = new Map(); M.matches.forEach(m => { if (m._tour && !m._tour.series && m._final && m._winner && (!fin.has(m._tour.key) || String(m.date) > String(fin.get(m._tour.key).date))) fin.set(m._tour.key, m); });
  M.matches.forEach(m => { if (m._tour && !m._tour.champion && fin.has(m._tour.key)) m._tour.champion = fin.get(m._tour.key)._winner.name; }); }
const LAB = {
  r: 'runs', w: 'wickets', f4: 'fours', s6: 'sixes', m: 'matches', f50: 'fifties', f100: 'hundreds', w5: 'five-wicket hauls', w3: 'three-wicket hauls',
  potm: 'Player of the Match awards', cw: 'wins as captain', cm: 'matches as captain', mw: 'matches won', md: 'maidens', dots: 'dot balls',
  d: 'ducks', ht: 'hat-tricks', ti: 'titles'
};
// "close" = this much (or less) still needed (0 = no "upcoming": a hundred, a hat-trick or a title can't be predicted)
const NEAR = { r: 60, w: 5, f4: 6, s6: 5, m: 3, f50: 1, f100: 0, w5: 1, w3: 1, potm: 2, cw: 3, cm: 3, mw: 3, md: 2, dots: 40, d: 0, ht: 0, ti: 0 };
// steps: the listed values first (career only, so new players get early milestones), then every `every`
const STEPS = {
  r: { first: [100, 250], every: 500 }, w: { first: [10, 25], every: 50 }, f4: { every: 50 }, s6: { every: 50 }, m: { every: 50 },
  f50: { every: 5 }, f100: { every: 1 }, w5: { every: 5 }, w3: { every: 10 }, potm: { every: 10 }, cw: { every: 25 }, cm: { every: 25 },
  mw: { every: 25 }, md: { every: 10 }, dots: { every: 500 }, d: { every: 10 }, ht: { every: 1 }, ti: { first: [1, 3], every: 5 },
  ...(M.cfg.milestoneSteps2 || {})
};
// some stats only make sense at the wider levels (no "10 ducks against Ireland" or "1 hat-trick for Mumbai Indians")
const ONLY = { d: ['career', 'comp', 'fmt'], ht: ['career', 'comp', 'fmt'], ti: ['career'], md: ['career', 'intl', 'dom', 'comp', 'fmt'], dots: ['career', 'intl', 'dom', 'comp', 'fmt'] };
const stepsFor = (o, stat) => { const s = STEPS[stat]; if (ONLY[stat] && !ONLY[stat].includes(o.kind)) return null; return s ? { first: o.kind === 'career' ? (s.first || []) : [], every: s.every } : null; };
const crossings = (S, a, b) => { const out = []; if (b <= a) return out; S.first.forEach(v => { if (v > a && v <= b) out.push(v); }); for (let t = (Math.floor(a / S.every) + 1) * S.every; t <= b; t += S.every) if (!out.includes(t)) out.push(t); return out.sort((x, y) => x - y); };
const nextOf = (S, v) => { const f = S.first.find(x => x > v); const e = (Math.floor(v / S.every) + 1) * S.every; return f != null && f < e ? f : e; };
const stepBefore = (S, next) => { const prev = [...S.first, ...Array.from({ length: Math.floor(next / S.every) }, (_, i) => (i) * S.every)].filter(x => x < next); return next - Math.max(0, ...prev); };

const squad = new Map();
(s09?.teams || []).forEach(t => (t.players || []).forEach(x => [x.name, ...(x.keys || [])].forEach(k => squad.set(M.canonKey(k), t.name))));
const teamOf = p => squad.get(p.key) || (p.dom ? p.dom.raw : null) || '';
const lastDate = M.matches.reduce((a, m) => (m.date || '') > a ? m.date : a, '').slice(0, 10);
const daysBefore = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };

// Every level a milestone can be counted at: Career, International, each international format, each country,
// each international tournament (all editions together, e.g. every T20 World Cup), Domestic, each domestic
// competition (LCL, The Hundred: all seasons together), each domestic team, and against each opponent.
const ORDER = { career: 0, intl: 1, dom: 2, comp: 3, fmt: 4, team: 5, dteam: 6, tour: 7, vs: 9 };
const FMTS = { Test: 'Tests', ODI: 'ODIs', T20: 'T20Is', T10: 'T10Is', '100 Ball': '100-ball internationals' };
const nice = t => String(t || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace('Gaints', 'Giants').replace(/\bLcl\b/, 'LCL');
const from = daysBefore(lastDate, 60);
const won = x => !!(x.m._winner && x.team && x.m._winner.name === x.team.name);
const opp = x => (x.m._teams || []).find(t => x.team && t.name !== x.team.name);

// hat-tricks per player and match; titles = the player played for the champion team (dated at that tournament's last match)
const HT = new Map(); LCL.hatTricks(M).forEach(h => { if (!h.p) return; const k = h.p.key + '|' + h.m.id; HT.set(k, (HT.get(k) || 0) + 1); });
const tourEnd = new Map(); M.matches.forEach(m => { if (m._tour && m._tour.champion) { const d = String(m.date || ''); const t = tourEnd.get(m._tour.key); if (!t || d > String(t.date)) tourEnd.set(m._tour.key, m); } });
const titleMatch = new Set(); // "playerKey|matchId" where the player's title is counted
M.players.forEach(p => { const seen = new Set(); p.matches.forEach(x => { const t = x.m._tour; if (!t || !t.champion || !x.team || seen.has(t.key)) return; if (nice(x.team.name) !== nice(t.champion)) return; seen.add(t.key); const end = tourEnd.get(t.key); const mine = p.matches.filter(y => y.m._tour && y.m._tour.key === t.key).sort((a, b) => String(a.m.date).localeCompare(String(b.m.date))).pop(); titleMatch.add(p.key + '|' + ((end && p.matches.some(y => y.m === end)) ? end.id : mine.m.id)); }); });

const zero = () => ({ m: 0, r: 0, w: 0, f4: 0, s6: 0, f50: 0, f100: 0, w5: 0, w3: 0, potm: 0, cw: 0, cm: 0, mw: 0, md: 0, dots: 0, d: 0, ht: 0, ti: 0, bi: 0 });
function add(c, x, p) {
  c.m++; let r = 0, w = 0;
  x.bat.forEach(({ e }) => { r += e.r || 0; c.f4 += e.f4 || 0; c.s6 += e.s6 || 0; if ((e.r || 0) === 0 && e.out) c.d++; });
  x.bowl.forEach(({ e }) => { w += e.w || 0; if ((e.w || 0) >= 5) c.w5++; if ((e.w || 0) >= 3) c.w3++; if (e.balls) c.bi++; c.md += e.m || 0; c.dots += e.dots || 0; });
  c.r += r; c.w += w; if (r >= 100) c.f100++; else if (r >= 50) c.f50++;
  if (x.potm) c.potm++; if (x.captain) { c.cm++; if (won(x)) c.cw++; } if (won(x)) c.mw++;
  if (p) { c.ht += HT.get(p.key + '|' + x.m.id) || 0; if (titleMatch.has(p.key + '|' + x.m.id)) c.ti++; }
  return c;
}
// stats STUMPS has no totals for: counted from scorecards only where the level is complete (never a guessed number)
const SC_ONLY = ['w3', 'md', 'dots', 'd', 'ht', 'mw', 'cm', 'ti'];
function scopesOf(p) {
  const sc = p.matches.filter(x => !x.m.lite);
  const out = LCL.playerScopes(M, p).map(o => ({ ...o, s: { ...o.s } }));
  const group = (filt, key, mk) => { const g = new Map(); sc.filter(filt).forEach(x => { const k = key(x); if (k == null) return; g.set(k, (g.get(k) || []).concat([x])); }); g.forEach((xs, k) => out.push({ ...mk(k, xs), s: xs.reduce((c, x) => add(c, x, p), zero()), src: 'scorecards' })); };
  group(x => x.m._cat === 'Domestic' && x.team, x => x.team.name, nm => ({ id: 'dteam:' + nm, kind: 'dteam', label: nice(nm) }));
  group(x => opp(x), x => opp(x).name, nm => ({ id: 'vs:' + nm, kind: 'vs', label: nice(nm) }));
  out.forEach(o => {
    if (o.src !== 'stumps') return; const xs = sc.filter(x => inScope(o, x)), t = xs.reduce((c, x) => add(c, x, p), zero());
    if (o.s.potm == null) o.s.potm = t.potm; o.s.cw = t.cw;
    const full = xs.length >= (o.s.m || 0);
    SC_ONLY.forEach(k => { o.s[k] = full ? t[k] : null; });
    if (o.s.w3 == null && o.s.winn != null && t.bi >= o.s.winn) o.s.w3 = t.w3;   // bowling complete is enough for 3-fors
  });
  return out.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}
function inScope(o, x) {
  const m = x.m, intl = m._cat === 'International', dom = m._cat === 'Domestic', id = o.id.slice(o.id.indexOf(':') + 1);
  switch (o.kind) {
    case 'career': return true; case 'intl': return intl; case 'dom': return dom;
    case 'fmt': return intl && m.format === id;
    case 'team': return intl && x.team && x.team.code === id;
    case 'tour': return intl && (m._tour.series ? 'Bilateral series' : m._tour.competition) === id;
    case 'comp': return dom && (m._tour.league || LCL.FMT_NAME(m.format)) === id;
    case 'dteam': return dom && x.team && x.team.name === id;
    case 'vs': { const t = opp(x); return !!t && t.name === id; }
  } return false;
}
const where = o => o.kind === 'career' ? '' : o.kind === 'intl' ? 'in international cricket' : o.kind === 'dom' ? 'in domestic cricket'
  : o.kind === 'fmt' ? 'in ' + (FMTS[o.id.slice(4)] || o.label) : o.kind === 'team' || o.kind === 'dteam' ? 'for ' + o.label
  : o.kind === 'vs' ? 'against ' + o.label : o.kind === 'tour' && o.label === 'Bilateral series' ? 'in bilateral series' : 'in ' + o.label;
const lab = (o, stat) => o.kind === 'career' ? LAB[stat] : LAB[stat] + ' ' + where(o);   // read by the Supabase alert: "reached 500 career wickets in LCL"
const lvl = o => ({ career: 'career', intl: 'intl', fmt: 'fmt', team: 'team', dteam: 'team', tour: 'tour', dom: 'dom', comp: 'dom', vs: 'vs' })[o.kind];

const achieved = [], seenA = new Map();
M.players.forEach(p => {
  const recent = p.matches.filter(x => !x.m.lite && x.m.date && x.m.date.slice(0, 10) >= from).sort((a, b) => String(a.m.date).localeCompare(String(b.m.date)));
  if (!recent.length) return;
  scopesOf(p).forEach(o => {
    const xs = recent.filter(x => inScope(o, x)); if (!xs.length) return;
    const win = xs.reduce((c, x) => add(c, x, p), zero());
    Object.keys(LAB).forEach(stat => {
      const S = stepsFor(o, stat), now = o.s[stat]; if (!S || now == null || (stat === 'm' && o.src === 'stumps' && o.s.m < 1)) return;
      let v = now - win[stat]; if (v < 0) return;
      xs.forEach(x => { const c = add(zero(), x, p), before = v; v += c[stat];
        for (const t of crossings(S, before, v)) {
          // the same crossing in Domestic and LCL (a player who only plays LCL) is shown once, under LCL
          const dup = `${p.key}:${stat}:${t}:${x.m.id}`, prev = seenA.get(dup);
          if (prev) { if (!(o.kind === 'comp' && prev.lv === 'dom')) continue; achieved.splice(achieved.indexOf(prev), 1); }
          const row = { id: o.kind === 'career' ? `${p.key}:${stat}:${t}` : `${p.key}:${o.id}:${stat}:${t}`, k: p.key, n: p.name, s: p.slug, stat, label: lab(o, stat), st: LAB[stat], w: where(o), lv: lvl(o),
            v: t, d: x.m.date.slice(0, 10), mid: x.m.id, vs: (x.m._teams || []).map(t => t.code || t.name).join(' v '), t: teamOf(p) };
          seenA.set(dup, row); achieved.push(row);
        } });
    });
  });
});

// team milestones: wins and matches, every edition counted together (all LCL seasons; all internationals)
const TSTEP = { tw: 50, tm: 100 }, TLAB = { tw: 'wins', tm: 'matches' }, TNEAR = { tw: 3, tm: 3 };
const teamUp = [];
{
  const byTeam = new Map();
  M.matches.filter(m => !m.lite && m.date && m._teams).sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach(m => m._teams.forEach(t => {
    const k = (m._cat === 'Domestic' ? 'D:' : 'I:') + nice(t.name); const r = byTeam.get(k) || { t, cat: m._cat, tw: 0, tm: 0, last: '' };
    const w = !!(m._winner && m._winner.name === t.name);
    for (const [st, inc] of [['tm', 1], ['tw', w ? 1 : 0]]) { const b = r[st]; r[st] += inc; if (inc && Math.floor(r[st] / TSTEP[st]) > Math.floor(b / TSTEP[st]) && m.date.slice(0, 10) >= from)
      achieved.push({ id: `team:${k}:${st}:${r[st]}`, k: 'team:' + k, n: nice(t.name), s: '', href: `/teams/${t.id}`, team: true, stat: st, label: (m._cat === 'Domestic' ? 'LCL ' : 'international ') + TLAB[st], st: TLAB[st], w: m._cat === 'Domestic' ? 'in the LCL' : 'in international cricket', lv: 'teamms', v: r[st], d: m.date.slice(0, 10), mid: m.id, vs: m._teams.map(t => t.code || t.name).join(' v '), t: t.name }); }
    r.last = m.date.slice(0, 10); byTeam.set(k, r);
  }));
  byTeam.forEach((r, k) => { if (r.last < daysBefore(lastDate, 45)) return; for (const st of ['tw', 'tm']) { const next = (Math.floor(r[st] / TSTEP[st]) + 1) * TSTEP[st], need = next - r[st]; if (need <= TNEAR[st])
    teamUp.push({ k: 'team:' + k, n: nice(r.t.name), s: '', href: `/teams/${r.t.id}`, team: true, stat: st, label: (r.cat === 'Domestic' ? 'LCL ' : 'international ') + TLAB[st], st: TLAB[st], w: r.cat === 'Domestic' ? 'in the LCL' : 'in international cricket', lv: 'teamms', v: r[st], next, need, step: TSTEP[st], t: r.t.name, r: need / TNEAR[st] }); } });
}
achieved.sort((a, b) => b.d.localeCompare(a.d) || b.v - a.v);

const active = d => d && d.slice(0, 10) >= daysBefore(lastDate, 45);
const upcoming = [...teamUp], seenU = new Map();
M.players.forEach(p => {
  if (!active(p.last?.m?.date)) return;
  scopesOf(p).forEach(o => Object.keys(LAB).forEach(stat => {
    const S = stepsFor(o, stat), v = o.s[stat], near = NEAR[stat]; if (!S || !near || v == null || (stat === 'm' && o.src === 'stumps' && o.s.m < 1)) return;
    const next = nextOf(S, v), need = next - v; if (need <= 0 || need > near) return;
    const key = `${p.key}:${stat}:${v}:${next}`, prev = seenU.get(key);
    if (prev) { if (!(o.kind === 'comp' && prev.lv === 'dom')) return; upcoming.splice(upcoming.indexOf(prev), 1); }
    const row = { k: p.key, n: p.name, s: p.slug, stat, label: lab(o, stat), st: LAB[stat], w: where(o), lv: lvl(o), v, next, need, step: stepBefore(S, next), t: teamOf(p), r: need / near };
    seenU.set(key, row); upcoming.push(row);
  }));
});
upcoming.sort((a, b) => a.r - b.r); upcoming.forEach(u => delete u.r);
writeFileSync(join(ROOT, 'data/milestones.json'), JSON.stringify({ updated: league.updated, last: lastDate, achieved, upcoming }));
console.log('milestones.json:', achieved.length, 'achieved,', upcoming.length, 'upcoming');
