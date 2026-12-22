// Procedural artwork for the poster studio — drawn in code, no third-party images.
// Every function returns a canvas; the editor shows it as an image layer, so it can be moved, resized and re-coloured.
export const W = 1080, H = 1350;

export function rng(seed: number) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function hexA(hex: string, a: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return `rgba(255,255,255,${a})`;
  const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
export function mix(a: string, b: string, t: number) {
  const p = (h: string) => { const n = parseInt(h.replace('#', ''), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  try { const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); } catch { return a; }
}
const lighten = (c: string, t: number) => mix(c, '#ffffff', t), darken = (c: string, t: number) => mix(c, '#000000', t);

export type BgParams = { look: Look; a: string; b: string; seed: number; split?: 'diag' | 'vertical' | 'none'; grass?: boolean; tint?: string };
export type Look = 'smoke' | 'fire' | 'lightning' | 'gold' | 'blackgold' | 'stadium' | 'neon' | 'future' | 'movie' | 'trophy' | 'night' | 'spot' | 'minimal' | 'royal' | 'redfire';

// ---------- stadium pieces ----------
function floodlight(g: CanvasRenderingContext2D, x: number, y: number, s: number, r: () => number, glow = '#ffffff') {
  const bloom = g.createRadialGradient(x, y, 0, x, y, 260 * s);
  bloom.addColorStop(0, hexA(glow, .55)); bloom.addColorStop(.25, hexA(glow, .18)); bloom.addColorStop(1, hexA(glow, 0));
  g.fillStyle = bloom; g.fillRect(x - 300 * s, y - 300 * s, 600 * s, 600 * s);
  g.fillStyle = 'rgba(255,255,255,.95)';
  for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(x - 34 * s + i * 17 * s, y - 22 * s + j * 15 * s, 5.2 * s, 0, 7); g.fill(); }
  if (s >= .85) { g.strokeStyle = 'rgba(200,210,230,.22)'; g.lineWidth = 5 * s; g.beginPath(); g.moveTo(x, y + 36 * s); g.lineTo(x + (r() - .5) * 20, y + 300 * s); g.stroke(); }
}
function crowd(g: CanvasRenderingContext2D, top: number, bottom: number, r: () => number, a: string, b: string) {
  // tiers of seats: curved bands with thousands of tiny lights (phones / faces) in team tints
  for (let t = 0; t < 5; t++) {
    const y0 = top + (bottom - top) * t / 5, h = (bottom - top) / 5;
    const band = g.createLinearGradient(0, y0, 0, y0 + h); band.addColorStop(0, 'rgba(10,14,30,.0)'); band.addColorStop(1, 'rgba(10,14,30,.55)');
    g.fillStyle = band; g.fillRect(0, y0, W, h);
    const n = 900 + t * 120;
    for (let i = 0; i < n; i++) {
      const x = r() * W, y = y0 + r() * h + Math.sin(x / W * Math.PI) * -18;
      const c = x < W / 2 ? lighten(a, .55) : lighten(b, .55);
      g.fillStyle = r() < .12 ? 'rgba(255,255,255,.85)' : hexA(c, .25 + r() * .45);
      g.fillRect(x, y, 1.6 + r() * 1.8, 1.6 + r() * 1.8);
    }
    g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, y0 + h - 3, W, 2);
  }
}
function smoke(g: CanvasRenderingContext2D, color: string, x0: number, x1: number, y0: number, y1: number, n: number, r: () => number, a = .22) {
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), rad = 80 + r() * 260;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, hexA(color, a * (.5 + r()))); gr.addColorStop(.6, hexA(color, a * .35)); gr.addColorStop(1, hexA(color, 0));
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rad, rad * (.6 + r() * .6), r() * 3, 0, 7); g.fill();
  }
}
function sparks(g: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number, n: number, r: () => number, col = '#ffc24a') {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), l = 4 + r() * 22, a = -Math.PI / 2 + (r() - .5) * 1.4;
    g.strokeStyle = hexA(r() < .3 ? '#fff4d6' : col, .5 + r() * .5); g.lineWidth = 1 + r() * 2.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  g.restore();
}
export function bolt(g: CanvasRenderingContext2D, x: number, y: number, len: number, r: () => number, col = '#ffe08a', width = 5) {
  const pts: [number, number][] = [[x, y]]; let cx = x, cy = y;
  while (cy < y + len) { cx += (r() - .5) * 70; cy += 30 + r() * 50; pts.push([cx, cy]); }
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; g.lineCap = 'round';
  for (const [w, c, a] of [[width * 6, col, .12], [width * 2.6, col, .35], [width, '#ffffff', .95]] as const) {
    g.strokeStyle = hexA(c, a); g.lineWidth = w; g.beginPath(); pts.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py)); g.stroke();
    // small branches
  }
  for (let i = 1; i < pts.length - 1; i += 2) { const [px, py] = pts[i]; g.strokeStyle = hexA('#ffffff', .6); g.lineWidth = width * .45; g.beginPath(); g.moveTo(px, py); g.lineTo(px + (r() - .5) * 110, py + 40 + r() * 50); g.stroke(); }
  g.restore();
}
function fire(g: CanvasRenderingContext2D, x0: number, x1: number, base: number, height: number, r: () => number, hot = '#ffb020', cool = '#ff3d00') {
  // flames drawn on their own layer, blurred, then added with light blending so they glow instead of banding
  const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d')!;
  for (let i = 0; i < 70; i++) {
    const x = x0 + r() * (x1 - x0), h = height * (.35 + r() * .65), w = 40 + r() * 90, lean = (r() - .5) * 60;
    const gr = q.createLinearGradient(x, base, x, base - h);
    gr.addColorStop(0, hexA('#fff3c4', .55)); gr.addColorStop(.25, hexA(hot, .5)); gr.addColorStop(.7, hexA(cool, .22)); gr.addColorStop(1, hexA(cool, 0));
    q.fillStyle = gr; q.beginPath(); q.moveTo(x - w / 2, base);
    q.bezierCurveTo(x - w * .6, base - h * .4, x + lean - w * .3, base - h * .7, x + lean, base - h);
    q.bezierCurveTo(x + lean + w * .25, base - h * .65, x + w * .6, base - h * .35, x + w / 2, base); q.fill();
  }
  g.save(); g.globalCompositeOperation = 'lighter'; g.filter = 'blur(10px)'; g.drawImage(c, 0, 0); g.filter = 'blur(2px)'; g.globalAlpha = .7; g.drawImage(c, 0, 0); g.restore();
}
function rays(g: CanvasRenderingContext2D, x: number, y: number, col: string, n: number, r: () => number, spread = Math.PI, dir = Math.PI / 2) {
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const a = dir - spread / 2 + spread * (i + r() * .6) / n, l = 900 + r() * 500, w = .015 + r() * .03;
    const gr = g.createLinearGradient(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l); gr.addColorStop(0, hexA(col, .22)); gr.addColorStop(1, hexA(col, 0));
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a - w) * l, y + Math.sin(a - w) * l); g.lineTo(x + Math.cos(a + w) * l, y + Math.sin(a + w) * l); g.fill();
  }
  g.restore();
}
function grass(g: CanvasRenderingContext2D, y: number) {
  const gr = g.createLinearGradient(0, y, 0, H); gr.addColorStop(0, '#0d3b1a'); gr.addColorStop(1, '#2f8a3b'); g.fillStyle = gr; g.fillRect(0, y, W, H - y);
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(i * W / 9, y, W / 9, H - y); }
}
function vignette(g: CanvasRenderingContext2D, s = .65) {
  const v = g.createRadialGradient(W / 2, H * .45, W * .25, W / 2, H * .5, W * .95); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${s})`);
  g.fillStyle = v; g.fillRect(0, 0, W, H);
}
function grain(g: CanvasRenderingContext2D, r: () => number, a = .05) {
  g.save(); for (let i = 0; i < 9000; i++) { g.fillStyle = r() < .5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; g.fillRect(r() * W, r() * H, 1.4, 1.4); } g.restore();
}
// two team colours split down a diagonal, each side lit and smoky
function split(g: CanvasRenderingContext2D, a: string, b: string, r: () => number, mode: 'diag' | 'vertical' | 'none', smokeAmt = 1) {
  g.fillStyle = '#05070f'; g.fillRect(0, 0, W, H);
  const L = g.createRadialGradient(W * .18, H * .3, 40, W * .2, H * .35, W * .9); L.addColorStop(0, lighten(a, .25)); L.addColorStop(.45, darken(a, .25)); L.addColorStop(1, hexA(darken(a, .8), 0));
  const Rr = g.createRadialGradient(W * .82, H * .3, 40, W * .8, H * .35, W * .9); Rr.addColorStop(0, lighten(b, .25)); Rr.addColorStop(.45, darken(b, .25)); Rr.addColorStop(1, hexA(darken(b, .8), 0));
  if (mode === 'none') { g.fillStyle = L; g.globalAlpha = .7; g.fillRect(0, 0, W, H); g.fillStyle = Rr; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  else {
    g.save(); g.beginPath(); if (mode === 'diag') { g.moveTo(0, 0); g.lineTo(W * .62, 0); g.lineTo(W * .38, H); g.lineTo(0, H); } else { g.rect(0, 0, W / 2, H); } g.clip(); g.fillStyle = L; g.fillRect(0, 0, W, H); g.restore();
    g.save(); g.beginPath(); if (mode === 'diag') { g.moveTo(W * .62, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(W * .38, H); } else { g.rect(W / 2, 0, W / 2, H); } g.clip(); g.fillStyle = Rr; g.fillRect(0, 0, W, H); g.restore();
  }
  if (smokeAmt) { smoke(g, lighten(a, .2), -100, W * .55, -100, H * .7, Math.round(26 * smokeAmt), r); smoke(g, lighten(b, .2), W * .45, W + 100, -100, H * .7, Math.round(26 * smokeAmt), r); }
}

export function background(p: BgParams, scale = 1): HTMLCanvasElement {
  const c = cv(Math.round(W * scale), Math.round(H * scale)), g = c.getContext('2d')!; g.scale(scale, scale);
  const r = rng(p.seed), { a, b } = p;
  const L = p.look;
  const sp = p.split || (L === 'minimal' || L === 'movie' || L === 'trophy' || L === 'spot' ? 'none' : L === 'lightning' || L === 'neon' ? 'vertical' : 'diag');
  if (L === 'minimal') {
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, darken(a, .55)); gr.addColorStop(1, darken(b, .6)); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 2; for (let i = -H; i < W; i += 46) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); }
    vignette(g, .45); return c;
  }
  if (L === 'gold' || L === 'blackgold' || L === 'trophy') {
    g.fillStyle = L === 'blackgold' ? '#050505' : '#120b02'; g.fillRect(0, 0, W, H);
    rays(g, W / 2, H * .38, '#ffcf5a', 26, r, Math.PI * 2, 0);
    smoke(g, '#b8860b', -100, W + 100, 0, H * .8, 30, r, L === 'blackgold' ? .12 : .2);
    if (L !== 'blackgold') { crowd(g, H * .55, H * .82, r, '#f5b942', '#f5b942'); }
    sparks(g, 0, W, 0, H, L === 'trophy' ? 700 : 300, r, '#ffd46b');
    if (L === 'trophy') { for (let i = 0; i < 160; i++) { g.save(); g.translate(r() * W, r() * H * .8); g.rotate(r() * 6); g.fillStyle = hexA(r() < .5 ? '#ffd46b' : lighten(a, .3), .8); g.fillRect(-6, -3, 12, 6); g.restore(); } }
    vignette(g, .7); grain(g, r, .035); return c;
  }
  if (L === 'neon' || L === 'future') {
    g.fillStyle = '#04030c'; g.fillRect(0, 0, W, H);
    split(g, a, b, r, sp === 'none' ? 'none' : 'vertical', .5);
    g.save(); g.globalCompositeOperation = 'lighter';
    const hz = H * .7; g.strokeStyle = hexA(L === 'neon' ? '#ff2bd6' : '#2be0ff', .35); g.lineWidth = 2;
    for (let i = -20; i <= 20; i++) { g.beginPath(); g.moveTo(W / 2 + i * 12, hz); g.lineTo(W / 2 + i * 120, H); g.stroke(); }
    for (let k = 0; k < 12; k++) { const y = hz + (H - hz) * (k / 12) ** 1.8; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (const [x, col] of [[W * .08, a], [W * .92, b]] as const) { g.strokeStyle = hexA(lighten(col, .3), .8); g.lineWidth = 6; g.shadowColor = col; g.shadowBlur = 40; g.beginPath(); g.moveTo(x, 80); g.lineTo(x, H - 80); g.stroke(); }
    g.restore();
    if (L === 'future') { g.strokeStyle = 'rgba(120,230,255,.12)'; g.lineWidth = 1; for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * H * .6; g.strokeRect(x, y, 30 + r() * 120, 1 + r() * 30); } }
    floodlight(g, W * .12, 110, .8, r, a); floodlight(g, W * .88, 110, .8, r, b);
    vignette(g, .6); return c;
  }
  // stadium family
  split(g, a, b, r, sp, L === 'movie' ? .6 : 1);
  if (L !== 'movie') crowd(g, H * .4, H * .78, r, a, b);
  if (L === 'spot' || L === 'night' || L === 'stadium' || L === 'royal') { rays(g, W * .1, 60, '#ffffff', 9, r, .9, Math.PI * .35); rays(g, W * .9, 60, '#ffffff', 9, r, .9, Math.PI * .65); }
  floodlight(g, W * .08, 330, .9, r); floodlight(g, W * .92, 330, .9, r);
  if (L !== 'movie') { floodlight(g, W * .1, H * .78, .7, r); floodlight(g, W * .9, H * .78, .7, r); }
  if (L === 'spot') { const s = g.createRadialGradient(W / 2, H * .45, 20, W / 2, H * .5, W * .55); s.addColorStop(0, 'rgba(255,255,255,.28)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, W, H); }
  if (p.grass || L === 'stadium' || L === 'night') grass(g, H * .86);
  if (L === 'fire') { fire(g, -80, W * .42, H + 20, H * .5, r, lighten(a, .55), a); fire(g, W * .58, W + 80, H + 20, H * .5, r, lighten(b, .55), b); }
  if (L === 'redfire') { fire(g, -60, W + 60, H + 20, H * .55, r, '#ffb020', '#ff2a00'); }
  if (L === 'smoke' || L === 'fire' || L === 'redfire' || L === 'lightning') { sparks(g, W * .3, W * .7, H * .35, H * .8, 260, r); }
  if (L === 'lightning') { bolt(g, W / 2 + 10, -20, H * .95, r, lighten(a, .4), 6); bolt(g, W * .3, -20, H * .4, r, lighten(a, .5), 3); bolt(g, W * .72, -20, H * .45, r, lighten(b, .5), 3); }
  if (L === 'movie') { g.fillStyle = 'rgba(0,0,0,.85)'; g.fillRect(0, 0, W, 70); g.fillRect(0, H - 70, W, 70); const t = g.createLinearGradient(0, 0, 0, H); t.addColorStop(0, 'rgba(0,80,90,.25)'); t.addColorStop(1, 'rgba(255,120,0,.18)'); g.fillStyle = t; g.fillRect(0, 0, W, H); }
  if (L === 'night') { g.fillStyle = 'rgba(0,10,40,.35)'; g.fillRect(0, 0, W, H); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${.3 + r() * .6})`; g.fillRect(r() * W, r() * H * .25, 2, 2); } }
  if (L === 'royal') { g.fillStyle = 'rgba(20,50,180,.18)'; g.fillRect(0, 0, W, H); }
  vignette(g, .55); grain(g, r, .03);
  return c;
}

// paint-brush stroke banner (behind team names)
export function brush(color: string, w: number, h: number, seed: number, flip = false): HTMLCanvasElement {
  const c = cv(w, h), g = c.getContext('2d')!, r = rng(seed);
  if (flip) { g.translate(w, 0); g.scale(-1, 1); }
  const body = g.createLinearGradient(0, 0, w, 0); body.addColorStop(0, lighten(color, .15)); body.addColorStop(.7, color); body.addColorStop(1, darken(color, .25));
  for (let k = 0; k < 26; k++) {
    const y = h * .14 + r() * h * .72, th = h * (.1 + r() * .22), x0 = w * (.02 + r() * .1), x1 = w * (.82 + r() * .17);
    g.fillStyle = body; g.globalAlpha = .55 + r() * .45; g.beginPath();
    g.moveTo(x0, y); for (let x = x0; x <= x1; x += 14) g.lineTo(x, y - th / 2 + (r() - .5) * 8);
    for (let x = x1; x >= x0; x -= 14) g.lineTo(x, y + th / 2 + (r() - .5) * 8); g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
  // ragged dry-brush tail
  for (let i = 0; i < 500; i++) { const x = w * (.78 + r() * .22), y = h * (.12 + r() * .76); g.fillStyle = hexA(color, .25 + r() * .6); g.fillRect(x, y, 4 + r() * 20, 1 + r() * 3); }
  const sh = g.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, 'rgba(255,255,255,.18)'); sh.addColorStop(.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.25)');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(0, 0, w, h);
  return c;
}
// gold brush plate (MATCH 46)
export function goldPlate(w: number, h: number, seed: number) {
  const c = cv(w, h), g = c.getContext('2d')!, r = rng(seed);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff1a8'); gr.addColorStop(.45, '#f5c842'); gr.addColorStop(1, '#b8860b');
  g.fillStyle = gr; g.beginPath(); g.moveTo(w * .06, h * .1);
  for (let x = w * .06; x < w * .94; x += 12) g.lineTo(x, h * .08 + (r() - .5) * 6);
  g.lineTo(w * .99, h * .3); g.lineTo(w * .95, h * .92);
  for (let x = w * .95; x > w * .04; x -= 12) g.lineTo(x, h * .92 + (r() - .5) * 6);
  g.lineTo(w * .01, h * .62); g.closePath(); g.fill();
  for (let i = 0; i < 200; i++) { const left = r() < .5, x = left ? r() * w * .1 : w - r() * w * .1; g.fillStyle = hexA('#f5c842', .3 + r() * .5); g.fillRect(x, h * (.15 + r() * .7), 3 + r() * 14, 1 + r() * 2); }
  return c;
}
// lightning + sparks burst behind VS
export function vsBurst(w: number, h: number, seed: number, col = '#ffcf4a') {
  const c = cv(w, h), g = c.getContext('2d')!, r = rng(seed);
  const gl = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gl.addColorStop(0, hexA(col, .55)); gl.addColorStop(.4, hexA('#ff7a00', .2)); gl.addColorStop(1, hexA('#ff7a00', 0));
  g.fillStyle = gl; g.fillRect(0, 0, w, h);
  g.save(); g.translate(w / 2, 0); g.rotate(.32); g.translate(-w / 2, 0);
  boltLocal(g, w / 2, -10, h + 20, r, col, w);
  g.restore();
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 160; i++) { const a = r() * 7, d = w * (.1 + r() * .42), l = 4 + r() * 16; g.strokeStyle = hexA(r() < .4 ? '#fff6dc' : col, .5 + r() * .5); g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d); g.lineTo(w / 2 + Math.cos(a) * (d + l), h / 2 + Math.sin(a) * (d + l)); g.stroke(); }
  g.restore();
  return c;
}
function boltLocal(g: CanvasRenderingContext2D, x: number, y: number, len: number, r: () => number, col: string, w: number) {
  const pts: [number, number][] = [[x, y]]; let cx = x, cy = y;
  while (cy < y + len) { cx += (r() - .5) * w * .12; cy += len / 9; pts.push([cx, cy]); }
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
  for (const [lw, c, a] of [[22, col, .15], [9, col, .45], [3.5, '#ffffff', .95]] as const) { g.strokeStyle = hexA(c, a); g.lineWidth = lw; g.beginPath(); pts.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py)); g.stroke(); }
  g.restore();
}
// swoosh under the season title
export function swoosh(w: number, h: number, col = '#f5c842') {
  const c = cv(w, h), g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, hexA(col, 0)); gr.addColorStop(.25, col); gr.addColorStop(1, hexA(col, .1));
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, h * .75); g.quadraticCurveTo(w * .5, h * .05, w, h * .1); g.quadraticCurveTo(w * .55, h * .4, 0, h); g.closePath(); g.fill();
  return c;
}
