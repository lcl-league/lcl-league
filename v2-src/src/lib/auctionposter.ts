import { R } from './root';
import { money } from './auction';
export { sharePng } from './quizposter';

// Auction posters (1080 × 1350) for WhatsApp: one for every player sold, one for every team's squad.
// Team crests are copied from the ones already drawn on the page (any element with data-crest="CODE").
const W = 1080, H = 1350;
const img = (src: string) => new Promise<HTMLImageElement | null>(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
async function crest(code: string): Promise<HTMLImageElement | null> {
  const el = document.querySelector(`[data-crest="${code}"] svg`) as SVGElement | null; if (!el) return null;
  const c = el.cloneNode(true) as SVGElement; c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', '400'); c.setAttribute('height', '400'); c.removeAttribute('class');
  return img('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c.outerHTML));
}
async function base(title: string): Promise<[HTMLCanvasElement, CanvasRenderingContext2D]> {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#13213f'); g.addColorStop(1, '#050b18'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r = x.createRadialGradient(W * 0.5, 260, 40, W * 0.5, 260, 760); r.addColorStop(0, 'rgba(245,185,66,.30)'); r.addColorStop(1, 'rgba(245,185,66,0)'); x.fillStyle = r; x.fillRect(0, 0, W, H);
  await document.fonts?.load('800 80px "Barlow Condensed"').catch(() => { });
  const logo = await img(R + 'data/brand/lcl-icon.png'); if (logo) x.drawImage(logo, 60, 56, 110, 110);
  x.fillStyle = '#f5b942'; x.font = '700 30px Inter, sans-serif'; x.fillText('LCL AUCTION', 192, 100); x.fillStyle = '#fff'; fit(x, title.toUpperCase(), W - 260, 44, 800); x.fillText(title.toUpperCase(), 192, 148);
  return [c, x];
}
function fit(x: CanvasRenderingContext2D, t: string, max: number, size: number, weight = 800, fam = '"Barlow Condensed", Inter, sans-serif') { let s = size; do { x.font = `${weight} ${s}px ${fam}`; s -= 3; } while (x.measureText(t).width > max && s > 16); }
const center = (x: CanvasRenderingContext2D, t: string, y: number) => { x.textAlign = 'center'; x.fillText(t, W / 2, y); x.textAlign = 'left'; };
function circle(x: CanvasRenderingContext2D, im: HTMLImageElement, cx: number, cy: number, r: number) {
  x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 2 * Math.PI); x.clip(); const s = Math.max(2 * r / im.width, 2 * r / im.height); x.drawImage(im, cx - im.width * s / 2, cy - im.height * s / 2, im.width * s, im.height * s); x.restore();
  x.strokeStyle = '#f5b942'; x.lineWidth = 10; x.beginPath(); x.arc(cx, cy, r + 4, 0, 2 * Math.PI); x.stroke();
}
const blob = (c: HTMLCanvasElement) => new Promise<Blob>(res => c.toBlob(b => res(b!), 'image/png'));

export async function soldPoster(o: { auction: string; name: string; photo?: string | null; team: string; code: string; price: number; unit: string; note?: string; change?: string | null; tag?: string }) {
  const [c, x] = await base(o.auction);
  x.fillStyle = '#f5b942'; x.font = '800 150px "Barlow Condensed", Inter, sans-serif'; center(x, o.tag || 'SOLD!', 360);
  const ph = o.photo ? await img(o.photo) : null;
  if (ph) circle(x, ph, W / 2, 600, 190); else { x.fillStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.arc(W / 2, 600, 190, 0, 2 * Math.PI); x.fill(); x.fillStyle = '#f5b942'; x.font = '800 150px "Barlow Condensed", Inter'; center(x, o.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(), 655); }
  x.fillStyle = '#fff'; fit(x, o.name.toUpperCase(), W - 120, 110); center(x, o.name.toUpperCase(), 920);
  if (o.note) { x.fillStyle = 'rgba(255,255,255,.65)'; x.font = '500 34px Inter, sans-serif'; center(x, o.note, 968); }
  const cr = await crest(o.code);
  x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.roundRect?.(90, 1010, W - 180, 250, 40); x.fill();
  if (cr) x.drawImage(cr, 130, 1045, 180, 180);
  const tx = cr ? 340 : 140; x.fillStyle = '#fff'; fit(x, o.team, W - tx - 130, 58, 800); x.fillText(o.team, tx, 1110);
  x.fillStyle = '#f5b942'; x.font = '800 96px "Barlow Condensed", Inter, sans-serif'; x.fillText(money(o.price, ''), tx, 1210);
  const pw = x.measureText(money(o.price, '')).width; x.fillStyle = 'rgba(255,255,255,.75)'; x.font = '600 34px Inter, sans-serif'; x.fillText(o.unit + (o.change ? `   ${o.change} vs last auction` : ''), tx + pw + 20, 1205);
  x.fillStyle = 'rgba(255,255,255,.5)'; x.font = '500 26px Inter, sans-serif'; center(x, 'lcl-league.github.io', 1310);
  return blob(c);
}

export async function squadPoster(o: { auction: string; team: string; code: string; unit: string; spent: number; left: number; players: { name: string; price: number | null; tag?: string }[] }) {
  const [c, x] = await base(o.auction);
  const cr = await crest(o.code); if (cr) x.drawImage(cr, W / 2 - 110, 200, 220, 220);
  x.fillStyle = '#fff'; fit(x, o.team.toUpperCase(), W - 120, 80); center(x, o.team.toUpperCase(), cr ? 500 : 300);
  x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '600 32px Inter, sans-serif'; center(x, `${o.players.length} players · spent ${money(o.spent, o.unit)} · ${money(o.left, '')} left`, cr ? 552 : 352);
  const L = [...o.players].sort((a, b) => (b.price || 0) - (a.price || 0)).slice(0, 20), two = L.length > 10, rows = two ? Math.ceil(L.length / 2) : L.length;
  const top = cr ? 610 : 410, rh = Math.min(64, (H - 80 - top) / Math.max(1, rows)), colW = two ? (W - 160) / 2 : W - 160;
  L.forEach((p, i) => { const col = two ? Math.floor(i / rows) : 0, row = two ? i % rows : i, xx = 80 + col * (colW + (two ? 0 : 0)), yy = top + row * rh;
    x.fillStyle = i % 2 ? 'rgba(255,255,255,.03)' : 'rgba(255,255,255,.07)'; x.beginPath(); x.roundRect?.(xx, yy, colW - (two ? 12 : 0), rh - 8, 14); x.fill();
    x.fillStyle = '#fff'; fit(x, p.name, colW - 230, Math.min(34, rh * 0.55), 700, 'Inter, sans-serif'); x.fillText(p.name, xx + 22, yy + rh * 0.6);
    x.fillStyle = '#f5b942'; x.font = `800 ${Math.min(36, rh * 0.6)}px "Barlow Condensed", Inter`; x.textAlign = 'right'; x.fillText(p.tag || money(p.price, ''), xx + colW - (two ? 34 : 22), yy + rh * 0.62); x.textAlign = 'left'; });
  x.fillStyle = 'rgba(255,255,255,.5)'; x.font = '500 26px Inter, sans-serif'; center(x, 'lcl-league.github.io', 1318);
  return blob(c);
}

export async function awardsPoster(o: { auction: string; items: { title: string; who: string; detail: string; code?: string }[] }) {
  const [c, x] = await base(o.auction);
  x.fillStyle = '#f5b942'; x.font = '800 96px "Barlow Condensed", Inter, sans-serif'; center(x, 'AUCTION AWARDS', 290);
  const rh = Math.min(200, (H - 400) / Math.max(1, o.items.length));
  for (let i = 0; i < o.items.length; i++) { const it = o.items[i], y = 340 + i * rh;
    x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.roundRect?.(80, y, W - 160, rh - 20, 30); x.fill();
    const cr = it.code ? await crest(it.code) : null; if (cr) x.drawImage(cr, 110, y + (rh - 20 - 110) / 2, 110, 110);
    const tx = cr ? 250 : 120;
    x.fillStyle = '#f5b942'; x.font = '700 28px Inter, sans-serif'; x.fillText(it.title.toUpperCase(), tx, y + 52);
    x.fillStyle = '#fff'; fit(x, it.who, W - tx - 120, 56); x.fillText(it.who, tx, y + 108);
    x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '500 28px Inter, sans-serif'; x.fillText(it.detail.length > 52 ? it.detail.slice(0, 50) + '…' : it.detail, tx, y + 148); }
  x.fillStyle = 'rgba(255,255,255,.5)'; x.font = '500 26px Inter, sans-serif'; center(x, 'lcl-league.github.io', 1318);
  return blob(c);
}
