// Writes data/players.json: every LCL player (name, key, current team) for the "link your player" picker.
// Uses the same engine as the website. Run: node tools/players_json.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { LCL } = await import(join(ROOT, 'v2-src/src/engine/lcl.js'));
const league = JSON.parse(readFileSync(join(ROOT, 'data/league.json'), 'utf8'));
let s09 = null; try { s09 = JSON.parse(readFileSync(join(ROOT, 'data/s09.json'), 'utf8')); } catch { }
const M = LCL.build(league);
const squad = new Map();
(s09?.teams || []).forEach(t => (t.players || []).forEach(x => [x.name, ...(x.keys || [])].forEach(k => squad.set(M.canonKey(k), t.name))));
const out = [...M.players.values()].filter(p => p.matches.length).map(p => {
  const prof = (M.cfg.players[p.key] || {}).profile || {};
  return { k: p.key, n: p.name, f: prof.full && prof.full.toLowerCase() !== p.name.toLowerCase() ? prof.full : undefined,
    t: squad.get(p.key) || (p.dom ? p.dom.raw : null), i: p.intl ? p.intl.name : undefined, m: p.matches.length, d: (p.last?.m.date || '').slice(0, 10) };
}).sort((a, b) => a.n.localeCompare(b.n));
writeFileSync(join(ROOT, 'data/players.json'), JSON.stringify({ updated: league.updated, players: out }));
console.log('players.json:', out.length, 'players');
