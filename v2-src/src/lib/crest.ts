// Original LCL team crests (no third-party artwork): a shape, the team's three colours, stars, a chevron and the team code.
// One definition drives both the on-page SVG badge and the share-picture canvas.
export const SHAPES = {
  shield: 'M50 3 L93 15 V49 C93 75 75 90 50 98 C25 90 7 75 7 49 V15 Z',
  hex: 'M50 2 L92 25 V75 L50 98 L8 75 V25 Z',
  badge: 'M15 4 H85 Q95 4 95 14 V64 L50 97 L5 64 V14 Q5 4 15 4 Z',
  round: 'M50 3 A47 47 0 1 1 49.99 3 Z',
  crest: 'M50 2 L66 10 L94 8 V48 C94 74 76 90 50 98 C24 90 6 74 6 48 V8 L34 10 Z'
} as const;
type Shape = keyof typeof SHAPES;
const ORDER: Shape[] = ['shield', 'crest', 'hex', 'badge', 'round'];

// fixed picks for the league's ten teams so neighbours in the table look different
const PICK: Record<string, Shape> = { CSK: 'crest', DC: 'shield', GT: 'hex', KKR: 'badge', LSG: 'round', MI: 'round', PK: 'shield', PBKS: 'shield', RR: 'crest', RCB: 'badge', SH: 'hex', SRH: 'hex' };
export function crestShape(code: string, name = ''): Shape {
  if (PICK[code]) return PICK[code];
  let h = 0; for (const c of code + name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return ORDER[h % ORDER.length];
}
const lum = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return .3;
  const n = parseInt(m[1], 16), f = (v: number) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255);
};
export const inkOn = (c1: string) => lum(c1) > .45 ? '#14110a' : '#ffffff';
// star path (5 points) centred at cx,cy
export const star = (cx: number, cy: number, r: number) => {
  let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; d += `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)} `; }
  return d + 'Z';
};
export const STARS = star(36, 21, 5) + ' ' + star(50, 17, 6.5) + ' ' + star(64, 21, 5);
export const CHEVRON = 'M28 76 L50 86 L72 76 L72 81 L50 91 L28 81 Z';
export const codeSize = (code: string) => code.length >= 4 ? 25 : code.length === 3 ? 31 : 38;

// draw the same crest on a canvas (share pictures)
export function drawCrest(g: CanvasRenderingContext2D, code: string, name: string, b: { c1: string; c2: string; c3: string }, x: number, y: number, size: number) {
  const s = size / 100, shape = crestShape(code, name);
  g.save(); g.translate(x, y); g.scale(s, s);
  const p = new Path2D(SHAPES[shape]);
  const gr = g.createLinearGradient(10, 0, 90, 100); gr.addColorStop(0, b.c1); gr.addColorStop(1, b.c3);
  g.fillStyle = gr; g.fill(p);
  g.save(); g.clip(p); g.fillStyle = 'rgba(255,255,255,.10)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(100, 0); g.lineTo(0, 62); g.closePath(); g.fill(); g.restore();
  g.lineWidth = 5; g.strokeStyle = b.c2; g.stroke(p);
  g.save(); g.translate(50, 50); g.scale(.84, .84); g.translate(-50, -50); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke(p); g.restore();
  const em = emblemFor(code), ink = inkOn(b.c1), col: Record<string, string> = { c1: b.c1, c2: b.c2, ink, none: 'none' };
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  if (em) {
    g.save(); g.clip(p); g.lineJoin = 'round';
    em.forEach(x => {
      if (x.t) { g.fillStyle = col[x.fill]; g.font = `800 ${x.size}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(x.t, x.x!, x.y!); return; }
      const q = new Path2D(x.d!);
      if (x.fill !== 'none') { g.fillStyle = col[x.fill]; g.fill(q, x.evenodd ? 'evenodd' : 'nonzero'); }
      if (x.stroke) { g.strokeStyle = col[x.stroke]; g.lineWidth = x.sw || 2; g.stroke(q); }
    });
    g.restore();
    g.fillStyle = ink; g.font = `800 ${code.length > 2 ? 19 : 21}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(code, 50, 83);
  } else {
    g.fillStyle = b.c2; g.fill(new Path2D(STARS)); g.fill(new Path2D(CHEVRON));
    g.fillStyle = ink; g.font = `800 ${codeSize(code)}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(code, 50, 63);
  }
  g.restore();
}

// ---------- original emblems for the league's ten teams ----------
export type Part = { d?: string; t?: string; x?: number; y?: number; size?: number; fill: 'c2' | 'ink' | 'c1' | 'none'; stroke?: 'c2' | 'ink' | 'c1'; sw?: number; evenodd?: boolean };
const rot = (d: string, deg: number, cx: number, cy: number) => {   // rotate an M/L/H/V-free polygon given as "x y" pairs
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => { const X = +x - cx, Y = +y - cy; return `${(cx + X * c - Y * s).toFixed(2)} ${(cy + X * s + Y * c).toFixed(2)}`; });
};
const bat = 'M47.5 22 L52.5 22 L53 52 Q50 56 47 52 Z M49 52 L51 52 L51 62 L49 62 Z';
const rays = (cx: number, cy: number, r1: number, r2: number, n: number, from = 180, to = 360, w = 4) => {
  let d = ''; for (let i = 0; i < n; i++) { const a = (from + (to - from) * (i + .5) / n) * Math.PI / 180, b = w / 2 / r1;
    const p = (r: number, aa: number) => `${(cx + r * Math.cos(aa)).toFixed(2)} ${(cy + r * Math.sin(aa)).toFixed(2)}`;
    d += `M${p(r1, a - b)} L${p(r2, a)} L${p(r1, a + b)} Z `; }
  return d;
};
export const EMBLEMS: Record<string, Part[]> = {
  // crown above crossed bats
  CSK: [{ d: rot(bat, -32, 50, 44) + ' ' + rot(bat, 32, 50, 44), fill: 'c2' },
        { d: 'M33 26 L36 13 L43 20 L50 9 L57 20 L64 13 L67 26 Z M33 28 H67 V32 H33 Z', fill: 'ink' }],
  // star with a capital D
  DC: [{ d: star(50, 37, 25), fill: 'c2' }, { t: 'D', x: 50, y: 46, size: 24, fill: 'ink' }],
  // mountain peak and a thunderbolt
  GT: [{ d: 'M18 58 L40 26 L49 38 L60 22 L82 58 Z', fill: 'c2' }, { d: 'M40 26 L35 33 L40 31 L44 36 Z M60 22 L55 30 L60 28 L65 33 Z', fill: 'ink' },
       { d: 'M57 8 L45 32 L53 32 L47 50 L64 26 L56 26 L62 8 Z', fill: 'ink', stroke: 'c1', sw: 1.6 }],
  // chess knight
  KKR: [{ d: 'M37 60 H65 V55 H61 C61 46 63 40 60 33 C57 26 51 20 43 19 L45 24 C39 27 33 32 32 39 L36 43 L43 39 C45 44 40 48 39 55 H37 Z', fill: 'c2' },
        { d: 'M48 28 A2 2 0 1 1 47.99 28 Z', fill: 'c1' }],
  // tall tower under three stars
  LSG: [{ d: 'M41 60 V32 H38 V25 H42 V28 H46 V25 H50 V28 H54 V25 H58 V28 H62 V25 V32 H59 V60 Z', fill: 'c2' }, { d: 'M47 60 V50 A3 3 0 0 1 53 50 V60 Z', fill: 'c1' },
        { d: star(34, 14, 4.5) + ' ' + star(50, 11, 5.5) + ' ' + star(66, 14, 4.5), fill: 'ink' }],
  // a wave carrying a cricket ball
  MI: [{ d: 'M14 50 C22 40 31 40 39 50 C47 60 56 60 64 50 C70 43 78 41 86 45 V53 C79 50 72 52 66 58 C57 67 46 67 38 58 C30 49 22 49 14 58 Z', fill: 'c2' },
       { d: 'M50 13 A13 13 0 1 1 49.99 13 Z', fill: 'ink' }, { d: 'M44 15 Q40 26 44 37 M56 15 Q60 26 56 37', fill: 'none', stroke: 'c1', sw: 1.8 }],
  // sword through a crown
  PK: [{ d: 'M31 36 L34 22 L42 29 L50 18 L58 29 L66 22 L69 36 Z', fill: 'ink' },
       { d: 'M47.5 18 L50 9 L52.5 18 V52 H47.5 Z M38 52 H62 V56 H38 Z M48.3 56 H51.7 V63 H48.3 Z M50 63 A2.6 2.6 0 1 1 49.99 63 Z', fill: 'c2', stroke: 'c1', sw: .8 }],
  // desert sun over palace arches
  RR: [{ d: 'M30 40 A20 20 0 0 1 70 40 Z', fill: 'ink' }, { d: rays(50, 40, 23, 30, 7, 190, 350, 5), fill: 'ink' },
       { d: 'M24 42 H76 V60 H68 V52 A5 5 0 0 0 58 52 V60 H55 V52 A5 5 0 0 0 45 52 V60 H42 V52 A5 5 0 0 0 32 52 V60 H24 Z', fill: 'c2' }],
  // a rising flame inside a ring
  RCB: [{ d: 'M50 12 A25 25 0 1 1 49.99 12 Z', fill: 'none', stroke: 'c2', sw: 4.5 },
        { d: 'M50 18 C61 29 65 37 61 48 C58 56 42 56 39 48 C36 40 42 35 44 30 C45 38 49 40 52 37 C55 32 51 26 50 18 Z', fill: 'c2' },
        { d: 'M50 34 C55 40 56 45 53 49 C51 52 47 51 46 48 C45 45 48 42 50 34 Z', fill: 'c1' }],
  // half sun with rays over the horizon
  SRH: [{ d: rays(50, 50, 19, 33, 9, 180, 360, 6), fill: 'c2' }, { d: 'M33 50 A17 17 0 0 1 67 50 Z', fill: 'ink' },
        { d: 'M16 51 H84 V55 H16 Z M26 58 H74 V61 H26 Z', fill: 'c2' }]
};
// a team's emblem key: by code, also matching longer codes (PBKS, SRH…)
const ALIAS: Record<string, string> = { PBKS: 'PK', SH: 'SRH', RCBW: 'RCB' };
export const emblemFor = (code: string) => EMBLEMS[ALIAS[code] || code] || null;
