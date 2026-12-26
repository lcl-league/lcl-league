import { posterBase, posterBlob, posterCenter, posterFit, posterImg, POSTER_W as W } from './quizposter';

// Share posters (1080 × 1350) for the weekly rankings and the Team of the Week.
type Row = { name: string; team?: string; value: string; d?: number | null; sub?: string };
async function list(eyebrow: string, title: string, sub: string, rows: Row[], foot: string, stack = false) {
  const [c, x] = await posterBase();
  x.fillStyle = '#f5b942'; x.font = '700 36px Inter, sans-serif'; posterCenter(x, eyebrow, 300);
  x.fillStyle = '#fff'; posterFit(x, title.toUpperCase(), W - 140, 96); posterCenter(x, title.toUpperCase(), 395);
  x.fillStyle = 'rgba(255,255,255,.6)'; x.font = '500 30px Inter, sans-serif'; posterCenter(x, sub, 448);
  const top = 500, h = Math.min(72, Math.floor(740 / Math.max(1, rows.length)));
  rows.forEach((r, i) => {
    const y = top + i * h;
    x.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,.075)'; x.beginPath(); x.roundRect?.(90, y, W - 180, h - 8, 16); x.fill();
    const mid = y + (h - 8) / 2 + 12;
    x.fillStyle = i < 3 ? '#f5b942' : 'rgba(255,255,255,.7)'; x.font = '800 36px "Barlow Condensed", Inter, sans-serif'; x.textAlign = 'center'; x.fillText(String(i + 1), 140, mid); x.textAlign = 'left';
    if (stack) {   // name with team and role underneath; figures on the right
      x.fillStyle = '#fff'; posterFit(x, r.name, 520, 32, 700, 'Inter, sans-serif'); x.fillText(r.name, 190, mid - 12);
      x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '600 21px Inter, sans-serif'; x.fillText(r.sub || '', 190, mid + 16);
    } else {
      x.fillStyle = '#fff'; posterFit(x, r.name, 470, 36, 700, 'Inter, sans-serif'); x.fillText(r.name, 190, mid);
      if (r.team || r.sub) { x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '600 24px Inter, sans-serif'; x.fillText(r.sub || r.team || '', 680, mid); }
    }
    x.textAlign = 'right';
    if (r.d !== undefined) { const d = r.d; x.font = '800 28px Inter, sans-serif'; x.fillStyle = d == null ? '#38bdf8' : d > 0 ? '#22c55e' : d < 0 ? '#ef4444' : 'rgba(255,255,255,.45)';
      x.fillText(d == null ? 'NEW' : d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '–', W - 230, mid); }
    x.fillStyle = '#f5b942'; x.font = `800 ${stack ? 34 : 40}px "Barlow Condensed", Inter, sans-serif`; x.fillText(r.value, W - 110, mid); x.textAlign = 'left';
  });
  x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '500 26px Inter, sans-serif'; posterCenter(x, foot, 1300);
  return posterBlob(c);
}
export const rankingsPoster = (o: { table: string; asOf: string; rows: Row[] }) =>
  list('WEEKLY RANKINGS', o.table, `Matches up to ${o.asOf} · arrows show places moved since last week`, o.rows, 'Ratings 0–1,000 · full table on the LCL website');
export const xiPoster = (o: { from: string; to: string; rows: Row[] }) =>
  list('TEAM OF THE WEEK', 'LCL best XI', `${o.from} – ${o.to}`, o.rows, '(c) = best performer of the week · LCL website', true);

// champions poster: big crest (an SVG data URL taken from the page), team name, final result
export async function championsPoster(o: { title: string; team: string; result?: string; runner?: string; crest?: string | null; potf?: string }) {
  const [c, x] = await posterBase();
  const glow = x.createRadialGradient(W / 2, 560, 40, W / 2, 560, 520); glow.addColorStop(0, 'rgba(245,200,66,.55)'); glow.addColorStop(1, 'rgba(245,200,66,0)'); x.fillStyle = glow; x.fillRect(0, 0, W, 1100);
  x.fillStyle = '#f5b942'; x.font = '700 38px Inter, sans-serif'; posterCenter(x, '🏆 ' + o.title.toUpperCase(), 300);
  const im = o.crest ? await posterImg(o.crest) : null; if (im) x.drawImage(im, W / 2 - 190, 350, 380, 380); else { x.font = '300px serif'; posterCenter(x, '🏆', 660); }
  x.fillStyle = '#fff'; posterFit(x, o.team.toUpperCase(), W - 120, 120); posterCenter(x, o.team.toUpperCase(), 880);
  if (o.result) { x.fillStyle = '#f5b942'; posterFit(x, o.result, W - 160, 42, 700, 'Inter, sans-serif'); posterCenter(x, o.result, 960); }
  if (o.runner) { x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '500 32px Inter, sans-serif'; posterCenter(x, `Runners-up: ${o.runner}`, 1020); }
  if (o.potf) { x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '600 32px Inter, sans-serif'; posterCenter(x, `Player of the Final: ${o.potf}`, 1090); }
  x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '500 26px Inter, sans-serif'; posterCenter(x, 'Congratulations! · lcl-league.github.io', 1290);
  return posterBlob(c);
}
export const awardsListPoster = (o: { title: string; rows: Row[] }) => list('SEASON AWARDS', o.title, 'The best of the season', o.rows, 'From the uploaded scorecards · LCL website', true);
// season in numbers: a grid of big figures
export async function numbersPoster(o: { title: string; tiles: [string, string, string?][] }) {
  const [c, x] = await posterBase();
  x.fillStyle = '#f5b942'; x.font = '700 36px Inter, sans-serif'; posterCenter(x, 'SEASON IN NUMBERS', 300);
  x.fillStyle = '#fff'; posterFit(x, o.title.toUpperCase(), W - 140, 92); posterCenter(x, o.title.toUpperCase(), 395);
  const cols = 3, gw = (W - 180) / cols, gh = 190;
  o.tiles.slice(0, 12).forEach(([v, l, s], i) => { const cx = 90 + (i % cols) * gw, cy = 450 + Math.floor(i / cols) * (gh + 14);
    x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect?.(cx + 6, cy, gw - 12, gh, 22); x.fill();
    x.textAlign = 'center'; x.fillStyle = '#f5b942'; posterFit(x, v, gw - 40, 72); x.fillText(v, cx + gw / 2, cy + 92);
    x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '700 24px Inter, sans-serif'; x.fillText(l.toUpperCase(), cx + gw / 2, cy + 134);
    if (s) { x.fillStyle = 'rgba(255,255,255,.55)'; posterFit(x, s, gw - 30, 21, 500, 'Inter, sans-serif'); x.fillText(s, cx + gw / 2, cy + 166); }
    x.textAlign = 'left'; });
  x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '500 26px Inter, sans-serif'; posterCenter(x, 'From the uploaded scorecards · LCL website', 1300);
  return posterBlob(c);
}

// Challenge Arena posters: launch, and the week in the arena
export async function arenaLaunchPoster() {
  const [c, x] = await posterBase();
  const glow = x.createRadialGradient(W / 2, 600, 40, W / 2, 600, 560); glow.addColorStop(0, 'rgba(255,110,40,.5)'); glow.addColorStop(1, 'rgba(255,110,40,0)'); x.fillStyle = glow; x.fillRect(0, 0, W, 1150);
  x.fillStyle = '#f5b942'; x.font = '700 38px Inter, sans-serif'; posterCenter(x, 'NEW ON THE LCL WEBSITE', 300);
  x.font = '220px serif'; posterCenter(x, '🔥', 560);
  x.fillStyle = '#fff'; posterFit(x, 'CHALLENGE ARENA', W - 120, 130); posterCenter(x, 'CHALLENGE ARENA', 720);
  const lines = ['💬 Chat with every LCL member', '⚔️ Challenge a member on a real S09 match', '❤️ Back your side · 💬 talk it out', '🏆 Results from the official scorecards'];
  x.font = '600 38px Inter, sans-serif'; lines.forEach((l, i) => { x.fillStyle = 'rgba(255,255,255,.9)'; posterCenter(x, l, 830 + i * 66); });
  x.fillStyle = '#f5b942'; x.font = '800 44px Inter, sans-serif'; posterCenter(x, 'Menu → 🔥 Challenge Arena', 1160);
  x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '500 26px Inter, sans-serif'; posterCenter(x, 'Just for fun — no money · lcl-league.github.io', 1290);
  return posterBlob(c);
}
export async function arenaWeekPoster(w: any) {
  const nice = (s: string) => String(s || '').toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase()).replace(/ Lcl\b/g, '');
  const [c, x] = await posterBase();
  x.fillStyle = '#f5b942'; x.font = '700 36px Inter, sans-serif'; posterCenter(x, '🔥 CHALLENGE ARENA', 300);
  x.fillStyle = '#fff'; posterFit(x, 'THIS WEEK', W - 140, 110); posterCenter(x, 'THIS WEEK', 410);
  x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '600 34px Inter, sans-serif'; posterCenter(x, `${w.challenges} challenges · ${w.decided} decided · ${w.messages} messages`, 480);
  const nb = [w.top, w.upset, w.rivalry, w.caller].filter(Boolean).length, bh = nb > 3 ? 158 : 200, st = bh + 20;
  const box = (y: number, t: string, a: string, b: string) => { x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect?.(90, y, W - 180, bh, 24); x.fill();
    x.fillStyle = '#f5b942'; x.font = '700 30px Inter, sans-serif'; posterCenter(x, t, y + (bh > 170 ? 52 : 42)); x.fillStyle = '#fff'; posterFit(x, a, W - 240, bh > 170 ? 52 : 44, 800, 'Inter, sans-serif'); posterCenter(x, a, y + (bh > 170 ? 118 : 96));
    x.fillStyle = 'rgba(255,255,255,.65)'; posterFit(x, b, W - 240, 28, 500, 'Inter, sans-serif'); posterCenter(x, b, y + (bh > 170 ? 166 : 136)); };
  let y = 540;
  if (w.top) { box(y, '🏆 TOP OF THE WEEK', nice(w.top.name), `+${w.top.points} points`); y += st; }
  if (w.upset) { box(y, '😮 BIGGEST UPSET', `“${w.upset.statement}”`, `${nice(w.upset.winner)} won · ${w.upset.for} backers v ${w.upset.against}`); y += st; }
  if (w.rivalry) { box(y, '⚔️ RIVALRY OF THE WEEK', `${nice(w.rivalry.a)} v ${nice(w.rivalry.b)}`, `${w.rivalry.n} challenges`); y += st; }
  if (w.caller) { box(y, '🎯 BEST CALLER', nice(w.caller.name), `${w.caller.right} of ${w.caller.played} daily picks right`); }
  x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '500 26px Inter, sans-serif'; posterCenter(x, 'Join in: Menu → 🔥 Challenge Arena · LCL website', 1290);
  return posterBlob(c);
}

// one finished Challenge Arena challenge as a share poster
export async function arenaResultPoster(c: any) {
  const nice = (s: string) => String(s || '').toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase()).replace(/ Lcl\b/g, '').trim();
  const [cv, x] = await posterBase();
  const glow = x.createRadialGradient(W / 2, 640, 40, W / 2, 640, 560); glow.addColorStop(0, 'rgba(245,185,66,.45)'); glow.addColorStop(1, 'rgba(245,185,66,0)'); x.fillStyle = glow; x.fillRect(0, 0, W, 1200);
  x.fillStyle = '#f5b942'; x.font = '700 36px Inter, sans-serif'; posterCenter(x, `🔥 CHALLENGE ARENA${(c.stake || 1) > 1 ? ' · 🎲 DOUBLE OR NOTHING' : ''}`, 300);
  const pl = c.kind !== 'team';
  const a = pl ? nice(c.creator_name) : nice(c.team), b = pl ? nice(c.opponent_name) : nice(c.team === c.team_a ? c.team_b : c.team_a);
  x.fillStyle = '#fff'; posterFit(x, `${a}  ⚔️  ${b}`, W - 140, 64, 800, 'Inter, sans-serif'); posterCenter(x, `${a}  ⚔️  ${b}`, 400);
  x.fillStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.roundRect?.(90, 460, W - 180, 170, 26); x.fill();
  x.fillStyle = '#fff'; posterFit(x, `“${c.statement}”`, W - 240, 46, 700, 'Inter, sans-serif'); posterCenter(x, `“${c.statement}”`, 562);
  x.font = '200px serif'; posterCenter(x, '🏆', 860);
  const win = pl ? `${nice(c.winner_name)} WINS!` : c.outcome ? `${a} WON` : `${b} WON`;
  x.fillStyle = '#f5b942'; posterFit(x, win.toUpperCase(), W - 140, 100); posterCenter(x, win.toUpperCase(), 1010);
  if (c.actual?.text) { x.fillStyle = 'rgba(255,255,255,.85)'; posterFit(x, `Actual: ${c.actual.text}`, W - 200, 38, 600, 'Inter, sans-serif'); posterCenter(x, `Actual: ${c.actual.text}`, 1090); }
  x.fillStyle = 'rgba(255,255,255,.65)'; x.font = '600 32px Inter, sans-serif'; posterCenter(x, `🏏 ${nice(c.team_a)} v ${nice(c.team_b)} · ❤️ ${c.sup_a} v ${c.sup_b} 🔥`, 1160);
  x.fillStyle = 'rgba(255,255,255,.5)'; x.font = '500 26px Inter, sans-serif'; posterCenter(x, 'Just for fun — no money · lcl-league.github.io', 1290);
  return posterBlob(cv);
}

// a player's year in LCL as a share poster
export async function yearPoster(s: { year: string; name: string; matches: number; wins: number; runs: number; outs: number; hs: number; hsNo: boolean; fifties: number; hundreds: number; sixes: number; wkts: number; bb: [number, number] | null; potm: number; teams: string[] }) {
  const nice = (t: string) => String(t || '').toLowerCase().replace(/\b\w/g, ch => ch.toUpperCase()).replace(/ Lcl\b/g, '').trim();
  const [cv, x] = await posterBase();
  const glow = x.createRadialGradient(W / 2, 560, 40, W / 2, 560, 560); glow.addColorStop(0, 'rgba(245,185,66,.4)'); glow.addColorStop(1, 'rgba(245,185,66,0)'); x.fillStyle = glow; x.fillRect(0, 0, W, 1200);
  x.fillStyle = '#f5b942'; x.font = '700 38px Inter, sans-serif'; posterCenter(x, `🎉 MY ${s.year} IN LCL`, 300);
  x.fillStyle = '#fff'; posterFit(x, nice(s.name).toUpperCase(), W - 140, 110); posterCenter(x, nice(s.name).toUpperCase(), 420);
  x.fillStyle = 'rgba(255,255,255,.65)'; posterFit(x, s.teams.map(nice).join(' · '), W - 200, 32, 600, 'Inter, sans-serif'); posterCenter(x, s.teams.map(nice).join(' · '), 480);
  const tiles: [string, string][] = [[String(s.matches), 'MATCHES'], [String(s.runs), 'RUNS'], [String(s.wkts), 'WICKETS'], [`${s.hs}${s.hsNo ? '*' : ''}`, 'BEST SCORE'],
    [s.bb ? `${s.bb[0]}/${s.bb[1]}` : '–', 'BEST BOWLING'], [String(s.sixes), 'SIXES'], [String(s.wins), 'WINS'], [String(s.potm), 'PLAYER OF MATCH'], [`${s.fifties}/${s.hundreds}`, '50s / 100s']];
  const cw = (W - 180 - 40) / 3, ch = 170;
  tiles.forEach(([v, l], i) => { const cx = 90 + (i % 3) * (cw + 20), cy = 560 + Math.floor(i / 3) * (ch + 20);
    x.fillStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.roundRect?.(cx, cy, cw, ch, 22); x.fill();
    x.fillStyle = '#f5b942'; x.font = '800 66px Inter, sans-serif'; x.textAlign = 'center'; x.fillText(v, cx + cw / 2, cy + 92);
    x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '700 22px Inter, sans-serif'; x.fillText(l, cx + cw / 2, cy + 138); x.textAlign = 'left'; });
  x.fillStyle = 'rgba(255,255,255,.5)'; x.font = '500 26px Inter, sans-serif'; posterCenter(x, 'From the official LCL scorecards · lcl-league.github.io', 1290);
  return posterBlob(cv);
}

// "LCL Wrapped": one top-5 list as a share poster
export async function wrappedPoster(year: string, title: string, sub: string, rows: { name: string; team?: string; value: string }[]) {
  return list(`🎉 LCL ${year} WRAPPED`, title, sub, rows.map(r => ({ ...r, d: null })), 'From the official LCL scorecards · lcl-league.github.io');
}

// Match Room result poster: both scores, result, top scorer, best bowler, Player of the Match
export async function matchRoomPoster(o: { a: string; b: string; sa: string; sb: string; result: string; bat?: string; bowl?: string; potm?: string; test?: boolean }) {
  const [cv, x] = await posterBase();
  const glow = x.createRadialGradient(W / 2, 560, 40, W / 2, 560, 600); glow.addColorStop(0, 'rgba(245,185,66,.38)'); glow.addColorStop(1, 'rgba(245,185,66,0)'); x.fillStyle = glow; x.fillRect(0, 0, W, 1200);
  x.fillStyle = '#f5b942'; x.font = '700 36px Inter, sans-serif'; posterCenter(x, o.test ? '🧪 MATCH ROOM · TEST MATCH' : '🏏 LCL MATCH ROOM · RESULT', 300);
  const row = (t: string, s: string, y: number) => {
    x.fillStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.roundRect?.(90, y - 70, W - 180, 110, 24); x.fill();
    x.textAlign = 'left'; x.fillStyle = '#fff'; posterFit(x, t, 560, 46, 800, 'Inter, sans-serif'); x.fillText(t, 130, y);
    x.textAlign = 'right'; x.fillStyle = '#f5b942'; x.font = '800 66px "Barlow Condensed", Inter, sans-serif'; x.fillText(s, W - 130, y + 6); x.textAlign = 'left';
  };
  row(o.a, o.sa, 440); row(o.b, o.sb, 580);
  x.font = '150px serif'; posterCenter(x, '🏆', 800);
  x.fillStyle = '#f5b942'; posterFit(x, o.result.toUpperCase(), W - 140, 64); posterCenter(x, o.result.toUpperCase(), 900);
  let y = 1010; x.font = '600 34px Inter, sans-serif';
  for (const [ic, t] of [['🏅', o.potm ? 'Player of the Match: ' + o.potm : ''], ['🏏', o.bat ? 'Top scorer: ' + o.bat : ''], ['🎯', o.bowl ? 'Best bowling: ' + o.bowl : '']] as [string, string][]) {
    if (!t) continue; x.fillStyle = 'rgba(255,255,255,.88)'; posterFit(x, `${ic} ${t}`, W - 200, 34, 600, 'Inter, sans-serif'); posterCenter(x, `${ic} ${t}`, y); y += 62;
  }
  x.fillStyle = 'rgba(255,255,255,.5)'; x.font = '500 26px Inter, sans-serif'; posterCenter(x, 'Played on the LCL Match Room · lcl-league.github.io', 1290);
  return posterBlob(cv);
}
