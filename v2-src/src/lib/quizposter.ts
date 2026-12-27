import { R } from './root';

// Quiz Night posters (1080 × 1350): one to announce a quiz, one for the winners. Drawn on a canvas, shared as a PNG.
const W = 1080, H = 1350;
const img = (src: string) => new Promise<HTMLImageElement | null>(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
async function base(): Promise<[HTMLCanvasElement, CanvasRenderingContext2D]> {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0b1b3a'); g.addColorStop(1, '#050b18'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // soft glow + pitch lines
  const r = x.createRadialGradient(W * 0.8, H * 0.15, 20, W * 0.8, H * 0.15, 700); r.addColorStop(0, 'rgba(245,185,66,.28)'); r.addColorStop(1, 'rgba(245,185,66,0)'); x.fillStyle = r; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = 3; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(W / 2, H + 200, 380 + i * 160, Math.PI, 2 * Math.PI); x.stroke(); }
  await document.fonts?.load('800 80px "Barlow Condensed"').catch(() => { });
  const logo = await img(R + 'data/brand/lcl-icon.png'); if (logo) x.drawImage(logo, 70, 70, 130, 130);
  x.fillStyle = '#f5b942'; x.font = '700 34px Inter, sans-serif'; x.fillText('LEGENDARY CRICKET LEAGUE', 225, 128); x.fillStyle = 'rgba(255,255,255,.6)'; x.font = '500 28px Inter, sans-serif'; x.fillText('lcl-league.github.io', 225, 172);
  return [c, x];
}
const fit = (x: CanvasRenderingContext2D, t: string, max: number, size: number, weight = 800, fam = '"Barlow Condensed", Inter, sans-serif') => { let s = size; do { x.font = `${weight} ${s}px ${fam}`; s -= 4; } while (x.measureText(t).width > max && s > 20); };
const center = (x: CanvasRenderingContext2D, t: string, y: number) => { x.textAlign = 'center'; x.fillText(t, W / 2, y); x.textAlign = 'left'; };
const blob = (c: HTMLCanvasElement) => new Promise<Blob>(res => c.toBlob(b => res(b!), 'image/png'));

export async function promoPoster(o: { title: string; when: string; rounds: string[]; prizes: number[]; minutes: number }) {
  const [c, x] = await base();
  x.font = '160px serif'; center(x, '🧠', 420);
  x.fillStyle = '#fff'; fit(x, o.title.toUpperCase(), W - 140, 130); center(x, o.title.toUpperCase(), 560);
  x.fillStyle = '#f5b942'; fit(x, o.when, W - 160, 64, 700, 'Inter, sans-serif'); center(x, o.when, 660);
  x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '600 40px Inter, sans-serif'; center(x, o.rounds.join('  •  '), 760);
  x.fillStyle = 'rgba(255,255,255,.65)'; x.font = '500 34px Inter, sans-serif'; center(x, `Live for everyone · about ${o.minutes} minutes · 8 seconds a question`, 830);
  if (o.prizes.some(Boolean)) { x.fillStyle = '#f5b942'; x.font = '800 52px Inter, sans-serif'; center(x, `🥇 ${o.prizes[0] || 0}   🥈 ${o.prizes[1] || 0}   🥉 ${o.prizes[2] || 0}  Gold`, 950); if (o.prizes[3]) { x.fillStyle = 'rgba(255,255,255,.75)'; x.font = '600 32px Inter, sans-serif'; center(x, `+ ${o.prizes[3]} Gold for everyone who plays`, 1005); } }
  x.fillStyle = 'rgba(245,185,66,.15)'; x.fillRect(120, 1060, W - 240, 130); x.fillStyle = '#fff'; x.font = '700 40px Inter, sans-serif'; center(x, 'Link your player profile to play', 1120); x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '500 30px Inter, sans-serif'; center(x, 'Open the LCL website → Games → Quiz', 1168);
  return blob(c);
}

export async function winnersPoster(o: { title: string; date: string; top: { name: string; points: number; photo?: string | null; prize?: number }[] }) {
  const [c, x] = await base();
  x.fillStyle = '#f5b942'; x.font = '700 40px Inter, sans-serif'; center(x, 'QUIZ NIGHT WINNERS', 330);
  x.fillStyle = '#fff'; fit(x, o.title.toUpperCase(), W - 140, 100); center(x, o.title.toUpperCase(), 440); x.fillStyle = 'rgba(255,255,255,.6)'; x.font = '500 34px Inter, sans-serif'; center(x, o.date, 500);
  const medal = ['🥇', '🥈', '🥉'], ys = [640, 860, 1060];
  for (let i = 0; i < Math.min(3, o.top.length); i++) {
    const t = o.top[i], y = ys[i], big = i === 0;
    x.fillStyle = big ? 'rgba(245,185,66,.16)' : 'rgba(255,255,255,.06)'; x.beginPath(); x.roundRect?.(110, y - (big ? 110 : 85), W - 220, big ? 200 : 160, 36); x.fill();
    x.fillStyle = '#fff'; x.font = `${big ? 110 : 84}px serif`; x.fillText(medal[i], 150, y + (big ? 30 : 22));
    const p = t.photo ? await img(t.photo) : null; const ax = big ? 300 : 280, sz = big ? 150 : 115;
    if (p) { x.save(); x.beginPath(); x.arc(ax + sz / 2, y - 10, sz / 2, 0, 2 * Math.PI); x.clip(); x.drawImage(p, ax, y - 10 - sz / 2, sz, sz); x.restore(); }
    const tx = p ? ax + sz + 30 : ax; x.fillStyle = '#fff'; fit(x, t.name, W - tx - 300, big ? 76 : 60); x.fillText(t.name, tx, y + 8); if (t.prize) { x.fillStyle = '#7ee2a8'; x.font = `700 ${big ? 34 : 28}px Inter, sans-serif`; x.fillText(`+${t.prize} Gold`, tx, y + (big ? 56 : 48)); }
    x.fillStyle = '#f5b942'; x.font = `800 ${big ? 64 : 52}px "Barlow Condensed", Inter, sans-serif`; x.textAlign = 'right'; x.fillText(`${t.points}`, W - 150, y + 8); x.font = '600 26px Inter, sans-serif'; x.fillText('POINTS', W - 150, y + 44); x.textAlign = 'left';
  }
  return blob(c);
}

// share on WhatsApp etc. (phones), or download (computers)
export async function sharePng(b: Blob, name: string, text: string) {
  const f = new File([b], name, { type: 'image/png' });
  if ((navigator as any).canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], text }); return; } catch (e: any) { if (e?.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export { base as posterBase, fit as posterFit, center as posterCenter, img as posterImg, blob as posterBlob, W as POSTER_W, H as POSTER_H };
