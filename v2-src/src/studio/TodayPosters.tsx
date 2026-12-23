import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Loader2, Pencil, Share2, Sparkles, RefreshCw } from 'lucide-react';
import { useData } from '../lib/data';
import { Section } from '../components/ui';
import { renderProject, W, H, type Project } from './model';
import { buildPoster, s09Squad, matchNumber, fmtTime, sponsorLayers, type Meta } from './templates';
import { sponsorLogosData } from '../lib/extras';
import { store, favs, lastUsed } from './store';
import './segment';

// Today's match posters: made automatically for every match of the day (India date), saved in My Creations,
// ready to download or share. Re-made only when asked, so edits you make in the editor are kept.
const istDay = (d = new Date()) => new Date(+d + 5.5 * 36e5).toISOString().slice(0, 10);

export default function TodayPosters({ compact = false }: { compact?: boolean }) {
  const { M, s09, fixtures } = useData();
  const today = istDay();
  const list = useMemo(() => fixtures.filter((f: any) => f.start && istDay(f.start) === today && (f.status === 'upcoming' || f.status === 'awaiting')).sort((a: any, b: any) => +a.start - +b.start), [fixtures, today]);
  const [items, setItems] = useState<Record<string, { p: Project; url: string } | 'busy' | 'error'>>({});
  const [msg, setMsg] = useState('');

  const make = async (f: any, force = false) => {
    if (!M) return;
    const id = `auto-${today}-${f.id}`.replace(/[^\w-]/g, '');
    setItems(s => ({ ...s, [f.id]: 'busy' }));
    try {
      let p = force ? undefined : await store.get(id);
      if (!p) {
        const best = (sq: any[]) => (sq.find(x => x.captain && x.photo) || sq.find(x => x.photo) || sq[0])?.key;
        const meta: Meta = { cat: 'matchday', style: favs.get()[0] || 'broadcast', seed: 7, tour: f.T?.key, fixture: f.id,
          pa: best(s09Squad(s09, M, f.A)), pb: best(s09Squad(s09, M, f.B)), matchNo: matchNumber(M, fixtures, f), time: fmtTime(f),
          venue: lastUsed.get('venue', 'LCL Stadium').toUpperCase(), umpire: f.umpire || '', mode: 'cut' };
        p = { id, name: `${f.A.code} v ${f.B.code} · Match day ${today.slice(8)}/${today.slice(5, 7)}`, w: W, h: H, layers: [...buildPoster(M, s09, fixtures, meta), ...sponsorLayers(await sponsorLogosData('posters').catch(() => []))], meta, updated: Date.now() };
        p.thumb = await renderProject(p, .28, 'image/jpeg', .8);
        await store.put(p);
      }
      const url = await renderProject(p, .5, 'image/jpeg', .85);
      setItems(s => ({ ...s, [f.id]: { p: p!, url } }));
    } catch { setItems(s => ({ ...s, [f.id]: 'error' })); }
  };
  useEffect(() => { if (M) (async () => { for (const f of list) await make(f); })(); }, [M, list.map((f: any) => f.id).join()]);

  const file = async (p: Project) => {
    const url = await renderProject(p, 1, 'image/png');
    const blob = await (await fetch(url)).blob();
    return new File([blob], `${p.name.replace(/[^\w\s-]/g, '').trim()}.png`, { type: 'image/png' });
  };
  const download = async (p: Project) => { const f = await file(p); const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const share = async (p: Project) => {
    const f = await file(p);
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], text: '🏏 Today in LCL Season 9 — ' + p.name.split(' · ')[0] }); } catch { /* closed */ } }
    else { await download(p); setMsg('Sharing pictures isn’t supported in this browser — the poster was downloaded instead.'); }
  };

  if (!M || !list.length) return compact ? null : <Section title="Today's match posters" eyebrow="Automatic"><div className="card card-pad text-[13.5px] text-mute">No LCL match today. Posters appear here automatically on match days.</div></Section>;
  return <Section title="Today's match posters" eyebrow={`Automatic · ${list.length} match${list.length > 1 ? 'es' : ''} today`}>
    <div className={`grid gap-3 ${list.length > 1 ? 'grid-cols-2' : 'grid-cols-1 max-w-sm'} ${compact ? 'lg:max-w-2xl' : 'lg:grid-cols-4'}`}>{list.map((f: any) => { const it = items[f.id]; return <div key={f.id} className="card overflow-hidden">
      {it && typeof it === 'object' ? <img src={it.url} alt={`${f.A.name} v ${f.B.name} poster`} className="aspect-[4/5] w-full object-cover" />
        : <div className="grid aspect-[4/5] w-full place-items-center bg-card2 text-center text-[12px] text-mute">{it === 'error' ? 'Could not make this poster.' : <span><Loader2 className="mx-auto mb-1 animate-spin" size={18} />Making the poster…</span>}</div>}
      <div className="space-y-2 p-2.5">
        <div className="truncate text-[13px] font-semibold">{f.A.code} v {f.B.code} <span className="font-normal text-mute">· {fmtTime(f)}</span></div>
        {it && typeof it === 'object' && <div className="grid grid-cols-2 gap-1.5">
          <button className="btn-gold btn-sm !px-2" onClick={() => share(it.p)}><Share2 size={14} />Share</button>
          <button className="btn-ghost btn-sm !px-2" onClick={() => download(it.p)}><Download size={14} />PNG</button>
          <Link className="btn-ghost btn-sm !px-2" to={'/studio/' + it.p.id}><Pencil size={14} />Edit</Link>
          <button className="btn-ghost btn-sm !px-2" title="Make it again from the latest data" onClick={() => make(f, true)}><RefreshCw size={14} />Remake</button>
        </div>}
      </div>
    </div>; })}</div>
    <p className="flex gap-1.5 text-[12px] text-mute"><Sparkles size={14} className="shrink-0 text-gold" />Made from today’s fixtures with each team’s captain photo. Edit to change players or style — your edits are saved.</p>
    {msg && <p className="text-[12px] text-mute">{msg}</p>}
  </Section>;
}
