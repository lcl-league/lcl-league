// Writes data/milestones.json: career milestones reached recently, and players close to their next one.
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

const achieved = LCL.milestoneLog(M).filter(x => LAB[x.stat] && x.date >= daysBefore(lastDate, 60)).map(x => ({
  id: `${x.p.key}:${x.stat}:${x.value}`, k: x.p.key, n: x.p.name, s: x.p.slug, stat: x.stat, label: LAB[x.stat], v: x.value, d: x.date,
  mid: x.m.id, vs: (x.m._teams || []).map(t => t.code || t.name).join(' v '), t: teamOf(x.p),
}));

const active = d => d && d.slice(0, 10) >= daysBefore(lastDate, 45);
const upcoming = [];
M.players.forEach(p => {
  if (!active(p.last?.m?.date)) return;
  LCL.careerMilestones(M, p).filter(x => x.scope.kind === 'career' && LAB[x.stat] && x.need > 0 && x.need <= NEAR[x.stat]).forEach(x =>
    upcoming.push({ k: p.key, n: p.name, s: p.slug, stat: x.stat, label: LAB[x.stat], v: x.value, next: x.next, need: x.need, t: teamOf(p) }));
});
upcoming.sort((a, b) => a.need / NEAR[a.stat] - b.need / NEAR[b.stat]);
writeFileSync(join(ROOT, 'data/milestones.json'), JSON.stringify({ updated: league.updated, last: lastDate, achieved, upcoming }));
console.log('milestones.json:', achieved.length, 'achieved,', upcoming.length, 'upcoming');
