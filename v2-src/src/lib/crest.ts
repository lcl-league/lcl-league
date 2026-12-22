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
  g.fillStyle = b.c2; g.fill(new Path2D(STARS)); g.fill(new Path2D(CHEVRON));
  g.fillStyle = inkOn(b.c1); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = `800 ${codeSize(code)}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.fillText(code, 50, 63);
  g.restore();
}
