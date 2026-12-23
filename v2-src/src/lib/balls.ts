// Ball-by-ball helpers built on the scorecard's over-by-over data (inn.ov from STUMPS reports, or inn.overSeq from older imports).
// Who faced each ball is worked out from the batting card and checked against every batter's runs and balls;
// if it doesn't add up, the batter is left unknown rather than guessed. The bowler of each over comes straight from the report.
import type { Model } from './data';

export type B = { ov: number; tok: string; r: number; x: string; legal: boolean; wkt: boolean; bat: any | null; bowler: string };
const K = (x: string) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cache = new WeakMap<any, B[]>();

export function hasBalls(inn: any) { return !!((inn?.ov && inn.ov.length) || (inn?.overSeq && inn.overSeq.length)); }

export function ballsOf(inn: any): B[] {
  if (!inn) return [];
  const c = cache.get(inn); if (c) return c;
  const src: { b: string[]; bw: string }[] = inn.ov?.length ? inn.ov.map((o: any) => ({ b: o.b, bw: o.bw || '' })) : (inn.overSeq || []).map((o: string[]) => ({ b: o, bw: '' }));
  const toks: B[] = [];
  src.forEach((o, i) => o.b.forEach(tok => { const mm = /^(\d*)([A-Za-z]*)$/.exec(String(tok)) || ['', '', '']; const x = mm[2].toUpperCase(); toks.push({ ov: i, tok: String(tok), r: +(mm[1] || 0), x, legal: x !== 'N' && x !== 'NB' && x !== 'WD', wkt: x === 'W', bat: null, bowler: o.bw }); }));
  const bats = (inn.batting || []).filter((e: any) => !e.placeholder), fow = (inn.fow || []).slice().sort((a: any, b: any) => a.wkt - b.wkt);
  const solo = !!inn.solo || (inn.batting || []).some((e: any) => /^non striker/i.test(e.name || ''));
  const faced = (t: B) => t.x !== 'WD';
  const check = (who: any[]) => bats.every((b: any) => { let r = 0, n = 0; toks.forEach((t, k) => { if (who[k] === b) { r += t.r; if (faced(t)) n++; } }); return r === b.r && n === b.b; });
  const seq = (order: any[]) => { const who: any[] = []; let i = 0, u = 0; for (const t of toks) { let b = order[i]; while (b && !b.b) b = order[++i]; if (!b) return null; who.push(b); if (faced(t) && ++u >= b.b) { i++; u = 0; } } return who; };
  const rot = () => { if (bats.length < 2) return null; let s = 0, n = 1, nx = 2, wi = 0, last = 0; const who: any[] = [];
    for (const t of toks) { if (t.ov !== last) { [s, n] = [n, s]; last = t.ov; } const b = bats[s]; if (!b) return null; who.push(b);
      if (t.wkt) { const f = fow[wi++], outN = f && bats[n] && K(f.name) === K(bats[n].name); if (outN) n = nx++; else s = nx++; } else if (t.r % 2) [s, n] = [n, s]; }
    return who; };
  let who: any[] | null = null;
  if (solo) { const a = seq(bats); if (a && check(a)) who = a; else { const fo = fow.map((f: any) => bats.find((b: any) => K(b.name) === K(f.name))).filter(Boolean); const c2 = seq([...fo, ...bats.filter((b: any) => !fo.includes(b))]); if (c2 && check(c2)) who = c2; } }
  else { const a = rot(); const loose = (w: any[]) => { let diff = 0; const okB = bats.every((b: any) => { let r = 0, n = 0; toks.forEach((t, k) => { if (w[k] === b) { r += t.r; if (faced(t)) n++; } }); diff += Math.abs(r - b.r); return n === b.b && r >= b.r; }); return okB && diff <= (inn.extras || 0); };
    if (a && (check(a) || loose(a))) who = a; }
  if (who) toks.forEach((t, k) => { t.bat = who![k]; });
  cache.set(inn, toks);
  return toks;
}

// per-over summary for charts
export function oversOf(inn: any) {
  const balls = ballsOf(inn); const out: { n: number; runs: number; wk: number; score: number; wkts: number; bowler: string }[] = [];
  let score = 0, wkts = 0;
  balls.forEach(t => { const o = out[t.ov] || (out[t.ov] = { n: t.ov + 1, runs: 0, wk: 0, score: 0, wkts: 0, bowler: t.bowler }); const add = t.r + (t.legal ? 0 : 1); o.runs += add; score += add; if (t.wkt) { o.wk++; wkts++; } o.score = score; o.wkts = wkts; });
  // the report's own running score is the truth (it includes byes, leg-byes and wides the ball strip may not show)
  (inn.ov || []).forEach((o: any, i: number) => { if (out[i]) { out[i].runs = o.r; out[i].score = o.s; out[i].wkts = o.w; } });
  return out.filter(Boolean);
}

// phase of an over: first quarter = powerplay, last quarter = death
export const phaseOf = (ov: number, limit: number) => { const L = limit || 8, pp = Math.max(1, Math.round(L / 4)); return ov < pp ? 'pp' : ov >= L - pp ? 'death' : 'mid'; };

type Line = { balls: number; runs: number; dots: number; f4: number; s6: number; outs: number };
const blank = (): Line => ({ balls: 0, runs: 0, dots: 0, f4: 0, s6: 0, outs: 0 });
const add = (l: Line, t: B) => { if (t.legal) l.balls++; l.runs += t.r; if (t.legal && t.r === 0 && !t.wkt) l.dots++; if (t.r === 4) l.f4++; if (t.r >= 6) l.s6++; if (t.wkt) l.outs++; };

// a player's ball-by-ball profile across every match that has ball data
export function playerBalls(M: Model, p: any) {
  const bat = blank(), bowl = blank(), bPh: Record<string, Line> = { pp: blank(), mid: blank(), death: blank() }, wPh: Record<string, Line> = { pp: blank(), mid: blank(), death: blank() };
  const vs = new Map<string, Line & { name: string; p: any }>(), vsBat = new Map<string, Line & { name: string; p: any }>();
  let batInns = 0, bowlInns = 0;
  p.matches.forEach((x: any) => {
    const m = x.m, lim = m.oversLimit || 8;
    x.bat.forEach(({ e, inn }: any) => { if (!hasBalls(inn)) return; const bs = ballsOf(inn).filter(t => t.bat === e); if (!bs.length) return; batInns++;
      bs.forEach(t => { add(bat, t); add(bPh[phaseOf(t.ov, lim)], t);
        if (t.bowler) { const bp = M.players.get(M.canonKey(t.bowler, m.date)), key = bp ? bp.key : K(t.bowler); const v = vs.get(key) || { ...blank(), name: bp ? bp.name : t.bowler, p: bp || null }; add(v, t); vs.set(key, v); } }); });
    x.bowl.forEach(({ e, inn }: any) => { if (!inn.ov?.length) return; const bs = ballsOf(inn).filter(t => K(t.bowler) === K(e.name)); if (!bs.length) return; bowlInns++;
      bs.forEach(t => { add(bowl, t); add(wPh[phaseOf(t.ov, lim)], t);
        if (t.bat) { const bp = M.players.get(M.canonKey(t.bat.name, m.date)), key = bp ? bp.key : K(t.bat.name); const v = vsBat.get(key) || { ...blank(), name: bp ? bp.name : t.bat.name, p: bp || null }; add(v, t); vsBat.set(key, v); } }); });
  });
  return { bat, bowl, bPh, wPh, batInns, bowlInns, vs: [...vs.values()], vsBat: [...vsBat.values()] };
}
