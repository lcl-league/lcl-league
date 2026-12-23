// Fills in the S09 playoff teams in data/s09.json as soon as they are certain, keeping each fixture's id,
// so predictions and fantasy for the Eliminator, Semi Finals and Final use one match all the way through.
//  - "Table 1st".."Table 4th": once every league match has a result (points table as on the website)
//  - "<Match> Winner/Loser": once that playoff match has a result
// It also adds the fixture's id to that match's result, so games settle against the same id.
// Run after tools/s09_results.py: node tools/s09_playoffs.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { LCL } = await import(join(ROOT, 'v2-src/src/engine/lcl.js'));
const league = JSON.parse(readFileSync(join(ROOT, 'data/league.json'), 'utf8'));
const feedPath = join(ROOT, 'data/s09.json'), feed = JSON.parse(readFileSync(feedPath, 'utf8'));
const M = LCL.build(league);
const KO = /semi|final|eliminator|qualifier/i, norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const anyRes = (feed.results || [])[0], tour = anyRes ? M.matches.find(m => m.id === anyRes.match)?._tour : null;
if (!tour) { console.log('playoffs: season not found yet'); process.exit(0); }
const canon = s => String(s || '').toUpperCase().replace(/GAINTS/, 'GIANTS');
const feedName = t => (feed.teams || []).find(x => canon(x.name) === canon(t.name) || x.code === t.code)?.name || t.name.toUpperCase();
const leagueFx = (feed.fixtures || []).filter(f => !KO.test(f.title || ''));
const leagueDone = leagueFx.every(f => (feed.results || []).some(r => r.ids.includes(f.id)));
const table = LCL.pointsTable(M, tour);
const played = title => tour.matches.find(m => m._ko && norm(m.title) === norm(title)) || (/^final$/i.test(title) ? tour.matches.find(m => m._final) : null);
const PH = /winner|loser|table\s*\d|\btbd\b/i;
const resolve = name => {
  if (!PH.test(name)) return name;
  const tb = /table\s*(\d)/i.exec(name); if (tb) return leagueDone && table[+tb[1] - 1] ? feedName(table[+tb[1] - 1].t) : null;
  const w = /(.+?)\s+(winner|loser)$/i.exec(name); if (w) { const m = played(w[1]); if (!m || !m._winner) return null; const t = w[2].toLowerCase() === 'winner' ? m._winner : m._teams.find(x => x !== m._winner); return t ? feedName(t) : null; }
  return null;
};
let changed = 0, linked = 0;
(feed.fixtures || []).filter(f => KO.test(f.title || '')).forEach(f => {
  f.label_a = f.label_a || f.a; f.label_b = f.label_b || f.b;          // keep the original "Table 1st" etc. for the Finale page
  const a = resolve(f.label_a), b = resolve(f.label_b);
  if (a && b && (a !== f.a || b !== f.b || !f.teams_known)) { f.a = a; f.b = b; f.teams_known = true; changed++; }
  if (!f.teams_known) return;
  // link the playoff result to this fixture's id
  const day = f.start.slice(0, 10);
  (feed.results || []).forEach(r => {
    const same = new Set([canon(r.a), canon(r.b)]), want = new Set([canon(f.a), canon(f.b)]);
    const near = Math.abs(Date.parse(r.date.slice(0, 10)) - Date.parse(day)) <= 864e5;
    if (near && same.size === want.size && [...same].every(x => want.has(x)) && !r.ids.includes(f.id)) { r.ids.push(f.id); linked++; }
  });
});
writeFileSync(feedPath, JSON.stringify(feed));
console.log(`playoffs: league ${leagueDone ? 'complete' : 'in progress'}; ${changed} fixture(s) filled in; ${linked} result(s) linked`);
