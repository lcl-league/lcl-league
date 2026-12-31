// Writes data/milestones.json: milestones (career, international, each format, country, tournament, domestic, LCL, team) reached recently, and players close to their next one.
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
const LAB = { r: 'runs', w: 'wickets', f4: 'fours', s6: 'sixes', m: 'matches', f50: 'fifties', f100: 'hundreds', w5: 'five-wicket hauls', w3: 'three-wicket hauls', potm: 'Player of the Match awards', cw: 'wins as captain' };
const NEAR = { r: 60, w: 5, f4: 6, s6: 5, m: 3, f50: 1, f100: 0, w5: 1, w3: 1, potm: 2, cw: 3 };          // "close" = this much (or less) still needed (0 = no "upcoming", e.g. a hundred)
// one season (a tournament played in the last 60 days) counts in smaller steps, and "close" is nearer
const SEASON_STEP = { r: 100, w: 10, f4: 10, s6: 10 }, SEASON_NEAR = { r: 25, w: 3, f4: 3, s6: 3 };          // "close" = this much (or less) still needed
const squad = new Map();
(s09?.teams || []).forEach(t => (t.players || []).forEach(x => [x.name, ...(x.keys || [])].forEach(k => squad.set(M.canonKey(k), t.name))));
const teamOf = p => squad.get(p.key) || (p.dom ? p.dom.raw : null) || '';
const lastDate = M.matches.reduce((a, m) => (m.date || '') > a ? m.date : a, '').slice(0, 10);
const daysBefore = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };

// Every level a milestone can be counted at: Career, International, each international format, each country,
// each international tournament, Domestic, each domestic competition (LCL, The Hundred), each domestic team,
// against each opponent, and each season (tournament) played in the last 60 days
const ORDER = { career: 0, intl: 1, dom: 2, comp: 3, fmt: 4, team: 5, dteam: 6, tour: 7, season: 8, vs: 9 };
const FMTS = { Test: 'Tests', ODI: 'ODIs', T20: 'T20Is', T10: 'T10Is', '100 Ball': '100-ball internationals' };
const nice = t => String(t || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace('Gaints', 'Giants').replace(/\bLcl\b/, 'LCL');
const from = daysBefore(lastDate, 60), steps = { r: 500, w: 50, f4: 50, s6: 50, m: 50, f50: 5, f100: 1, w5: 5, w3: 10, potm: 10, cw: 25, ...(M.cfg.milestoneSteps || {}) };
const won = x => !!(x.m._winner && x.team && x.m._winner.name === x.team.name);
const opp = x => (x.m._teams || []).find(t => x.team && t.name !== x.team.name);
const zero = () => ({ m: 0, r: 0, w: 0, f4: 0, s6: 0, f50: 0, f100: 0, w5: 0, w3: 0, potm: 0, cw: 0, bi: 0 });
function add(c, x) {
  c.m++; let r = 0, w = 0;
  x.bat.forEach(({ e }) => { r += e.r || 0; c.f4 += e.f4 || 0; c.s6 += e.s6 || 0; }); x.bowl.forEach(({ e }) => { w += e.w || 0; if ((e.w || 0) >= 5) c.w5++; if ((e.w || 0) >= 3) c.w3++; if (e.balls) c.bi++; });
  c.r += r; c.w += w; if (r >= 100) c.f100++; else if (r >= 50) c.f50++;
  if (x.potm) c.potm++; if (x.captain && won(x)) c.cw++; return c;
}
const recentTours = new Set(M.matches.filter(m => m.date && m.date.slice(0, 10) >= from && m._tour).map(m => m._tour.key));
function scopesOf(p) {
  const sc = p.matches.filter(x => !x.m.lite);
  const out = LCL.playerScopes(M, p).map(o => ({ ...o, s: { ...o.s } }));
  const group = (filt, key, mk) => { const g = new Map(); sc.filter(filt).forEach(x => { const k = key(x); if (k == null) return; g.set(k, (g.get(k) || []).concat([x])); }); g.forEach((xs, k) => out.push({ ...mk(k, xs), s: xs.reduce(add, zero()), src: 'scorecards' })); };
  group(x => x.m._cat === 'Domestic' && x.team, x => x.team.name, nm => ({ id: 'dteam:' + nm, kind: 'dteam', label: nice(nm) }));
  group(x => opp(x), x => opp(x).name, nm => ({ id: 'vs:' + nm, kind: 'vs', label: nice(nm) }));
  group(x => recentTours.has(x.m._tour && x.m._tour.key), x => x.m._tour.key, k => { const t = M.matches.find(m => m._tour && m._tour.key === k)._tour; return { id: 'season:' + k, kind: 'season', label: t.raw || t.name }; });
  // Player of the Match and captain wins come from the scorecards wherever STUMPS has no total for them
  // three-wicket hauls (3 or more wickets in an innings) come only from scorecards: STUMPS has no total for them, so a level
  // gets them only when every bowling innings there has a scorecard (never a guessed number)
  out.forEach(o => { if (o.src !== 'stumps') return; const t = sc.filter(x => inScope(o, x)).reduce(add, zero()); if (o.s.potm == null) o.s.potm = t.potm; o.s.cw = t.cw;
    o.s.w3 = o.s.winn != null && t.bi >= o.s.winn ? t.w3 : null; });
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
    case 'season': return !!m._tour && m._tour.key === id;
  } return false;
}
const where = o => o.kind === 'career' ? '' : o.kind === 'intl' ? 'in international cricket' : o.kind === 'dom' ? 'in domestic cricket'
  : o.kind === 'fmt' ? 'in ' + (FMTS[o.id.slice(4)] || o.label) : o.kind === 'team' || o.kind === 'dteam' ? 'for ' + o.label
  : o.kind === 'vs' ? 'against ' + o.label : o.kind === 'tour' && o.label === 'Bilateral series' ? 'in bilateral series' : 'in ' + o.label;
const lab = (o, stat) => o.kind === 'career' ? LAB[stat] : LAB[stat] + ' ' + where(o);   // read by the Supabase alert: "reached 500 career wickets in LCL"
const lvl = o => ({ career: 'career', intl: 'intl', fmt: 'fmt', team: 'team', dteam: 'team', tour: 'tour', dom: 'dom', comp: 'dom', vs: 'vs', season: 'season' })[o.kind];
const stepOf = (o, stat) => o.kind === 'season' ? SEASON_STEP[stat] : steps[stat];
const nearOf = (o, stat) => o.kind === 'season' ? SEASON_NEAR[stat] : NEAR[stat];

const achieved = [], seenA = new Map();
M.players.forEach(p => {
  const recent = p.matches.filter(x => !x.m.lite && x.m.date && x.m.date.slice(0, 10) >= from).sort((a, b) => a.m.date.localeCompare(b.m.date));
  if (!recent.length) return;
  scopesOf(p).forEach(o => {
    const xs = recent.filter(x => inScope(o, x)); if (!xs.length) return;
    const win = xs.reduce(add, zero());
    Object.keys(LAB).forEach(stat => {
      const st = stepOf(o, stat), now = o.s[stat]; if (!st || now == null || (stat === 'm' && o.src === 'stumps' && o.s.m < 1)) return;
      let v = now - win[stat]; if (v < 0) return;
      xs.forEach(x => { const c = add(zero(), x), before = v; v += c[stat];
        for (let t = (Math.floor(before / st) + 1) * st; t <= v; t += st) {
          // the same crossing in Domestic and LCL (a player who only plays LCL) is shown once, under LCL
          const dup = `${p.key}:${stat}:${t}:${x.m.id}`, prev = seenA.get(dup);
          if (prev) { if (!(o.kind === 'comp' && prev.lv === 'dom')) continue; achieved.splice(achieved.indexOf(prev), 1); }   // the same crossing at two levels is shown once
          const row = { id: o.kind === 'career' ? `${p.key}:${stat}:${t}` : `${p.key}:${o.id}:${stat}:${t}`, k: p.key, n: p.name, s: p.slug, stat, label: lab(o, stat), st: LAB[stat], w: where(o), lv: lvl(o),
            v: t, d: x.m.date.slice(0, 10), at: x.m.date, mid: x.m.id, vs: (x.m._teams || []).map(t => t.code || t.name).join(' v '), t: teamOf(p), sk: o.id };
          seenA.set(dup, row); achieved.push(row);
        } });
    });
  });
});
// season milestones: who got there FIRST this season ("first to 300 runs in LCL S09")
const firstBy = new Map();
achieved.filter(a => a.lv === 'season').forEach(a => { const k = `${a.sk}:${a.stat}:${a.v}`, f = firstBy.get(k); if (!f || a.at < f.at) firstBy.set(k, a); });
firstBy.forEach(a => { a.first = true; });
achieved.forEach(a => { delete a.at; delete a.sk; });
achieved.sort((a, b) => b.d.localeCompare(a.d) || b.v - a.v);

const active = d => d && d.slice(0, 10) >= daysBefore(lastDate, 45);
const upcoming = [], seenU = new Map();
M.players.forEach(p => {
  if (!active(p.last?.m?.date)) return;
  scopesOf(p).forEach(o => Object.keys(LAB).forEach(stat => {
    const st = stepOf(o, stat), v = o.s[stat], near = nearOf(o, stat); if (!st || !near || v == null || (stat === 'm' && o.src === 'stumps' && o.s.m < 1)) return;
    const next = Math.floor(v / st) * st + st, need = next - v; if (need <= 0 || need > near) return;
    const key = `${p.key}:${stat}:${v}:${next}`, prev = seenU.get(key);
    if (prev) { if (!(o.kind === 'comp' && prev.lv === 'dom')) return; upcoming.splice(upcoming.indexOf(prev), 1); }
    const row = { k: p.key, n: p.name, s: p.slug, stat, label: lab(o, stat), st: LAB[stat], w: where(o), lv: lvl(o), v, next, need, step: st, t: teamOf(p), r: need / near };
    seenU.set(key, row); upcoming.push(row);
  }));
});
upcoming.sort((a, b) => a.r - b.r); upcoming.forEach(u => delete u.r);
writeFileSync(join(ROOT, 'data/milestones.json'), JSON.stringify({ updated: league.updated, last: lastDate, achieved, upcoming }));
console.log('milestones.json:', achieved.length, 'achieved,', upcoming.length, 'upcoming');
