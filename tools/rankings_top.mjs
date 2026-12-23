// Writes data/rankings_top.json: the #1 batter, bowler and all-rounder in every ranking table
// (each international format and each domestic league), for last week's, this week's and next week's table.
// Supabase reads it every 10 minutes and tells the admins when a #1 changes, so they can update posters.
// Run: node tools/rankings_top.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { LCL } = await import(join(ROOT, 'v2-src/src/engine/lcl.js'));
const league = JSON.parse(readFileSync(join(ROOT, 'data/league.json'), 'utf8'));
const M = LCL.build(league);
const W = LCL.rankWeek();
const plus7 = d => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 7); return x.toISOString().slice(0, 10); };
const KIND = { bat: 'batter', bowl: 'bowler', ar: 'all-rounder' };
const weeks = {};
for (const asOf of [W.prev, W.asOf, plus7(W.asOf)]) {
  const tops = {};
  for (const T of LCL.formTables(M)) {
    const R = LCL.formRank(M, T.key, asOf);
    for (const k of Object.keys(KIND)) {
      const r = (R[k] || [])[0]; if (!r) continue;
      tops[`${T.key}:${k}`] = { table: T.label, cat: T.cat, kind: KIND[k], k: r.p.key, n: r.p.name, s: r.p.slug, rating: r.rating, team: r.team ? (r.team.code || r.team.name) : null,
        second: (R[k] || [])[1] ? { n: R[k][1].p.name, rating: R[k][1].rating } : null };
    }
  }
  weeks[asOf] = tops;
}
writeFileSync(join(ROOT, 'data/rankings_top.json'), JSON.stringify({ updated: league.updated, published: W.published, asOf: W.asOf, next: W.next, weeks }));
console.log('rankings_top.json:', Object.entries(weeks).map(([d, t]) => `${d}: ${Object.keys(t).length} tables`).join(', '));
