import { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Section } from './ui';
import { SPOTS, sponsors, useMediaUrls, useSponsors, type Sponsor } from '../lib/extras';

// "Supported by" logos for one place on the website (home, quiz, auction). Shows nothing when there are no sponsors.
export function SponsorStrip({ spot, dark = false, className = '', size = 34 }: { spot: string; dark?: boolean; className?: string; size?: number }) {
  const L = useSponsors(spot); const U = useMediaUrls(L.map(s => s.logo_path));
  if (!L.length) return null;
  return <div className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-2 ${className}`}>
    <span className={`text-[10px] font-bold uppercase tracking-[.18em] ${dark ? 'text-white/60' : 'text-mute'}`}>Supported by</span>
    {L.map(s => { const img = U[s.logo_path!] ? <img src={U[s.logo_path!]} alt={s.name} title={s.name} style={{ height: size }} className="w-auto max-w-[140px] object-contain" /> : <span className="text-[12px] font-semibold">{s.name}</span>;
      return s.link ? <a key={s.id} href={s.link} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white/90 px-2 py-1">{img}</a> : <span key={s.id} className="rounded-lg bg-white/90 px-2 py-1">{img}</span>; })}
  </div>;
}

const blank = (): Partial<Sponsor> => ({ name: '', link: '', logo_path: null, spots: SPOTS.map(s => s[0]), active: true, starts_on: '', ends_on: '', sort: 0 });

export function AdminSponsors() {
  const [L, setL] = useState<Sponsor[] | null | undefined>(null), [ed, setEd] = useState<Partial<Sponsor> | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const load = () => sponsors.all().then(setL).catch(e => { setMsg(e.message); setL([]); });
  useEffect(() => { load(); }, []);
  const U = useMediaUrls([...(L || []).map(s => s.logo_path), ed?.logo_path]);
  const run = async (f: () => Promise<any>, done = '') => { setBusy(true); setMsg(''); try { await f(); if (done) setMsg(done); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  if (L === undefined) return <Section title="🤝 Sponsors" eyebrow="Admins"><div className="card card-pad text-[13px] text-mute">Sponsors are not set up yet. Run <b>dec23_extras.sql</b> in Supabase first.</div></Section>;
  const today = new Date().toISOString().slice(0, 10);
  return <Section title="🤝 Sponsors" eyebrow="Logos on posters, auction TV, Quiz Night and Home" action={!ed && <button className="btn-gold btn-sm whitespace-nowrap" onClick={() => setEd(blank())}><Plus size={15} />Add</button>}>
    <div className="card divide-y divide-line/70">
      {ed && <div className="space-y-3 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">Sponsor name</span><input className="input" value={ed.name || ''} maxLength={80} onChange={e => setEd({ ...ed, name: e.target.value })} /></label>
          <label><span className="label">Website (optional)</span><input className="input" placeholder="https://" value={ed.link || ''} onChange={e => setEd({ ...ed, link: e.target.value })} /></label>
        </div>
        <div className="flex items-center gap-3">
          <div className="grid h-16 w-32 place-items-center rounded-xl border border-line bg-white">{ed.logo_path && U[ed.logo_path] ? <img src={U[ed.logo_path]} alt="" className="max-h-14 max-w-[120px] object-contain" /> : <span className="text-[11px] text-[#667]">No logo</span>}</div>
          <button className="btn-ghost btn-sm" disabled={busy} onClick={() => file.current?.click()}>{busy ? <Loader2 size={14} className="animate-spin" /> : null}Choose logo</button>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(async () => { const p = await sponsors.logo(f); setEd(x => ({ ...x!, logo_path: p })); }); }} />
          <span className="text-[11.5px] text-mute">PNG with a clear background looks best.</span>
        </div>
        <div><span className="label">Show on</span><div className="flex flex-wrap gap-2">{SPOTS.map(([k, l]) => { const on = ed.spots?.includes(k); return <button key={k} type="button" onClick={() => setEd({ ...ed, spots: on ? ed.spots!.filter(x => x !== k) : [...(ed.spots || []), k] })} className={`chip !h-9 ${on ? '!border-gold !bg-gold/15 !text-gold' : ''}`}>{on ? '✓ ' : ''}{l}</button>; })}</div></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label><span className="label">From (optional)</span><input type="date" className="input" value={ed.starts_on || ''} onChange={e => setEd({ ...ed, starts_on: e.target.value })} /></label>
          <label><span className="label">Until (optional)</span><input type="date" className="input" value={ed.ends_on || ''} onChange={e => setEd({ ...ed, ends_on: e.target.value })} /></label>
          <label><span className="label">Order</span><input type="number" className="input" value={ed.sort ?? 0} onChange={e => setEd({ ...ed, sort: +e.target.value || 0 })} /></label>
        </div>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={ed.active !== false} onChange={e => setEd({ ...ed, active: e.target.checked })} /> Showing</label>
        <div className="flex gap-2"><button className="btn-gold" disabled={busy || !(ed.name || '').trim()} onClick={() => run(async () => { await sponsors.save(ed); setEd(null); await load(); }, 'Saved.')}>Save</button><button className="btn-ghost" onClick={() => setEd(null)}>Cancel</button></div>
      </div>}
      {L === null ? <div className="p-4"><Loader2 className="animate-spin" /></div> : !L.length && !ed ? <div className="p-4 text-[13px] text-mute">No sponsors yet. Their logos appear with a small “Supported by” label — never inside the games.</div>
        : L.map(s => { const on = s.active !== false && (!s.starts_on || s.starts_on <= today) && (!s.ends_on || s.ends_on >= today);
          return <div key={s.id} className="flex items-center gap-3 p-3">
            <div className="grid h-12 w-24 shrink-0 place-items-center rounded-lg bg-white">{s.logo_path && U[s.logo_path] ? <img src={U[s.logo_path]} alt="" className="max-h-10 max-w-[88px] object-contain" /> : <span className="text-[10px] text-[#667]">No logo</span>}</div>
            <div className="min-w-0 flex-1"><b className="block truncate text-[14px]">{s.name}</b><span className="block truncate text-[11.5px] text-mute">{on ? '● Showing' : '○ Not showing'} · {SPOTS.filter(([k]) => s.spots?.includes(k)).map(x => x[1]).join(', ') || 'nowhere'}{s.ends_on ? ` · until ${s.ends_on}` : ''}</span></div>
            <button className="btn-ghost btn-sm" onClick={() => setEd({ ...s, starts_on: s.starts_on || '', ends_on: s.ends_on || '' })}>Edit</button>
            <button className="btn-ghost btn-sm text-red" aria-label={`Remove ${s.name}`} disabled={busy} onClick={() => { if (confirm(`Remove ${s.name}?`)) run(async () => { await sponsors.remove(s.id); await load(); }); }}><Trash2 size={15} /></button>
          </div>; })}
      {msg && <div className="p-3 text-[12.5px] text-sub">{msg}</div>}
    </div>
  </Section>;
}
