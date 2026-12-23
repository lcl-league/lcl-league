// After a build: copy the new files into /assets but KEEP the files of the last 10 builds,
// so a phone that opened the site before an update can still load the pages it asks for.
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = path.join(root, '_newsite/assets'), dst = path.join(root, 'assets'), hist = path.join(dst, 'builds.json');
fs.mkdirSync(dst, { recursive: true });
const now = fs.readdirSync(src);
let builds = []; try { builds = JSON.parse(fs.readFileSync(hist, 'utf8')); } catch { builds = [fs.readdirSync(dst).filter(f => f !== 'builds.json')]; }
builds = [now, ...builds.filter(b => JSON.stringify(b) !== JSON.stringify(now))].slice(0, 10);
for (const f of now) fs.copyFileSync(path.join(src, f), path.join(dst, f));
const keep = new Set(builds.flat()); let gone = 0;
for (const f of fs.readdirSync(dst)) if (f !== 'builds.json' && !keep.has(f)) { fs.unlinkSync(path.join(dst, f)); gone++; }
fs.writeFileSync(hist, JSON.stringify(builds));
console.log(`assets: ${now.length} new, ${keep.size} kept from the last ${builds.length} builds, ${gone} old removed`);
