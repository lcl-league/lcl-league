// Writes data/trade_prices.json: every active international player priced 5-10 Cr (60% performance, 40% activity, last 12 months weighted most).
import fs from 'fs';
const { LCL } = await import(new URL('../v2-src/src/engine/lcl.js', import.meta.url));
const ROOT = new URL('..', import.meta.url).pathname;
const M = LCL.build(JSON.parse(fs.readFileSync(ROOT + 'data/league.json')));
const PL = JSON.parse(fs.readFileSync(ROOT + 'data/players.json')).players.filter(p => p.i);
const CODE = {}; M.matches.filter(m => m._cat === 'International').forEach(m => (m._teams || []).forEach(t => { CODE[String(t.name).toLowerCase()] = t.code; }));
const END = Math.max(...M.matches.map(m => Date.parse(m.date) || 0)), Y = END - 365 * 864e5;
// format averages per innings (batting runs, bowling wickets) so T10, T20, ODI and Tests are compared fairly
const fa = {};
M.matches.filter(m => m._cat === 'International').forEach(m => { const f = fa[m.format] ||= { r: 0, bi: 0, w: 0, wi: 0, rc: 0, bb: 0 };
  (m.innings || []).forEach(inn => { (inn.batting || []).forEach(b => { if (b.b > 0 || b.r > 0) { f.r += b.r || 0; f.bi++; } }); (inn.bowling || []).forEach(b => { f.w += b.w || 0; f.wi++; f.rc += b.r || 0; f.bb += b.balls || 0; }); }); });
const rows = [];
for (const q of PL) {
  const p = M.players.get(q.k); if (!p) continue;
  const team = q.i, code = CODE[team.toLowerCase()];
  const xs = p.matches.filter(x => !x.m.lite && x.m._cat === 'International');
  const agg = (ys) => { const a = { n: ys.length, r: 0, b: 0, rx: 0, w: 0, wx: 0, rc: 0, bb: 0, ecx: 0 };
    ys.forEach(x => { const f = fa[x.m.format]; x.bat.forEach(({ e }) => { a.r += e.r || 0; a.b += e.b || 0; a.rx += f.r / f.bi; });
      x.bowl.forEach(({ e }) => { a.w += e.w || 0; a.wx += f.w / f.wi; a.rc += e.r || 0; a.bb += e.balls || 0; a.ecx += (f.rc / f.bb) * (e.balls || 0); }); }); return a; };
  const yr = xs.filter(x => Date.parse(x.m.date) >= Y), all = agg(xs), y = agg(yr);
  const last = xs.length ? xs.map(x => x.m.date).sort().pop().slice(0, 10) : null;
  const idx = a => ({ bat: a.rx ? (a.r / a.rx) * Math.sqrt(a.b ? Math.min(2.5, (a.r / a.b) / 1.4) : 1) : 0,    // runs vs format average, lifted by strike rate
    bowl: a.wx ? (a.w / a.wx) * (a.rc ? Math.min(1.6, a.ecx / a.rc) : 1) : 0 });                               // wickets vs format average, lifted by economy
  const iy = idx(y), ic = idx(all);
  const bl = (k) => yr.length ? (iy[k] * Math.min(1, yr.length / 6) + ic[k] * (1 - Math.min(1, yr.length / 6))) * .75 + ic[k] * .25 : ic[k];
  rows.push({ n: q.n, k: q.k, team, code, m12: yr.length, mAll: xs.length, last, r12: y.r, w12: y.w, sr12: y.b ? +(y.r / y.b * 100).toFixed(1) : null,
    econ12: y.bb ? +(y.rc / y.bb * 6).toFixed(2) : null, rAll: all.r, wAll: all.w, bat: bl('bat'), bowl: bl('bowl') });
}
const pct = (arr, v) => arr.filter(a => a < v).length / Math.max(1, arr.length - 1);
const act = rows.filter(r => r.m12 > 0), B = act.map(r => r.bat), W = act.map(r => r.bowl), N = act.map(r => r.m12);
const nTop = [...N].sort((a, b) => a - b)[Math.floor(N.length * .8)] || 1;
for (const r of rows) {
  if (!r.m12) { r.price = 5; r.score = 0; r.role = r.bowl > r.bat * 1.3 ? 'Bowler' : r.bat > r.bowl * 1.3 ? 'Batter' : 'All-rounder'; r.note = r.mAll ? 'Inactive — no international match in last 12 months' : 'No international match yet'; continue; }
  const pb = pct(B, r.bat), pw = pct(W, r.bowl), perf = Math.max(pb, pw) * .8 + Math.min(pb, pw) * .2;
  const days = (END - Date.parse(r.last)) / 864e5, activity = Math.min(1, r.m12 / nTop) * .7 + Math.max(0, 1 - days / 365) * .3;
  r.score = +(perf * .6 + activity * .4).toFixed(3);
  r.role = pb >= .5 && pw >= .5 ? 'All-rounder' : pw > pb ? 'Bowler' : 'Batter';
  r.perf = Math.round(perf * 100); r.act = Math.round(activity * 100);
}
const mx = Math.max(...rows.map(r => r.score)), mn = Math.min(...rows.filter(r => r.m12).map(r => r.score));
rows.forEach(r => { if (r.m12) r.price = Math.round((5.25 + 4.75 * (r.score - mn) / (mx - mn)) * 4) / 4; });
rows.sort((a, b) => a.team.localeCompare(b.team) || b.price - a.price || b.score - a.score);
const out = rows.filter(r => r.m12).map(r => ({ k: r.k, name: r.n, team: r.team, price: r.price, role: r.role,
  info: { m12: r.m12, r12: r.r12, w12: r.w12, sr12: r.sr12, econ12: r.econ12, last: r.last, perf: r.perf, act: r.act } }));
fs.writeFileSync(ROOT + 'data/trade_prices.json', JSON.stringify({ updated: new Date().toISOString(), note: 'International trade prices (5-10 Cr): 60% performance + 40% activity, active players only', players: out }));
console.log('trade_prices.json:', out.length, 'active players');
