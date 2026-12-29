// Pure helpers for the Legacy Hub (used by legacy_json.mjs and tested by legacy_test.mjs)
// innings that count: a batter "batted" if he faced a ball, scored, or was out; a bowler "bowled" if he bowled a ball
export const batted = e => !!e && (e.b > 0 || e.r > 0 || !!e.out);
export const bowled = e => !!e && e.balls > 0;
// every milestone t crossed when a total goes from `before` to `after`
export const crossed = (steps, before, after) => steps.filter(t => before < t && after >= t);
// fewest innings first; equal innings share the same place (1, 1, 3); then earlier date
export const ranked = rows => { const r = [...rows].sort((a, b) => a.v - b.v || String(a.date).localeCompare(String(b.date))); r.forEach((x, i) => { x.rank = i && r[i - 1].v === x.v ? r[i - 1].rank : i + 1; }); return r; };
// replay one player's innings (in date order) → the innings number at which each milestone was first reached
export function replay(innings, steps, pick = e => e.r || 0, counts = batted) {
  let n = 0, total = 0; const at = {};
  for (const e of innings) { if (!counts(e)) continue; n++; const b = total; total += pick(e); for (const t of crossed(steps, b, total)) at[t] = n; }
  return at;
}
