// Checks the Legacy Hub's milestone maths (run: node tools/legacy_test.mjs)
import { replay, ranked, crossed, batted, bowled } from './legacy_core.mjs';
let ok = 0, bad = 0; const t = (name, c) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + name); };
const inns = (arr) => arr.map(r => ({ r, b: 10, out: true }));
// A: 2,990 runs after 99 innings, then 50 in the 100th → reached 3,000 in innings 100
const A = inns([...Array(99).fill(0).map((_, i) => i < 98 ? 30 : 2990 - 30 * 98), 50]);
t('A reaches 3,000 in his 100th innings', replay(A, [3000])[3000] === 100);
// B: reaches 3,000 in his 99th innings
const B = inns([...Array(98).fill(30), 3000 - 30 * 98]);
t('B reaches 3,000 in his 99th innings', replay(B, [3000])[3000] === 99);
const r = ranked([{ k: 'A', v: 100, date: '2026-01-01' }, { k: 'B', v: 99, date: '2026-02-01' }]);
t('99 innings ranks 1st', r[0].k === 'B' && r[0].rank === 1);
t('100 innings ranks 2nd', r[1].k === 'A' && r[1].rank === 2);
const tie = ranked([{ k: 'C', v: 99, date: '2026-03-01' }, { k: 'B', v: 99, date: '2026-02-01' }, { k: 'A', v: 100, date: '2026-01-01' }]);
t('equal innings share the place (1, 1, 3)', tie[0].rank === 1 && tie[1].rank === 1 && tie[2].rank === 3);
t('several milestones in one innings', crossed([500, 750, 1000], 480, 1010).join() === '500,750,1000');
const C = [{ r: 400, b: 100, out: true }, { r: 0, b: 0, out: false }, { r: 600, b: 120, out: true }];
t('did-not-bat match is not an innings', replay(C, [1000])[1000] === 2 && !batted(C[1]));
const W = [{ w: 3, balls: 24 }, { w: 0, balls: 0 }, { w: 2, balls: 18 }];
t('did-not-bowl match is not a bowling innings', replay(W, [5], e => e.w || 0, bowled)[5] === 2);
// scorecard corrected: his 100th innings was really 5, not 50 → he reaches 3,000 one innings later
const A2 = A.map((e, i) => i === 99 ? { ...e, r: 5 } : e); A2.push({ r: 40, b: 10, out: true });
t('a corrected scorecard changes the result', replay(A2, [3000])[3000] === 101);
const D = inns([0, 0]); t('a duck counts as an innings', replay(D, [1])[1] === undefined && batted(D[0]));
console.log(`\n${ok} passed, ${bad} failed`); if (bad) process.exit(1);
