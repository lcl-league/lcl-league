import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Empty, Loading, PageHead, Seg } from '../components/ui';
import { dfmt, titleCase } from '../lib/format';
import { PosterBtn } from './Milestones';
import { badgesOf, DEFAULT_BADGES, DEFAULT_WATCH, eventText, legacyApi, loadLegacy, waShare, watchText, type Badge, type LAudit, type LegacyData, type LEvent, type LPost, type LSettings, type LWatch } from '../lib/legacy';

// LCL Legacy Hub — Breaking News, Milestone Speed Rankings, History to Watch, Hall of Fame, History Book and Badges.
// Statistics come only from the scorecards on this site (data/legacy.json). Nothing is shown to members until an admin publishes it.
type Tab = 'news' | 'speed' | 'watch' | 'hof' | 'history' | 'badges' | 'admin';
const TABS: [Tab, string][] = [['news', '🚨 Breaking News'], ['speed', '⚡ Speed Rankings'], ['watch', '👀 History to Watch'], ['hof', '🏛️ Hall of Fame'], ['history', '📖 History Book'], ['badges', '🎖️ Badges']];
const LAB: Record<string, string> = { r: 'runs', w: 'wickets', s6: 'sixes', m: 'matches', f100: 'centuries' };
const chip = (on: boolean) => `shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${on ? 'border-gold bg-gold/15 text-gold' : 'border-line text-mute hover:text-ink'}`;
// WhatsApp-style *bold* in the preview
const Rich = ({ t }: { t: string }) => <>{t.split('\n').map((l, i) => <span key={i}>{l.split(/(\*[^*]+\*)/).map((s, j) => /^\*[^*]+\*$/.test(s) ? <b key={j}>{s.slice(1, -1)}</b> : s)}<br /></span>)}</>;

export default function Legacy() {
  const { isAdmin } = useAuth();
  const [sp, setSp] = useSearchParams(); const t0 = sp.get('tab') as Tab; const tab: Tab = TABS.some(x => x[0] === t0) || (t0 === 'admin' && isAdmin) ? t0 : 'news';
  const [d, setD] = useState<LegacyData | null>(null), [err, setErr] = useState(false);
  const [pub, setPub] = useState<{ posts: LPost[]; settings: LSettings } | null>(null);
  useEffect(() => { loadLegacy().then(setD).catch(() => setErr(true)); legacyApi.pub().then(setPub); }, []);
  if (err) return <Empty title="The Legacy Hub is being prepared">It appears after the next scorecard import.</Empty>;
  if (!d || !pub) return <Loading />;
  const badges = pub.settings.badges?.length ? pub.settings.badges : DEFAULT_BADGES;
  return <div className="space-y-5">
    <PageHead eyebrow="LCL Legacy Hub" title="Legends, records & history" sub={`Every milestone, record and fastest-ever achievement from LCL scorecards — updated ${dfmt(d.lastDate)}.`} />
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{[...TABS, ...(isAdmin ? [['admin', '🛡️ Admin'] as [Tab, string]] : [])].map(([k, l]) =>
      <button key={k} onClick={() => setSp(k === 'news' ? {} : { tab: k })} className={chip(tab === k)}>{l}</button>)}</div>
    {tab === 'news' && <News posts={pub.posts.filter(p => p.kind !== 'watch')} admin={isAdmin} />}
    {tab === 'speed' && <Speed d={d} />}
    {tab === 'watch' && <News posts={pub.posts.filter(p => p.kind === 'watch')} admin={isAdmin} watch />}
    {tab === 'hof' && <Hof d={d} />}
    {tab === 'history' && <History d={d} />}
    {tab === 'badges' && <Badges d={d} defs={badges} />}
    {tab === 'admin' && isAdmin && <Admin d={d} onChange={() => legacyApi.pub().then(setPub)} />}
  </div>;
}

// ---------- Breaking News / History to Watch (published posts only) ----------
function Share({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return <div className="flex flex-wrap gap-2">
    <button onClick={() => navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); })} className="rounded-full border border-line px-3 py-1 text-[12px] font-semibold">{ok ? '✓ Copied' : '📋 Copy text'}</button>
    <a href={waShare(text)} target="_blank" rel="noreferrer" className="rounded-full border border-green-500/50 px-3 py-1 text-[12px] font-semibold text-green-400">🟢 Share on WhatsApp</a>
  </div>;
}
function News({ posts, admin, watch }: { posts: LPost[]; admin: boolean; watch?: boolean }) {
  const feat = !watch ? posts.find(p => p.featured) : undefined;
  if (!posts.length) return <Empty title={watch ? 'No history in the making right now' : 'No breaking news yet'} icon={watch ? '👀' : '🚨'}>{watch ? 'When a player gets close to something historic, a teaser appears here — without saying who.' : 'Big milestones, records and fastest-ever feats appear here once the admins publish them.'}{admin ? ' Admins: open the 🛡️ Admin tab.' : ''}</Empty>;
  return <div className="space-y-3">
    {feat && <div className="card border-gold/60 p-4"><p className="text-[11px] font-bold uppercase tracking-wider text-gold">⭐ Achievement of the week</p><h3 className="mt-1 text-[17px] font-extrabold">{feat.title}</h3></div>}
    {posts.map(p => <div key={p.id} className="card p-4">
      <div className="flex items-center justify-between gap-2"><b className="text-[15px]">{p.title}</b><span className="shrink-0 text-[11px] text-mute">{p.published_at ? dfmt(p.published_at.slice(0, 10)) : ''}</span></div>
      <p className="mt-2 text-[13.5px] leading-relaxed text-ink/90"><Rich t={p.body} /></p>
      {p.player_key && p.card?.s && <Link to={`/players/${p.card.s}`} className="mt-1 inline-block text-[12.5px] font-semibold text-gold">View player →</Link>}
      <div className="mt-3"><Share text={p.body} /></div>
    </div>)}
  </div>;
}

// ---------- Milestone Speed Rankings ----------
function Speed({ d }: { d: LegacyData }) {
  const scopes = d.scopes.filter(s => Object.keys(d.speed[s.id] || {}).length);
  const [sc, setSc] = useState(scopes.find(s => s.id === 'comp:LCL')?.id || scopes[0]?.id), lists = d.speed[sc] || {};
  const keys = Object.keys(lists); const [k, setK] = useState(''); const key = keys.includes(k) ? k : keys.find(x => x === 'r:1000') || keys[0]; const L = lists[key];
  return <div className="space-y-3">
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{scopes.map(s => <button key={s.id} onClick={() => setSc(s.id)} className={chip(sc === s.id)}>{s.label}</button>)}</div>
    <div className="flex flex-wrap gap-1.5">{keys.map(x => <button key={x} onClick={() => setK(x)} className={chip(key === x)}>{lists[x].title.replace('Fastest to ', '')}</button>)}</div>
    {L && <div className="card overflow-x-auto">
      <div className="border-b border-line/60 px-4 py-3"><b className="text-[15px]">{L.title}</b><p className="text-[12px] text-mute">{d.scopes.find(s => s.id === sc)?.label} · counted in {L.unit} · {L.achievers} player{L.achievers === 1 ? '' : 's'} got there · equal {L.unit} share the same place</p></div>
      <table className="w-full text-[13px]"><thead><tr className="text-left text-[11px] uppercase text-mute"><th className="px-3 py-2">#</th><th className="px-3 py-2">Player</th><th className="px-3 py-2 text-right">{L.unit}</th><th className="px-3 py-2">Reached on</th></tr></thead>
        <tbody>{L.rows.map((r, i) => <tr key={i} className="border-t border-line/40"><td className="px-3 py-2 font-bold">{r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : r.rank}</td>
          <td className="px-3 py-2"><Link to={`/players/${r.s}`} className="font-semibold hover:text-gold">{r.n}</Link>{r.team && <span className="ml-1.5 text-[11px] text-mute">{r.team}</span>}</td>
          <td className="px-3 py-2 text-right font-bold tabular-nums">{r.v}</td><td className="px-3 py-2 text-mute">{dfmt(r.date)}</td></tr>)}</tbody></table>
    </div>}
    <p className="text-[11.5px] text-mute">Only players whose every match in {d.scopes.find(s => s.id === sc)?.label} has a full scorecard are ranked ({d.incomplete[sc] || 0} player{(d.incomplete[sc] || 0) === 1 ? ' is' : 's are'} left out because older matches only have totals — we never guess their innings). A batting innings counts when the player faced a ball, scored or was out; a bowling innings when he bowled a ball.</p>
  </div>;
}

// ---------- Hall of Fame ----------
function Hof({ d }: { d: LegacyData }) {
  const scopes = d.scopes.filter(s => d.records.some(r => r.scope === s.id)); const [sc, setSc] = useState('career');
  const recs = d.records.filter(r => r.scope === sc); const groups = [...new Set(recs.map(r => r.group))];
  return <div className="space-y-4">
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{scopes.map(s => <button key={s.id} onClick={() => setSc(s.id)} className={chip(sc === s.id)}>{s.label}</button>)}</div>
    {groups.map(g => <div key={g}><h3 className="mb-2 text-[13px] font-bold uppercase tracking-wider text-gold">{g}</h3>
      <div className="grid gap-3 md:grid-cols-2">{recs.filter(r => r.group === g).map((r, i) => <div key={i} className="card p-4">
        <p className="text-[12px] font-semibold text-mute">{r.title}</p>
        {(r as any).labelled ? <ul className="mt-1 space-y-1">{r.holders.map((h: any, j: number) => <li key={j} className="flex items-baseline justify-between gap-2 text-[13px]"><span className="min-w-0 truncate"><span className="mr-1.5 text-[11px] font-bold uppercase text-mute">{h.lab}</span>{h.s ? <Link to={`/players/${h.s}`} className="font-semibold hover:text-gold">{h.n}</Link> : <b>{h.n || h.team}</b>}</span><span className="shrink-0 font-bold text-gold">{h.value}</span></li>)}</ul> : <>
        {r.holders.slice(0, 1).map((h: any, j) => <div key={j} className="mt-1"><div className="flex items-baseline justify-between gap-2"><b className="truncate text-[16px]">{h.s ? <Link to={`/players/${h.s}`} className="hover:text-gold">{h.n}</Link> : h.n || h.team}</b><span className="shrink-0 font-extrabold text-gold">{h.value}</span></div>
          {(h.vs || h.tour || h.date) && <p className="text-[11.5px] text-mute">{[h.vs ? 'v ' + h.vs : '', h.tour ? titleCase(h.tour) : '', h.date ? dfmt(h.date) : ''].filter(Boolean).join(' · ')}</p>}</div>)}
        {r.holders.length > 1 && <ol className="mt-2 space-y-0.5 text-[12.5px] text-mute">{r.holders.slice(1, 5).map((h: any, j) => <li key={j} className="flex justify-between gap-2"><span className="truncate">{h.rk || j + 2}. {h.n || h.team}</span><span>{h.value}</span></li>)}</ol>}
        {(r as any).hist?.length > 1 && <details className="mt-2 text-[12px]"><summary className="cursor-pointer font-semibold text-sub">📜 Record history</summary>
          <ol className="mt-1 space-y-0.5 text-mute">{(r as any).hist.map((h: any, j: number) => <li key={j} className="flex justify-between gap-2"><span className="truncate">{j === 0 ? '👑 ' : ''}{h.n}</span><span className="shrink-0">{h.value} · {dfmt(h.date)}</span></li>)}</ol></details>}
        </>}
      </div>)}</div></div>)}
  </div>;
}

// ---------- History Book ----------
function History({ d }: { d: LegacyData }) {
  const [k, setK] = useState('all'); const KINDS: [string, string][] = [['all', 'Everything'], ['record', '🔥 Records broken'], ['champion', '🏆 Champions'], ['first', '🥇 Firsts']];
  const rows = d.history.filter(h => k === 'all' || h.kind === k).sort((a, b) => b.date.localeCompare(a.date));
  return <div className="space-y-3">
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{KINDS.map(([x, l]) => <button key={x} onClick={() => setK(x)} className={chip(k === x)}>{l}</button>)}</div>
    <ol className="relative space-y-3 border-l border-line pl-5">{rows.map((h, i) => <li key={i}><span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-gold" />
      <p className="text-[11.5px] font-semibold text-mute">{dfmt(h.date)}</p><p className="text-[14px] font-semibold">{h.title}</p><p className="text-[12.5px] text-mute">{h.text}</p></li>)}</ol>
    {!rows.length && <p className="text-[13px] text-mute">Nothing here yet.</p>}
  </div>;
}

// ---------- Badges ----------
function Badges({ d, defs }: { d: LegacyData; defs: Badge[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const holders = useMemo(() => { const m: Record<string, string[]> = {}; for (const [k, p] of Object.entries(d.players)) for (const b of badgesOf(p, defs)) (m[b.id] ||= []).push(k); return m; }, [d, defs]);
  const name = (k: string) => d.speed && Object.values(d.speed).flatMap(s => Object.values(s)).flatMap(l => l.rows).find(r => r.k === k)?.n || k.replace(/\b\w/g, c => c.toUpperCase());
  return <div className="space-y-3"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{defs.filter(b => b.on !== false).map(b => <button key={b.id} onClick={() => setOpen(open === b.id ? null : b.id)} className="card p-4 text-left hover:border-gold/60">
    <div className="flex items-center gap-3"><span className="text-[30px]">{b.icon}</span><div><b className="text-[14.5px]">{b.name}</b><p className="text-[12px] text-mute">{(holders[b.id] || []).length} player{(holders[b.id] || []).length === 1 ? '' : 's'}</p></div></div>
    {open === b.id && <p className="mt-2 text-[12.5px] text-mute">{(holders[b.id] || []).map(name).sort().join(' · ') || 'No one yet — who will be first?'}</p>}
  </button>)}</div>
    <p className="text-[11.5px] text-mute">Badges use career totals from LCL scorecards (including older matches recorded as totals). Tap a badge to see who has it.</p></div>;
}

// ---------- Admin ----------
type ATab = 'pending' | 'posts' | 'watch' | 'settings' | 'log';
function Admin({ d, onChange }: { d: LegacyData; onChange: () => void }) {
  const [a, setA] = useState<{ posts: LPost[]; settings: LSettings; audit: LAudit[] } | null>(null), [err, setErr] = useState(''), [t, setT] = useState<ATab>('posts'), [msg, setMsg] = useState('');
  const load = () => legacyApi.admin().then(x => { setA(x); setErr(''); return x; }).catch(e => { setErr(e.message); return null; });
  // new achievements arrive as ready-written drafts (Supabase also does this every 10 minutes and alerts the admins)
  useEffect(() => { load().then(async x => {
    if (!x) return; const have = new Set(x.posts.map(p => p.key)); const th = { ...DEFAULT_WATCH, ...(x.settings.watch || {}) } as Record<string, number>;
    const todo = [...(d.drafts || []), ...(d.watchDrafts || []).filter(w => w.need <= (th[w.stat] || 0)).map(w => ({ ...w, kind: 'watch' }))].filter(p => !have.has(p.key));
    let n = 0; for (const p of todo) { try { await legacyApi.save({ key: p.key, kind: p.kind, title: p.title, body: p.body, player_key: p.player_key, card: p.card, status: 'draft' }); n++; } catch { /* another admin got there first */ } }
    if (n) load();
  }); }, []);
  const act = async (f: () => Promise<unknown>, ok: string) => { try { await f(); setMsg(ok); setTimeout(() => setMsg(''), 2500); await load(); onChange(); } catch (e: any) { alert(e.message); } };
  if (err) return <Empty title="Admin tools not ready" icon="🛡️">{err} Open <a className="text-gold underline" href="https://supabase.com/dashboard/project/irowyqudtcthbgjciguy/sql/new" target="_blank" rel="noreferrer">https://supabase.com/dashboard/project/irowyqudtcthbgjciguy/sql/new</a></Empty>;
  if (!a) return <Loading />;
  const used = new Set(a.posts.map(p => p.key)); const pending = d.events.filter(e => !used.has(e.key));
  return <div className="space-y-3">
    <Seg label="Admin" value={t} onChange={setT} options={[['posts', `To approve (${a.posts.filter(p => p.status === 'draft' || p.status === 'approved').length})`], ['pending', `Smaller milestones (${pending.length})`], ['watch', 'History to Watch'], ['settings', 'Settings'], ['log', 'History log']]} />
    {msg && <p className="rounded-lg bg-green-500/15 px-3 py-2 text-[13px] font-semibold text-green-400">✓ {msg}</p>}
    {t === 'pending' && <div className="space-y-2"><p className="text-[12.5px] text-mute">Smaller milestones from the last 60 days. Big ones (fastest ever, records, 1,000 runs, 100 wickets…) are written for you automatically under “To approve”. Tap “Create draft” to announce one of these too.</p>
      {pending.map(e => <PendingRow key={e.key} e={e} onDraft={() => { const x = eventText(e); act(() => legacyApi.save({ key: e.key, kind: e.kind === 'milestone' ? 'milestone' : e.kind === 'champion' ? 'tournament' : e.kind, title: x.title, body: x.body, player_key: e.k || null, card: { k: e.k, n: e.n, s: e.s, team: e.team, stat: e.stat, t: e.t, scope: e.scope } }), 'Draft created — find it under Announcements'); }} />)}
      {!pending.length && <p className="text-[13px] text-mute">All caught up.</p>}</div>}
    {t === 'posts' && <Posts posts={a.posts} act={act} />}
    {t === 'watch' && <WatchAdmin d={d} th={{ ...DEFAULT_WATCH, ...(a.settings.watch || {}) }} used={used} act={act} />}
    {t === 'settings' && <Settings s={a.settings} act={act} />}
    {t === 'log' && <div className="card divide-y divide-line/50">{a.audit.map((x, i) => <div key={i} className="flex justify-between gap-3 px-4 py-2 text-[12.5px]"><span><b>{x.by}</b> · {x.action}{x.post ? ` · post #${x.post}` : ''}</span><span className="shrink-0 text-mute">{new Date(x.at).toLocaleString()}</span></div>)}{!a.audit.length && <p className="p-4 text-[13px] text-mute">Nothing yet.</p>}</div>}
  </div>;
}
function PendingRow({ e, onDraft }: { e: LEvent; onDraft: () => void }) {
  const icon = e.kind === 'fastest' ? '⚡' : e.kind === 'record' ? '🔥' : e.kind === 'champion' ? '🏆' : e.kind === 'first' ? '🥇' : '🏏';
  return <div className="card flex flex-wrap items-center gap-2 px-4 py-3"><span className="text-[18px]">{icon}</span>
    <div className="min-w-0 flex-1"><b className="text-[14px]">{e.title}</b><p className="text-[11.5px] text-mute">{dfmt(e.date)}{e.speed ? ` · ${e.v} ${e.unit} — #${e.speed.pos} fastest of ${e.speed.of}` : ''}</p></div>
    {e.k && e.t && <PosterBtn small x={{ k: e.k, n: e.n || '', v: e.t, what: `${LAB[e.stat || ''] || ''} ${e.scope === 'LCL (league)' ? 'in LCL' : ''}`.trim(), sub: e.speed ? `${e.v} ${e.unit} · ${e.speed.pos === 1 ? 'the fastest ever' : `#${e.speed.pos} fastest ever`}` : dfmt(e.date), head: e.kind === 'fastest' ? 'BREAKING NEWS' : undefined, t: e.team || '' }} />}
    <button onClick={onDraft} className="rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-black">Create draft</button></div>;
}
function Posts({ posts, act }: { posts: LPost[]; act: (f: () => Promise<unknown>, ok: string) => void }) {
  const [f, setF] = useState<'all' | LPost['status']>(posts.some(p => p.status === 'draft' || p.status === 'approved') ? 'draft' : 'all'), [edit, setEdit] = useState<number | null>(null), [body, setBody] = useState(''), [title, setTitle] = useState('');
  const [nw, setNw] = useState(false);
  const rows = posts.filter(p => f === 'all' || p.status === f || (f === 'draft' && p.status === 'approved')).sort((x, y) => (x.kind === 'watch' ? 1 : 0) - (y.kind === 'watch' ? 1 : 0));
  const TONE: Record<string, string> = { draft: 'text-mute', approved: 'text-blue-400', published: 'text-green-400', archived: 'text-mute line-through' };
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-1.5">{([['draft', 'To approve'], ['published', 'Published'], ['archived', 'Rejected / old'], ['all', 'All']] as const).map(([x, l]) => <button key={x} onClick={() => setF(x)} className={chip(f === x)}>{l}</button>)}
      <button onClick={() => { setNw(true); setTitle(''); setBody('🚨 *BREAKING NEWS*\n\n'); }} className="ml-auto rounded-full bg-gold px-3 py-1.5 text-[12px] font-bold text-black">+ Write news</button></div>
    {nw && <div className="card space-y-2 p-4"><input value={title} onChange={e => setTitle(e.target.value)} placeholder="Headline" className="w-full rounded-lg border border-line bg-card2 px-3 py-2 text-[14px]" />
      <textarea value={body} onChange={e => setBody(e.target.value)} rows={7} className="w-full rounded-lg border border-line bg-card2 px-3 py-2 text-[13px]" />
      <div className="flex gap-2"><button onClick={() => title.trim() && act(() => legacyApi.save({ kind: 'breaking', title, body, card: {} }).then(() => setNw(false)), 'Draft saved')} className="rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-black">Save draft</button><button onClick={() => setNw(false)} className="text-[12px] text-mute">Cancel</button></div></div>}
    {rows.map(p => <div key={p.id} className="card p-4">
      <div className="flex flex-wrap items-center gap-2"><b className="flex-1 text-[14px]">{p.kind === 'watch' ? '👀 ' : ''}{p.title}</b><span className={`text-[11px] font-bold uppercase ${TONE[p.status]}`}>{p.status}</span>{p.featured && <span className="text-[11px] font-bold text-gold">⭐ Featured</span>}</div>
      {p.kind === 'watch' && p.card?.n && <p className="mt-1 text-[11.5px] text-mute">🔒 Admins only: about {p.card.n} — members never see this</p>}
      {edit === p.id ? <div className="mt-2 space-y-2"><input value={title} onChange={e => setTitle(e.target.value)} className="w-full rounded-lg border border-line bg-card2 px-3 py-2 text-[14px]" /><textarea value={body} onChange={e => setBody(e.target.value)} rows={8} className="w-full rounded-lg border border-line bg-card2 px-3 py-2 text-[13px]" />
        <div className="flex gap-2"><button onClick={() => act(() => legacyApi.save({ id: p.id, title, body, status: p.status }).then(() => setEdit(null)), 'Saved')} className="rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-black">Save</button><button onClick={() => setEdit(null)} className="text-[12px] text-mute">Cancel</button></div></div>
        : <p className="mt-2 text-[13px] leading-relaxed text-ink/90"><Rich t={p.body} /></p>}
      <div className="mt-3 flex flex-wrap gap-2 text-[12px] font-semibold">
        {edit !== p.id && p.status !== 'archived' && <button onClick={() => { setEdit(p.id); setBody(p.body); setTitle(p.title); }} className="rounded-full border border-line px-3 py-1">✏️ Edit</button>}
        {(p.status === 'draft' || p.status === 'approved') && <button onClick={() => act(() => legacyApi.approvePublish(p.id), 'Published — it is on the home page and the Legacy Hub')} className="rounded-full bg-green-500 px-3 py-1 text-black">✓ Approve & publish</button>}
        {p.status === 'published' && !p.featured && p.kind !== 'watch' && <button onClick={() => act(() => legacyApi.save({ id: p.id, status: 'published', featured: true }), 'Now the Achievement of the Week')} className="rounded-full border border-gold/60 px-3 py-1 text-gold">⭐ Achievement of the week</button>}
        {p.status !== 'archived' && <button onClick={() => act(() => legacyApi.save({ id: p.id, status: 'archived', featured: false }), p.status === 'published' ? 'Taken down' : 'Rejected')} className="rounded-full border border-line px-3 py-1 text-mute">{p.status === 'published' ? '🗄️ Take down' : '✗ Reject'}</button>}
        {p.status === 'archived' && <button onClick={() => act(() => legacyApi.save({ id: p.id, status: 'draft' }), 'Back to drafts')} className="rounded-full border border-line px-3 py-1">↩︎ Restore</button>}
      </div>
      <div className="mt-2"><Share text={p.body} /></div>
    </div>)}
    {!rows.length && <p className="text-[13px] text-mute">{f === 'draft' ? 'Nothing to approve — new achievements appear here by themselves after each scorecard import.' : 'Nothing here.'}</p>}
  </div>;
}
function WatchAdmin({ d, th, used, act }: { d: LegacyData; th: { r: number; w: number; s6: number; m: number }; used: Set<string | null>; act: (f: () => Promise<unknown>, ok: string) => void }) {
  const [onlyHist, setOnlyHist] = useState(true);
  const rows = d.watch.filter(w => w.need <= (th as any)[w.stat] && (!onlyHist || w.hook)).sort((a, b) => (a.hook ? 0 : 1) - (b.hook ? 0 : 1) || a.need / ((th as any)[a.stat] || 1) - b.need / ((th as any)[b.stat] || 1));
  return <div className="space-y-2">
    <div className="rounded-lg border border-gold/40 bg-gold/5 px-3 py-2 text-[12.5px]">🔒 Only admins see names on this list. The teaser you publish never names the player or his team. Close = within {th.r} runs, {th.w} wickets, {th.s6} sixes or {th.m} matches (change in Settings).</div>
    <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={onlyHist} onChange={e => setOnlyHist(e.target.checked)} /> Only historic ones (first ever, fastest ever, top-5 fastest)</label>
    {rows.map((w, i) => { const key = `watch:${w.scope}:${w.stat}:${w.next}:${w.k}`; const x = watchText(w); return <div key={i} className="card flex flex-wrap items-center gap-2 px-4 py-3">
      <div className="min-w-0 flex-1"><b className="text-[14px]">{w.n}</b> <span className="text-[11.5px] text-mute">{w.team}</span>
        <p className="text-[12.5px]">{w.cur.toLocaleString('en-IN')} → <b>{w.next.toLocaleString('en-IN')} {LAB[w.stat]}</b> · {w.scopeLabel} · needs <b>{w.need}</b>{w.hook ? <span className="ml-1 font-bold text-gold">{w.hook === 'first' ? '· FIRST EVER' : w.hook === 'fastest' ? '· could be FASTEST EVER' : `· could be top ${w.hook.slice(3)} fastest`}</span> : null}</p></div>
      <PosterBtn small x={{ k: w.k, n: w.n, v: w.next, what: `${LAB[w.stat]}${w.scope === 'career' ? '' : ' in LCL'}`, sub: `One player needs just ${w.need} more — who will it be?`, head: 'HISTORY TO WATCH', anon: true, t: '' }} />
      {used.has(key) ? <span className="text-[11.5px] text-mute">Teaser made</span> : <button onClick={() => act(() => legacyApi.save({ key, kind: 'watch', title: x.title, body: x.body, player_key: w.k, card: { k: w.k, n: w.n, team: w.team, stat: w.stat, next: w.next, scope: w.scope, need: w.need } }), 'Teaser drafted — approve & publish it under Announcements')} className="rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-black">Create teaser</button>}
    </div>; })}
    {!rows.length && <p className="text-[13px] text-mute">No one is that close right now.</p>}
  </div>;
}
function Settings({ s, act }: { s: LSettings; act: (f: () => Promise<unknown>, ok: string) => void }) {
  const [w, setW] = useState({ ...DEFAULT_WATCH, ...(s.watch || {}) }), [b, setB] = useState<Badge[]>(s.badges?.length ? s.badges : DEFAULT_BADGES);
  const num = (k: keyof typeof w, l: string) => <label className="flex items-center justify-between gap-2 text-[13px]">{l}<input type="number" min={1} value={w[k]} onChange={e => setW({ ...w, [k]: Math.max(1, +e.target.value || 1) })} className="w-20 rounded-lg border border-line bg-card2 px-2 py-1 text-right" /></label>;
  const set = (i: number, p: Partial<Badge>) => setB(b.map((x, j) => j === i ? { ...x, ...p } : x));
  const STATS: [string, string][] = [['r', 'Runs'], ['w', 'Wickets'], ['s6', 'Sixes'], ['f4', 'Fours'], ['m', 'Matches'], ['f50', 'Fifties'], ['f100', 'Centuries'], ['w5', '5-wicket hauls'], ['potm', 'POTM awards'], ['titles', 'Titles won'], ['records', 'Records held'], ['fastest1', 'Fastest-ever lists led']];
  return <div className="space-y-4">
    <div className="card space-y-2 p-4"><b className="text-[14px]">History to Watch — how close counts</b>{num('r', 'Runs away')}{num('w', 'Wickets away')}{num('s6', 'Sixes away')}{num('m', 'Matches away')}
      <button onClick={() => act(() => legacyApi.settings({ watch: w }), 'Saved')} className="rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-black">Save</button></div>
    <div className="card space-y-2 p-4"><b className="text-[14px]">Achievement badges</b>
      {b.map((x, i) => <div key={x.id} className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <input value={x.icon} onChange={e => set(i, { icon: e.target.value })} className="w-12 rounded border border-line bg-card2 px-1 py-1 text-center" />
        <input value={x.name} onChange={e => set(i, { name: e.target.value })} className="min-w-0 flex-1 rounded border border-line bg-card2 px-2 py-1" />
        <select value={x.stat} onChange={e => set(i, { stat: e.target.value })} className="rounded border border-line bg-card2 px-1 py-1">{STATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input type="number" min={1} value={x.t} onChange={e => set(i, { t: Math.max(1, +e.target.value || 1) })} className="w-20 rounded border border-line bg-card2 px-2 py-1 text-right" />
        <label className="flex items-center gap-1"><input type="checkbox" checked={x.on !== false} onChange={e => set(i, { on: e.target.checked })} />On</label></div>)}
      <div className="flex gap-2"><button onClick={() => setB([...b, { id: 'b' + Date.now(), icon: '🎖️', name: 'New badge', stat: 'r', t: 100 }])} className="rounded-full border border-line px-3 py-1 text-[12px] font-semibold">+ Add badge</button>
        <button onClick={() => act(() => legacyApi.settings({ badges: b }), 'Badges saved')} className="rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-black">Save badges</button></div>
      <p className="text-[11.5px] text-mute">Badges are for runs, wickets, matches, awards and records only — no fielding or player-role badges.</p></div>
  </div>;
}

