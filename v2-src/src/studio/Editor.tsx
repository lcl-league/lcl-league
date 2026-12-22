import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Konva from 'konva';
import { Undo2, Redo2, ZoomIn, ZoomOut, Grid3x3, Save, Download, Type, Square, ImagePlus, Users, Shield, Trash2, Copy, Lock, Unlock, Eye, EyeOff, ChevronUp, ChevronDown, Shuffle, Loader2, Layers as LayersIcon, Palette, Plus, SlidersHorizontal, Star } from 'lucide-react';
import { makeNode, renderProject, uid, W, H, FONTS, type Layer, type Project } from './model';
import { STYLES, buildPoster, carryEdits, crestSrc, playerPhoto, ICON, type Meta } from './templates';
import { useData } from '../lib/data';
import { store, favs } from './store';
import './segment';
import { AiPanel } from './AiPanel';

type Tab = 'design' | 'add' | 'edit' | 'layers' | 'export';
const clone = (x: any) => JSON.parse(JSON.stringify(x));

export default function Editor({ initial, onBack }: { initial: Project; onBack: () => void }) {
  const { M, s09, fixtures } = useData();
  const [proj, setProj] = useState<Project>(initial);
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('edit');
  const [zoom, setZoom] = useState(1), [grid, setGrid] = useState(false);
  const [busy, setBusy] = useState(''), [msg, setMsg] = useState('');
  const hist = useRef<{ past: Layer[][]; future: Layer[][] }>({ past: [], future: [] });
  const host = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null);
  const stageR = useRef<Konva.Stage | null>(null), layerR = useRef<Konva.Layer | null>(null), trR = useRef<Konva.Transformer | null>(null), guideR = useRef<Konva.Layer | null>(null);
  const [boxW, setBoxW] = useState(360);
  const layers = proj.layers;
  const cur = layers.find(l => l.id === sel) || null;

  // ---------- history ----------
  const commit = useCallback((next: Layer[], keepSel = true) => {
    hist.current.past.push(clone(proj.layers)); if (hist.current.past.length > 60) hist.current.past.shift(); hist.current.future = [];
    setProj(p => ({ ...p, layers: next })); if (!keepSel) setSel(null);
  }, [proj.layers]);
  const patch = (id: string, ch: Partial<Layer>, edited = false) => commit(layers.map(l => l.id === id ? { ...l, ...ch, ...(edited ? { _edited: true } as any : {}) } : l));
  const undo = () => { const h = hist.current; if (!h.past.length) return; h.future.push(clone(layers)); setProj(p => ({ ...p, layers: h.past.pop()! })); };
  const redo = () => { const h = hist.current; if (!h.future.length) return; h.past.push(clone(layers)); setProj(p => ({ ...p, layers: h.future.pop()! })); };

  // ---------- stage ----------
  useEffect(() => {
    const ro = new ResizeObserver(() => { if (wrap.current) setBoxW(Math.min(wrap.current.clientWidth, 900)); });
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  const scale = (boxW / W) * zoom;
  useEffect(() => {
    if (!host.current) return;
    const stage = new Konva.Stage({ container: host.current, width: W * scale, height: H * scale, scaleX: scale, scaleY: scale });
    const layer = new Konva.Layer(), guides = new Konva.Layer({ listening: false });
    const tr = new Konva.Transformer({ rotateAnchorOffset: 40, anchorSize: 22, borderStroke: '#f5b942', anchorStroke: '#f5b942', anchorFill: '#111', anchorCornerRadius: 11, borderStrokeWidth: 3, keepRatio: false, ignoreStroke: true });
    stage.add(layer); stage.add(guides); layer.add(tr);
    stage.on('click tap', e => { if (e.target === stage) setSel(null); });
    stageR.current = stage; layerR.current = layer; trR.current = tr; guideR.current = guides;
    return () => { stage.destroy(); stageR.current = null; };
  }, []);
  useEffect(() => { const s = stageR.current; if (!s) return; s.width(W * scale); s.height(H * scale); s.scale({ x: scale, y: scale }); s.batchDraw(); }, [scale]);

  // rebuild nodes whenever layers change
  const ver = useRef(0);
  useEffect(() => {
    const layer = layerR.current, tr = trR.current; if (!layer || !tr) return;
    const v = ++ver.current;
    (async () => {
      const nodes: Konva.Node[] = [];
      for (const l of layers) { const n = await makeNode(l); if (n) nodes.push(n); }
      if (v !== ver.current) { nodes.forEach(n => n.destroy()); return; }
      layer.getChildren(n => n !== tr).forEach(n => n.destroy());
      nodes.forEach(n => { layer.add(n as any); wire(n); });
      tr.moveToTop(); attach(); layer.batchDraw();
    })();
  }, [layers]);
  useEffect(() => { attach(); }, [sel]);
  function attach() {
    const tr = trR.current, layer = layerR.current; if (!tr || !layer) return;
    const n = sel ? layer.findOne('#' + sel) : null; const l = layers.find(x => x.id === sel);
    tr.nodes(n && l && !l.locked && !l.hidden ? [n] : []); tr.enabledAnchors(l?.kind === 'text' ? ['middle-left', 'middle-right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'] : undefined as any);
    layer.batchDraw();
  }
  const layersRef = useRef(layers); layersRef.current = layers;
  function wire(n: Konva.Node) {
    const id = n.id();
    n.on('mousedown touchstart', () => { const l = layersRef.current.find(x => x.id === id); if (l && !l.locked) setSel(id); });
    n.on('dragmove', () => {
      const g = guideR.current!; g.destroyChildren();
      const box = n.getClientRect({ relativeTo: layerR.current as any }), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
      if (Math.abs(cx - W / 2) < 10) { n.x(n.x() + (W / 2 - cx)); g.add(new Konva.Line({ points: [W / 2, 0, W / 2, H], stroke: '#ff3dbe', strokeWidth: 2 / scale, dash: [8, 6] })); }
      if (Math.abs(cy - H / 2) < 10) { n.y(n.y() + (H / 2 - cy)); g.add(new Konva.Line({ points: [0, H / 2, W, H / 2], stroke: '#ff3dbe', strokeWidth: 2 / scale, dash: [8, 6] })); }
      if (gridRef.current) { n.x(Math.round(n.x() / 20) * 20); n.y(Math.round(n.y() / 20) * 20); }
      g.scale({ x: 1, y: 1 }); g.batchDraw();
    });
    n.on('dragend', () => {
      guideR.current?.destroyChildren(); guideR.current?.batchDraw();
      const l = layersRef.current.find(x => x.id === id); if (!l) return;
      commitRef.current(layersRef.current.map(x => x.id === id ? { ...x, x: n.x(), y: n.y() } : x));
    });
    n.on('transformend', () => {
      const l = layersRef.current.find(x => x.id === id); if (!l) return;
      const sx = Math.abs(n.scaleX()), sy = Math.abs(n.scaleY());
      let ch: Partial<Layer> = { x: n.x(), y: n.y(), rot: n.rotation() };
      if (l.kind === 'text') ch = { ...ch, w: Math.max(40, (n as Konva.Text).width() * sx), size: Math.max(8, (l.size || 60) * sy) };
      else if (l.kind === 'path') ch = { ...ch, w: Math.abs(n.scaleX()) * 24, h: Math.abs(n.scaleY()) * 24 };
      else ch = { ...ch, w: Math.max(10, l.w * sx), h: Math.max(10, l.h * sy) };
      commitRef.current(layersRef.current.map(x => x.id === id ? { ...x, ...ch } : x));
    });
  }
  const gridRef = useRef(grid); gridRef.current = grid;
  const commitRef = useRef(commit); commitRef.current = commit;

  // keyboard: delete, undo/redo, nudge
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/input|textarea|select/i.test((e.target as HTMLElement).tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if (cur && (e.key === 'Delete' || e.key === 'Backspace') && !cur.locked) { e.preventDefault(); commit(layers.filter(l => l.id !== cur.id), false); }
      else if (cur && e.key.startsWith('Arrow') && !cur.locked) { e.preventDefault(); const d = e.shiftKey ? 10 : 2; patch(cur.id, { x: cur.x + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0), y: cur.y + (e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0) }); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });

  // ---------- actions ----------
  const add = (l: Partial<Layer>) => { const n = { id: uid(), name: 'Layer', kind: 'text', x: W / 2 - 200, y: H / 2 - 60, w: 400, h: 120, ...l } as Layer; commit([...layers, n]); setSel(n.id); setTab('edit'); };
  const dup = () => { if (!cur) return; const n = { ...clone(cur), id: uid(), x: cur.x + 30, y: cur.y + 30, name: cur.name + ' copy', locked: false }; delete (n as any).role; commit([...layers, n]); setSel(n.id); };
  const del = () => { if (!cur) return; commit(layers.filter(l => l.id !== cur.id), false); };
  useEffect(() => {
    const f = (e: any) => { const { id, dir } = e.detail; const ls = layersRef.current, i = ls.findIndex(l => l.id === id), j = i + dir; if (i < 0 || j < 0 || j >= ls.length) return; const a = [...ls]; [a[i], a[j]] = [a[j], a[i]]; commitRef.current(a); };
    window.addEventListener('studio:move', f); return () => window.removeEventListener('studio:move', f);
  }, []);
  const meta: Meta | null = proj.meta?.cat ? proj.meta : null;
  const restyle = (styleId: string, newSeed = false) => {
    if (!M || !meta) return;
    const m2 = { ...meta, style: styleId, seed: newSeed ? Math.floor(Math.random() * 1e6) : meta.seed };
    const fresh = buildPoster(M, s09, fixtures, m2);
    hist.current.past.push(clone(layers)); hist.current.future = [];
    setProj(p => ({ ...p, meta: m2, layers: carryEdits(p.layers, fresh) })); setSel(null);
  };
  // teams on this poster (for colour words in AI prompts) and putting an AI picture in as the background
  const teamNames = useMemo(() => {
    if (!M || !meta) return undefined;
    const f: any = meta.fixture ? fixtures.find((x: any) => x.id === meta.fixture) : null, m: any = meta.match ? M.byId.get(meta.match) : null;
    return { a: f?.A?.name || m?._teams?.[0]?.name, b: f?.B?.name || m?._teams?.[1]?.name };
  }, [M, meta?.fixture, meta?.match, fixtures]);
  const applyAiBg = (src: string) => {
    const i = layers.findIndex(l => l.role === 'bg');
    const bg: Layer = { id: i >= 0 ? layers[i].id : uid(), name: 'AI background', kind: 'image', src, mode: 'orig', fit: 'cover', x: 0, y: 0, w: W, h: H, locked: true, role: 'bg' };
    (bg as any)._edited = true;
    commit(i >= 0 ? layers.map((l, k) => k === i ? bg : l) : [bg, ...layers]);
  };
  const save = async () => {
    setBusy('save'); setMsg('');
    try { const thumb = await renderProject(proj, .28, 'image/jpeg', .8); const p = { ...proj, thumb }; await store.put(p); setProj(p); setMsg('Saved to My Creations.'); }
    catch (e: any) { setMsg('Could not save: ' + (e.message || e)); } finally { setBusy(''); }
  };
  const exportImg = async (ratio: number, mime: string) => {
    setBusy('export'); setMsg('');
    try {
      const url = await renderProject(proj, ratio, mime, .95);
      const blob = await (await fetch(url)).blob(), ext = mime === 'image/png' ? 'png' : 'jpg';
      const name = `${(proj.name || 'LCL poster').replace(/[^\w\s-]/g, '').trim() || 'LCL poster'}.${ext}`;
      const file = new File([blob], name, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && /android|iphone|ipad/i.test(navigator.userAgent)) { try { await navigator.share({ files: [file] }); } catch { /* closed */ } }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
      setMsg(`Exported ${Math.round(W * ratio)} × ${Math.round(H * ratio)} ${ext.toUpperCase()}.`);
    } catch (e: any) { setMsg('Export failed: ' + (e.message || e)); } finally { setBusy(''); }
  };
  const uploadTo = (fn: (url: string) => void) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.onchange = async () => { const f = i.files?.[0]; if (!f) return; fn(await shrinkFile(f, 1400)); };
    i.click();
  };

  // ---------- UI ----------
  const tabs: [Tab, string, any][] = [['design', 'Design', Palette], ['add', 'Add', Plus], ['edit', 'Edit', SlidersHorizontal], ['layers', 'Layers', LayersIcon], ['export', 'Export', Download]];
  const panel = (t: Tab) => {
    if (t === 'design') return <><DesignPanel meta={meta} restyle={restyle} /><div className="border-t border-line"><AiPanel teams={teamNames} onApply={applyAiBg} /></div></>;
    if (t === 'add') return <AddPanel add={add} uploadTo={uploadTo} />;
    if (t === 'edit') return cur ? <Props l={cur} patch={(ch, e) => patch(cur.id, ch, e)} uploadTo={uploadTo} /> : <p className="p-3 text-[13px] text-mute">Tap any part of the poster to edit it: text, photo, colours, glow and more.</p>;
    if (t === 'layers') return <LayerList layers={layers} sel={sel} setSel={id => { setSel(id); }} patch={patch} />;
    return <ExportPanel busy={busy === 'export'} go={exportImg} />;
  };
  return (
    <div className="space-y-3">
      {/* toolbar */}
      <div className="card flex flex-wrap items-center gap-1.5 p-2">
        <button className="btn-ghost btn-sm" onClick={onBack}>← Studio</button>
        <input className="input !h-9 min-w-0 flex-1 basis-full !text-[14px] sm:basis-auto order-first sm:order-none" value={proj.name} onChange={e => setProj(p => ({ ...p, name: e.target.value }))} aria-label="Poster name" />
        <Tb t="Undo" onClick={undo} dis={!hist.current.past.length}><Undo2 size={16} /></Tb>
        <Tb t="Redo" onClick={redo} dis={!hist.current.future.length}><Redo2 size={16} /></Tb>
        <Tb t="Zoom out" onClick={() => setZoom(z => Math.max(.5, +(z - .25).toFixed(2)))}><ZoomOut size={16} /></Tb>
        <Tb t="Zoom in" onClick={() => setZoom(z => Math.min(3, +(z + .25).toFixed(2)))}><ZoomIn size={16} /></Tb>
        <Tb t="Snap to grid" onClick={() => setGrid(!grid)} on={grid}><Grid3x3 size={16} /></Tb>
        {cur && <><Tb t="Duplicate" onClick={dup}><Copy size={16} /></Tb><Tb t="Delete" onClick={del} dis={!!cur.locked}><Trash2 size={16} /></Tb></>}
        <button className="btn-gold btn-sm" onClick={save} disabled={!!busy}>{busy === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}Save</button>
      </div>
      {msg && <div className="rounded-xl border border-line bg-card2 px-3 py-2 text-[13px]">{msg}</div>}
      <div className="grid gap-3 lg:grid-cols-[270px_1fr_320px]">
        <aside className="hidden lg:block card max-h-[calc(100dvh-170px)] overflow-y-auto"><div className="seg m-2 !flex">{(['design', 'add', 'layers'] as Tab[]).map(t => <button key={t} aria-pressed={tab === t || (t === 'design' && !['add', 'layers'].includes(tab))} onClick={() => setTab(t)}>{tabs.find(x => x[0] === t)![1]}</button>)}</div>{panel(tab === 'add' || tab === 'layers' ? tab : 'design')}</aside>
        <div ref={wrap} className="min-w-0">
          <div className="overflow-auto rounded-2xl bg-[repeating-conic-gradient(#0f1626_0_25%,#111a2d_0_50%)] [background-size:24px_24px]" style={{ maxHeight: zoom > 1 ? '78dvh' : undefined }}>
            <div ref={host} className="mx-auto" style={{ width: W * scale, touchAction: 'none' }} />
          </div>
        </div>
        <aside className="hidden lg:block card max-h-[calc(100dvh-170px)] overflow-y-auto">{cur ? <Props l={cur} patch={(ch, e) => patch(cur.id, ch, e)} uploadTo={uploadTo} /> : <p className="p-3 text-[13px] text-mute">Select something on the poster to edit it.</p>}<div className="border-t border-line"><ExportPanel busy={busy === 'export'} go={exportImg} /></div></aside>
      </div>
      {/* phones and tablets: tabs under the poster */}
      <div className="lg:hidden">
        <div className="seg !flex w-full">{tabs.map(([k, l, Ic]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)} className="!flex-1 !px-1"><Ic size={15} className="mx-auto" /><span className="block text-[11px]">{l}</span></button>)}</div>
        <div className="card mt-2">{panel(tab)}</div>
      </div>
    </div>
  );
}

function Tb({ t, onClick, children, dis, on }: { t: string; onClick: () => void; children: ReactNode; dis?: boolean; on?: boolean }) {
  return <button title={t} aria-label={t} onClick={onClick} disabled={dis} className={`grid h-9 w-9 place-items-center rounded-lg border border-line ${on ? 'bg-gold text-[#1a1203]' : 'bg-card2 hover:bg-card'} disabled:opacity-40`}>{children}</button>;
}
const Row = ({ label, children }: { label: string; children: ReactNode }) => <label className="block"><span className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wider text-mute">{label}</span>{children}</label>;
const Color = ({ v, on }: { v?: string | null; on: (v: string) => void }) => <input type="color" className="h-9 w-full cursor-pointer rounded-lg border border-line bg-card2" value={toHex(v)} onChange={e => on(e.target.value)} />;
const Slider = ({ v, min, max, step = 1, on }: { v: number; min: number; max: number; step?: number; on: (v: number) => void }) => <div className="flex items-center gap-2"><input type="range" min={min} max={max} step={step} value={v} onChange={e => on(+e.target.value)} className="flex-1 accent-[rgb(var(--gold))]" /><span className="w-12 text-right text-[12px] tabular-nums text-mute">{Math.round(v * 100) / 100}</span></div>;
function toHex(c?: string | null) { if (!c) return '#ffffff'; if (/^#[0-9a-f]{6}$/i.test(c)) return c; const m = c.match(/\d+(\.\d+)?/g); if (m && m.length >= 3) return '#' + m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join(''); return '#ffffff'; }

function DesignPanel({ meta, restyle }: { meta: Meta | null; restyle: (id: string, seed?: boolean) => void }) {
  const [fv, setFv] = useState(favs.get());
  if (!meta) return <p className="p-3 text-[13px] text-mute">This poster was started blank. Use Add to build it up.</p>;
  const list = [...STYLES].sort((a, b) => (fv.includes(b.id) ? 1 : 0) - (fv.includes(a.id) ? 1 : 0));
  return <div className="space-y-3 p-3">
    <button className="btn-ghost btn-sm w-full" onClick={() => restyle(meta.style, true)}><Shuffle size={14} />New background variation</button>
    <div className="text-[11.5px] font-semibold uppercase tracking-wider text-mute">Design style</div>
    <div className="grid grid-cols-1 gap-1.5">{list.map(s => <div key={s.id} className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-[13px] ${meta.style === s.id ? 'border-gold bg-gold/10' : 'border-line hover:bg-card2'}`}>
      <button className="flex flex-1 items-center gap-2 text-left" onClick={() => restyle(s.id)}><span className="h-5 w-5 rounded-md" style={{ background: `linear-gradient(135deg, ${s.accent2}, ${s.accent})` }} />{s.name}</button>
      <button aria-label="Favourite" onClick={() => setFv(favs.toggle(s.id))}><Star size={15} className={fv.includes(s.id) ? 'fill-gold text-gold' : 'text-mute'} /></button>
    </div>)}</div>
    <p className="text-[11.5px] text-mute">Switching style keeps your players, match details and the text you edited.</p>
  </div>;
}

function AddPanel({ add, uploadTo }: { add: (l: Partial<Layer>) => void; uploadTo: (fn: (u: string) => void) => void }) {
  const { M, s09 } = useData();
  const [q, setQ] = useState('');
  const hits = useMemo(() => { const s = q.trim().toLowerCase(); if (!M || s.length < 2) return []; return [...M.players.values()].filter((p: any) => p.name.toLowerCase().includes(s)).slice(0, 8); }, [M, q]);
  const teams = useMemo(() => M ? [...M.teams.values()].filter((t: any) => (s09?.teams || []).some((x: any) => x.name === t.raw)) : [], [M, s09]);
  if (!M) return null;
  return <div className="space-y-3 p-3">
    <div className="grid grid-cols-2 gap-2">
      <button className="btn-ghost btn-sm" onClick={() => add({ kind: 'text', name: 'Heading', text: 'YOUR TEXT', size: 90, skew: -0.12, fill: '#ffffff', glow: 'rgba(0,0,0,.7)', glowBlur: 14, font: 'Barlow Condensed', weight: '800', align: 'center', w: 700, x: W / 2 - 350 })}><Type size={14} />Heading</button>
      <button className="btn-ghost btn-sm" onClick={() => add({ kind: 'text', name: 'Text', text: 'Add your text', size: 44, fill: '#ffffff', font: 'Inter', weight: '700', align: 'center', w: 600, x: W / 2 - 300 })}><Type size={14} />Text</button>
      <button className="btn-ghost btn-sm" onClick={() => add({ kind: 'rect', name: 'Shape', w: 400, h: 90, x: W / 2 - 200, radius: 14, fill: '#0b1020', stroke: '#f5c842', strokeW: 3 })}><Square size={14} />Shape</button>
      <button className="btn-ghost btn-sm" onClick={() => uploadTo(u => add({ kind: 'image', name: 'Photo', src: u, mode: 'cut', w: 520, h: 700, x: W / 2 - 260, y: 300, fadeBottom: .12 }))}><ImagePlus size={14} />Upload photo</button>
      <button className="btn-ghost btn-sm" onClick={() => add({ kind: 'image', name: 'LCL logo', src: 'data/brand/lcl-icon.png', mode: 'round', fit: 'contain', w: 220, h: 220, x: W / 2 - 110, y: 40 })}><Star size={14} />LCL logo</button>
      <button className="btn-ghost btn-sm" onClick={() => add({ kind: 'proc', name: 'Gold plate', proc: 'gold', w: 460, h: 96, x: W / 2 - 230, y: 600, p: { seed: Date.now() % 999 } })}><Plus size={14} />Gold plate</button>
      <button className="btn-ghost btn-sm" onClick={() => add({ kind: 'proc', name: 'Paint stroke', proc: 'brush', w: 560, h: 200, x: 60, y: 600, p: { color: '#1c5bd6', seed: Date.now() % 999 } })}><Plus size={14} />Paint stroke</button>
      <button className="btn-ghost btn-sm" onClick={() => add({ kind: 'proc', name: 'Spark burst', proc: 'burst', w: 340, h: 340, x: W / 2 - 170, y: 500, p: { seed: Date.now() % 999, color: '#ffcf4a' } })}><Plus size={14} />Sparks</button>
      <button className="btn-ghost btn-sm" onClick={() => add({ kind: 'path', name: 'Clock icon', d: ICON.clock, w: 60, h: 60, stroke: '#ffffff', strokeW: 2.2 })}><Plus size={14} />Clock icon</button>
      <button className="btn-ghost btn-sm" onClick={() => add({ kind: 'path', name: 'Pin icon', d: ICON.pin, w: 60, h: 60, stroke: '#ffffff', strokeW: 2.2 })}><Plus size={14} />Pin icon</button>
    </div>
    <div><div className="mb-1 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-mute"><Users size={13} />LCL player photo</div>
      <input className="input !h-10" placeholder="Type a player name" value={q} onChange={e => setQ(e.target.value)} />
      {hits.map((p: any) => { const ph = playerPhoto(M, s09, p.key); return <button key={p.key} disabled={!ph} onClick={() => ph && add({ kind: 'image', name: p.name, src: ph, mode: 'cut', w: 520, h: 700, x: W / 2 - 260, y: 300, fadeBottom: .12, glow: '#f5b942', glowBlur: 24 })} className="mt-1 flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-card2 disabled:opacity-50"><span>{p.name}</span><span className="text-[11px] text-mute">{ph ? 'Add' : 'No photo'}</span></button>; })}
    </div>
    <div><div className="mb-1 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-mute"><Shield size={13} />Team crest</div>
      <div className="grid grid-cols-5 gap-1.5">{teams.map((t: any) => <button key={t.code} onClick={() => add({ kind: 'image', name: t.name + ' crest', src: crestSrc(M, t), fit: 'contain', w: 200, h: 200, x: W / 2 - 100, y: 500 })} className="rounded-lg border border-line px-1 py-1.5 text-[11px] font-bold hover:bg-card2">{t.code}</button>)}</div>
    </div>
  </div>;
}

function Props({ l, patch, uploadTo }: { l: Layer; patch: (ch: Partial<Layer>, edited?: boolean) => void; uploadTo: (fn: (u: string) => void) => void }) {
  const { M, s09 } = useData();
  const [q, setQ] = useState('');
  const hits = useMemo(() => { const s = q.trim().toLowerCase(); if (!M || s.length < 2) return []; return [...M.players.values()].filter((p: any) => p.name.toLowerCase().includes(s)).slice(0, 6); }, [M, q]);
  return <div className="space-y-3 p-3">
    <div className="flex items-center justify-between"><input className="input !h-9 !text-[13.5px] font-semibold" value={l.name} onChange={e => patch({ name: e.target.value })} /></div>
    {l.kind === 'text' && <>
      <Row label="Text"><textarea className="input h-20 py-2 !text-[15px]" value={l.text || ''} onChange={e => patch({ text: e.target.value }, true)} /></Row>
      <div className="grid grid-cols-2 gap-2">
        <Row label="Font"><select className="select h-9 w-full" value={l.font} onChange={e => patch({ font: e.target.value })}>{FONTS.map(f => <option key={f}>{f}</option>)}</select></Row>
        <Row label="Weight"><select className="select h-9 w-full" value={l.weight} onChange={e => patch({ weight: e.target.value })}>{['500', '600', '700', '800', 'normal', 'bold'].map(f => <option key={f}>{f}</option>)}</select></Row>
      </div>
      <Row label="Size"><Slider v={l.size || 60} min={10} max={300} on={v => patch({ size: v })} /></Row>
      <div className="grid grid-cols-2 gap-2"><Row label="Colour"><Color v={l.fill} on={v => patch({ fill: v, grad: null })} /></Row>
        <Row label="Align"><select className="select h-9 w-full" value={l.align} onChange={e => patch({ align: e.target.value as any })}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></Row></div>
      <Row label="Gradient fill"><div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2"><input type="checkbox" checked={!!l.grad} onChange={e => patch({ grad: e.target.checked ? ['#ffe08a', '#c8961e'] : null })} />{l.grad && <><Color v={l.grad[0]} on={v => patch({ grad: [v, l.grad![1]] })} /><Color v={l.grad[1]} on={v => patch({ grad: [l.grad![0], v] })} /></>}</div></Row>
      <Row label="Italic slant"><Slider v={l.skew || 0} min={-0.4} max={0.4} step={.01} on={v => patch({ skew: v })} /></Row>
      <Row label="Letter spacing"><Slider v={l.spacing || 0} min={-5} max={30} on={v => patch({ spacing: v })} /></Row>
      <Row label="Line height"><Slider v={l.lineH || 1} min={.7} max={2} step={.02} on={v => patch({ lineH: v })} /></Row>
      <Row label="Outline"><div className="grid grid-cols-2 gap-2"><Color v={l.stroke} on={v => patch({ stroke: v, strokeW: l.strokeW || 3 })} /><Slider v={l.stroke ? (l.strokeW || 0) : 0} min={0} max={16} on={v => patch({ strokeW: v, stroke: l.stroke || '#000000' })} /></div></Row>
    </>}
    {l.kind === 'image' && <>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-ghost btn-sm" onClick={() => uploadTo(u => patch({ src: u, crop: undefined }, true))}><ImagePlus size={14} />Replace photo</button>
        <button className="btn-ghost btn-sm" onClick={() => patch({ flip: !l.flip })}>Flip</button>
      </div>
      <Row label="Or pick an LCL player"><input className="input !h-9" placeholder="Player name" value={q} onChange={e => setQ(e.target.value)} />
        {hits.map((p: any) => { const ph = playerPhoto(M!, s09, p.key); return <button key={p.key} disabled={!ph} onClick={() => { if (ph) { patch({ src: ph, name: p.name, crop: undefined }, true); setQ(''); } }} className="mt-1 flex w-full justify-between rounded-lg px-2 py-1 text-[13px] hover:bg-card2 disabled:opacity-50"><span>{p.name}</span><span className="text-[11px] text-mute">{ph ? 'Use' : 'No photo'}</span></button>; })}</Row>
      {!String(l.src || '').startsWith('crest:') && l.mode !== 'round' && <Row label="Background"><div className="seg !flex">{([['cut', 'Remove'], ['fade', 'Soft fade'], ['orig', 'Original']] as const).map(([k, t]) => <button key={k} aria-pressed={(l.mode || 'orig') === k} onClick={() => patch({ mode: k })} className="!flex-1">{t}</button>)}</div>
        <p className="mt-1 text-[11px] text-mute">“Remove” cuts the player out automatically on this device. If an edge looks rough, use Soft fade.</p></Row>}
      <Row label="Zoom (crop)"><Slider v={l.crop?.z || 1} min={1} max={4} step={.05} on={v => patch({ crop: { z: v, ox: l.crop?.ox || 0, oy: l.crop?.oy || 0 } })} /></Row>
      <div className="grid grid-cols-2 gap-2"><Row label="Move photo ←→"><Slider v={l.crop?.ox || 0} min={-.5} max={.5} step={.01} on={v => patch({ crop: { z: l.crop?.z || 1, ox: v, oy: l.crop?.oy || 0 } })} /></Row>
        <Row label="Move photo ↑↓"><Slider v={l.crop?.oy || 0} min={-.5} max={.5} step={.01} on={v => patch({ crop: { z: l.crop?.z || 1, ox: l.crop?.ox || 0, oy: v } })} /></Row></div>
      <Row label="Brightness"><Slider v={l.bright || 0} min={-.5} max={.5} step={.01} on={v => patch({ bright: v })} /></Row>
      <Row label="Contrast"><Slider v={l.contrast || 0} min={-50} max={50} on={v => patch({ contrast: v })} /></Row>
      <Row label="Fade at bottom"><Slider v={l.fadeBottom || 0} min={0} max={.6} step={.01} on={v => patch({ fadeBottom: v })} /></Row>
    </>}
    {l.kind === 'proc' && <>
      {l.proc === 'bg' && <><Row label="Look"><select className="select h-9 w-full" value={l.p?.look} onChange={e => patch({ p: { ...l.p, look: e.target.value } })}>{['smoke', 'fire', 'lightning', 'gold', 'blackgold', 'stadium', 'redfire', 'royal', 'neon', 'future', 'movie', 'trophy', 'night', 'spot', 'minimal'].map(x => <option key={x}>{x}</option>)}</select></Row>
        <div className="grid grid-cols-2 gap-2"><Row label="Left colour"><Color v={l.p?.a} on={v => patch({ p: { ...l.p, a: v } })} /></Row><Row label="Right colour"><Color v={l.p?.b} on={v => patch({ p: { ...l.p, b: v } })} /></Row></div></>}
      {(l.proc === 'brush' || l.proc === 'swoosh' || l.proc === 'burst') && <Row label="Colour"><Color v={l.p?.color} on={v => patch({ p: { ...l.p, color: v } })} /></Row>}
      <button className="btn-ghost btn-sm w-full" onClick={() => patch({ p: { ...l.p, seed: Math.floor(Math.random() * 1e6) } })}><Shuffle size={14} />New variation</button>
    </>}
    {l.kind === 'rect' && <>
      <div className="grid grid-cols-2 gap-2"><Row label="Fill"><Color v={l.grad ? l.grad[0] : l.fill} on={v => patch({ fill: v, grad: null })} /></Row><Row label="Border"><Color v={l.stroke} on={v => patch({ stroke: v, strokeW: l.strokeW || 2 })} /></Row></div>
      <Row label="Border width"><Slider v={l.strokeW || 0} min={0} max={12} on={v => patch({ strokeW: v, stroke: l.stroke || '#f5c842' })} /></Row>
      <Row label="Rounded corners"><Slider v={l.radius || 0} min={0} max={80} on={v => patch({ radius: v })} /></Row>
    </>}
    {l.kind === 'path' && <div className="grid grid-cols-2 gap-2"><Row label="Line colour"><Color v={l.stroke} on={v => patch({ stroke: v })} /></Row><Row label="Fill"><Color v={l.fill} on={v => patch({ fill: v })} /></Row></div>}
    {l.kind !== 'proc' && <Row label={l.kind === 'image' ? 'Glow / rim light' : 'Glow / shadow'}><div className="grid grid-cols-[auto_1fr_1.4fr] items-center gap-2"><input type="checkbox" checked={!!l.glow} onChange={e => patch({ glow: e.target.checked ? '#f5b942' : null })} />{l.glow && <><Color v={l.glow} on={v => patch({ glow: v })} /><Slider v={l.glowBlur ?? 20} min={0} max={80} on={v => patch({ glowBlur: v })} /></>}</div></Row>}
    <Row label="Opacity"><Slider v={l.opacity ?? 1} min={0} max={1} step={.01} on={v => patch({ opacity: v })} /></Row>
    <Row label="Rotation"><Slider v={l.rot || 0} min={-180} max={180} on={v => patch({ rot: v })} /></Row>
  </div>;
}

function LayerList({ layers, sel, setSel, patch }: { layers: Layer[]; sel: string | null; setSel: (id: string) => void; patch: (id: string, ch: Partial<Layer>) => void }) {
  return <div className="divide-y divide-line/60">{[...layers].reverse().map(l => <div key={l.id} className={`flex items-center gap-2 px-3 py-2 text-[13px] ${sel === l.id ? 'bg-gold/10' : ''}`}>
    <button className="min-w-0 flex-1 truncate text-left" onClick={() => setSel(l.id)}>{l.name}</button>
    <button aria-label="Show or hide" onClick={() => patch(l.id, { hidden: !l.hidden })} className="text-mute">{l.hidden ? <EyeOff size={15} /> : <Eye size={15} />}</button>
    <button aria-label="Lock" onClick={() => patch(l.id, { locked: !l.locked })} className="text-mute">{l.locked ? <Lock size={15} className="text-gold" /> : <Unlock size={15} />}</button>
    <LayerMove id={l.id} />
  </div>)}</div>;
}
// order buttons talk to the editor through a small event (keeps the list simple)
function LayerMove({ id }: { id: string }) {
  return <span className="flex flex-col"><button aria-label="Bring forward" onClick={() => window.dispatchEvent(new CustomEvent('studio:move', { detail: { id, dir: 1 } }))}><ChevronUp size={13} /></button><button aria-label="Send back" onClick={() => window.dispatchEvent(new CustomEvent('studio:move', { detail: { id, dir: -1 } }))}><ChevronDown size={13} /></button></span>;
}

function ExportPanel({ busy, go }: { busy: boolean; go: (ratio: number, mime: string) => void }) {
  return <div className="space-y-2 p-3"><div className="text-[11.5px] font-semibold uppercase tracking-wider text-mute">Download</div>
    <div className="grid grid-cols-2 gap-2">
      <button className="btn-gold btn-sm" disabled={busy} onClick={() => go(1, 'image/png')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}PNG 1080</button>
      <button className="btn-ghost btn-sm" disabled={busy} onClick={() => go(1, 'image/jpeg')}>JPG 1080</button>
      <button className="btn-ghost btn-sm" disabled={busy} onClick={() => go(2, 'image/png')}>PNG 2× (2160)</button>
      <button className="btn-ghost btn-sm" disabled={busy} onClick={() => go(2, 'image/jpeg')}>JPG 2×</button>
    </div>
    <p className="text-[11px] text-mute">Hide the background layer first for a transparent PNG.</p></div>;
}

export async function shrinkFile(f: File, max = 1400): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That file is not a picture.')); i.src = url; });
    const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(f.type === 'image/png' ? 'image/png' : 'image/jpeg', .9);
  } finally { URL.revokeObjectURL(url); }
}
