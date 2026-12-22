import Konva from 'konva';
import { W, H, background, brush, goldPlate, vsBurst, swoosh, type BgParams } from './proc';
import { R } from '../lib/root';
import { drawCrest } from '../lib/crest';

// ---------- project + layer model (saved as JSON: every element stays editable) ----------
export type PhotoMode = 'cut' | 'fade' | 'orig' | 'round';
export type Layer = {
  id: string; name: string; kind: 'proc' | 'image' | 'text' | 'rect' | 'path';
  x: number; y: number; w: number; h: number; rot?: number; opacity?: number; locked?: boolean; hidden?: boolean;
  // text
  text?: string; font?: string; size?: number; weight?: string; skew?: number; fill?: string; grad?: [string, string] | null; stroke?: string; strokeW?: number;
  glow?: string | null; glowBlur?: number; align?: 'left' | 'center' | 'right'; spacing?: number; lineH?: number; upper?: boolean;
  // image
  src?: string; mode?: PhotoMode; bright?: number; contrast?: number; flip?: boolean; crop?: { z: number; ox: number; oy: number }; fit?: 'cover' | 'contain'; fadeBottom?: number;
  // rect / path
  radius?: number; d?: string; shadow?: boolean;
  // procedural art
  proc?: 'bg' | 'brush' | 'gold' | 'burst' | 'swoosh'; p?: any;
  role?: string;   // what the generator put here (player-a, team-a-name, match-no …) so regenerating can keep user edits
};
export type Project = { id: string; name: string; w: number; h: number; layers: Layer[]; meta: any; updated: number; thumb?: string };
export const uid = () => Math.random().toString(36).slice(2, 10);
export const FONTS = ['Barlow Condensed', 'Inter', 'Noto Sans Malayalam', 'Georgia', 'Impact', 'Arial Black'];

// ---------- assets ----------
const imgCache = new Map<string, Promise<HTMLImageElement | HTMLCanvasElement | null>>();
export const absSrc = (s: string) => /^(https?:|data:|blob:)/.test(s) ? s : R + s;
export function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = absSrc(src); });
}
// photo processing hooks (set by the photo engine): returns a canvas with the background removed / faded
export const photoFx: { cut?: (img: HTMLImageElement, key: string) => Promise<HTMLCanvasElement | null> } = {};
function fadeCanvas(img: HTMLImageElement | HTMLCanvasElement) {
  const w = (img as any).naturalWidth || img.width, h = (img as any).naturalHeight || img.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  const m = g.createRadialGradient(w / 2, h * .45, Math.min(w, h) * .38, w / 2, h * .5, Math.max(w, h) * .72);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, w, h);
  return c;
}
function bottomFade(src: HTMLImageElement | HTMLCanvasElement, f: number) {
  const w = (src as any).naturalWidth || src.width, h = (src as any).naturalHeight || src.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.drawImage(src, 0, 0);
  // one mask (solid at the top, fading out at the bottom) applied in a single pass
  const mk = document.createElement('canvas'); mk.width = w; mk.height = h; const q = mk.getContext('2d')!;
  const m = q.createLinearGradient(0, 0, 0, h); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(Math.max(0, 1 - f), 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  q.fillStyle = m; q.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(mk, 0, 0); return c;
}
export async function photoSource(l: Layer): Promise<HTMLImageElement | HTMLCanvasElement | null> {
  if (!l.src) return null;
  const key = `${l.src}|${l.mode || 'orig'}|${l.fadeBottom || 0}`;
  if (!imgCache.has(key)) imgCache.set(key, (async () => {
    if (l.src!.startsWith('crest:')) {   // the website's own team crest, drawn at 600 px
      const [code, c1, c2, c3, ...nm] = l.src!.slice(6).split('|');
      await Promise.all(['800 40px "Barlow Condensed"'].map(f => document.fonts.load(f).catch(() => null)));
      const c = document.createElement('canvas'); c.width = c.height = 600; drawCrest(c.getContext('2d')!, code, nm.join('|'), { c1, c2, c3 }, 0, 0, 600); return c;
    }
    const img = await loadImg(l.src!); if (!img) return null;
    let out: HTMLImageElement | HTMLCanvasElement = img;
    if (l.mode === 'cut') out = (photoFx.cut ? await photoFx.cut(img, l.src!) : null) || fadeCanvas(img);
    else if (l.mode === 'fade') out = fadeCanvas(img);
    else if (l.mode === 'round') { const w = img.naturalWidth, h = img.naturalHeight, d = Math.min(w, h), c = document.createElement('canvas'); c.width = c.height = d; const g = c.getContext('2d')!; g.beginPath(); g.arc(d / 2, d / 2, d / 2 - 1, 0, 7); g.clip(); g.drawImage(img, (w - d) / 2, (h - d) / 2, d, d, 0, 0, d, d); out = c; }
    if (l.fadeBottom) out = bottomFade(out, l.fadeBottom);
    return out;
  })());
  return imgCache.get(key)!;
}
const procCache = new Map<string, HTMLCanvasElement>();
export function procCanvas(l: Layer, preview = false): HTMLCanvasElement {
  const key = JSON.stringify([l.proc, l.p, Math.round(l.w), Math.round(l.h), preview]);
  let c = procCache.get(key);
  if (!c) {
    const p = l.p || {};
    if (l.proc === 'bg') c = background(p as BgParams, preview ? .35 : 1);
    else if (l.proc === 'brush') c = brush(p.color || '#1c5bd6', Math.max(40, Math.round(l.w)), Math.max(20, Math.round(l.h)), p.seed || 1, !!p.flip);
    else if (l.proc === 'gold') c = goldPlate(Math.max(40, Math.round(l.w)), Math.max(20, Math.round(l.h)), p.seed || 1);
    else if (l.proc === 'burst') c = vsBurst(Math.max(40, Math.round(l.w)), Math.max(40, Math.round(l.h)), p.seed || 1, p.color);
    else c = swoosh(Math.max(40, Math.round(l.w)), Math.max(10, Math.round(l.h)), p.color);
    if (procCache.size > 60) procCache.clear();
    procCache.set(key, c);
  }
  return c;
}

// ---------- Konva nodes ----------
function cropFor(l: Layer, iw: number, ih: number) {
  const z = l.crop?.z || 1, fit = l.fit || 'cover';
  const s = (fit === 'cover' ? Math.max(l.w / iw, l.h / ih) : Math.min(l.w / iw, l.h / ih)) * z;
  const cw = Math.min(iw, l.w / s), ch = Math.min(ih, l.h / s);
  const cx = (iw - cw) * (.5 + (l.crop?.ox || 0)), cy = (ih - ch) * (.5 + (l.crop?.oy || 0));
  return { x: Math.max(0, Math.min(iw - cw, cx)), y: Math.max(0, Math.min(ih - ch, cy)), width: cw, height: ch, dw: cw * s, dh: ch * s };
}
export async function makeNode(l: Layer, opts: { preview?: boolean } = {}): Promise<Konva.Node | null> {
  const base: any = { id: l.id, x: l.x, y: l.y, rotation: l.rot || 0, opacity: l.opacity ?? 1, visible: !l.hidden, draggable: !l.locked, name: 'layer' };
  if (l.kind === 'text') {
    const t = new Konva.Text({
      ...base, width: l.w, text: l.upper ? (l.text || '').toUpperCase() : (l.text || ''), fontFamily: l.font || 'Barlow Condensed', fontSize: l.size || 60,
      fontStyle: l.weight || '800', align: l.align || 'center', letterSpacing: l.spacing || 0, lineHeight: l.lineH || 1.0, skewX: l.skew || 0,
      fill: l.fill || '#ffffff', stroke: l.stroke || undefined, strokeWidth: l.stroke ? (l.strokeW || 2) : 0, fillAfterStrokeEnabled: true,
      shadowColor: l.glow || undefined, shadowBlur: l.glow ? (l.glowBlur ?? 20) : 0, shadowOpacity: l.glow ? 1 : 0, shadowEnabled: !!l.glow, wrap: 'word'
    });
    if (l.grad) { t.fillPriority('linear-gradient'); t.fillLinearGradientStartPoint({ x: 0, y: 0 }); t.fillLinearGradientEndPoint({ x: 0, y: (l.size || 60) * (l.lineH || 1) }); t.fillLinearGradientColorStops([0, l.grad[0], 1, l.grad[1]]); }
    return t;
  }
  if (l.kind === 'rect') {
    const r = new Konva.Rect({ ...base, width: l.w, height: l.h, cornerRadius: l.radius || 0, fill: l.fill || '#000', stroke: l.stroke || undefined, strokeWidth: l.stroke ? (l.strokeW || 2) : 0, skewX: l.skew || 0,
      shadowColor: l.glow || undefined, shadowBlur: l.glow ? (l.glowBlur ?? 20) : 0, shadowEnabled: !!l.glow });
    if (l.grad) { r.fillPriority('linear-gradient'); r.fillLinearGradientStartPoint({ x: 0, y: 0 }); r.fillLinearGradientEndPoint({ x: 0, y: l.h }); r.fillLinearGradientColorStops([0, l.grad[0], 1, l.grad[1]]); }
    return r;
  }
  if (l.kind === 'path') {
    return new Konva.Path({ ...base, data: l.d || '', fill: l.fill || undefined, stroke: l.stroke || undefined, strokeWidth: l.strokeW || 0, scaleX: l.w / 24, scaleY: l.h / 24,
      shadowColor: l.glow || undefined, shadowBlur: l.glow ? (l.glowBlur ?? 12) : 0, shadowEnabled: !!l.glow, lineCap: 'round', lineJoin: 'round' });
  }
  if (l.kind === 'proc') {
    const c = procCanvas(l, opts.preview);
    return new Konva.Image({ ...base, image: c, width: l.w, height: l.h, scaleX: l.flip ? -1 : 1, offsetX: l.flip ? l.w : 0 });
  }
  // image
  const src = await photoSource(l);
  if (!src) return new Konva.Rect({ ...base, width: l.w, height: l.h, fill: 'rgba(255,255,255,.06)', stroke: 'rgba(255,255,255,.25)', dash: [10, 8], strokeWidth: 2 });
  const iw = (src as any).naturalWidth || src.width, ih = (src as any).naturalHeight || src.height;
  const cr = cropFor(l, iw, ih);
  // a group the size of the layer box holds the photo, so moving/resizing the box is simple; the photo sits bottom-centre in it
  const g = new Konva.Group({ ...base, width: l.w, height: l.h });
  g.add(new Konva.Rect({ width: l.w, height: l.h, fill: 'rgba(0,0,0,0)', listening: true }));
  const img = new Konva.Image({ image: src, width: cr.dw, height: cr.dh, crop: { x: cr.x, y: cr.y, width: cr.width, height: cr.height },
    x: (l.w - cr.dw) / 2 + (l.flip ? cr.dw : 0), y: l.h - cr.dh, scaleX: l.flip ? -1 : 1, listening: false,
    shadowColor: l.glow || undefined, shadowBlur: l.glow ? (l.glowBlur ?? 30) : 0, shadowOpacity: l.glow ? .95 : 0, shadowEnabled: !!l.glow });
  if ((l.bright || 0) !== 0 || (l.contrast || 0) !== 0) { img.cache(); img.filters([Konva.Filters.Brighten, Konva.Filters.Contrast]); img.brightness(l.bright || 0); img.contrast(l.contrast || 0); }
  g.add(img);
  return g;
}

// render a whole project to a canvas (exports and thumbnails); same nodes as the editor, so the download matches the preview
export async function renderProject(p: { w: number; h: number; layers: Layer[] }, pixelRatio = 1, mime = 'image/png', quality = .92, preview = false): Promise<string> {
  const div = document.createElement('div');
  const stage = new Konva.Stage({ container: div, width: p.w, height: p.h });
  const layer = new Konva.Layer(); stage.add(layer);
  for (const l of p.layers) { const n = await makeNode(l, { preview }); if (n) { (n as any).draggable(false); layer.add(n as any); } }
  layer.draw();
  const url = stage.toDataURL({ pixelRatio, mimeType: mime, quality });
  stage.destroy();
  return url;
}
export { W, H };
