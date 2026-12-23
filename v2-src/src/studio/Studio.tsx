import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Wand2, Loader2, ImagePlus, Trash2, Copy, Pencil, Download, Star, Sparkles, Info } from 'lucide-react';
import { useData, type Model } from '../lib/data';
import { dfmt } from '../lib/format';
import { Empty, Loading, PageHead, Section } from '../components/ui';
import { renderProject, uid, W, H, type Project } from './model';
import { STYLES, CATEGORIES, buildPoster, s09Squad, matchNumber, matchNumberOf, fmtTime, type Meta, type Category } from './templates';
import { store, favs, lastUsed } from './store';
import Editor, { shrinkFile } from './Editor';
import './segment';
import { AiAdmin } from './AiPanel';
import TodayPosters from './TodayPosters';

export default function Studio() {
  const { id } = useParams();
  const nav = useNavigate();
  const { M } = useData();
  const [proj, setProj] = useState<Project | null | undefined>(undefined);
  useEffect(() => { if (id) store.get(id).then(p => setProj(p || null)); }, [id]);
  if (!M) return <Loading />;
  if (id) {
    if (proj === undefined) return <Loading />;
    if (!proj) return <Empty title="Poster not found" icon="🖼️">It may have been deleted from this device.</Empty>;
    return <Editor key={proj.id} initial={proj} onBack={() => nav('/studio')} />;
  }
  return <Home M={M} />;
}

function Home({ M }: { M: Model }) {
  const nav = useNavigate();
  const { s09, fixtures } = useData();
  // tournaments that have fixtures still to come or recent results
  const tours = useMemo(() => [...M.tours.values()].filter((t: any) => t.tier === 1 || fixtures.some((f: any) => f.T === t)).sort((a: any, b: any) => (b.matches.at(-1)?.date || '').localeCompare(a.matches.at(-1)?.date || '')).slice(0, 12), [M, fixtures]);
  const [cat, setCat] = useState<Category>('matchday');
  const [tour, setTour] = useState<string>(() => tours.find((t: any) => fixtures.some((f: any) => f.T === t && f.status !== 'done'))?.key || tours[0]?.key || '');
  const T = M.tours.get(tour) as any;
  const needs = CATEGORIES.find(c => c.id === cat)!.needs;
  const fxList = useMemo(() => fixtures.filter((f: any) => f.T === T && (f.status !== 'done' || (f.start && Date.now() - +f.start < 2 * 864e5))), [fixtures, T]);
  const mList = useMemo(() => T ? T.matches.filter((m: any) => !m.lite && m._teams.length === 2).slice().reverse().slice(0, 40) : [], [T]);
  const [fid, setFid] = useState(''), [mid, setMid] = useState('');
  useEffect(() => { setFid((fxList.find((x: any) => x.status !== 'done') || fxList[0])?.id || ''); }, [fxList]);
  useEffect(() => { setMid(mList[0]?.id || ''); }, [mList]);
  const f: any = fxList.find((x: any) => x.id === fid), m: any = mList.find((x: any) => x.id === mid);
  const A = needs === 'fixture' ? f?.A : m?._teams[0], B = needs === 'fixture' ? f?.B : m?._teams[1];
  const sqA = useMemo(() => A ? s09Squad(s09, M, A) : [], [A, s09, M]), sqB = useMemo(() => B ? s09Squad(s09, M, B) : [], [B, s09, M]);
  const best = (sq: any[]) => (sq.find(p => p.captain && p.photo) || sq.find(p => p.photo) || sq[0])?.key || '';
  const [pa, setPa] = useState(''), [pb, setPb] = useState(''), [pp, setPp] = useState('');
  const [upA, setUpA] = useState(''), [upB, setUpB] = useState(''), [upP, setUpP] = useState('');
  useEffect(() => { setPa(best(sqA)); setUpA(''); }, [sqA]);
  useEffect(() => { setPb(best(sqB)); setUpB(''); }, [sqB]);
  const potmKey = m?.potm ? M.canonKey(m.potm, m.date) : '';
  const mPlayers = useMemo(() => { if (!m) return []; const s = new Map<string, string>(); m.innings.forEach((i: any) => { i.batting.forEach((e: any) => !e.placeholder && s.set(M.canonKey(e.name, m.date), e.name)); i.bowling.forEach((e: any) => s.set(M.canonKey(e.name, m.date), e.name)); }); return [...s.entries()]; }, [m, M]);
  useEffect(() => { setPp(potmKey || mPlayers[0]?.[0] || ''); setUpP(''); }, [potmKey, mPlayers]);
  const allSquad = useMemo(() => { const out: any[] = []; (s09?.teams || []).forEach((t: any) => t.players.forEach((p: any) => out.push({ key: M.canonKey(p.keys?.[0] || p.name), name: p.name, team: t.name, photo: p.photo }))); return out.sort((a, b) => a.name.localeCompare(b.name)); }, [s09, M]);
  const [bp, setBp] = useState(''), [upB2, setUpB2] = useState('');
  useEffect(() => { if (!bp && allSquad.length) setBp((allSquad.find(x => x.photo) || allSquad[0]).key); }, [allSquad]);
  const [style, setStyle] = useState(() => favs.get()[0] || 'broadcast');
  const [venue, setVenue] = useState(() => lastUsed.get('venue', 'LCL Stadium'));
  const [matchNo, setMatchNo] = useState(''), [time, setTime] = useState(''), [ump, setUmp] = useState('');
  useEffect(() => { if (needs === 'fixture' && f) { setMatchNo(matchNumber(M, fixtures, f)); setTime(fmtTime(f)); setUmp(f.umpire || ''); } if (needs === 'match' && m) { setMatchNo(matchNumberOf(M, m)); setTime(''); setUmp(''); } }, [f, m, needs]);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const meta: Meta | null = needs === 'tour' ? (T ? { cat, style, seed: 7, tour, mode: 'cut' } : null)
    : needs === 'player' ? (bp ? { cat, style, seed: 7, tour, pp: bp, photoP: upB2 || undefined, mode: 'cut' } : null)
    : (needs === 'fixture' ? f : m) ? {
    cat, style, seed: 7, tour, fixture: needs === 'fixture' ? fid : undefined, match: needs === 'match' ? mid : undefined,
    pa: cat === 'potm' ? undefined : pa, pb: cat === 'potm' ? undefined : pb, pp: cat === 'potm' ? pp : undefined,
    photoA: upA || undefined, photoB: upB || undefined, photoP: upP || undefined,
    matchNo, time, venue: venue.toUpperCase(), umpire: ump, date: m ? dfmt(m.date).toUpperCase() : undefined, mode: 'cut'
  } : null;

  const generate = async () => {
    if (!meta) return; setBusy(true); setErr('');
    try {
      lastUsed.set('venue', venue);
      const layers = buildPoster(M, s09, fixtures, meta);
      const cname = CATEGORIES.find(c => c.id === cat)!.name.split(' (')[0];
      const title = needs === 'tour' ? `${cname} · ${T?.name || ''}` : needs === 'player' ? `${cname} · ${allSquad.find(x => x.key === bp)?.name || ''}` : `${A?.code || ''} v ${B?.code || ''} · ${cname}`;
      const p: Project = { id: uid(), name: title, w: W, h: H, layers, meta, updated: Date.now() };
      p.thumb = await renderProject(p, .28, 'image/jpeg', .8);
      await store.put(p); nav('/studio/' + p.id);
    } catch (e: any) { setErr(e.message || String(e)); } finally { setBusy(false); }
  };
  const pick = (set: (s: string) => void) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { const fl = i.files?.[0]; if (fl) set(await shrinkFile(fl, 1400)); }; i.click(); };
  const playerSel = (label: string, sq: any[], v: string, set: (s: string) => void, up: string, setUp: (s: string) => void) => <label className="block"><span className="label">{label}</span>
    <div className="flex gap-2"><select className="select h-11 min-w-0 flex-1" value={v} onChange={e => set(e.target.value)}>{sq.map((p: any) => <option key={p.key} value={p.key}>{p.name}{p.photo ? '' : ' (no photo)'}{p.captain ? ' · C' : ''}</option>)}</select>
      <button type="button" className="btn-ghost btn-sm shrink-0" onClick={() => pick(setUp)} title="Upload a photo">{up ? <img src={up} alt="" className="h-6 w-6 rounded object-cover" /> : <ImagePlus size={15} />}</button></div></label>;

  return <div className="space-y-6">
    <PageHead eyebrow="New" title="LCL Creative Studio" sub="Make match-day, result and award posters from LCL data in a few taps, then edit every part and download." />
    <TodayPosters />
    <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
      <Section title="Generate poster" eyebrow="Step by step"><div className="card card-pad space-y-4">
        <label className="block"><span className="label">1 · Poster type</span><select className="select h-11 w-full" value={cat} onChange={e => setCat(e.target.value as Category)}>{CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.group} — {c.name}</option>)}</select></label>
        <label className="block"><span className="label">2 · Tournament</span><select className="select h-11 w-full" value={tour} onChange={e => setTour(e.target.value)}>{tours.map((t: any) => <option key={t.key} value={t.key}>{t.name}</option>)}</select></label>
        {needs === 'player' && <label className="block"><span className="label">3 · Player</span><div className="flex gap-2"><select className="select h-11 min-w-0 flex-1" value={bp} onChange={e => { setBp(e.target.value); setUpB2(''); }}>{allSquad.map(x => <option key={x.key} value={x.key}>{x.name} · {x.team}{x.photo ? '' : ' (no photo)'}</option>)}</select>
          <button type="button" className="btn-ghost btn-sm shrink-0" onClick={() => pick(setUpB2)} title="Upload a photo">{upB2 ? <img src={upB2} alt="" className="h-6 w-6 rounded object-cover" /> : <ImagePlus size={15} />}</button></div>
          <span className="mt-1 block text-[12px] text-mute">No date or age is shown on the poster.</span></label>}
        {(needs === 'fixture' || needs === 'match') && <><label className="block"><span className="label">3 · Match</span>
          {needs === 'fixture' ? (fxList.length ? <select className="select h-11 w-full" value={fid} onChange={e => setFid(e.target.value)}>{fxList.map((x: any) => <option key={x.id} value={x.id}>{dfmt(x.date)} · {x.A.name} v {x.B.name}{x.status === 'done' ? ' (played)' : ''}</option>)}</select> : <p className="text-[13px] text-mute">No upcoming matches in this tournament.</p>)
            : (mList.length ? <select className="select h-11 w-full" value={mid} onChange={e => setMid(e.target.value)}>{mList.map((x: any) => <option key={x.id} value={x.id}>{dfmt(x.date)} · {x._teams.map((t: any) => t.code).join(' v ')} · {x.resultText}</option>)}</select> : <p className="text-[13px] text-mute">No scorecards in this tournament yet.</p>)}</label>
        {cat !== 'potm' ? <div className="grid gap-3 sm:grid-cols-2">{A && playerSel(`4 · ${A.name} player`, sqA, pa, setPa, upA, setUpA)}{B && playerSel(`${B.name} player`, sqB, pb, setPb, upB, setUpB)}</div>
          : m && <label className="block"><span className="label">4 · Player</span><div className="flex gap-2"><select className="select h-11 min-w-0 flex-1" value={pp} onChange={e => setPp(e.target.value)}>{mPlayers.map(([k, n]) => <option key={k} value={k}>{n}{k === potmKey ? ' — Player of the Match' : ''}</option>)}</select><button type="button" className="btn-ghost btn-sm" onClick={() => pick(setUpP)}>{upP ? <img src={upP} alt="" className="h-6 w-6 rounded object-cover" /> : <ImagePlus size={15} />}</button></div></label>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="label">Match number</span><input className="input" value={matchNo} onChange={e => setMatchNo(e.target.value.replace(/[^\w ]/g, ''))} placeholder="e.g. 47" /></label>
          {cat === 'matchday' && <label className="block"><span className="label">Start time</span><input className="input" value={time} onChange={e => setTime(e.target.value)} placeholder="e.g. 7:30 PM" /></label>}
          {cat === 'matchday' && <label className="block"><span className="label">Umpire duty</span><input className="input" value={ump} onChange={e => setUmp(e.target.value)} placeholder="Team code" /></label>}
          <label className="block"><span className="label">Venue</span><input className="input" value={venue} onChange={e => setVenue(e.target.value)} /></label>
        </div>
        </>}
        <p className="flex gap-1.5 text-[12px] text-mute"><Info size={14} className="shrink-0" />Filled in from the fixture list and scorecards. Anything missing stays empty for you to type — nothing is made up.</p>
      </div></Section>
      <Section title="5 · Design style" eyebrow="Live preview"><StylePicker M={M} meta={meta} style={style} setStyle={setStyle} /></Section>
    </div>
    {err && <p className="rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-[13px]">{err}</p>}
    <div><button className="btn-gold w-full !h-14 !text-[17px] shadow-glow" disabled={!meta || busy} onClick={generate}>{busy ? <Loader2 className="animate-spin" /> : <Wand2 />}GENERATE POSTER</button></div>
    <Creations />
    <AiCard />
  </div>;
}

// live previews: each style is drawn small with the chosen match and players
function StylePicker({ M, meta, style, setStyle }: { M: Model; meta: Meta | null; style: string; setStyle: (s: string) => void }) {
  const { s09, fixtures } = useData();
  const [fv, setFv] = useState(favs.get());
  const [pv, setPv] = useState<Record<string, string>>({});
  const key = meta ? JSON.stringify({ ...meta, style: '' }) : '';
  const run = useRef(0);
  useEffect(() => {
    if (!meta) return; const r = ++run.current; setPv({});
    (async () => {
      for (const s of STYLES) {
        if (r !== run.current) return;
        const layers = buildPoster(M, s09, fixtures, { ...meta, style: s.id, mode: 'fade' });
        const url = await renderProject({ w: W, h: H, layers }, .22, 'image/jpeg', .75, true);
        if (r !== run.current) return; setPv(p => ({ ...p, [s.id]: url }));
        await new Promise(res => setTimeout(res, 10));
      }
    })();
  }, [key]);
  const list = [...STYLES].sort((a, b) => (fv.includes(b.id) ? 1 : 0) - (fv.includes(a.id) ? 1 : 0));
  return <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">{list.map(s => <div key={s.id} className={`relative overflow-hidden rounded-xl border-2 ${style === s.id ? 'border-gold' : 'border-transparent'}`}>
    <button className="block w-full" onClick={() => setStyle(s.id)}>
      {pv[s.id] ? <img src={pv[s.id]} alt="" className="aspect-[4/5] w-full object-cover" /> : <div className="grid aspect-[4/5] w-full place-items-center bg-card2"><Loader2 size={16} className="animate-spin text-mute" /></div>}
      <div className="truncate bg-card2 px-1.5 py-1 text-left text-[11px] font-semibold">{s.name}</div>
    </button>
    <button aria-label="Favourite" className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/50" onClick={() => setFv(favs.toggle(s.id))}><Star size={14} className={fv.includes(s.id) ? 'fill-gold text-gold' : 'text-white'} /></button>
  </div>)}</div>;
}

function Creations() {
  const nav = useNavigate();
  const [list, setList] = useState<Project[] | null>(null);
  const load = () => store.list().then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const dl = async (p: Project) => { const url = await renderProject(p, 1, 'image/png'); const a = document.createElement('a'); a.href = url; a.download = (p.name || 'LCL poster').replace(/[^\w\s-]/g, '') + '.png'; a.click(); };
  return <Section title="My Creations" eyebrow="Saved on this device">
    {list === null ? <Loading /> : list.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{list.map(p => <div key={p.id} className="card overflow-hidden">
      <button className="block w-full" onClick={() => nav('/studio/' + p.id)}>{p.thumb ? <img src={p.thumb} alt="" className="aspect-[4/5] w-full object-cover" /> : <div className="aspect-[4/5] bg-card2" />}</button>
      <div className="p-2"><div className="truncate text-[13px] font-semibold">{p.name}</div><div className="text-[11px] text-mute">{dfmt(new Date(p.updated).toISOString())}</div>
        <div className="mt-1.5 flex justify-between text-mute">
          <button aria-label="Edit" onClick={() => nav('/studio/' + p.id)}><Pencil size={15} /></button>
          <button aria-label="Rename" onClick={async () => { const n = prompt('Poster name', p.name); if (n) { await store.put({ ...p, name: n }); load(); } }}><span className="text-[11px] font-bold">Aa</span></button>
          <button aria-label="Duplicate" onClick={async () => { await store.put({ ...p, id: uid(), name: p.name + ' copy' }); load(); }}><Copy size={15} /></button>
          <button aria-label="Download" onClick={() => dl(p)}><Download size={15} /></button>
          <button aria-label="Delete" onClick={async () => { if (confirm(`Delete “${p.name}”?`)) { await store.del(p.id); load(); } }}><Trash2 size={15} /></button>
        </div></div>
    </div>)}</div> : <div className="card card-pad text-[13.5px] text-mute">Posters you generate are saved here automatically. Open one to keep editing.</div>}
  </Section>;
}

function AiCard() {
  return <Section title="Create with AI" eyebrow="Backgrounds"><div className="space-y-3">
    <div className="card card-pad space-y-2 text-[13.5px]">
      <p className="flex gap-2"><Sparkles size={18} className="shrink-0 text-gold" />Open any poster, go to <b>Design</b>, and use <b>Create with AI</b> to describe a background — generate one or three, then apply it to the poster. Your players, crests and match details stay on top.</p>
      <p className="text-sub">Player photos and match details are never AI-generated: real photos and recorded data only.</p>
    </div>
    <AiAdmin />
  </div></Section>;
}
