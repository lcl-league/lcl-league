import { useState } from 'react';
import { Loader2, Share2 } from 'lucide-react';
import { brandOf, photoOf, type Model } from '../lib/data';
import { drawCrest } from '../lib/crest';
import { LOGO } from './ui';
import { useMyPlayer } from './MyPlayer';

// A shareable career card (1080 × 1350) drawn on a canvas: photo, rating, career numbers and this season.
const W = 1080, H = 1350;
const img = (src?: string | null) => new Promise<HTMLImageElement | null>(res => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const fit = (g: CanvasRenderingContext2D, t: string, max: number) => { if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
const D = '"Barlow Condensed", "Arial Narrow", sans-serif', S = 'Inter, Roboto, Arial, sans-serif';

async function draw(M: Model, p: any, C: any, card: any, s9: { m: number; r: number; w: number } | null, tourName: string): Promise<Blob> {
  await Promise.all([`800 60px ${D}`, `700 30px ${D}`, `600 30px Inter`].map(f => document.fonts.load(f).catch(() => null)));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  const team = p.dom || p.intl, b = team ? brandOf(M, team) : { c1: '#1e3a8a', c2: '#f5b942', c3: '#0b1730' };
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, b.c1); bg.addColorStop(.5, '#0a1530'); bg.addColorStop(1, '#040a1c'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 430, 20, W / 2, 430, 560); glow.addColorStop(0, 'rgba(245,185,66,.35)'); glow.addColorStop(1, 'rgba(245,185,66,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 2; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(W / 2, 430, 280 + i * 70, 0, Math.PI * 2); g.stroke(); }
  const logo = await img(LOGO); if (logo) g.drawImage(logo, 56, 48, 104, 104);
  g.textAlign = 'left'; g.fillStyle = '#f5b942'; g.font = `700 30px ${D}`; g.fillText('LEGENDARY CRICKET LEAGUE', 180, 92); g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `600 26px ${S}`; g.fillText('Career card', 180, 132);
  if (team) drawCrest(g, team.code, team.name, b, W - 176, 48, 120);
  // photo
  const ph = await img(photoOf(M, p)), cx = W / 2, cy = 430, r = 215;
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  if (ph) { const s = Math.max(2 * r / ph.width, 2 * r / ph.height); g.drawImage(ph, cx - ph.width * s / 2, cy - ph.height * s / 2, ph.width * s, ph.height * s); }
  else { g.fillStyle = '#0b1730'; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); g.fillStyle = '#f5b942'; g.font = `800 180px ${D}`; g.textAlign = 'center'; g.fillText((p.name || '?')[0], cx, cy + 64); }
  g.restore(); g.lineWidth = 10; g.strokeStyle = '#f5b942'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  if (card?.ovr) { g.fillStyle = '#f5b942'; g.beginPath(); g.arc(cx + 175, cy + 160, 78, 0, Math.PI * 2); g.fill(); g.fillStyle = '#14100a'; g.textAlign = 'center'; g.font = `800 70px ${D}`; g.fillText(String(card.ovr), cx + 175, cy + 172); g.font = `700 20px ${D}`; g.fillText('RATING', cx + 175, cy + 202); }
  // name
  g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `800 96px ${D}`; g.fillText(fit(g, p.name.toUpperCase(), W - 120), W / 2, 770);
  g.fillStyle = 'rgba(255,255,255,.7)'; g.font = `600 28px ${S}`; g.fillText([card?.role, team?.name, card?.level].filter(Boolean).join('  ·  '), W / 2, 818);
  // career numbers
  const st: [string, string][] = [['MATCHES', String(C?.m ?? '–')], ['RUNS', String(C?.r ?? '–')], ['BAT AVG', C?.avg != null ? (+C.avg).toFixed(1) : '–'], ['STRIKE RATE', C?.sr != null ? String(Math.round(+C.sr)) : '–'],
    ['WICKETS', String(C?.w ?? '–')], ['ECONOMY', C?.econ != null ? (+C.econ).toFixed(2) : '–'], ['BOWL AVG', C?.bavg != null ? (+C.bavg).toFixed(1) : '–'], ['POTM', String(C?.potm ?? '–')]];
  const bx = 60, bw = (W - 120 - 3 * 18) / 4, bh = 150;
  st.forEach(([l, v], i) => { const x = bx + (i % 4) * (bw + 18), y = 870 + Math.floor(i / 4) * (bh + 18);
    g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.roundRect(x, y, bw, bh, 22); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = i === 1 || i === 4 ? '#f5b942' : '#fff'; g.font = `800 64px ${D}`; g.fillText(v, x + bw / 2, y + 86); g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `700 22px ${D}`; g.fillText(l, x + bw / 2, y + 122); });
  if (s9 && s9.m) { g.fillStyle = 'rgba(245,185,66,.14)'; g.beginPath(); g.roundRect(60, 1210, W - 120, 74, 20); g.fill(); g.fillStyle = '#f5b942'; g.font = `700 32px ${D}`; g.fillText(fit(g, `${tourName.toUpperCase()}: ${s9.m} MATCHES · ${s9.r} RUNS · ${s9.w} WICKETS`, W - 160), W / 2, 1258); }
  g.fillStyle = 'rgba(255,255,255,.45)'; g.font = `600 22px ${S}`; g.fillText('lcl-league.github.io/lcl-league', W / 2, 1322);
  return new Promise((res, rej) => c.toBlob(bl => bl ? res(bl) : rej(new Error('Could not make the picture.')), 'image/png'));
}

export default function CareerCardButton({ M, p, C, card, tour }: { M: Model; p: any; C: any; card: any; tour: any }) {
  const [busy, setBusy] = useState(false);
  const me = useMyPlayer().p, mine = !!me && me.key === p.key;
  const go = async () => {
    setBusy(true);
    try {
      let s9: { m: number; r: number; w: number } | null = null;
      if (tour) { s9 = { m: 0, r: 0, w: 0 }; p.matches.forEach((x: any) => { if (x.m._tour !== tour) return; s9!.m++; x.bat.forEach(({ e }: any) => s9!.r += e.r || 0); x.bowl.forEach(({ e }: any) => s9!.w += e.w || 0); }); }
      const blob = await draw(M, p, C, card, s9, tour?.name || ''), name = `${p.name.replace(/[^\w]+/g, '-')}-LCL-career.png`, file = new File([blob], name, { type: 'image/png' });
      const text = `${p.name} · LCL career card 🏏 https://lcl-league.github.io/lcl-league/#/players/${p.slug}`;
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text }); } catch { /* closed */ } }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    } catch (e: any) { alert(e.message || 'Could not make the picture.'); } finally { setBusy(false); }
  };
  return <button onClick={go} disabled={busy} className="chip !h-9 !border-gold !bg-gold !font-bold !text-[#1a1203]">{busy ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />}{mine ? 'Share my card' : 'Share card'}</button>;
}
