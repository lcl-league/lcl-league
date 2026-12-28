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
const LAB = { r: 'runs', w: 'wickets', f4: 'fours', s6: 'sixes', m: 'matches' };
const NEAR = { r: 60, w: 5, f4: 6, s6: 5, m: 3 };          // "close" = this much (or less) still needed
const squad = new Map();
(s09?.teams || []).forEach(t => (t.players || []).forEach(x => [x.name, ...(x.keys || [])].forEach(k => squad.set(M.canonKey(k), t.name))));
const teamOf = p => squad.get(p.key) || (p.dom ? p.dom.raw : null) || '';
const lastDate = M.matches.reduce((a, m) => (m.date || '') > a ? m.date : a, '').slice(0, 10);
const daysBefore = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - n); return x.toISOString().slice(0, 10); };

// Every level a milestone can be counted at: Career, International, each international format, each country,
// each international tournament, Domestic, each domestic competition (LCL, The Hundred) and each domestic team (scorecards)
const ORDER = { career: 0, intl: 1, dom: 2, comp: 3, fmt: 4, team: 5, dteam: 6, tour: 7 };
const FMTS = { Test: 'Tests', ODI: 'ODIs', T20: 'T20Is', T10: 'T10Is', '100 Ball': '100-ball internationals' };
const nice = t => String(t || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace('Gaints', 'Giants');
function scopesOf(p) {
  const out = LCL.playerScopes(M, p).slice();
  const g = new Map();
  p.matches.filter(x => !x.m.lite && x.m._cat === 'Domestic' && x.team).forEach(x => { const k = x.team.name; g.set(k, (g.get(k) || []).concat([x])); });
  g.forEach((xs, nm) => { const s = { m: 0, r: 0, w: 0, f4: 0, s6: 0, winn: 0, inn: 0 }; xs.forEach(x => add(s, x)); out.push({ id: 'dteam:' + nm, kind: 'dteam', label: nice(nm), s, src: 'scorecards' }); });
  return out;
}
function add(c, x) { c.m++; x.bat.forEach(({ e }) => { c.r += e.r || 0; c.f4 += e.f4 || 0; c.s6 += e.s6 || 0; }); x.bowl.forEach(({ e }) => { c.w += e.w || 0; }); return c; }
const inScope = (o, x) => {
  const m = x.m, intl = m._cat === 'International', dom = m._cat === 'Domestic', id = o.id.slice(o.id.indexOf(':') + 1);
  switch (o.kind) {
    case 'career': return true; case 'intl': return intl; case 'dom': return dom;
    case 'fmt': return intl && m.format === id;
    case 'team': return intl && x.team && x.team.code === id;
    case 'tour': return intl && (m._tour.series ? 'Bilateral series' : m._tour.competition) === id;
    case 'comp': return dom && (m._tour.league || LCL.FMT_NAME(m.format)) === id;
    case 'dteam': return dom && x.team && x.team.name === id;
  } return false;
};
const where = o => o.kind === 'career' ? '' : o.kind === 'intl' ? 'in international cricket' : o.kind === 'dom' ? 'in domestic cricket'
  : o.kind === 'fmt' ? 'in ' + (FMTS[o.id.slice(4)] || o.label) : o.kind === 'team' || o.kind === 'dteam' ? 'for ' + o.label
  : o.kind === 'tour' && o.label === 'Bilateral series' ? 'in bilateral series' : 'in ' + o.label;
const lab = (o, stat) => o.kind === 'career' ? LAB[stat] : LAB[stat] + ' ' + where(o);   // read by the Supabase alert: "reached 500 career wickets in LCL"
const lvl = o => ({ career: 'career', intl: 'intl', fmt: 'fmt', team: 'team', dteam: 'team', tour: 'tour', dom: 'dom', comp: 'dom' })[o.kind];
const from = daysBefore(lastDate, 60), steps = { r: 500, w: 50, f4: 50, s6: 50, m: 50, ...(M.cfg.milestoneSteps || {}) };

const achieved = [], seenA = new Set();
M.players.forEach(p => {
  const recent = p.matches.filter(x => !x.m.lite && x.m.date && x.m.date.slice(0, 10) >= from).sort((a, b) => a.m.date.localeCompare(b.m.date));
  if (!recent.length) return;
  scopesOf(p).sort((a, b) => ORDER[a.kind] - ORDER[b.kind]).forEach(o => {
    const xs = recent.filter(x => inScope(o, x)); if (!xs.length) return;
    const win = { m: 0, r: 0, w: 0, f4: 0, s6: 0 }; xs.forEach(x => add(win, x));
    Object.keys(LAB).forEach(stat => {
      const st = steps[stat], now = o.s[stat]; if (!st || now == null || (stat === 'm' && o.src === 'stumps' && o.s.m < 1)) return;
      let v = now - win[stat]; if (v < 0) return;
      xs.forEach(x => { const c = add({ m: 0, r: 0, w: 0, f4: 0, s6: 0 }, x), before = v; v += c[stat];
        for (let t = (Math.floor(before / st) + 1) * st; t <= v; t += st) {
          const dup = `${p.key}:${stat}:${t}:${x.m.id}:${o.kind === 'dom' || o.kind === 'comp' ? 'D' : ''}`;
          // the same crossing in Domestic and LCL (when a player only plays LCL) is shown once, under LCL
          if (seenA.has(dup) && o.kind === 'comp') { const i = achieved.findIndex(a => a._dup === dup); if (i >= 0) achieved.splice(i, 1); }
          seenA.add(dup);
          achieved.push({ _dup: dup, id: o.kind === 'career' ? `${p.key}:${stat}:${t}` : `${p.key}:${o.id}:${stat}:${t}`, k: p.key, n: p.name, s: p.slug, stat, label: lab(o, stat), st: LAB[stat], w: where(o), lv: lvl(o),
            v: t, d: x.m.date.slice(0, 10), mid: x.m.id, vs: (x.m._teams || []).map(t => t.code || t.name).join(' v '), t: teamOf(p) });
        } });
    });
  });
});
achieved.forEach(a => delete a._dup);
achieved.sort((a, b) => b.d.localeCompare(a.d) || b.v - a.v);

const active = d => d && d.slice(0, 10) >= daysBefore(lastDate, 45);
const upcoming = [], seenU = new Set();
M.players.forEach(p => {
  if (!active(p.last?.m?.date)) return;
  scopesOf(p).sort((a, b) => ORDER[a.kind] - ORDER[b.kind]).forEach(o => Object.keys(LAB).forEach(stat => {
    const st = steps[stat], v = o.s[stat]; if (!st || v == null || (stat === 'm' && o.src === 'stumps' && o.s.m < 1)) return;
    const next = Math.floor(v / st) * st + st, need = next - v; if (need <= 0 || need > NEAR[stat]) return;
    const key = `${p.key}:${stat}:${v}:${next}`; let dupI = -1;
    if (seenU.has(key)) { if (o.kind !== 'comp') return; dupI = upcoming.findIndex(u => u._k === key && u.lv === 'dom'); if (dupI < 0) return; upcoming.splice(dupI, 1); }
    seenU.add(key);
    upcoming.push({ _k: key, k: p.key, n: p.name, s: p.slug, stat, label: lab(o, stat), st: LAB[stat], w: where(o), lv: lvl(o), v, next, need, t: teamOf(p) });
  }));
});
upcoming.forEach(u => delete u._k);
upcoming.sort((a, b) => a.need / NEAR[a.stat] - b.need / NEAR[b.stat]);
writeFileSync(join(ROOT, 'data/milestones.json'), JSON.stringify({ updated: league.updated, last: lastDate, achieved, upcoming }));
console.log('milestones.json:', achieved.length, 'achieved,', upcoming.length, 'upcoming');
