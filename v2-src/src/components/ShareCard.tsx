import { useState } from 'react';
import { Loader2, Share2 } from 'lucide-react';
import { brandOf, P, photoOf, resultText, type Model } from '../lib/data';
import { LOGO } from './ui';
import { dfmt } from '../lib/format';

// A ready-to-post result picture (1080 × 1350, Instagram portrait) drawn on a canvas.
const W = 1080, H = 1350;
const img = (src?: string | null) => new Promise<HTMLImageElement | null>(res => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function fit(g: CanvasRenderingContext2D, t: string, max: number) { if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
function circle(g: CanvasRenderingContext2D, im: HTMLImageElement | null, x: number, y: number, r: number, label: string, ring = '#f5b942') {
  g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.closePath(); g.clip();
  if (im) { const s = Math.max(2 * r / im.width, 2 * r / im.height); g.drawImage(im, x - im.width * s / 2, y - im.height * s / 2, im.width * s, im.height * s); }
  else { const gr = g.createLinearGradient(x - r, y - r, x + r, y + r); gr.addColorStop(0, '#1e3a8a'); gr.addColorStop(1, '#0b1730'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.fillStyle = '#fff'; g.font = `800 ${r * .8}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase(), x, y + 2); }
  g.restore(); g.lineWidth = 6; g.strokeStyle = ring; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
}

export async function drawResult(M: Model, m: any): Promise<Blob> {
  await Promise.all(['800 60px "Barlow Condensed"', '700 30px "Barlow Condensed"', '600 30px Inter', '700 30px Inter'].map(f => document.fonts.load(f).catch(() => null)));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  // background
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0b1f4d'); bg.addColorStop(.55, '#071426'); bg.addColorStop(1, '#030a1f'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * .15, 140, 10, W * .15, 140, 620); glow.addColorStop(0, 'rgba(245,185,66,.28)'); glow.addColorStop(1, 'rgba(245,185,66,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(W + 60, H * .42, 220 + i * 90, 0, Math.PI * 2); g.stroke(); }
  // header
  const logo = await img(LOGO); if (logo) g.drawImage(logo, 64, 56, 112, 112);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#f5b942'; g.font = '700 30px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('MATCH RESULT', 200, 96);
  g.fillStyle = '#fff'; g.font = '800 46px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(fit(g, m._tour.name.toUpperCase(), W - 270), 200, 146);
  g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '600 28px Inter, Roboto, Arial, sans-serif'; g.fillText(fit(g, [m.title ? m.title.replace(/\b\w+/g, (w: string) => w[0] + w.slice(1).toLowerCase()) : '', dfmt(m.date), m.venue || ''].filter(Boolean).join(' · '), W - 270), 200, 186);
  // teams
  let y = 250;
  for (const t of m._teams) {
    const b = brandOf(M, t), won = m._winner === t;
    rr(g, 64, y, W - 128, 170, 34); g.fillStyle = won ? 'rgba(245,185,66,.12)' : 'rgba(255,255,255,.05)'; g.fill(); g.lineWidth = 3; g.strokeStyle = won ? 'rgba(245,185,66,.55)' : 'rgba(255,255,255,.1)'; g.stroke();
    const gr = g.createLinearGradient(96, y + 25, 216, y + 145); gr.addColorStop(0, b.c1); gr.addColorStop(1, b.c3); rr(g, 96, y + 25, 120, 120, 28); g.fillStyle = gr; g.fill();
    g.fillStyle = b.c2; g.fillRect(96, y + 137, 120, 8);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `800 ${String(t.code).length > 3 ? 38 : 48}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(t.code, 156, y + 103);
    const inns = m.innings.filter((i: any) => i._team === t);
    const sc = inns.map((i: any) => `${i.total}/${i.wkts}`).join(' & ') || '–', ov = inns.map((i: any) => `${i.overs} ov`).join(' & ');
    g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = '800 86px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(sc, W - 104, y + 108);
    const sw = g.measureText(sc).width;
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '600 26px Inter, Roboto, Arial, sans-serif'; g.fillText(ov, W - 104, y + 146);
    g.textAlign = 'left'; g.fillStyle = won ? '#fff' : 'rgba(255,255,255,.85)'; g.font = '700 40px Inter, Roboto, Arial, sans-serif'; g.fillText(fit(g, t.name, W - 104 - sw - 290), 244, y + 96);
    if (won) { g.fillStyle = '#f5b942'; g.font = '700 24px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('WINNER', 244, y + 134); }
    y += 196;
  }
  // result banner
  rr(g, 64, y + 4, W - 128, 96, 48); g.fillStyle = '#f5b942'; g.fill();
  g.fillStyle = '#1a1203'; g.textAlign = 'center'; g.font = '800 46px "Barlow Condensed", "Arial Narrow", sans-serif'; const r = m.result || {}, w = m._winner;
  const short = w && r.margin ? `${w.code} WON BY ${r.innings ? 'AN INNINGS & ' : ''}${r.margin} ${r.type === 'runs' ? (r.margin === 1 ? 'RUN' : 'RUNS') : (r.margin === 1 ? 'WICKET' : 'WICKETS')}` : resultText(m).toUpperCase();
  g.fillText(fit(g, short, W - 200), W / 2, y + 68);
  y += 150;
  // top performers
  const bats = m.innings.flatMap((i: any) => i.batting.filter((e: any) => !e.placeholder && e.r > 0)).sort((a: any, b: any) => b.r - a.r || a.b - b.b);
  const bowls = m.innings.flatMap((i: any) => i.bowling.filter((e: any) => e.w > 0)).sort((a: any, b: any) => b.w - a.w || a.r - b.r);
  const potmName = m.potm || '';
  const potm = potmName ? P(M, potmName, m.date) : null;
  const tb = bats[0], bw = bowls.find((e: any) => !tb || e.name !== tb.name) || bowls[0];
  const cards: { lab: string; name: string; stat: string; p: any }[] = [];
  if (potm || potmName) {
    const pn = potm?.name || potmName, bt = bats.find((e: any) => P(M, e.name, m.date) === potm), bo = bowls.find((e: any) => P(M, e.name, m.date) === potm);
    cards.push({ lab: 'PLAYER OF THE MATCH', name: pn, stat: [bt ? `${bt.r}${bt.out ? '' : '*'} (${bt.b})` : '', bo ? `${bo.w}/${bo.r}` : ''].filter(Boolean).join(' · '), p: potm });
  }
  if (tb && !cards.some(x => x.name === (P(M, tb.name, m.date)?.name || tb.name))) cards.push({ lab: 'TOP SCORER', name: P(M, tb.name, m.date)?.name || tb.name, stat: `${tb.r}${tb.out ? '' : '*'} off ${tb.b}${tb.s6 ? ` · ${tb.s6}×6` : ''}`, p: P(M, tb.name, m.date) });
  if (bw && !cards.some(x => x.name === (P(M, bw.name, m.date)?.name || bw.name))) cards.push({ lab: 'BEST BOWLER', name: P(M, bw.name, m.date)?.name || bw.name, stat: `${bw.w}/${bw.r} · ${bw.o} ov`, p: P(M, bw.name, m.date) });
  const shown = cards.slice(0, 3), cw = (W - 128 - (shown.length - 1) * 24) / shown.length;
  const photos = await Promise.all(shown.map(x => img(x.p ? photoOf(M, x.p) : null)));
  shown.forEach((x, i) => {
    const cx = 64 + i * (cw + 24), main = i === 0 && x.lab === 'PLAYER OF THE MATCH';
    rr(g, cx, y, cw, 400, 34); g.fillStyle = main ? 'rgba(245,185,66,.12)' : 'rgba(255,255,255,.05)'; g.fill(); g.lineWidth = 3; g.strokeStyle = main ? 'rgba(245,185,66,.5)' : 'rgba(255,255,255,.1)'; g.stroke();
    circle(g, photos[i], cx + cw / 2, y + 140, 96, x.name, main ? '#f5b942' : 'rgba(255,255,255,.35)');
    g.textAlign = 'center'; g.fillStyle = main ? '#f5b942' : 'rgba(255,255,255,.6)'; g.font = '700 26px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(fit(g, x.lab, cw - 24), cx + cw / 2, y + 286);
    g.fillStyle = '#fff'; g.font = '800 40px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText(fit(g, x.name.toUpperCase(), cw - 30), cx + cw / 2, y + 330);
    g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '600 26px Inter, Roboto, Arial, sans-serif'; g.fillText(fit(g, x.stat, cw - 30), cx + cw / 2, y + 370);
  });
  // footer
  g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '600 26px Inter, Roboto, Arial, sans-serif'; g.textAlign = 'center';
  g.fillText('Legendary Cricket League · lcl-league.github.io/lcl-league', W / 2, H - 52);
  return await new Promise<Blob>((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not make the picture.')), 'image/png'));
}

export function ShareResultButton({ M, m, className = '' }: { M: Model; m: any; className?: string }) {
  const [busy, setBusy] = useState(false);
  if (m.lite || !m._winner && !m.innings.length) return null;
  const go = async () => {
    setBusy(true);
    try {
      const blob = await drawResult(M, m);
      const name = `LCL ${m._teams.map((t: any) => t.code).join(' v ')} ${m.date.slice(0, 10)}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      const url = location.origin + location.pathname + '#/matches/' + encodeURIComponent(m.id);
      const text = `🏏 ${resultText(m)}\n${url}`;
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text }); } catch { /* closed */ } }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    } catch (e: any) { alert(e.message || 'Could not make the picture.'); } finally { setBusy(false); }
  };
  return <button onClick={go} disabled={busy} className={`btn btn-sm border border-white/25 bg-white/10 text-white hover:bg-white/20 ${className}`}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />}Share result</button>;
}
