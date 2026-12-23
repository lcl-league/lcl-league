import { useEffect, useMemo, useState } from 'react';
import { Eye, HeartHandshake, Pencil, Plus, Trash2, Tv } from 'lucide-react';
import { useData } from '../lib/data';
import { cleanUrl, community, platformOf, PLATFORM, THEMES, type Campaign, type Channel, type Theme } from '../lib/community';
import { CampaignDialog } from './Campaigns';
import { Section } from './ui';

// Admin: support campaigns (pop-up + floating button) and Family Corner channels.
export default function AdminCommunity() { return <div className="grid gap-5 xl:grid-cols-2"><CampaignsAdmin /><ChannelsAdmin /></div>; }

const toLocal = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const fromLocal = (v: string) => v ? new Date(v).toISOString() : '';
const SQL_NOTE = <p className="rounded-xl bg-card2 p-3 text-[12.5px] text-sub">To save changes, run <b className="text-ink">supabase/community.sql</b> once in Supabase → SQL Editor. Until then the site shows the current Nazriya campaign and the Family Corner starter list.</p>;
const BLANK: Partial<Campaign> = { show_days: null, title: '', body: '', lang: 'en', theme: 'pink', icon: '❤️', button_text: 'Subscribe & support ❤️', url: '', share_text: 'Share with friends', later_text: 'Maybe later', fab_label: '', popup: true, daily: true, active: true, sort: 0, starts_at: '', ends_at: '' };

function CampaignsAdmin() {
  const [rows, setRows] = useState<Campaign[] | null | undefined>(null), [n, setN] = useState(0), [f, setF] = useState<Partial<Campaign> | null>(null), [prev, setPrev] = useState<Campaign | null>(null), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { community.adminCampaigns().then(setRows).catch(e => { setRows([]); setMsg(e.message); }); }, [n]);
  const set = (k: keyof Campaign, v: any) => setF(x => ({ ...x, [k]: v }));
  const ok = f && (f.title || '').trim().length >= 2 && /^https?:\/\//i.test((f.url || '').trim()) && (f.button_text || '').trim();
  const save = async () => { if (!f) return; setBusy(true); setMsg(''); try { await community.saveCampaign({ ...f, url: cleanUrl(f.url || ''), starts_at: f.starts_at || '', ends_at: f.ends_at || '' }); setMsg('Campaign saved ✓ Members see it the next time they open the site.'); setF(null); setN(x => x + 1); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  const del = async (c: Campaign) => { if (!confirm(`Delete the campaign “${c.title.replace(/\n/g, ' ')}”? This cannot be undone.`)) return; try { await community.deleteCampaign(c.id); setN(x => x + 1); } catch (e: any) { setMsg(e.message); } };
  const toggle = async (c: Campaign) => { try { await community.saveCampaign({ ...c, active: !c.active, ends_at: c.ends_at || '' }); setN(x => x + 1); } catch (e: any) { setMsg(e.message); } };
  const now = Date.now();
  const state = (c: Campaign) => !c.active ? ['Off', 'text-mute'] : c.starts_at && Date.parse(c.starts_at) > now ? ['Scheduled', 'text-blue'] : c.ends_at && Date.parse(c.ends_at) <= now ? ['Ended', 'text-mute'] : ['Live', 'text-pitch'];
  return <Section title={<span className="flex items-center gap-2"><HeartHandshake size={18} className="text-gold" /> Support campaigns</span>} action={!f && rows !== undefined ? <button className="btn-gold btn-sm" onClick={() => { setF({ ...BLANK }); setMsg(''); }}><Plus size={15} /> New</button> : undefined}>
    <div className="card card-pad space-y-3">
      <p className="text-[12px] text-mute">A pop-up shown 3 seconds after sign-in (once a day or once only, never more than one campaign per visit), plus an optional floating button that reopens it any time. Good for supporting a player or friend, a charity drive or a big announcement.</p>
      {rows === undefined && SQL_NOTE}
      {f ? <div className="space-y-2.5 rounded-2xl border border-line p-3.5">
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">Language</span><select className="select h-11 w-full" value={f.lang} onChange={e => set('lang', e.target.value)}><option value="en">English</option><option value="ml">മലയാളം (Malayalam)</option></select></label>
          <label><span className="label">Colours</span><select className="select h-11 w-full" value={f.theme} onChange={e => set('theme', e.target.value as Theme)}>{Object.entries(THEMES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></label>
        </div>
        <div className="grid grid-cols-[80px_1fr] gap-2">
          <label><span className="label">Icon</span><input className="input h-11 text-center text-[18px]" maxLength={4} value={f.icon} onChange={e => set('icon', e.target.value)} /></label>
          <label><span className="label">Title (Enter = new line)</span><textarea className="input h-[70px] py-2" maxLength={200} value={f.title} onChange={e => set('title', e.target.value)} /></label>
        </div>
        <label className="block"><span className="label">Message</span><textarea className="input h-44 py-2.5 text-[13.5px]" maxLength={6000} value={f.body} onChange={e => set('body', e.target.value)} placeholder={'Dear LCL family,\n\nA few lines about why…\n\n- Subscribe to the channel\n- Share it with friends\n\n> A highlighted line'} /></label>
        <p className="-mt-1 text-[11.5px] text-mute">Empty line = new paragraph · <code>- </code> list item · <code>&gt; </code> highlighted line · <code># </code> coloured line · <code>~ </code> centred closing line · <code>**bold**</code></p>
        <label className="block"><span className="label">Link (YouTube, Instagram, website…)</span><input className="input h-11" type="url" value={f.url} onChange={e => set('url', e.target.value)} placeholder="https://youtube.com/@…" /></label>
        <div className="grid gap-2 sm:grid-cols-3">
          <label><span className="label">Main button</span><input className="input h-11" maxLength={60} value={f.button_text} onChange={e => set('button_text', e.target.value)} /></label>
          <label><span className="label">Share button (blank = none)</span><input className="input h-11" maxLength={60} value={f.share_text} onChange={e => set('share_text', e.target.value)} /></label>
          <label><span className="label">Close button</span><input className="input h-11" maxLength={40} value={f.later_text} onChange={e => set('later_text', e.target.value)} /></label>
        </div>
        <label className="block"><span className="label">Floating button label (blank = no floating button)</span><input className="input h-11" maxLength={40} value={f.fab_label} onChange={e => set('fab_label', e.target.value)} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">Start (optional)</span><input type="datetime-local" className="input h-11" value={toLocal(f.starts_at)} onChange={e => set('starts_at', fromLocal(e.target.value))} /></label>
          <label><span className="label">End (optional)</span><input type="datetime-local" className="input h-11" value={toLocal(f.ends_at)} onChange={e => set('ends_at', fromLocal(e.target.value))} /></label>
        </div>
        <label className="block"><span className="label">Days for each member (blank = no limit) — counted from the day they first see it</span><input className="input h-11 w-32" type="number" min={1} max={365} value={f.show_days ?? ''} onChange={e => set('show_days', e.target.value ? +e.target.value : null)} placeholder="e.g. 7" /></label>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-[13.5px]">
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.popup} onChange={e => set('popup', e.target.checked)} /> Pop up after sign-in</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.daily} onChange={e => set('daily', e.target.checked)} /> Once a day (off = only once)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.active !== false} onChange={e => set('active', e.target.checked)} /> On</label>
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1">
          <button className="btn-ghost btn-sm" onClick={() => setF(null)}>Cancel</button>
          <button className="btn-ghost btn-sm" disabled={!ok} onClick={() => setPrev({ ...(BLANK as Campaign), ...(f as Campaign), id: -9, url: cleanUrl(f.url || '') })}><Eye size={15} /> Preview</button>
          <button className="btn-gold btn-sm" disabled={!ok || busy || rows === undefined} onClick={save}>{busy ? 'Saving…' : f.id ? 'Save' : 'Publish'}</button>
        </div>
      </div> : rows === null ? <p className="text-[13px] text-mute">Loading…</p> : !rows?.length ? (rows !== undefined && <p className="text-[13px] text-mute">No campaigns yet.</p>) :
        <div className="space-y-2">{rows.map(c => { const [s, col] = state(c); return <div key={c.id} className="rounded-xl bg-card2 p-3">
          <div className="flex items-start gap-3"><span className="text-[22px] leading-none">{c.icon}</span>
            <div className="min-w-0 flex-1"><div className={`truncate font-semibold ${c.lang === 'ml' ? 'font-ml' : ''}`}>{c.title.replace(/\n/g, ' ')}</div>
              <div className="mt-0.5 text-[11.5px] text-mute"><b className={col}>{s}</b> · {c.popup ? (c.daily ? 'pop-up daily' : 'pop-up once') : 'no pop-up'}{c.fab_label ? ' · floating button' : ''}{c.show_days ? ` · ${c.show_days} days per member` : ''}{c.ends_at ? ` · until ${new Date(c.ends_at).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : ''}</div>
              <div className="mt-1 text-[12px] text-sub">👀 {c.views ?? 0} opened · 👉 {c.clicks ?? 0} tapped the link · 📤 {c.shares ?? 0} shared</div></div></div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button className="btn-ghost btn-sm" onClick={() => setPrev(c)}><Eye size={14} /> Preview</button>
            <button className="btn-ghost btn-sm" onClick={() => { setF({ ...c }); setMsg(''); }}><Pencil size={14} /> Edit</button>
            <button className="btn-ghost btn-sm" onClick={() => toggle(c)}>{c.active ? 'Turn off' : 'Turn on'}</button>
            <button className="btn-ghost btn-sm text-red" onClick={() => del(c)} aria-label="Delete"><Trash2 size={14} /></button>
          </div></div>; })}</div>}
      {msg && <p className="text-center text-[13px] text-gold">{msg}</p>}
    </div>
    {prev && <CampaignDialog c={prev} onClose={() => setPrev(null)} />}
  </Section>;
}

const CBLANK: Partial<Channel> = { name: '', relation: 'player', player_name: '', team: '', note: '', about: '', url: '', sort: 0, active: true };
function ChannelsAdmin() {
  const { M } = useData();
  const [rows, setRows] = useState<Channel[] | null | undefined>(null), [n, setN] = useState(0), [f, setF] = useState<Partial<Channel> | null>(null), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { community.adminChannels().then(setRows).catch(e => { setRows([]); setMsg(e.message); }); }, [n]);
  const names = useMemo(() => M ? [...M.players.values()].filter((p: any) => p.matches.length).map((p: any) => p.name).sort() : [], [M]);
  const set = (k: keyof Channel, v: any) => setF(x => ({ ...x, [k]: v }));
  const ok = f && (f.name || '').trim().length >= 2 && /^https?:\/\//i.test((f.url || '').trim());
  const save = async () => { if (!f) return; setBusy(true); setMsg(''); try { await community.saveChannel({ ...f, url: cleanUrl(f.url || ''), player_name: f.relation === 'player' ? (f.player_name || f.name) : '' }); setMsg('Saved ✓'); setF(null); setN(x => x + 1); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  const del = async (c: Channel) => { if (!confirm(`Remove ${c.name} from the Family Corner?`)) return; try { await community.deleteChannel(c.id); setN(x => x + 1); } catch (e: any) { setMsg(e.message); } };
  return <Section title={<span className="flex items-center gap-2"><Tv size={18} className="text-gold" /> Family Corner channels</span>} action={!f && rows !== undefined ? <button className="btn-gold btn-sm" onClick={() => { setF({ ...CBLANK }); setMsg(''); }}><Plus size={15} /> Add</button> : undefined}>
    <div className="card card-pad space-y-3">
      <p className="text-[12px] text-mute">YouTube, Instagram and other channels of our players, their families and friends, shown on the <a href="#/family" className="text-gold">Family Corner</a> page.</p>
      {rows === undefined && SQL_NOTE}
      {f ? <div className="space-y-2.5 rounded-2xl border border-line p-3.5">
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">Name</span><input className="input h-11" maxLength={80} value={f.name} onChange={e => set('name', e.target.value)} /></label>
          <label><span className="label">Who</span><select className="select h-11 w-full" value={f.relation} onChange={e => set('relation', e.target.value)}><option value="player">LCL player</option><option value="family">LCL family</option><option value="friend">Friend of LCL</option></select></label>
        </div>
        {f.relation === 'player' && <div className="grid grid-cols-2 gap-2">
          <label><span className="label">LCL player (for photo & page)</span><input className="input h-11" list="cm-players" value={f.player_name} onChange={e => set('player_name', e.target.value)} placeholder={f.name} /><datalist id="cm-players">{names.map(x => <option key={x} value={x} />)}</datalist></label>
          <label><span className="label">Team (optional)</span><input className="input h-11" maxLength={20} value={f.team} onChange={e => set('team', e.target.value)} placeholder="KKR" /></label>
        </div>}
        <label className="block"><span className="label">Short note (optional)</span><input className="input h-11" maxLength={60} value={f.note} onChange={e => set('note', e.target.value)} placeholder="e.g. Friend of Anson" /></label>
        <label className="block"><span className="label">About (optional)</span><textarea className="input h-20 py-2" maxLength={600} value={f.about} onChange={e => set('about', e.target.value)} /></label>
        <label className="block"><span className="label">Channel link</span><input className="input h-11" type="url" value={f.url} onChange={e => set('url', e.target.value)} placeholder="https://youtube.com/@… or https://instagram.com/…" /></label>
        <div className="flex items-center justify-between gap-3 text-[13.5px]"><label className="flex items-center gap-2"><input type="checkbox" checked={f.active !== false} onChange={e => set('active', e.target.checked)} /> Show on the page</label>
          <label className="flex items-center gap-2">Order <input className="input h-9 w-16" type="number" value={f.sort ?? 0} onChange={e => set('sort', +e.target.value)} /></label></div>
        <div className="grid grid-cols-2 gap-2"><button className="btn-ghost btn-sm" onClick={() => setF(null)}>Cancel</button><button className="btn-gold btn-sm" disabled={!ok || busy || rows === undefined} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></div>
      </div> : rows === null ? <p className="text-[13px] text-mute">Loading…</p> :
        <div className="space-y-2">{(rows || []).map(c => <div key={c.id} className="flex items-center gap-3 rounded-xl bg-card2 p-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: PLATFORM[platformOf(c.url)].bg }}>{PLATFORM[platformOf(c.url)].name.slice(0, 2)}</span>
          <div className="min-w-0 flex-1"><div className="truncate font-semibold">{c.name}{c.active === false && <span className="ml-1.5 text-[11px] text-mute">(hidden)</span>}</div><div className="truncate text-[11.5px] text-mute">{c.relation === 'player' ? 'LCL player' : c.relation === 'family' ? 'LCL family' : 'Friend'}{c.team ? ` · ${c.team}` : ''}{c.note ? ` · ${c.note}` : ''}</div></div>
          <button className="btn-ghost btn-sm" onClick={() => { setF({ ...c }); setMsg(''); }} aria-label="Edit"><Pencil size={14} /></button>
          <button className="btn-ghost btn-sm text-red" onClick={() => del(c)} aria-label="Remove"><Trash2 size={14} /></button>
        </div>)}{!rows?.length && rows !== undefined && <p className="text-[13px] text-mute">No channels yet.</p>}</div>}
      {msg && <p className="text-center text-[13px] text-gold">{msg}</p>}
    </div>
  </Section>;
}
