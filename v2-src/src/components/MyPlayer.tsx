import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, Clock, ImagePlus, Loader2, Pencil, Send, X, XCircle, ChevronRight, CalendarDays, Lock, MapPin } from 'lucide-react';
import { api, type AdminEdit, type PlayerEdit, type PlayerInfo, type PrivateDates } from '../lib/supabase';
import { LCL, profileOf, useData, type Model, type Player } from '../lib/data';
import { cleanRole, dfmt, fx, n0, tfmt } from '../lib/format';
import { Avatar, Pill, Section, Stat, TeamBadge } from './ui';
import { useMyLink } from './PlayerLink';

export const NAT: Record<string, string> = { IND: 'India', IRE: 'Ireland', AUS: 'Australia', ENG: 'England', NZ: 'New Zealand', RSA: 'South Africa', SL: 'Sri Lanka' };
export const ROLES = ['Batter', 'Bowler', 'All-rounder'];
export const BATS = ['Right-hand bat', 'Left-hand bat'];
export const BOWLS = ['Does not bowl', 'Right-arm fast', 'Right-arm medium', 'Right-arm off-spin', 'Right-arm leg-spin', 'Left-arm fast', 'Left-arm medium', 'Left-arm orthodox spin', 'Left-arm wrist spin'];
export const INFO_LABEL: Record<keyof PlayerInfo, string> = { full: 'Full name', district: 'Home town', location: 'Current location', natTeam: 'Country', role: 'Playing role', bat: 'Batting style', bowl: 'Bowling style', jersey: 'Jersey number', fav: 'Favourite cricketer', about: 'About me' };
const KEYS = Object.keys(INFO_LABEL) as (keyof PlayerInfo)[];
const showVal = (k: keyof PlayerInfo, v?: string) => !v ? '—' : k === 'natTeam' ? (NAT[v] || v) : k === 'jersey' ? '#' + v : v;

// the signed-in fan's player, once an admin approved the link
export function useMyPlayer() {
  const { M } = useData();
  const { link, ready } = useMyLink();
  const p = M && link && link.status === 'approved' ? M.players.get(link.player_key) || null : null;
  return { ready, link, p };
}
const edited = () => window.dispatchEvent(new Event('lcl:edits'));
function useMyEdits() {
  const [rows, setRows] = useState<PlayerEdit[] | undefined | null>(null);
  const load = () => api.myEdits().then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); window.addEventListener('lcl:edits', load); return () => window.removeEventListener('lcl:edits', load); }, []);
  return rows;
}
// photo previews for private (not yet published) uploads
function usePhotoUrls(paths: (string | null | undefined)[]) {
  const key = paths.filter(Boolean).join('|');
  const [u, setU] = useState<Record<string, string>>({});
  useEffect(() => { if (key) api.playerPhotoUrls(key.split('|')).then(setU).catch(() => { }); }, [key]);
  return u;
}

function quick(M: Model, p: Player) {
  const career = LCL.playerScopes(M, p).find((s: any) => s.kind === 'career')?.s;
  const card = LCL.playerCards(M).rows.find((r: any) => r.p === p) || null;
  const W = LCL.rankWeek(); const ranks: any[] = [];
  LCL.formTables(M).forEach((T: any) => { const rk = LCL.formRank(M, T.key, W.asOf); const b = rk.bat.find((r: any) => r.p === p), w = rk.bowl.find((r: any) => r.p === p); if (b || w) ranks.push({ T, b, w }); });
  return { career, card, ranks };
}

// ---------- Profile page: "My player" ----------
export function MyPlayerCard() {
  const { M, fixtures } = useData();
  const { link, p } = useMyPlayer();
  const [edit, setEdit] = useState(false);
  const edits = useMyEdits();
  const q = useMemo(() => M && p ? quick(M, p) : null, [M, p]);
  if (!M || !link || link.status !== 'approved' || !p || !q) return null;
  const prof = profileOf(M, p) || {};
  const C = q.career;
  const team = [...M.teams.values()].find((t: any) => t.name.toUpperCase() === (link.team || '').toUpperCase() || t.raw === link.team) || p.dom;
  const next = fixtures.find(f => f.status !== 'done' && team && (f.A === team || f.B === team));
  const last5 = p.matches.slice(-5).reverse();
  const pending = edits?.find(e => e.status === 'pending');
  return (
    <Section title="My player" eyebrow="Linked profile" action={<Link to={`/players/${p.slug}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-gold">Full profile<ChevronRight size={15} /></Link>}>
      <div className="card overflow-hidden">
        <div className="hero-navy relative flex flex-col items-center gap-4 p-5 text-center sm:flex-row sm:text-left">
          <Avatar p={p} size={96} className="ring-4 ring-gold/60" />
          <div className="min-w-0 flex-1">
            <div className="eyebrow">{cleanRole(prof.role) || q.card?.role || 'Player'}{prof.jersey ? ` · #${prof.jersey}` : ''}</div>
            <div className="font-disp text-[34px] font-extrabold uppercase leading-none">{p.name}</div>
            {prof.full && <div className="mt-1 text-[13.5px] text-white/70">{prof.full}</div>}
            <div className="mt-2 flex flex-wrap justify-center gap-1.5 sm:justify-start">
              {team && <span className="chip !h-7 !bg-white/10 !border-white/15 !text-white"><TeamBadge t={team} size={16} className="!rounded" />{team.name}</span>}
              {prof.bat && <span className="chip !h-7 !bg-white/10 !border-white/15 !text-white">{prof.bat}</span>}
              {prof.bowl && prof.bowl !== 'Does not bowl' && <span className="chip !h-7 !bg-white/10 !border-white/15 !text-white">{prof.bowl}</span>}
            </div>
          </div>
          {q.card && <div><div className="score text-[52px] leading-none text-gold">{q.card.ovr}</div><div className="text-[10.5px] font-bold uppercase tracking-widest text-white/60">Rating</div></div>}
        </div>
        <div className="space-y-4 p-4">
          {C && <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            <Stat label="Matches" value={n0(C.m)} /><Stat label="Runs" value={n0(C.r)} accent /><Stat label="Bat avg" value={fx(C.inn - C.no > 0 ? C.r / (C.inn - C.no) : null, 1)} />
            <Stat label="Wickets" value={n0(C.w)} accent /><Stat label="Economy" value={fx(C.balls ? C.rc / (C.balls / 6) : null, 2)} /><Stat label="POTM" value={n0(C.potm)} />
          </div>}
          <div className="grid gap-3 md:grid-cols-2">
            {q.ranks.length > 0 && <div className="rounded-2xl border border-line bg-card2/60 p-3"><div className="text-[11.5px] font-bold uppercase tracking-wider text-mute">My rankings</div>
              {q.ranks.slice(0, 3).map((r: any) => <div key={r.T.key} className="mt-1.5 flex items-center justify-between text-[13.5px]"><span className="text-sub">{r.T.label}{r.T.cat === 'League' ? ' league' : ''}</span><span className="tabular-nums">{r.b && <>Bat <b>#{r.b.rank}</b></>}{r.b && r.w && ' · '}{r.w && <>Bowl <b>#{r.w.rank}</b></>}</span></div>)}</div>}
            <div className="rounded-2xl border border-line bg-card2/60 p-3"><div className="text-[11.5px] font-bold uppercase tracking-wider text-mute">Next match</div>
              {next ? <div className="mt-1.5 flex items-center gap-2 text-[13.5px]"><CalendarDays size={16} className="shrink-0 text-gold" /><span className="min-w-0"><b>{next.A.name} v {next.B.name}</b><span className="block text-mute">{dfmt(next.date)}{next.start ? ` · ${tfmt(next.start)}` : ''}{next.T ? ` · ${next.T.name}` : ''}</span></span></div>
                : <div className="mt-1.5 text-[13px] text-mute">No match scheduled yet.</div>}</div>
          </div>
          {last5.length > 0 && <div><div className="mb-1.5 text-[11.5px] font-bold uppercase tracking-wider text-mute">Last 5 matches</div>
            <div className="divide-y divide-line/70 rounded-2xl border border-line">{last5.map((x: any) => { const opp = x.m._teams.find((t: any) => t !== x.team); const r = x.bat.reduce((s: number, b: any) => s + b.e.r, 0), bl = x.bat.reduce((s: number, b: any) => s + b.e.b, 0), out = x.bat.some((b: any) => b.e.out), w = x.bowl.reduce((s: number, b: any) => s + b.e.w, 0), rc = x.bowl.reduce((s: number, b: any) => s + b.e.r, 0); const won = x.m._winner === x.team;
              return <Link key={x.m.id} to={`/matches/${encodeURIComponent(x.m.id)}`} className="flex items-center gap-3 px-3 py-2 hover:bg-card2"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md text-[11px] font-bold ${won ? 'bg-pitch/20 text-pitch' : x.m._winner ? 'bg-red/15 text-red' : 'bg-card2 text-mute'}`}>{won ? 'W' : x.m._winner ? 'L' : '–'}</span><span className="min-w-0 flex-1 truncate text-[13px]">v {opp?.name} <span className="text-mute">· {dfmt(x.m.date)}</span></span><span className="shrink-0 text-right text-[12.5px] tabular-nums">{x.bat.length ? <b>{r}{out ? '' : '*'} ({bl})</b> : <span className="text-mute">DNB</span>}{x.bowl.length > 0 && <span className="text-mute"> · {w}/{rc}</span>}</span></Link>; })}</div></div>}
          {(prof.about || prof.fav || prof.district || prof.location) && <div className="rounded-2xl border border-line bg-card2/60 p-3 text-[13.5px]">{prof.about && <p className="text-sub">“{prof.about}”</p>}<div className="mt-1 flex flex-wrap gap-x-4 text-[12.5px] text-mute">{prof.district && <span>From {prof.district}</span>}{prof.location && <span>Lives in {prof.location}</span>}{prof.fav && <span>Favourite: {prof.fav}</span>}</div></div>}
          {edits !== undefined && <>
            {pending && <PendingNote e={pending} />}
            {edits?.[0] && edits[0].status !== 'pending' && edits[0].status !== 'cancelled' && edits[0].decided_at && Date.now() - +new Date(edits[0].decided_at) < 14 * 864e5 && <DecidedNote e={edits[0]} />}
            {!edit ? <button className="btn-gold w-full sm:w-auto" onClick={() => setEdit(true)}><Pencil size={15} />{pending ? 'Change my update' : 'Update my photo & details'}</button>
              : <EditForm p={p} start={pending} onDone={() => setEdit(false)} />}
            <p className="text-[12px] text-mute">Everything you send is checked by an LCL admin before it appears on the website.</p>
          </>}
        </div>
      </div>
    </Section>
  );
}

function PendingNote({ e }: { e: PlayerEdit }) {
  const u = usePhotoUrls([e.photo_path]);
  const [busy, setBusy] = useState(false);
  const changes = [...(e.info ? KEYS.filter(k => e.info![k] !== undefined).map(k => INFO_LABEL[k].toLowerCase()) : []), ...(e.private?.dob !== undefined ? ['date of birth'] : []), ...(e.private?.anniv !== undefined ? ['anniversary'] : [])];
  return <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gold/40 bg-gold/10 p-3">
    {e.photo_path && u[e.photo_path] && <img src={u[e.photo_path]} alt="" className="h-14 w-14 rounded-full object-cover ring-2 ring-gold/50" />}
    <div className="min-w-0 flex-1 text-[13px]"><div className="flex items-center gap-1.5 font-semibold text-gold"><Clock size={14} />Waiting for admin approval</div>
      <div className="text-sub">Sent {dfmt(e.requested_at)}: {[e.photo_path && 'new photo', changes.length && changes.join(', ')].filter(Boolean).join(' · ')}</div></div>
    <button className="btn-ghost btn-sm" disabled={busy} onClick={async () => { if (!confirm('Cancel this update?')) return; setBusy(true); try { await api.editCancel(e.id); edited(); } finally { setBusy(false); } }}>{busy ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}Cancel</button>
  </div>;
}
function DecidedNote({ e }: { e: PlayerEdit }) {
  const ok = e.status === 'approved';
  return <div className={`flex items-start gap-2 rounded-2xl border p-3 text-[13px] ${ok ? 'border-pitch/40 bg-pitch/10' : 'border-red/40 bg-red/10'}`}>
    {ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-pitch" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-red" />}
    <span>{ok ? (e.published === 'photo' && e.info ? 'Your new photo is live. Your other details were not approved.' : e.published === 'info' && e.photo_path ? 'Your new details are live. Your photo was not approved.' : 'Your last update is live on the website.') : 'Your last update was not approved.'}{e.note ? ` Admin: “${e.note}”` : ''}</span>
  </div>;
}

// square crop with drag + zoom, saved at 600×600
function Cropper({ file, onCancel, onDone }: { file: File; onCancel: () => void; onDone: (b: Blob, url: string) => void }) {
  const [src] = useState(() => URL.createObjectURL(file));
  const [img, setImg] = useState<HTMLImageElement | null>(null), [err, setErr] = useState('');
  const [z, setZ] = useState(1), [o, setO] = useState<{ x: number; y: number } | null>(null);
  const box = 260, drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  useEffect(() => { const i = new Image(); i.onload = () => setImg(i); i.onerror = () => setErr('That file is not a photo.'); i.src = src; return () => URL.revokeObjectURL(src); }, [src]);
  if (err) return <p className="text-[13px] text-red">{err} <button className="link" onClick={onCancel}>Back</button></p>;
  if (!img) return <Loader2 className="animate-spin" />;
  const base = Math.max(box / img.width, box / img.height), dim = (zz: number) => ({ w: img.width * base * zz, h: img.height * base * zz });
  const { w, h } = dim(z);
  const clamp = (x: number, y: number, ww = w, hh = h) => ({ x: Math.min(0, Math.max(box - ww, x)), y: Math.min(0, Math.max(box - hh, y)) });
  const pos = o || clamp((box - w) / 2, (box - h) / 4);   // start centred, a little high (faces are usually in the top part)
  const zoom = (nz: number) => { const d = dim(nz), c = box / 2, f = nz / z; setZ(nz); setO(clamp(c - (c - pos.x) * f, c - (c - pos.y) * f, d.w, d.h)); };
  const save = () => {
    const N = 600, k = N / box, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.drawImage(img, pos.x * k, pos.y * k, w * k, h * k);
    c.toBlob(b => b && onDone(b, c.toDataURL('image/jpeg', .7)), 'image/jpeg', .88);
  };
  return <div className="space-y-3">
    <div className="relative mx-auto touch-none select-none overflow-hidden rounded-2xl bg-card2" style={{ width: box, height: box }}
      onPointerDown={e => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y }; }}
      onPointerMove={e => { const d = drag.current; if (d) setO(clamp(d.ox + e.clientX - d.x, d.oy + e.clientY - d.y)); }}
      onPointerUp={() => { drag.current = null; }}>
      <img src={src} alt="" draggable={false} className="absolute max-w-none" style={{ left: pos.x, top: pos.y, width: w, height: h }} />
      <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-gold" style={{ boxShadow: '0 0 0 400px rgb(0 0 0 / .45)' }} />
    </div>
    <label className="mx-auto flex max-w-[260px] items-center gap-2 text-[12px] text-mute">Zoom<input type="range" min={1} max={3} step={.01} value={z} onChange={e => zoom(+e.target.value)} className="flex-1 accent-[rgb(var(--gold))]" /></label>
    <p className="text-center text-[12px] text-mute">Drag to place your face in the circle.</p>
    <div className="flex justify-center gap-2"><button className="btn-ghost btn-sm" onClick={onCancel}>Cancel</button><button className="btn-gold btn-sm" onClick={save}>Use this photo</button></div>
  </div>;
}

function EditForm({ p, start, onDone }: { p: Player; start?: PlayerEdit; onDone: () => void }) {
  const { M } = useData();
  const prof: any = (M && profileOf(M, p)) || {};
  const cur: PlayerInfo = Object.fromEntries(KEYS.map(k => [k, prof[k] ?? ''])) as any;
  const [f, setF] = useState<PlayerInfo>(() => ({ ...cur, ...(start?.info || {}) }));
  const [priv, setPriv] = useState<PrivateDates>(() => ({ ...(start?.private || {}) }));
  const [file, setFile] = useState<File | null>(null), [photo, setPhoto] = useState<{ b: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const changed = KEYS.filter(k => (f[k] || '') !== (cur[k] || ''));
  const set = (k: keyof PlayerInfo) => (e: any) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    setBusy(true); setErr('');
    try {
      const path = photo ? await api.uploadPlayerPhoto(photo.b) : (start?.photo_path || null);
      const info = changed.length ? Object.fromEntries(changed.map(k => [k, (f[k] || '').trim()])) as PlayerInfo : null;
      const pv = (priv.dob || priv.anniv || start?.private) ? { ...(priv.dob !== undefined ? { dob: priv.dob } : {}), ...(priv.anniv !== undefined ? { anniv: priv.anniv } : {}) } : null;
      if (!path && !info && !pv) throw new Error('Nothing changed yet — add a photo or change a detail.');
      await api.editSubmit(path, info, pv); edited(); setDone(true);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  if (done) return <div className="rounded-2xl border border-pitch/40 bg-pitch/10 p-4 text-[13.5px]"><div className="flex items-center gap-2 font-semibold text-pitch"><CheckCircle2 size={16} />Sent for approval</div><p className="mt-1 text-sub">An LCL admin will check it. You’ll get a notification when it’s live.</p><button className="btn-ghost btn-sm mt-3" onClick={onDone}>Close</button></div>;
  if (file && !photo) return <Cropper file={file} onCancel={() => setFile(null)} onDone={(b, url) => setPhoto({ b, url })} />;
  const sel = (k: keyof PlayerInfo, opts: string[], lab?: (v: string) => string) => <select className="select h-12 w-full" value={f[k] || ''} onChange={set(k)}><option value="">— Not set —</option>{opts.map(o => <option key={o} value={o}>{lab ? lab(o) : o}</option>)}</select>;
  return <div className="space-y-4 rounded-2xl border border-line p-4">
    <div className="flex items-center gap-4">
      {photo ? <img src={photo.url} alt="" className="h-20 w-20 rounded-full object-cover ring-2 ring-gold" /> : <Avatar p={p} size={80} />}
      <div className="space-y-1.5"><div className="text-[13px] font-semibold">Profile photo</div>
        <button className="btn-ghost btn-sm" onClick={() => pick.current?.click()}>{photo ? <Camera size={14} /> : <ImagePlus size={14} />}{photo ? 'Choose another' : 'Upload new photo'}</button>
        {photo && <button className="ml-2 text-[12.5px] text-mute underline" onClick={() => { setPhoto(null); setFile(null); }}>Keep current</button>}
        <div className="text-[11.5px] text-mute">A clear face photo, no group pictures.</div></div>
      <input ref={pick} type="file" accept="image/*" hidden onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) { setPhoto(null); setFile(x); } }} />
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label><span className="label">{INFO_LABEL.full}</span><input className="input" maxLength={60} value={f.full || ''} onChange={set('full')} /></label>
      <label><span className="label">{INFO_LABEL.district}</span><input className="input" maxLength={60} placeholder="e.g. Kannur, Kerala" value={f.district || ''} onChange={set('district')} /></label>
      <label><span className="label">{INFO_LABEL.location}</span><input className="input" maxLength={60} placeholder="e.g. Dubai, UAE" value={f.location || ''} onChange={set('location')} /></label>
      <label><span className="label">{INFO_LABEL.role}</span>{sel('role', ROLES)}</label>
      <label><span className="label">{INFO_LABEL.jersey}</span><input className="input" inputMode="numeric" maxLength={3} value={f.jersey || ''} onChange={e => setF({ ...f, jersey: e.target.value.replace(/\D/g, '') })} /></label>
      <label><span className="label">{INFO_LABEL.bat}</span>{sel('bat', BATS)}</label>
      <label><span className="label">{INFO_LABEL.bowl}</span>{sel('bowl', BOWLS)}</label>
      <label><span className="label">{INFO_LABEL.natTeam} (LCL international team)</span>{sel('natTeam', Object.keys(NAT), v => NAT[v])}</label>
      <label><span className="label">{INFO_LABEL.fav}</span><input className="input" maxLength={60} value={f.fav || ''} onChange={set('fav')} /></label>
      <div className="rounded-2xl border border-gold/30 bg-gold/5 p-3 sm:col-span-2">
        <div className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><Lock size={14} className="text-gold" />Private — for wishes only</div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">Date of birth</span><input type="date" className="input" max={new Date(Date.now() - 8 * 365.25 * 864e5).toISOString().slice(0, 10)} value={priv.dob || ''} onChange={e => setPriv({ ...priv, dob: e.target.value })} /></label>
          <label><span className="label">Wedding anniversary <span className="font-normal text-mute">(if married)</span></span><input type="date" className="input" max={new Date().toISOString().slice(0, 10)} value={priv.anniv || ''} onChange={e => setPriv({ ...priv, anniv: e.target.value })} /></label>
        </div>
        <p className="mt-2 text-[12px] text-mute">Your date of birth and anniversary are never shown on the website. They are used only so LCL can wish you on the day (and include you in the celebration gifts). Only LCL admins can see them.</p>
      </div>
      <label className="sm:col-span-2"><span className="label">{INFO_LABEL.about} <span className="font-normal text-mute">({(f.about || '').length}/300)</span></span><textarea className="input h-24 py-3" maxLength={300} placeholder="A line or two about you as a cricketer" value={f.about || ''} onChange={set('about')} /></label>
    </div>
    {err && <p className="rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-[13px]">{err}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn-gold" disabled={busy || (!photo && !changed.length && !start && !priv.dob && !priv.anniv)} onClick={submit}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}Send for approval</button>
      <button className="btn-ghost" onClick={onDone}>Cancel</button>
      <span className="text-[12px] text-mute">{[photo && 'new photo', changed.length && `${changed.length} detail${changed.length > 1 ? 's' : ''} changed`, (priv.dob || priv.anniv) && 'private dates'].filter(Boolean).join(' · ')}</span>
    </div>
  </div>;
}

// ---------- Player page: about card ----------
export function PlayerAbout({ p }: { p: Player }) {
  const { M } = useData();
  const prof: any = (M && profileOf(M, p)) || {};
  const rows = (['location', 'role', 'bat', 'bowl', 'jersey', 'fav'] as const).filter(k => prof[k]);
  if (!rows.length && !prof.about) return null;
  return <div className="card card-pad"><div className="mb-2 text-[13px] font-bold uppercase tracking-wider">About</div>
    {prof.about && <p className="mb-2 text-[13.5px] text-sub">“{prof.about}”</p>}
    {rows.map(k => <div key={k} className="flex items-center justify-between py-1.5 text-[13px]"><span className="text-sub">{INFO_LABEL[k]}</span><b>{showVal(k, prof[k])}</b></div>)}
  </div>;
}

// ---------- Admin: approve photo / details ----------
export function AdminEdits() {
  const { M } = useData();
  const [rows, setRows] = useState<AdminEdit[] | undefined | null>(null), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [all, setAll] = useState(false);
  const [pick, setPick] = useState<Record<number, { ph: boolean; inf: boolean }>>({});
  const load = () => api.adminEdits().then(setRows).catch(e => { setErr(e.message); setRows([]); });
  useEffect(() => { load(); }, []);
  const u = usePhotoUrls((rows || []).flatMap(r => [r.photo_path, r.cur_photo]));
  if (rows === null) return null;
  if (rows === undefined) return <Section title="Player profile updates"><div className="card card-pad text-[13.5px]">Run <b>supabase/player_edits.sql</b> in Supabase to turn on player photo and detail updates.</div></Section>;
  const act = async (k: string, fn: () => Promise<void>) => { setBusy(k); setErr(''); try { await fn(); await load(); window.dispatchEvent(new Event('lcl:pub')); } catch (e: any) { setErr(e.message); } finally { setBusy(''); } };
  const pend = rows.filter(r => r.status === 'pending'), done = rows.filter(r => r.status !== 'pending');
  const card = (r: AdminEdit) => {
    const p = M?.players.get(r.player_key), prof: any = (M && p && profileOf(M, p)) || {};
    const keys = r.info ? KEYS.filter(k => r.info![k] !== undefined) : [];
    const hasPriv = !!r.private && (r.private.dob !== undefined || r.private.anniv !== undefined);
    const s = pick[r.id] || { ph: !!r.photo_path, inf: !!keys.length || hasPriv };
    return <div key={r.id} className="space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2 text-[14px]"><b>{r.full_name || 'Fan'}</b><span className="text-mute">→</span>{p ? <Link to={`/players/${p.slug}`} className="link font-semibold">{r.player_name}</Link> : <b>{r.player_name}</b>}<span className="text-[12px] text-mute">· {r.mobile || ''} · {dfmt(r.requested_at)}</span>{r.status !== 'pending' && <Pill tone={r.status === 'approved' ? 'win' : 'loss'}>{r.status === 'approved' ? `Published ${r.published === 'both' ? '' : r.published}` : 'Rejected'}</Pill>}</div>
      {r.photo_path && <div className="flex items-center gap-3">
        {r.status === 'pending' && <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--gold))]" checked={s.ph} onChange={e => setPick({ ...pick, [r.id]: { ...s, ph: e.target.checked } })} aria-label="Publish photo" />}
        <div className="text-center"><Avatar src={r.cur_photo ? u[r.cur_photo] : undefined} p={r.cur_photo ? undefined : p} name={r.player_name} size={56} /><div className="mt-1 text-[11px] text-mute">Now</div></div>
        <ChevronRight size={18} className="text-mute" />
        <div className="text-center">{u[r.photo_path] ? <a href={u[r.photo_path]} target="_blank" rel="noreferrer"><img src={u[r.photo_path]} alt="" className="h-24 w-24 rounded-full object-cover ring-2 ring-gold" /></a> : <Loader2 className="animate-spin" />}<div className="mt-1 text-[11px] text-gold">New photo</div></div>
      </div>}
      {(keys.length > 0 || hasPriv) && <div className="flex items-start gap-3">
        {r.status === 'pending' && <input type="checkbox" className="mt-1 h-5 w-5 accent-[rgb(var(--gold))]" checked={s.inf} onChange={e => setPick({ ...pick, [r.id]: { ...s, inf: e.target.checked } })} aria-label="Publish details" />}
        <div className="min-w-0 flex-1 divide-y divide-line/60 rounded-xl border border-line text-[13px]">{!keys.length && <div className="px-3 py-2 text-mute">Private dates only (shown below)</div>}{keys.map(k => <div key={k} className="grid grid-cols-[110px_1fr] gap-2 px-3 py-2"><span className="text-mute">{INFO_LABEL[k]}</span><span className="min-w-0 break-words"><span className="text-mute line-through">{showVal(k, prof[k])}</span> → <b>{showVal(k, r.info![k])}</b></span></div>)}</div>
      </div>}
      {r.private && (r.private.dob !== undefined || r.private.anniv !== undefined) && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-gold/30 bg-gold/5 px-3 py-2 text-[13px]"><span className="flex items-center gap-1 font-semibold"><Lock size={13} className="text-gold" />Private (wishes only)</span>
        {r.private.dob !== undefined && <span>Birthday: <b>{r.private.dob ? dfmt(r.private.dob) : 'removed'}</b>{r.cur_private?.dob ? <span className="text-mute"> (was {dfmt(r.cur_private.dob)})</span> : null}</span>}
        {r.private.anniv !== undefined && <span>Anniversary: <b>{r.private.anniv ? dfmt(r.private.anniv) : 'removed'}</b>{r.cur_private?.anniv ? <span className="text-mute"> (was {dfmt(r.cur_private.anniv)})</span> : null}</span>}
        {!keys.length && <span className="text-mute">Saved with “Publish details”.</span>}</div>}
      {r.note && <div className="text-[12.5px] text-mute">Note: {r.note}</div>}
      {r.status === 'pending' && <div className="flex flex-wrap gap-2">
        <button className="btn-gold btn-sm" disabled={!!busy || (!s.ph && !s.inf)} onClick={() => act('a' + r.id, () => api.adminEditDecide(r.id, s.ph, s.inf))}>{busy === 'a' + r.id && <Loader2 size={14} className="animate-spin" />}{s.ph && s.inf ? 'Publish all' : s.ph ? 'Publish photo only' : s.inf ? 'Publish details only' : 'Publish'}</button>
        <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => { const n = prompt('Reason (optional — the player sees it):'); if (n !== null) act('r' + r.id, () => api.adminEditDecide(r.id, false, false, n)); }}>Reject</button>
      </div>}
    </div>;
  };
  return (
    <Section title="Player profile updates" eyebrow={pend.length ? `${pend.length} waiting` : 'All caught up'}>
      {err && <p className="rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-[13px]">{err}</p>}
      <div className="card divide-y divide-line/70">{pend.length ? pend.map(card) : <div className="p-4 text-[13px] text-mute">No updates waiting. Linked players send new photos and details from their Profile page.</div>}</div>
      {done.length > 0 && <div><button className="text-[13px] font-semibold text-gold" onClick={() => setAll(!all)}>{all ? 'Hide' : 'Show'} {done.length} recent decision{done.length === 1 ? '' : 's'}</button>{all && <div className="card mt-2 divide-y divide-line/70">{done.map(card)}</div>}</div>}
    </Section>
  );
}

// ---------- Photo drive: a linked player with no published photo is asked (on the home page) to add one ----------
export function PhotoNudge() {
  const { M } = useData();
  const { p } = useMyPlayer();
  const edits = useMyEdits();
  const [hide, setHide] = useState(() => { try { return +(localStorage.getItem('lcl.photoNudge') || 0) > Date.now(); } catch { return false; } });
  if (!M || !p || hide || edits === null) return null;
  const c = M.cfg.players[p.key], has = !!(c && (c.photo || (c.profile && c.profile.photo)));
  const waiting = (edits || []).some(e => e.status === 'pending' && e.photo_path);
  if (has || waiting) return null;
  const later = () => { try { localStorage.setItem('lcl.photoNudge', String(Date.now() + 3 * 864e5)); } catch { } setHide(true); };
  return <div className="flex items-center gap-3 rounded-2xl border border-gold/40 bg-gradient-to-r from-gold/15 to-transparent p-4">
    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gold/20 text-[24px]">📸</span>
    <div className="min-w-0 flex-1"><div className="text-[14.5px] font-bold">{p.name}, add your photo!</div>
      <div className="text-[12.5px] text-sub">Your photo appears on your profile, birthday and anniversary wishes, milestone and Player of the Match posters. An admin checks it before it goes live.</div>
      <div className="mt-2 flex gap-2"><Link to="/profile" className="btn-primary btn-sm"><Camera size={14} /> Add photo</Link><button onClick={later} className="btn-ghost btn-sm">Later</button></div></div>
  </div>;
}
