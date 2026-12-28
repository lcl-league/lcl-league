import { useEffect, useMemo, useState } from 'react';
import { Loader2, Lock, Unlock } from 'lucide-react';
import { useData } from '../lib/data';
import { api } from '../lib/supabase';
import { toursByDate } from '../lib/hooks';
import { dfmt } from '../lib/format';
import { locks, site, useLocks } from '../lib/extras';
import { Section } from './ui';

// Season lock: a locked season's scorecards can no longer be changed by uploads; the scorecard job keeps a permanent copy.
export function SeasonLocks({ head }: { head: boolean }) {
  const { M } = useData(); const { L, load } = useLocks(); const [busy, setBusy] = useState(''), [msg, setMsg] = useState(''), [all, setAll] = useState(false);
  const rows = useMemo(() => {
    if (!M) return [];
    const now = Date.now();
    return toursByDate(M).map((t: any) => {
      const ms = M.matches.filter((m: any) => m._tour === t && !m.lite);
      const last = ms.length ? ms[ms.length - 1].date : null;
      const raws = [...new Set(ms.map((m: any) => m.tournament).filter(Boolean))] as string[];
      const done = !!t._champ || (last && now - Date.parse(last) > 30 * 864e5);
      return { t, ms, last, raws, done };
    }).filter(r => r.ms.length && r.raws.length);
  }, [M]);
  const locked = new Map((L || []).map(x => [x.tour_key, x]));
  const shown = rows.filter(r => all || locked.has(r.t.key) || (r.done && /LCL|legendary/i.test(r.t.name)));
  const run = async (k: string, f: () => Promise<any>) => { setBusy(k); setMsg(''); try { await f(); await load(); } catch (e: any) { setMsg(e.message); } setBusy(''); };
  return <Section title="🔒 Season lock" eyebrow="Protect finished seasons" action={<button className="btn-ghost btn-sm" onClick={() => setAll(!all)}>{all ? 'LCL seasons only' : 'Show all tournaments'}</button>}>
    <div className="card divide-y divide-line/70">
      <p className="p-3 text-[12.5px] text-sub">A locked season keeps its scorecards exactly as they are: new uploads can't add, replace or remove its matches, and the website keeps a permanent copy. Only the head admin can unlock.</p>
      {L === null ? <div className="p-4"><Loader2 className="animate-spin" /></div> : !shown.length ? <div className="p-4 text-[13px] text-mute">No finished seasons to lock yet.</div>
        : shown.map(r => { const lk = locked.get(r.t.key); return <div key={r.t.key} className="flex items-center gap-3 p-3">
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${lk ? 'bg-pitch/15 text-pitch' : 'bg-card2 text-mute'}`}>{lk ? <Lock size={17} /> : <Unlock size={17} />}</span>
          <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{r.t.name}</b><span className="block truncate text-[11.5px] text-mute">{r.ms.length} scorecards · last {r.last ? dfmt(r.last) : '–'}{lk ? ` · locked ${dfmt(lk.locked_at, false)}` : r.done ? '' : ' · still running'}</span></span>
          {lk ? head && <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => { if (confirm(`Unlock ${r.t.name}? New uploads could then change its records.`)) run(r.t.key, () => locks.unlock(r.t.key)); }}>{busy === r.t.key ? <Loader2 size={14} className="animate-spin" /> : 'Unlock'}</button>
            : <button className="btn-gold btn-sm" disabled={!!busy || !r.done} title={r.done ? '' : 'Lock a season once it has finished'} onClick={() => { if (confirm(`Lock ${r.t.name} (${r.ms.length} scorecards)? Its records can then no longer change.`)) run(r.t.key, () => locks.lock(r.t.key, r.t.name, r.raws, r.ms.length)); }}>{busy === r.t.key ? <Loader2 size={14} className="animate-spin" /> : 'Lock'}</button>}
        </div>; })}
      {msg && <div className="p-3 text-[12.5px] text-red">{msg}</div>}
    </div>
  </Section>;
}

// Next season date and note, shown on Home between seasons
export function NextSeason() {
  const [d, setD] = useState(''), [note, setNote] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { site.get().then(x => { if (x) { setD(x.next_season_on || ''); setNote(x.next_season_note || ''); } }); }, []);
  return <Section title="📅 Next season" eyebrow="Shown on Home between seasons">
    <div className="card card-pad space-y-3">
      <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
        <label><span className="label">Starts on</span><input type="date" className="input" value={d} onChange={e => setD(e.target.value)} /></label>
        <label><span className="label">Note for fans (optional)</span><input className="input" maxLength={200} placeholder="e.g. Auction in January, registrations open soon" value={note} onChange={e => setNote(e.target.value)} /></label>
      </div>
      <div className="flex items-center gap-3"><button className="btn-gold" disabled={busy} onClick={async () => { setBusy(true); setMsg(''); try { await site.set(d || null, note); setMsg('Saved.'); } catch (e: any) { setMsg(e.message); } setBusy(false); }}>Save</button>{msg && <span className="text-[12.5px] text-sub">{msg}</span>}</div>
      <p className="text-[11.5px] text-mute">Home switches to the off-season view by itself when no match is coming in the next 3 weeks and none was played in the last 2 weeks.</p>
    </div>
  </Section>;
}

// Weekly backup: every Sunday early morning (India time) a full copy of the website's Supabase tables is kept; the last 5 copies stay.
export function BackupCard() {
  const [st, setSt] = useState<Awaited<ReturnType<typeof api.backupStatus>> | null>(null), [busy, setBusy] = useState(''), [msg, setMsg] = useState('');
  const load = () => api.backupStatus().then(setSt).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const when = (t: string) => new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const now = async () => { setBusy('now'); setMsg(''); try { setMsg('✓ ' + await api.backupNow()); load(); } catch (e: any) { setMsg(e.message); } setBusy(''); };
  const dl = async (tag: string) => {
    setBusy(tag); setMsg('');
    try { const d = await api.backupDownload(tag); const b = new Blob([JSON.stringify(d)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `LCL backup ${tag}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); setMsg('✓ Downloaded. Keep this file private: it has members\' mobile numbers.'); }
    catch (e: any) { setMsg(e.message); } setBusy('');
  };
  return <Section title="Weekly backup" eyebrow="Safety">
    <div className="card card-pad space-y-3 text-[13px]">
      {st === undefined ? <p className="text-mute">Not set up yet — run <b>backup_weekly.sql</b> in Supabase once.</p> : !st ? <p className="text-mute">Checking…</p> : <>
        <p className="text-sub">Every Sunday at about 2:50 AM (India time) a full copy of the website data (members, Gold wallets, quiz, predictions, fantasy, auctions…) is saved inside Supabase. The last 5 copies are kept.</p>
        <div className="divide-y divide-line/60 rounded-xl border border-line">{st.runs.map((r, i) => <div key={r.tag} className="flex items-center gap-2 px-3 py-2">
          <span>{i === 0 ? '🟢' : '⚪'}</span><div className="min-w-0 flex-1"><div className="font-semibold">{when(r.taken_at)}</div><div className="text-[11.5px] text-mute">{r.tables} tables · {Number(r.rows).toLocaleString()} rows</div></div>
          {st.head && <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => dl(r.tag)}>{busy === r.tag ? <Loader2 size={14} className="animate-spin" /> : '⬇️'} Download</button>}
        </div>)}{!st.runs.length && <p className="px-3 py-2 text-mute">No backup yet.</p>}</div>
        {st.head ? <button className="btn-gold btn-sm" disabled={!!busy} onClick={now}>{busy === 'now' ? <Loader2 size={14} className="animate-spin" /> : '🛡️'} Back up now</button> : <p className="text-[12px] text-mute">Only the head admin can back up now or download a copy.</p>}</>}
      {msg && <p className="text-[12.5px] text-sub">{msg}</p>}
    </div>
  </Section>;
}
