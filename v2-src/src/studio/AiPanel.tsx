import { useEffect, useState } from 'react';
import { Sparkles, Wand2, Loader2, RefreshCw, Check, Settings2 } from 'lucide-react';
import { aiQuota, aiGenerate, enhancePrompt, AI_LOOKS, aiAdmin, type Quota } from './ai';
import { useAuth } from '../lib/auth';
import { dfmt } from '../lib/format';

// Create with AI: describe a background, generate 1 or 3, apply one to the poster
export function AiPanel({ teams, onApply }: { teams?: { a?: string; b?: string }; onApply?: (src: string) => void }) {
  const [q, setQ] = useState<Quota | undefined | 'loading'>('loading');
  const [prompt, setPrompt] = useState(''), [look, setLook] = useState(AI_LOOKS[0][0]), [quality, setQuality] = useState('medium');
  const [busy, setBusy] = useState(0), [err, setErr] = useState(''), [imgs, setImgs] = useState<string[]>([]), [last, setLast] = useState<{ p: string; n: number } | null>(null), [applied, setApplied] = useState(-1);
  useEffect(() => { aiQuota().then(setQ).catch(() => setQ(null)); }, []);
  if (q === 'loading') return <div className="p-3"><Loader2 className="animate-spin" size={16} /></div>;
  if (q === undefined) return <Note>AI backgrounds aren’t switched on yet. An admin needs to finish the one-time setup (OpenAI account and server settings). Until then, use the built-in backgrounds and styles.</Note>;
  if (!q || !q.allowed) return <Note>AI backgrounds are for LCL admins at the moment. Every built-in style and background is available to you.</Note>;
  const left = Math.max(0, q.limit - q.used);
  const go = async (n: number, p = prompt) => {
    const text = (p || '').trim().length >= 8 ? p : enhancePrompt(p, { ...teams, look });
    setBusy(n); setErr(''); setApplied(-1);
    try { const r = await aiGenerate(text, n, quality); setImgs(r.images); setLast({ p: text, n }); if (r.used != null) setQ({ ...q, used: r.used }); else setQ({ ...q, used: q.used + r.images.length }); }
    catch (e: any) { setErr(e.message || 'Something went wrong.'); } finally { setBusy(0); }
  };
  const order = ['low', 'medium', 'high'], maxI = order.indexOf(q.max_quality);
  return <div className="space-y-3 p-3">
    <div className="flex items-center justify-between text-[12px]"><span className="flex items-center gap-1.5 font-semibold text-gold"><Sparkles size={14} />Create with AI</span><span className="text-mute">{left} of {q.limit} left today</span></div>
    <textarea className="input h-24 py-2 !text-[14px]" placeholder="Describe the background, e.g. blue lightning on the left, orange fire on the right, packed stadium at night" value={prompt} onChange={e => setPrompt(e.target.value)} maxLength={1200} />
    <div className="flex flex-wrap gap-1.5">{AI_LOOKS.map(([k]) => <button key={k} onClick={() => setLook(k)} className={`chip !h-8 !px-2.5 !text-[12px] ${look === k ? '!bg-gold !text-[#1a1203] !border-gold' : ''}`}>{k}</button>)}</div>
    <button className="btn-ghost btn-sm w-full" onClick={() => setPrompt(enhancePrompt(prompt, { ...teams, look }))}><Wand2 size={14} />Enhance my prompt</button>
    <label className="block"><span className="mb-1 block text-[11.5px] font-semibold uppercase tracking-wider text-mute">Quality</span>
      <select className="select h-9 w-full" value={quality} onChange={e => setQuality(e.target.value)}>{order.map((o, i) => <option key={o} value={o} disabled={i > maxI}>{o === 'low' ? 'Draft (fast, cheapest)' : o === 'medium' ? 'Standard' : 'Best (slowest)'}</option>)}</select></label>
    <div className="grid grid-cols-2 gap-2">
      <button className="btn-gold btn-sm" disabled={!!busy || left < 1} onClick={() => go(1)}>{busy === 1 ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}Generate background</button>
      <button className="btn-ghost btn-sm" disabled={!!busy || left < 3} onClick={() => go(3)}>{busy === 3 ? <Loader2 size={14} className="animate-spin" /> : null}3 variations</button>
    </div>
    {busy > 0 && <p className="text-[12px] text-mute">Creating {busy === 1 ? 'your background' : '3 backgrounds'}… this usually takes 20–60 seconds.</p>}
    {err && <p className="rounded-lg border border-red/40 bg-red/10 px-2.5 py-2 text-[12.5px]">{err}</p>}
    {imgs.length > 0 && <div className="space-y-2">
      <div className={`grid gap-2 ${imgs.length > 1 ? 'grid-cols-3' : 'grid-cols-1'}`}>{imgs.map((s, i) => <div key={i} className="relative"><img src={s} alt="" className="aspect-[2/3] w-full rounded-lg object-cover" />
        {onApply && <button className="btn-gold btn-sm absolute inset-x-1 bottom-1 !h-8 !text-[12px]" onClick={() => { onApply(s); setApplied(i); }}>{applied === i ? <><Check size={13} />Applied</> : 'Apply to poster'}</button>}</div>)}</div>
      {last && <button className="btn-ghost btn-sm w-full" disabled={!!busy} onClick={() => go(last.n, last.p)}><RefreshCw size={14} />Regenerate</button>}
    </div>}
    <p className="text-[11px] text-mute">AI makes the background only. Player photos, crests and match details stay real and editable.</p>
  </div>;
}
const Note = ({ children }: { children: React.ReactNode }) => <p className="flex gap-2 p-3 text-[13px] text-sub"><Sparkles size={16} className="mt-0.5 shrink-0 text-gold" /><span>{children}</span></p>;

// Studio admin: switch AI on/off, who may use it, limits, usage and estimated spend
export function AiAdmin() {
  const { isAdmin } = useAuth();
  const [s, setS] = useState<any>(null), [err, setErr] = useState(''), [saved, setSaved] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { if (isAdmin) aiAdmin.get().then(setS).catch(e => setErr(/function|schema/i.test(e.message) ? 'setup' : e.message)); }, [isAdmin]);
  if (!isAdmin) return null;
  if (err === 'setup') return <div className="card card-pad text-[13.5px]"><b>Studio admin:</b> run <b>supabase/ai_studio.sql</b> in Supabase to turn on AI settings and usage tracking.</div>;
  if (!s) return err ? <div className="card card-pad text-[13px]">{err}</div> : null;
  const save = async () => { setBusy(true); setSaved(false); try { await aiAdmin.set(s); setSaved(true); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return <div className="card card-pad space-y-3">
    <div className="flex items-center gap-2 font-semibold"><Settings2 size={16} className="text-gold" />AI settings (admins only)</div>
    <div className="grid gap-3 sm:grid-cols-4">
      <label className="flex items-center gap-2 text-[13.5px]"><input type="checkbox" checked={s.enabled} onChange={e => setS({ ...s, enabled: e.target.checked })} />AI switched on</label>
      <label className="block"><span className="label">Who can use it</span><select className="select h-10 w-full" value={s.who} onChange={e => setS({ ...s, who: e.target.value })}><option value="admins">Admins only</option><option value="all">All members</option></select></label>
      <label className="block"><span className="label">Images per person per day</span><input type="number" min={0} max={500} className="input !h-10" value={s.daily_limit} onChange={e => setS({ ...s, daily_limit: Math.max(0, Math.min(500, +e.target.value || 0)) })} /></label>
      <label className="block"><span className="label">Highest quality</span><select className="select h-10 w-full" value={s.max_quality} onChange={e => setS({ ...s, max_quality: e.target.value })}><option value="low">Draft</option><option value="medium">Standard</option><option value="high">Best</option></select></label>
    </div>
    <div className="flex flex-wrap items-center gap-3"><button className="btn-gold btn-sm" disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save settings</button>{saved && <span className="text-[12.5px] text-pitch">Saved.</span>}
      <span className="text-[12.5px] text-mute">Today: {s.today} images · This month: {s.month} images · about ${Number(s.month_cost || 0).toFixed(2)}</span></div>
    {s.recent?.length > 0 && <div className="divide-y divide-line/60 rounded-xl border border-line text-[12.5px]">{s.recent.slice(0, 8).map((r: any, i: number) => <div key={i} className="flex gap-2 px-3 py-1.5"><span className="w-28 shrink-0 text-mute">{dfmt(r.at)}</span><span className="w-24 shrink-0 truncate">{r.full_name || '—'}</span><span className="min-w-0 flex-1 truncate text-sub">{r.ok ? `${r.n} × ${r.quality}` : `failed: ${r.error}`} · {r.prompt}</span></div>)}</div>}
  </div>;
}
