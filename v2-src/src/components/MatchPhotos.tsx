import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Trash2, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useAuth } from '../lib/auth';
import { photos, useMediaUrls, type Photo } from '../lib/extras';
import { Empty } from './ui';

// Photos of one match. Admins add them (shrunk to 1600 px in the browser); every signed-in member can view them.
export default function MatchPhotos({ match }: { match: string }) {
  const { isAdmin } = useAuth();
  const [L, setL] = useState<Photo[] | null | undefined>(null), [busy, setBusy] = useState(''), [cap, setCap] = useState(''), [open, setOpen] = useState<number | null>(null), [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const load = () => photos.list(match).then(setL).catch(e => { setMsg(e.message); setL([]); });
  useEffect(() => { setL(null); load(); }, [match]);
  const U = useMediaUrls((L || []).map(p => p.path));
  const add = async (fs: File[]) => {
    setMsg('');
    for (let i = 0; i < fs.length; i++) { setBusy(`Adding ${i + 1} of ${fs.length}…`); try { await photos.add(match, fs[i], fs.length === 1 ? cap.trim() : ''); } catch (e: any) { setMsg(e.message); break; } }
    setBusy(''); setCap(''); await load();
  };
  useEffect(() => { if (open === null) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); if (e.key === 'ArrowRight') setOpen(o => o === null ? o : Math.min((L?.length || 1) - 1, o + 1)); if (e.key === 'ArrowLeft') setOpen(o => o === null ? o : Math.max(0, o - 1)); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [open, L]);
  if (L === undefined) return <Empty title="Photos are not set up yet" icon="📷">An admin needs to run the latest database update first.</Empty>;
  const cur = open !== null && L ? L[open] : null;
  return <div className="space-y-3">
    {isAdmin && <div className="card card-pad flex flex-wrap items-center gap-2">
      <input className="input min-w-0 flex-1" placeholder="Caption for one photo (optional)" maxLength={200} value={cap} onChange={e => setCap(e.target.value)} />
      <button className="btn-gold" disabled={!!busy} onClick={() => file.current?.click()}>{busy ? <><Loader2 size={15} className="animate-spin" />{busy}</> : <><ImagePlus size={16} />Add photos</>}</button>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) add(fs.slice(0, 30)); }} />
      <span className="w-full text-[11.5px] text-mute">Photos or screenshots, up to 30 per match. Only signed-in members can see them.</span>
    </div>}
    {msg && <div className="card card-pad text-[13px] text-red">{msg}</div>}
    {L === null ? <div className="card card-pad"><Loader2 className="animate-spin" /></div>
      : !L.length ? <Empty title="No photos for this match yet" icon="📷">{isAdmin ? 'Add the first photos above.' : 'Photos added by the admins will appear here.'}</Empty>
      : <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{L.map((p, i) => <button key={p.id} onClick={() => setOpen(i)} className="group relative overflow-hidden rounded-xl bg-card2 text-left">
          {U[p.path] ? <img src={U[p.path]} alt={p.caption || `Match photo ${i + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover transition group-hover:scale-[1.03]" /> : <div className="aspect-[4/3] w-full" />}
          {p.caption && <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-2 py-1 text-[11.5px] text-white">{p.caption}</span>}
        </button>)}</div>}
    {cur && createPortal(<div className="pt-safe fixed inset-0 z-[90] flex flex-col bg-black/95" onClick={() => setOpen(null)}>
      <div className="flex items-center justify-between p-3 text-white" onClick={e => e.stopPropagation()}>
        <span className="text-[13px] text-white/70">{(open ?? 0) + 1} / {L!.length}</span>
        <div className="flex gap-2">
          {isAdmin && <button className="grid h-10 w-10 place-items-center rounded-full bg-white/10" aria-label="Delete photo" onClick={async () => { if (!confirm('Delete this photo?')) return; try { await photos.remove(match, cur.id); setOpen(null); await load(); } catch (e: any) { setMsg(e.message); } }}><Trash2 size={18} /></button>}
          <button className="grid h-10 w-10 place-items-center rounded-full bg-white/10" aria-label="Close" onClick={() => setOpen(null)}><X size={20} /></button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2" onClick={e => e.stopPropagation()}>
        {U[cur.path] && <img src={U[cur.path]} alt={cur.caption || ''} className="max-h-full max-w-full rounded-lg object-contain" />}
        {open! > 0 && <button className="absolute left-2 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white" aria-label="Previous" onClick={() => setOpen(open! - 1)}><ChevronLeft /></button>}
        {open! < L!.length - 1 && <button className="absolute right-2 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white" aria-label="Next" onClick={() => setOpen(open! + 1)}><ChevronRight /></button>}
      </div>
      {cur.caption && <p className="p-4 text-center text-[14px] text-white" onClick={e => e.stopPropagation()}>{cur.caption}</p>}
    </div>, document.body)}
  </div>;
}
