// Player photo engine: background removal in the browser with MediaPipe Selfie Segmentation (Apache-2.0),
// self-hosted under /vendor/selfie so it needs no outside service or key. If it can't run, photos fall back to a soft fade.
import { R } from '../lib/root';
import { photoFx } from './model';

const BASE = R + 'vendor/selfie/';
let seg: any = null, ready: Promise<any> | null = null, busy: Promise<any> = Promise.resolve();
function loadScript(src: string) { return new Promise<void>((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error('Could not load the photo tool.')); document.head.appendChild(s); }); }
async function init() {
  if (ready) return ready;
  ready = (async () => {
    if (!(window as any).SelfieSegmentation) await loadScript(BASE + 'selfie_segmentation.js');
    const S = (window as any).SelfieSegmentation;
    seg = new S({ locateFile: (f: string) => BASE + f });
    seg.setOptions({ modelSelection: 0, selfieMode: false });
    await seg.initialize();
    return seg;
  })();
  ready.catch(() => { ready = null; });
  return ready;
}
const done = new Map<string, Promise<HTMLCanvasElement | null>>();
export function removeBackground(img: HTMLImageElement, key: string): Promise<HTMLCanvasElement | null> {
  if (done.has(key)) return done.get(key)!;
  const job = (async () => {
    try {
      const s = await init();
      // one photo at a time (the model has a single results callback)
      const run = busy.then(() => new Promise<HTMLCanvasElement | null>((resolve) => {
        const w = img.naturalWidth, h = img.naturalHeight;
        const t = setTimeout(() => { console.warn('LCL studio: background removal timed out'); resolve(null); }, 45000);
        s.onResults((r: any) => {
          clearTimeout(t);
          const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
          // soften the mask edge a little, then keep only the person
          g.filter = 'blur(2px)'; g.drawImage(r.segmentationMask, 0, 0, w, h); g.filter = 'none';
          g.globalCompositeOperation = 'source-in'; g.drawImage(img, 0, 0, w, h);
          resolve(c);
        });
        s.send({ image: img }).catch((e: any) => { console.warn('LCL studio: background removal failed', e); clearTimeout(t); resolve(null); });
      }));
      busy = run.catch(() => null);
      return await run;
    } catch (e) { console.warn('LCL studio: background removal unavailable', e); done.delete(key); return null; }
  })();
  done.set(key, job);
  return job;
}
photoFx.cut = removeBackground;
export const preloadSegmenter = () => init().then(() => true).catch(() => false);
