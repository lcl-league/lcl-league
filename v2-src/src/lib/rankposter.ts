import { posterBase, posterBlob, posterCenter, posterFit, POSTER_W as W } from './quizposter';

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
