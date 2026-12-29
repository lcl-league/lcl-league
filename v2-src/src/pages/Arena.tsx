import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Flag, Loader2, Share2 } from 'lucide-react';
import { arena, BADGES, ideasFor, left, missing, monthName, nice, opWord, shareChallenge, STATUS, sticker, thisMonth, useArenaCan, type BoardRow, type Ch, type Opts, type Rival, type Room } from '../lib/arena';
import { useTr } from '../lib/lang';
import { LCL, P, useData } from '../lib/data';
import { Avatar, Empty, Loading, PageHead, Section, Seg } from '../components/ui';
import ArenaChat from '../components/ArenaChat';
import ArenaCard from '../components/ArenaCard';
import { arenaResultPoster, arenaWeekPoster } from '../lib/rankposter';
import { sharePng } from '../lib/quizposter';
import { useAuth } from '../lib/auth';

type Tab = 'chat' | 'feed' | 'create' | 'board' | 'me' | 'rules';
const TABS: [Tab, string, string][] = [['feed', '⚔️', 'Challenges'], ['chat', '💬', 'Chat'], ['create', '➕', 'Create'], ['board', '🏆', 'Table'], ['me', '👤', 'Me']];

function Gate({ children }: { children: React.ReactNode }) {
  const can = useArenaCan();
  if (can === null) return <Loading />;
  if (can === undefined) return <Empty title="Challenge Arena is not set up yet" icon="🔥">An admin needs to run supabase/arena.sql in Supabase.</Empty>;
  if (!can) return <Empty title="Challenge Arena opens soon" icon="🔥">It is being tested by the admins. You'll get an alert when it opens.</Empty>;
  return <>{children}</>;
}

export default function Arena() {
  const [q, setQ] = useSearchParams();
  const raw = q.get('tab'), tab = (raw === 'mine' || raw === 'rivals' ? 'me' : raw as Tab) || (q.get('room') ? 'chat' : 'feed');
  const go = (t: Tab) => { const n = new URLSearchParams(); n.set('tab', t); setQ(n, { replace: true }); }; const t = useTr();
  return <Gate><div className="space-y-4">
    <div className="flex items-end justify-between gap-3"><div className="min-w-0"><h1 className="text-[24px] font-black leading-tight">🔥 {t('Challenge Arena')}</h1>
      <p className="text-[12.5px] text-mute">Predict real S09 matches against other members. Just for fun — no money.</p></div>
      <button onClick={() => go('rules')} className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold ${tab === 'rules' ? 'bg-gold text-deep' : 'bg-card2 text-sub'}`}>❓ How it works</button></div>
    <div className="sticky top-[calc(64px+var(--sat))] z-20 -mx-3 bg-bg/95 px-3 py-1 backdrop-blur"><div className="grid grid-cols-5 gap-1 rounded-2xl bg-card2 p-1">{TABS.map(([k, ic, l]) => <button key={k} onClick={() => go(k)}
      className={`flex flex-col items-center rounded-xl py-1.5 text-[11px] font-semibold leading-tight ${tab === k ? 'bg-gold text-deep' : k === 'create' ? 'text-gold' : 'text-sub'}`}><span className="text-[18px]">{ic}</span>{t(l)}</button>)}</div></div>
    {tab === 'feed' && <Tour go={go} />}
    {tab === 'chat' && <ChatTab />}
    {tab === 'feed' && <Feed />}
    {tab === 'create' && <Create />}
    {tab === 'board' && <Board />}
    {tab === 'me' && <MeTab />}
    {tab === 'rules' && <Rules />}
  </div></Gate>;
}

function ChatTab() {
  const [q, setQ] = useSearchParams(); const [rooms, setRooms] = useState<Room[] | null>(null), [opts, setOpts] = useState<Opts | null>(null), [err, setErr] = useState('');
  const room = q.get('room') || 'general'; const [welcome, setWelcome] = useState<string | null>(null), [mutes, setMutes] = useState<{ target: string; name: string | null }[]>([]); const t = useTr();
  useEffect(() => { arena.mutes().then(setMutes); }, []);
  const muted = mutes.some(m => m.target === 'room:' + room);
  const toggle = async (target: string, on: boolean) => { try { await arena.mute(target, on); setMutes(await arena.mutes()); } catch (e: any) { setErr(e.message); } };
  useEffect(() => { arena.welcome().then(setWelcome); }, []);
  useEffect(() => { const f = () => arena.rooms().then(r => setRooms(r.filter(x => !(x.kind === 'team' && /\b(table\s*\d|winner|loser|qualifier|eliminator|semi\s*final|final|tbd|tbc)\b/i.test(x.title || x.room || ''))))).catch(e => setErr(e.message)); f(); const iv = setInterval(f, 30000); arena.options().then(setOpts).catch(() => { }); return () => clearInterval(iv); }, []);
  const cur = rooms?.find(r => r.room === room);
  return <div className="space-y-3">
    {err && <p className="text-red">{err}</p>}
    <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">{(rooms || []).map(r => <button key={r.room} onClick={() => { const n = new URLSearchParams(q); n.set('tab', 'chat'); n.set('room', r.room); setQ(n, { replace: true }); }}
      className={`relative shrink-0 rounded-xl border px-3 py-1.5 text-left text-[12.5px] ${r.room === room ? 'border-gold bg-gold/10' : 'border-line bg-card'}`}>
      <b className="block max-w-[200px] truncate">{nice(r.title.replace(/^(\S+) /, '$1 ')) || r.title}</b>
      <span className="block max-w-[200px] truncate text-[11px] text-mute">{r.last ? `${nice(r.last.name)}: ${sticker(r.last.body)?.join(' ') || r.last.body}` : r.kind === 'match' && r.at ? new Date(r.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'No messages yet'}</span>
      {r.unread > 0 && r.room !== room && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red px-1 text-[10px] font-bold text-white">{r.unread}</span>}
    </button>)}</div>
    <div className="flex items-start gap-2 text-[12.5px] text-mute"><span className="flex-1">{cur?.kind === 'team' ? 'Only members of this team (and admins) can read this room.' : cur?.kind === 'match' ? 'Talk about this match before, during and after the game.' : 'Open to everyone in the Challenge Arena. Be friendly 🙂'}</span>
      {room !== 'general' && <button className="shrink-0 rounded-full bg-card2 px-2.5 py-1 text-[11.5px] text-sub" onClick={() => toggle('room:' + room, !muted)}>{muted ? '🔔 ' + t('Unmute this room') : '🔕 ' + t('Mute this room')}</button>}</div>
    {mutes.some(m => m.target.startsWith('user:')) && <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-mute">🔇 Muted:{mutes.filter(m => m.target.startsWith('user:')).map(m => <button key={m.target} className="rounded-full bg-card2 px-2 py-0.5" onClick={() => toggle(m.target, false)}>{nice(m.name)} ✕</button>)}</div>}
    {room === 'general' && welcome && <div className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-[13px]">📌 {welcome}</div>}
    {room.startsWith('team:') && <TeamNote key={'n' + room} team={room.slice(5)} />}
    <ArenaChat key={room} room={room} members={opts?.members} placeholder="Message… (type @ to mention a member)" />
  </div>;
}

function Feed({ mine = false }: { mine?: boolean }) {
  const [f, setF] = useState(mine ? 'mine' : 'all'), [list, setList] = useState<Ch[] | null>(null), [err, setErr] = useState(''), [more, setMore] = useState(true), [waiting, setWaiting] = useState<Ch[]>([]);
  const [q, setQ] = useState(''), [hits, setHits] = useState<Ch[] | null>(null), [hl, setHl] = useState<{ matches: Ch[]; week: Ch | null } | null>(null);
  useEffect(() => { setList(null); arena.feed(f === 'open' ? 'all' : f).then(x => { const y = f === 'open' ? x.filter(c => c.open && !c.opponent && c.status === 'pending') : x; setList(y); setMore(f !== 'open' && x.length >= 20); }).catch(e => setErr(e.message)); arena.feed('pending').then(setWaiting).catch(() => { }); }, [f]);
  useEffect(() => { if (!mine) arena.highlights().then(setHl).catch(() => { }); }, [mine]);
  useEffect(() => { if (q.trim().length < 2) { setHits(null); return; } const t = setTimeout(() => arena.search(q.trim()).then(setHits).catch(e => setErr(e.message)), 350); return () => clearTimeout(t); }, [q]);
  const next = async () => { if (!list?.length) return; const x = await arena.feed(f, list[list.length - 1].id); setMore(x.length >= 20); setList([...list, ...x]); };
  const opts: [string, string][] = mine ? [['mine', 'All mine'], ['done', 'Finished']] : [['all', 'All'], ['open', '🎯 Open'], ['active', '🟢 Live'], ['trending', '🔥 Hot'], ['done', '✅ Done']];
  const [find, setFind] = useState(false);
  return <div className="space-y-3">
    {!mine && waiting.length > 0 && <div className="card border-gold/50 bg-gold/10 p-3"><b className="text-[14px]">⚔️ {waiting.length} challenge{waiting.length > 1 ? 's' : ''} waiting for your answer</b>
      <div className="mt-2 space-y-2">{waiting.map(c => <Link key={c.id} to={`/arena/c/${c.id}`} className="block rounded-xl bg-card px-3 py-2 text-[13px]"><b>{nice(c.creator_name)}</b>: “{c.statement}” · <span className="text-gold">Answer ›</span></Link>)}</div></div>}

    {hits && <div className="space-y-2"><div className="text-[12.5px] text-mute">{hits.length} found for “{q.trim()}”</div>{hits.length ? <div className="grid gap-3 md:grid-cols-2">{hits.map(c => <ArenaCard key={c.id} c={c} />)}</div> : null}</div>}
    {!mine && !hits && f === 'all' && <DailyPick />}
    {!mine && !hits && f === 'all' && <OpenStrip />}
    {!hits && !mine && f === 'all' && hl && (hl.week || hl.matches.length > 0) && <div>
      <div className="mb-1.5 text-[11.5px] font-bold uppercase tracking-wider text-gold">⭐ Top challenges</div>
      <div className="no-scrollbar -mx-3 flex snap-x gap-2 overflow-x-auto px-3 pb-1">{[...(hl.week ? [{ c: hl.week, tag: '⭐ Of the week' }] : []), ...hl.matches.slice(0, 4).map(c => ({ c, tag: (c.pinned ? '📌' : '🏏') + ' Of the match' }))].map(({ c, tag }) =>
        <div key={tag + c.id} className="w-[290px] shrink-0 snap-start"><div className="mb-0.5 text-[10.5px] font-semibold text-mute">{tag}</div><ArenaCard c={c} compact /></div>)}</div></div>}
    {!hits && <div className="flex items-center gap-2"><div className="min-w-0 flex-1 overflow-x-auto no-scrollbar"><Seg label="Show" value={f} onChange={setF} options={opts} /></div>
      {!mine && <button aria-label="Search" onClick={() => { setFind(!find); if (find) setQ(''); }} className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${find ? 'bg-gold text-deep' : 'bg-card2'}`}>🔎</button>}</div>}
    {!mine && (find || hits) && <input autoFocus className="input" placeholder="Search a member, player, team or words" value={q} onChange={e => setQ(e.target.value)} />}
    {err && <p className="text-red">{missing(err) ? 'Run the Challenge Arena SQL files (12 arena.sql, 13 arena2.sql) first.' : err}</p>}
    {hits ? null : list === null ? <Loading /> : !list.length ? <Empty title={f === 'trending' ? 'Nothing hot yet' : f === 'open' ? 'No open challenges right now' : mine ? 'You haven\'t made a challenge yet' : 'No challenges here yet'} icon="⚔️">Be the first — it takes 30 seconds.<br /><Link to="/arena?tab=create" className="btn-gold mt-3 inline-flex">➕ Make a challenge</Link></Empty>
      : <div className="grid gap-3 md:grid-cols-2">{list.map(c => <ArenaCard key={c.id} c={c} />)}</div>}
    {list && more && f !== 'trending' && list.length >= 20 && <button className="btn-ghost w-full" onClick={next}>Load more</button>}
  </div>;
}

function MeTab() {
  return <div className="space-y-4"><MyCorner />
    <Section title="📜 My challenges"><Feed mine /></Section>
    <Section title="👥 Rivalries"><Rivals /></Section>
    <AlertPrefs /></div>;
}

function MyCorner() {
  const me = useAuth().session?.user?.id; const [b, setB] = useState<string[]>([]), [act, setAct] = useState<any[] | null>(null);
  useEffect(() => { if (me) arena.badges(me).then(setB); arena.activity().then(setAct); }, [me]);
  return <div className="space-y-3">
    <div className="card p-3"><b className="text-[13px]">🎖️ My badges</b><div className="mt-2 flex flex-wrap gap-2">{Object.entries(BADGES).map(([k, [ic, l]]) => <span key={k} title={l} className={`rounded-full px-2.5 py-1 text-[12px] ${b.includes(k) ? 'bg-gold/20 text-ink' : 'bg-card2 text-mute opacity-60'}`}>{ic} {l}</span>)}</div></div>
    {act && act.length > 0 && <details className="card p-3" open><summary className="cursor-pointer text-[13px] font-bold">🔔 My arena activity</summary><div className="mt-2 divide-y divide-line/60">{act.slice(0, 15).map((a, i) => <a key={i} href={a.url} className="block py-2 text-[12.5px]"><b>{a.title}</b><span className="block text-mute">{a.body}</span><span className="text-[11px] text-mute">{new Date(a.at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></a>)}</div></details>}
  </div>;
}

// ---------------- create ----------------
const TYPES: [string, string, string][] = [
  ['team', '🛡️ Who wins', 'Pick the team that will win. Everyone can back a side.'],
  ['runs', '🏏 Runs', 'How many runs a player will score.'],
  ['wickets', '🎯 Wickets', 'How many wickets a player will take.'],
  ['sixes', '💥 Sixes', 'How many sixes a player will hit.'],
  ['fours', '4️⃣ Fours', 'How many fours a player will hit.'],
  ['team_total', '📊 Team score', 'How many runs a team will make.'],
  ['h2h', '⚔️ Player v player', 'Which of two players does better.'],
  ['custom', '✍️ My own words', 'Anything else — an admin checks the result.']
];
function Create() {
  const { s09, M } = useData(); const nav = useNavigate(); const [q] = useSearchParams();
  const [o, setO] = useState<Opts | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [allIdeas, setAllIdeas] = useState(false);
  const [f, setF] = useState({ type: q.get('type') || (q.get('player') ? 'runs' : 'team'), match: '', vs: q.get('vs') || '', player: q.get('player') || '', player2: q.get('player2') || '', team: q.get('team') || '', op: q.get('op') || 'gt', val: q.get('val') || '30', h2h: q.get('h2h') || 'runs', text: '', open: q.get('open') === '1', double: q.get('double') || '' });
  useEffect(() => { arena.options().then(x => { setO(x);
    const A = (q.get('a') || '').toUpperCase(), B = (q.get('b') || '').toUpperCase();
    const pre = A && B ? x.matches.find(mm => [mm.team_a.toUpperCase(), mm.team_b.toUpperCase()].sort().join() === [A, B].sort().join()) : null;
    setF(v => ({ ...v, match: v.match || pre?.match_id || x.matches[0]?.match_id || '' })); }).catch(e => setErr(e.message)); }, []);
  const m = o?.matches.find(x => x.match_id === f.match);
  const ideas = useMemo(() => m ? ideasFor(s09, m.team_a, m.team_b) : [], [m, s09]);
  const up = (s: string) => String(s || '').toUpperCase().replace(/GIANTS/g, 'GAINTS');
  const squad = useMemo((): { id: string; name: string; team: string }[] => { if (!m || !s09?.teams) return [] as { id: string; name: string; team: string }[];
    return s09.teams.filter((t: any) => [up(m.team_a), up(m.team_b)].includes(up(t.name))).flatMap((t: any) => (t.players || []).map((p: any) => ({ id: p.id, name: p.name, team: t.name }))); }, [m, s09]);
  const pn = (id: string) => squad.find((p: any) => p.id === id)?.name || (M && P(M, id)?.name) || id;
  const kind = ['runs', 'wickets', 'sixes', 'fours'].includes(f.type) ? 'player' : f.type;
  const unit = f.type === 'runs' ? 'runs' : f.type === 'team_total' ? 'runs' : f.type;
  const preview = !m ? '' : kind === 'team' ? (f.team ? `${nice(f.team)} will beat ${nice(f.team === m.team_a ? m.team_b : m.team_a)}` : '')
    : kind === 'player' ? (f.player ? `${nice(pn(f.player))} will ${f.type === 'runs' ? 'score' : f.type === 'wickets' ? 'take' : 'hit'} ${opWord(f.op)} ${f.val} ${unit}` : '')
    : kind === 'team_total' ? (f.team ? `${nice(f.team)} will score ${opWord(f.op)} ${f.val} runs` : '')
    : kind === 'h2h' ? (f.player && f.player2 ? `${nice(pn(f.player))} will ${f.h2h === 'runs' ? 'score more runs' : f.h2h === 'wickets' ? 'take more wickets' : 'hit more sixes'} than ${nice(pn(f.player2))}` : '')
    : f.text.trim();
  const opNote = { gt: `${+f.val + 1} or more`, gte: `${f.val} or more`, lt: `${+f.val - 1} or fewer`, lte: `${f.val} or fewer` }[f.op];
  const publish = async () => { setBusy(true); setErr('');
    try { const id = await arena.create({ kind, match_id: f.match, opponent: kind === 'team' || f.open || f.double ? null : f.vs, open: kind !== 'team' && f.open && !f.double, double: !!f.double && kind !== 'team', rematch_of: f.double || null, player: f.player || null, player_name: f.player ? pn(f.player) : null, player2: f.player2 || null, player2_name: f.player2 ? pn(f.player2) : null,
        team: f.team || null, metric: kind === 'h2h' ? f.h2h : kind === 'player' ? f.type : null, op: f.op, val: f.val, statement: f.text });
      nav(`/arena/c/${id}`); } catch (e: any) { setErr(e.message); } setBusy(false); };
  if (!o) return err ? <p className="text-red">{err}</p> : <Loading />;
  if (!o.matches.length) return <Empty title="No upcoming match to challenge on" icon="🏏">Challenges open when the next S09 fixtures are set.</Empty>;
  const S = (l: string, el: React.ReactNode) => <label className="block min-w-0"><span className="mb-1 block text-[12px] font-bold uppercase tracking-wider text-mute">{l}</span>{el}</label>;
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return <div className="card card-pad min-w-0 space-y-3.5 overflow-hidden">
    {S('1 · Which match?', <div className="grid gap-2 sm:grid-cols-2">{o.matches.slice(0, 6).map(x => <button key={x.match_id} onClick={() => setF({ ...f, match: x.match_id, player: '', player2: '', team: '' })}
      className={`min-w-0 rounded-xl border px-3 py-2 text-left ${f.match === x.match_id ? 'border-gold bg-gold/10' : 'border-line'}`}><b className="block truncate text-[13.5px]">{nice(x.team_a)} v {nice(x.team_b)}</b>
      <span className="text-[11.5px] text-mute">{new Date(x.starts_at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · closes in {left(x.starts_at)}</span></button>)}</div>)}
    {ideas.length > 0 && <div><span className="mb-1 block text-[12px] font-bold uppercase tracking-wider text-mute">💡 In a hurry? Tap a ready-made idea</span>
      <div className="flex flex-wrap gap-1.5">{ideas.slice(0, allIdeas ? 99 : 4).map((i, n) => <button key={n} onClick={() => setF(v => ({ ...v, player: '', player2: '', team: '', ...i.fill }))} className="max-w-full rounded-full border border-line bg-card2 px-3 py-1.5 text-left text-[12.5px] hover:border-gold">{i.label}</button>)}{ideas.length > 4 && !allIdeas && <button className="rounded-full px-3 py-1.5 text-[12.5px] text-gold" onClick={() => setAllIdeas(true)}>+ {ideas.length - 4} more ideas</button>}</div></div>}
    {S('2 · What do you predict?', <><div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">{TYPES.map(([k, l]) => <button key={k} onClick={() => setF({ ...f, type: k })} className={`min-w-0 rounded-xl border px-2 py-2 text-left text-[13px] font-semibold ${f.type === k ? 'border-gold bg-gold/10' : 'border-line'}`}>{l}</button>)}</div>
      <p className="mt-1 text-[12px] text-mute">{TYPES.find(x => x[0] === f.type)?.[2]}</p></>)}
    {kind !== 'team' && f.double && <div className="rounded-xl border border-red/40 bg-red/10 p-3 text-[13px]"><b>🎲 Double or nothing</b> v {nice(o.members.find(x => x.id === f.vs)?.name) || 'your last opponent'} — a rematch worth <b>double points</b>. They must accept it. <button className="ml-1 text-gold underline" onClick={() => setF({ ...f, double: '' })}>Make it a normal challenge</button></div>}
    {kind !== 'team' && !f.double && S('3 · Who do you challenge?', <div className="space-y-2">
      <label className="flex items-start gap-2 rounded-xl border border-line p-2.5 text-[13px]"><input type="checkbox" className="mt-0.5" checked={f.open} onChange={e => setF({ ...f, open: e.target.checked })} /><span><b>🎯 Anyone can accept</b><span className="block text-[11.5px] text-mute">It is posted in the match chat. The first member to accept becomes your opponent.</span></span></label>
      {!f.open && <select className="select w-full min-w-0" value={f.vs} onChange={set('vs')}><option value="">Pick a member…</option>{o.members.map(x => <option key={x.id} value={x.id}>{nice(x.name)}{x.team ? ` · ${nice(x.team)}` : ''}</option>)}</select>}</div>)}
    {kind === 'team' && m && S('3 · Which team will win?', <div className="grid grid-cols-2 gap-2">{[m.team_a, m.team_b].map(t => <button key={t} onClick={() => setF({ ...f, team: t })} className={`rounded-xl border p-2.5 text-[13.5px] font-semibold ${f.team === t ? 'border-gold bg-gold/10' : 'border-line'}`}>{M ? LCL.teamInfo(t, M.cfg).name : nice(t)}</button>)}</div>)}
    {kind === 'team_total' && m && S('4 · Team', <select className="select w-full min-w-0" value={f.team} onChange={set('team')}><option value="">Pick a team…</option>{[m.team_a, m.team_b].map(t => <option key={t} value={t}>{nice(t)}</option>)}</select>)}
    {(kind === 'player' || kind === 'h2h') && S(kind === 'h2h' ? '4 · First player' : '4 · Player', <select className="select w-full min-w-0" value={f.player} onChange={set('player')}><option value="">Pick a player…</option>{squad.map((p: any) => <option key={p.id} value={p.id}>{nice(p.name)} · {nice(p.team)}</option>)}</select>)}
    {kind === 'h2h' && <>{S('Second player', <select className="select w-full min-w-0" value={f.player2} onChange={set('player2')}><option value="">Pick a player…</option>{squad.filter((p: any) => p.id !== f.player).map((p: any) => <option key={p.id} value={p.id}>{nice(p.name)} · {nice(p.team)}</option>)}</select>)}
      {S('Compare', <select className="select w-full min-w-0" value={f.h2h} onChange={set('h2h')}><option value="runs">More runs</option><option value="wickets">More wickets</option><option value="sixes">More sixes</option></select>)}</>}
    {(kind === 'player' || kind === 'team_total') && <div className="grid grid-cols-2 gap-2">
      {S('Condition', <select className="select w-full min-w-0" value={f.op} onChange={set('op')}><option value="gt">More than</option><option value="gte">At least</option><option value="lt">Fewer than</option><option value="lte">No more than</option></select>)}
      {S('Number', <div className="flex gap-1"><button type="button" className="btn-ghost w-10 shrink-0 px-0" onClick={() => setF({ ...f, val: String(Math.max(0, +f.val - (kind === 'team_total' ? 5 : 1))) })}>−</button><input className="input min-w-0 flex-1 text-center" type="number" inputMode="numeric" min={0} max={kind === 'team_total' ? 999 : 500} value={f.val} onChange={set('val')} /><button type="button" className="btn-ghost w-10 shrink-0 px-0" onClick={() => setF({ ...f, val: String(+f.val + (kind === 'team_total' ? 5 : 1)) })}>+</button></div>)}
      <p className="col-span-2 -mt-1 text-[12px] text-mute">= {opNote} {unit}. If the player doesn't {f.type === 'wickets' ? 'bowl' : 'bat'}, the challenge is cancelled with no points.</p></div>}
    {kind === 'custom' && S('4 · Your challenge', <textarea className="input h-20 py-2" maxLength={160} placeholder="e.g. Sreeraj will be Player of the Match" value={f.text} onChange={set('text')} />)}
    {preview && <div className="rounded-xl border border-gold/40 bg-gold/10 p-3"><div className="text-[11px] font-bold uppercase tracking-wider text-gold">Preview</div><b className="text-[15px]">“{preview}”</b>
      <div className="mt-1 text-[12px] text-sub">{kind === 'team' ? 'Everyone can back a side. Right picks get points after the scorecard is in.' : f.open && !f.double ? 'Any member can accept it before the match starts. You win if this comes true; they win if it doesn\'t.' : `${nice(o.members.find(x => x.id === f.vs)?.name) || 'Your opponent'} must accept before the match starts. You win if this comes true; they win if it doesn't.${f.double ? ' Worth double points.' : ''}`} Closes at the start of the match{m ? ` (${left(m.starts_at)})` : ''}.</div></div>}
    {err && <p className="text-[13px] text-red">{err}</p>}
    {!preview && <p className="text-center text-[12px] text-mute">Fill in the steps above to see your challenge here.</p>}
    {preview && kind !== 'team' && !f.vs && !f.open && !f.double && <p className="text-center text-[12px] text-mute">Pick who you challenge in step 3 (or tick "Anyone can accept").</p>}
    <button className="btn-gold w-full" disabled={busy || !preview || (kind !== 'team' && !f.vs && !f.open && !f.double)} onClick={publish}>{busy && <Loader2 size={16} className="animate-spin" />}🔥 Publish challenge</button>
  </div>;
}

// ---------------- leaderboard ----------------
function Board() {
  const t = useTr(); const [per, setPer] = useState('month');
  return <div className="space-y-3">
    <div className="grid grid-cols-4 gap-1 rounded-xl bg-card2 p-1">{([['month', t('This month')], ['all', t('All time')], ['fans', t('🛡️ Fan wars')], ['champs', t('👑 Champions')]] as [string, string][]).map(([k, l]) => <button key={k} onClick={() => setPer(k)} className={`rounded-lg px-1 py-1.5 text-[12px] font-semibold ${per === k ? 'bg-gold text-deep' : 'text-sub'}`}>{l}</button>)}</div>
    {per === 'month' && <MonthBoard />}{per === 'all' && <AllBoard />}{per === 'fans' && <FanWars />}{per === 'champs' && <><Champions /><HallOfFame /></>}
  </div>;
}

function MonthBoard() {
  const { M } = useData(); const [m, setM] = useState(thisMonth()), [rows, setRows] = useState<any[] | null>(null), [err, setErr] = useState('');
  useEffect(() => { setRows(null); arena.boardMonth(m).then(setRows).catch(e => setErr(e.message)); }, [m]);
  const shift = (d: number) => { const x = new Date(m + '-15'); x.setMonth(x.getMonth() + d); setM(x.toISOString().slice(0, 7)); };
  const end = new Date(+m.slice(0, 4), +m.slice(5, 7), 1), days = Math.ceil((end.getTime() - Date.now()) / 864e5);
  return <div className="space-y-3">
    <div className="flex items-center justify-between"><button className="btn-ghost btn-sm" onClick={() => shift(-1)}>‹</button><div className="text-center"><b>🏆 {monthName(m)}</b>{m === thisMonth() && <div className="text-[11.5px] text-mute">Arena season · {days} day{days === 1 ? '' : 's'} left · the winner gets the 👑 badge</div>}</div><button className="btn-ghost btn-sm" disabled={m >= thisMonth()} onClick={() => shift(1)}>›</button></div>
    {err ? <p className="text-red">{missing(err) ? 'Run 16 arena3.sql in Supabase first.' : err}</p> : !rows ? <Loading /> : !rows.length ? <Empty title="No points yet this month" icon="🏆">Win a challenge or pick the right team to get on the table.</Empty> :
      <div className="card divide-y divide-line/70">{rows.map((r, i) => <div key={r.user} className="flex items-center gap-3 px-3 py-2.5">
        <span className={`w-6 text-center font-bold ${i < 3 ? 'text-gold' : 'text-mute'}`}>{i === 0 && m < thisMonth() ? '👑' : i + 1}</span><Avatar p={r.key && M ? P(M, r.key) || undefined : undefined} name={nice(r.name)} size={36} />
        <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{nice(r.name)}</b><span className="text-[11.5px] text-mute">{r.played} played · {r.won} won · {r.predicted} right picks</span></span>
        <b className="text-[15px] text-gold">{r.points} pts</b></div>)}</div>}
    <p className="text-[12px] text-mute">Every month is a new Arena season: the table starts from zero on the 1st (India time). The all-time table keeps everything.</p>
  </div>;
}

function FanWars() {
  const { M } = useData(); const [rows, setRows] = useState<any[] | null>(null), [all, setAll] = useState(false), [err, setErr] = useState('');
  useEffect(() => { setRows(null); arena.fanwars(all ? undefined : thisMonth()).then(setRows).catch(e => setErr(e.message)); }, [all]);
  const max = Math.max(1, ...(rows || []).map(r => r.points));
  return <div className="space-y-3">
    <div className="flex items-center justify-between"><b>🛡️ Fan wars — which team's fans win most?</b><button className="btn-ghost btn-sm" onClick={() => setAll(!all)}>{all ? 'All time' : 'This month'}</button></div>
    {err ? <p className="text-red">{missing(err) ? 'Run 16 arena3.sql in Supabase first.' : err}</p> : !rows ? <Loading /> : !rows.length ? <Empty title="No points yet" icon="🛡️">Fans earn points for their team by winning challenges and picking right.</Empty> :
      <div className="card space-y-2.5 p-3">{rows.map((r, i) => { const ti = M ? LCL.teamInfo(r.team, M.cfg) : { name: nice(r.team), color: '' } as any;
        return <div key={r.team}><div className="flex justify-between text-[13px]"><b>{i === 0 ? '🏆 ' : `${i + 1}. `}{ti.name}</b><b className="text-gold">{r.points} pts</b></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-card2"><span className="block h-full rounded-full bg-gold" style={{ width: `${100 * r.points / max}%`, background: ti.color || undefined }} /></div>
          <div className="mt-0.5 text-[11px] text-mute">{r.fans} fan{r.fans === 1 ? '' : 's'} scoring{r.top ? ` · top fan ${nice(r.top)}` : ''}</div></div>; })}</div>}
    <p className="text-[12px] text-mute">A member counts for their linked player's team (or the team in their profile). Just for fun — it never touches the real points table.</p>
  </div>;
}

function Champions() {
  const { M } = useData(); const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { arena.champions().then(setRows); }, []);
  if (!rows) return <Loading />;
  if (!rows.length) return <Empty title="No champion yet" icon="👑">The first Arena champion is crowned when this month ends.</Empty>;
  return <div className="grid gap-2 sm:grid-cols-2">{rows.map(r => <div key={r.month} className="card flex items-center gap-3 p-3"><span className="text-[26px]">👑</span><Avatar p={r.key && M ? P(M, r.key) || undefined : undefined} name={nice(r.name)} size={40} />
    <span className="min-w-0 flex-1"><b className="block truncate">{nice(r.name)}</b><span className="text-[12px] text-mute">{monthName(r.month)} · {r.points} pts</span></span></div>)}</div>;
}

function AllBoard() {
  const { M } = useData(); const [rows, setRows] = useState<BoardRow[] | null>(null), [cat, setCat] = useState('points'), [err, setErr] = useState('');
  useEffect(() => { arena.board().then(setRows).catch(e => setErr(e.message)); }, []);
  const CATS: [string, string, (r: BoardRow) => number, (r: BoardRow) => string][] = [
    ['points', '🏆 Champion', r => r.points, r => `${r.points} pts`], ['won', '🔥 Most wins', r => r.won, r => `${r.won} won`], ['predicted', '🎯 Predictions', r => r.predicted, r => `${r.predicted} right`],
    ['made', '⚔️ Most active', r => r.made, r => `${r.made} made`], ['best', '💪 Best streak', r => r.best, r => `${r.best} in a row`], ['support', '❤️ Most backed', r => r.support, r => `${r.support} backers`]];
  if (err) return <p className="text-red">{err}</p>;
  if (!rows) return <Loading />;
  const c = CATS.find(x => x[0] === cat)!; const list = rows.filter(r => c[2](r) > 0).sort((a, b) => c[2](b) - c[2](a));
  return <div className="space-y-3">
    <WeekCard />
    <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">{CATS.map(([k, l]) => <button key={k} onClick={() => setCat(k)} className={`shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${cat === k ? 'bg-gold text-deep' : 'bg-card2 text-sub'}`}>{l}</button>)}</div>
    {!list.length ? <Empty title="No results yet" icon="🏆">The table fills in after the first challenges are decided.</Empty> :
      <div className="card divide-y divide-line/70">{list.map((r, i) => <div key={r.user} className="flex items-center gap-3 px-3 py-2.5">
        <span className={`w-6 text-center font-bold ${i < 3 ? 'text-gold' : 'text-mute'}`}>{i + 1}</span><Avatar p={r.key && M ? P(M, r.key) || undefined : undefined} name={nice(r.name)} size={36} />
        <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{nice(r.name)}</b><span className="text-[11.5px] text-mute">{r.played} played · {r.won} won · {r.lost} lost{r.played ? ` · ${Math.round(100 * r.won / r.played)}%` : ''}{r.streak > 1 ? ` · 🔥 ${r.streak} in a row` : ''}</span></span>
        <b className="text-[15px] text-gold">{c[3](r)}</b></div>)}</div>}
    <p className="text-[12px] text-mute">Points: win a challenge +10 · right team pick +5 · 3 wins in a row +10 · 5 in a row +25. Nothing for creating challenges or commenting. Challenge points never touch the cricket rankings.</p>
  </div>;
}

function WeekCard() {
  const [w, setW] = useState<any>(null), [busy, setBusy] = useState(false);
  useEffect(() => { arena.week().then(setW); }, []);
  if (!w || (!w.challenges && !w.decided)) return null;
  const share = async () => { setBusy(true); try { const dd = await arena.daily().catch(() => null); const b = await arenaWeekPoster({ ...w, caller: dd?.top?.[0] && dd.top[0].right > 0 ? dd.top[0] : null }); await sharePng(b, 'lcl-arena-week.png', 'LCL Challenge Arena — this week'); } finally { setBusy(false); } };
  return <div className="card p-3 text-[13px]">
    <div className="flex items-center justify-between"><b className="text-[11.5px] uppercase tracking-wider text-gold">📅 This week in the arena</b><button className="btn-ghost btn-sm" disabled={busy} onClick={share}><Share2 size={13} /> Poster</button></div>
    <div className="mt-1.5 space-y-1"><div>{w.challenges} challenges · {w.decided} decided · {w.messages} messages</div>
      {w.top && <div>🏆 Top: <b>{nice(w.top.name)}</b> +{w.top.points}</div>}
      {w.upset && <div>😮 Upset: “{w.upset.statement}” — {nice(w.upset.winner)} won with {w.upset.for} backer{w.upset.for === 1 ? '' : 's'} against {w.upset.against}</div>}
      {w.rivalry && <div>⚔️ Rivalry of the week: {nice(w.rivalry.a)} v {nice(w.rivalry.b)} ({w.rivalry.n})</div>}</div>
  </div>;
}

function Rivals() {
  const { M } = useData(); const me = useAuth().session?.user?.id; const [rows, setRows] = useState<Rival[] | null>(null), [err, setErr] = useState('');
  useEffect(() => { arena.rivalries().then(setRows).catch(e => setErr(e.message)); }, []);
  if (err) return <p className="text-red">{err}</p>;
  if (!rows) return <Loading />;
  if (!rows.length) return <Empty title="No rivalries yet" icon="👥">A rivalry starts when two members challenge each other.</Empty>;
  const av = (k: string | null, n: string) => <Avatar p={k && M ? P(M, k) || undefined : undefined} name={nice(n)} size={42} />;
  return <div className="grid gap-3 md:grid-cols-2">{rows.map(r => <div key={r.a + r.b} className={`card p-3 ${r.mine ? 'border-gold/50' : ''}`}>
    <div className="flex items-center gap-2">{av(r.a_key, r.a_name)}<b className="min-w-0 flex-1 truncate">{nice(r.a_name)}</b><span className="text-[18px]">⚔️</span><b className="min-w-0 flex-1 truncate text-right">{nice(r.b_name)}</b>{av(r.b_key, r.b_name)}</div>
    <div className="mt-2 flex items-center justify-center gap-4"><span className="score text-[30px] text-gold">{r.a_wins}</span><span className="text-mute">–</span><span className="score text-[30px] text-blue">{r.b_wins}</span></div>
    <div className="text-center text-[12px] text-mute">{r.total} decided · {r.active} active{r.last_winner ? ` · last won by ${nice(r.last_winner)}` : ''}</div>
    {r.mine && <Link to={`/arena?tab=create&vs=${r.a === me ? r.b : r.a}`} className="btn-ghost btn-sm mt-2 w-full">🔥 Challenge again</Link>}
  </div>)}</div>;
}

function Rules() {
  return <div className="space-y-3"><div className="card card-pad space-y-2 text-[13.5px] leading-relaxed">
    <h3 className="text-[16px] font-bold">📘 Challenge Arena guidelines</h3>
    <p>🤝 It's friendly cricket banter. Tease the game, never the person. No abuse, insults about family, religion or region, and no spam. Bad words are blocked, and admins can remove messages and pause members.</p>
    <p>⚔️ A challenge to a member starts only when they <b>accept</b> it. You can cancel your own challenge until it is accepted. Everything closes when the match starts.</p>
    <p>🔢 <b>More than 50</b> = 51 or more · <b>At least 50</b> = 50 or more · <b>Fewer than 50</b> = 49 or less · <b>No more than 50</b> = 50 or less.</p>
    <p>📋 Results come only from the official LCL scorecard after it is uploaded. Backers and comments never decide a result. If the player doesn't bat (or bowl, for wickets), the match has no result, or the scorecard never comes, the challenge is cancelled with no points. Custom challenges are checked by an admin.</p>
    <p>🏆 Points: +10 for winning a challenge, +5 for a right team pick, +10 bonus for 3 wins in a row, +25 for 5 in a row. Points are just for fun — <b>no money, Gold or prizes</b> — and they never change the cricket stats or rankings.</p>
    <p>🎯 <b>Open challenges</b>: post a challenge without picking anyone — the first member to accept becomes your opponent. 🎲 <b>Double or nothing</b>: lost a challenge? Ask the same member for a rematch worth double points (once per challenge; they must accept).</p>
    <p>👑 <b>Monthly season</b>: the table starts again every month; the top member is crowned Arena champion. 🛡️ <b>Fan wars</b> adds up members' points by team. 📊 Polls, 🏏 stickers and 🔕 mute are in the chat.</p>
    <p>🚩 See something wrong? Tap the flag on a message to report it to the admins.</p>
    <p>🔔 Choose which Arena alerts you get under <b>👤 Me</b>.</p>
  </div></div>;
}

// ---------------- one challenge ----------------
export function ArenaChallenge() {
  const { id = '0' } = useParams(); const { M } = useData(); const { isAdmin, session } = useAuth(); const t = useTr();
  const [c, setC] = useState<Ch | null | undefined>(undefined), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [n, setN] = useState(0);
  useEffect(() => { arena.get(+id).then(setC).catch(e => { setErr(e.message); setC(null); }); }, [id, n]);
  useEffect(() => { const iv = setInterval(() => setN(x => x + 1), 30000); return () => clearInterval(iv); }, []);
  const run = async (k: string, f: () => Promise<any>) => { setBusy(k); setErr(''); try { await f(); setN(x => x + 1); } catch (e: any) { setErr(e.message); } setBusy(''); };
  if (c === undefined) return <Gate><Loading /></Gate>;
  if (!c) return <Gate><Empty title="Challenge not found" icon="⚔️">{err}</Empty></Gate>;
  const open = ['pending', 'active'].includes(c.status) && Date.parse(c.closes_at) > Date.now();
  const pl = c.kind !== 'team', sideA = pl ? nice(c.creator_name) : nice(c.team), sideB = pl ? (nice(c.opponent_name) || '🎯 Anyone?') : nice(c.team === c.team_a ? c.team_b : c.team_a);
  const team = (r: string) => M ? LCL.teamInfo(r, M.cfg).name : nice(r);
  const [ic, st] = STATUS[c.status] || ['', c.status];
  const sup = (s: 'a' | 'b') => (c.supporters || []).filter(x => x.side === s);
  return <Gate><div className="space-y-4">
    <Link to="/arena?tab=feed" className="text-[13px] text-sub">‹ Challenge Arena</Link>
    <div className="card overflow-hidden">
      <div className="bg-gradient-to-br from-deep to-blue/40 p-4 text-white">
        <div className="flex justify-between text-[11px] font-bold uppercase tracking-wider"><span className="text-gold">{c.pinned ? '📌 ' : ''}{c.open && !c.opponent ? '🎯 Open challenge' : c.kind !== 'team' ? '🔥 Player challenge' : '🔥 Team rivalry'}{(c.stake || 1) > 1 ? ' · 🎲 DOUBLE' : ''}</span><span>{ic} {st}</span></div>
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <div>{pl ? <Avatar p={c.creator_key && M ? P(M, c.creator_key) || undefined : undefined} name={sideA} size={56} className="mx-auto" /> : <div className="text-[34px]">🛡️</div>}<b className="mt-1 block text-[14px]">{sideA}</b><span className="text-[11px] opacity-70">{pl ? 'Challenger' : 'Will win'}</span></div>
          <span className="text-[28px]">⚔️</span>
          <div>{pl ? <Avatar p={c.opponent_key && M ? P(M, c.opponent_key) || undefined : undefined} name={sideB} size={56} className="mx-auto" /> : <div className="text-[34px]">🛡️</div>}<b className="mt-1 block text-[14px]">{sideB}</b><span className="text-[11px] opacity-70">{pl ? 'Opponent' : 'Will win'}</span></div>
        </div>
        <p className="mt-3 rounded-xl bg-white/10 px-3 py-2.5 text-center text-[16px] font-bold">“{c.statement}”</p>
        <div className="mt-2 text-center text-[12px] opacity-80">🏏 {team(c.team_a)} v {team(c.team_b)} · {open ? `⏱ ${left(c.closes_at)}` : `closed ${new Date(c.closes_at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`}</div>
      </div>
      <div className="space-y-3 p-3">
        {c.status === 'completed' && <div className="rounded-xl border border-gold/50 bg-gold/10 p-3 text-center"><div className="text-[18px] font-extrabold text-gold">🏆 {c.opponent ? `${nice(c.winner_name).toUpperCase()} WINS THE CHALLENGE!` : c.outcome ? `${sideA.toUpperCase()} WON — IT CAME TRUE` : `${sideB.toUpperCase()} WON`}</div>
          {c.actual?.text && <div className="mt-1 text-[13px]">Actual: <b>{c.actual.text}</b></div>}{c.actual?.result && <div className="text-[12px] text-mute">{nice(c.actual.result)}</div>}
          {!!c.points?.length && <div className="mt-1 text-[12px] text-sub">Points: {c.points.map(p => `${nice(p.name)} +${p.points}`).join(' · ')}</div>}</div>}
        {c.status === 'void' && <div className="rounded-xl bg-card2 p-3 text-center text-[13px]">⚪ {c.void_reason || 'No result'} — no points.</div>}
        {c.status === 'awaiting' && <div className="rounded-xl bg-card2 p-3 text-center text-[13px]">⏳ Closed. The result comes automatically when the official scorecard is uploaded.</div>}
        {c.status === 'disputed' && <div className="rounded-xl bg-card2 p-3 text-center text-[13px]">⚠️ An admin is checking the result.</div>}
        {c.open && !c.opponent && c.status === 'pending' && open && (c.me === 'creator' ? <div className="rounded-xl bg-card2 p-3 text-center text-[13px]">🎯 Open challenge — waiting for any member to accept it.</div>
          : <button className="btn-gold w-full" disabled={!!busy} onClick={() => run('acc', () => arena.respond(c.id, 'accept'))}>🎯 {t('Accept challenge')} — be the opponent</button>)}
        {c.me === 'opponent' && c.status === 'pending' && open && <div className="grid grid-cols-2 gap-2"><button className="btn-gold" disabled={!!busy} onClick={() => run('acc', () => arena.respond(c.id, 'accept'))}>✅ Accept challenge</button><button className="btn-ghost text-red" disabled={!!busy} onClick={() => run('rej', () => arena.respond(c.id, 'reject'))}>❌ Reject</button></div>}
        {c.me === 'creator' && (c.status === 'pending' || (c.kind === 'team' && c.status === 'active' && c.sup_a + c.sup_b <= 1)) && open && <button className="btn-ghost w-full" disabled={!!busy} onClick={() => { if (confirm('Cancel this challenge?')) run('can', () => arena.respond(c.id, 'cancel')); }}>Cancel my challenge</button>}
        <div>
          <div className="flex justify-between text-[12.5px] font-semibold"><span>❤️ {c.sup_a} back {sideA}</span><span>{c.sup_b} back {sideB} 🔥</span></div>
          <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-card2"><span className="bg-gold" style={{ width: `${c.sup_a + c.sup_b ? 100 * c.sup_a / (c.sup_a + c.sup_b) : 50}%` }} /><span className="flex-1 bg-blue/70" /></div>
          {open && !c.me && <div className="mt-2 grid grid-cols-2 gap-2">
            <button className={c.my_side === 'a' ? 'btn-gold' : 'btn-ghost'} disabled={!!busy} onClick={() => run('a', () => arena.support(c.id, c.my_side === 'a' ? '' : 'a'))}>{c.my_side === 'a' ? '✓ ' : '❤️ '}Back {sideA}</button>
            <button className={c.my_side === 'b' ? 'btn-gold' : 'btn-ghost'} disabled={!!busy} onClick={() => run('b', () => arena.support(c.id, c.my_side === 'b' ? '' : 'b'))}>{c.my_side === 'b' ? '✓ ' : '🔥 '}Back {sideB}</button></div>}
          {open && !c.me && <p className="mt-1 text-center text-[11.5px] text-mute">One side each; you can change it until the match starts.{c.kind === 'team' ? ' A right pick earns +5 points.' : ' Backing is for fun — it never decides the result.'}</p>}
          <div className="mt-2 grid grid-cols-2 gap-2 text-[12px] text-sub">{(['a', 'b'] as const).map(s => <div key={s}>{sup(s).slice(0, 12).map((x, i) => <span key={i} className="mb-1 mr-1 inline-block rounded-full bg-card2 px-2 py-0.5">{nice(x.name)}</span>)}{sup(s).length > 12 ? `+${sup(s).length - 12}` : ''}</div>)}</div>
        </div>
        <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={() => shareChallenge(c)}><Share2 size={15} /> Share on WhatsApp</button>
          {c.opponent && c.me && ['completed', 'void', 'rejected', 'expired'].includes(c.status) && <Link className="btn-ghost flex-1" to={`/arena?tab=create&vs=${c.me === 'creator' ? c.opponent : c.creator}`}>🔥 {t('Rematch')}</Link>}
          {c.status === 'completed' && <button className="btn-ghost flex-1" disabled={busy === 'poster'} onClick={() => run('poster', async () => sharePng(await arenaResultPoster(c), `lcl-challenge-${c.id}.png`, 'LCL Challenge Arena result'))}>🖼️ {t('Result poster')}</button>}
          {!c.me && <button className="btn-ghost" aria-label="Report this challenge" onClick={async () => { const r = prompt('Why are you reporting this challenge?'); if (r !== null) { await arena.report(null, r, c.id).catch(() => { }); alert('Thanks — the admins will look at it.'); } }}><Flag size={15} /></button>}
        </div>
        {c.status === 'completed' && c.opponent && c.me && c.winner && c.winner !== session?.user?.id && (c.stake || 1) === 1 && <Link className="btn-ghost w-full border-red/50 text-red" to={`/arena?tab=create&double=${c.id}&vs=${c.me === 'creator' ? c.opponent : c.creator}&type=${c.kind === 'player' ? c.metric || 'runs' : c.kind}`}>🎲 {t('Double or nothing')} — rematch for double points</Link>}
        {isAdmin && c.status !== 'cancelled' && <button className="btn-ghost btn-sm w-full" disabled={!!busy} onClick={() => run('pin', () => arena.adminDo('pin', { id: c.id }))}>{c.pinned ? '📌 Unpin (admin)' : '📌 Pin as challenge of the match (admin)'}</button>}
        {err && <p className="text-[13px] text-red">{err}</p>}
      </div>
    </div>
    <Section title={'💬 ' + t('Discussion')}><div id="talk" /><ArenaChat room={`ch:${c.id}`} height="46dvh" placeholder="Say something about this challenge…" /></Section>
  </div></Gate>;
}

// open challenges anyone can still accept
function OpenStrip() {
  const [list, setList] = useState<Ch[]>([]); const me = useAuth().session?.user?.id;
  useEffect(() => { arena.feed('all').then(x => setList(x.filter(c => c.open && !c.opponent && c.status === 'pending' && c.creator !== me && Date.parse(c.closes_at) > Date.now()))).catch(() => { }); }, [me]);
  if (!list.length) return null;
  return <div className="card border-gold/40 p-3"><b className="text-[13px]">🎯 Open challenges — anyone can accept</b>
    <div className="mt-2 space-y-1.5">{list.slice(0, 4).map(c => <Link key={c.id} to={`/arena/c/${c.id}`} className="block rounded-xl bg-card2 px-3 py-2 text-[13px]"><b>{nice(c.creator_name)}</b>: “{c.statement}” · <span className="text-gold">Accept ›</span></Link>)}</div></div>;
}

// one ready-made call per match: everyone agrees or disagrees; decided from the official scorecard
export function DailyPick() {
  const [d, setD] = useState<Awaited<ReturnType<typeof arena.daily>>>(null), [err, setErr] = useState(''), [n, setN] = useState(0);
  useEffect(() => { arena.daily().then(setD); }, [n]);
  if (!d || (!d.open.length && !d.recent.length)) return null;
  const vote = async (id: number, a: boolean) => { setErr(''); try { await arena.dailyVote(id, a); setN(x => x + 1); } catch (e: any) { setErr(e.message); } };
  const last = d.recent.find(x => x.status === 'done');
  return <div className="card border-blue/40 p-3">
    <div className="flex items-center justify-between"><b className="text-[11.5px] uppercase tracking-wider text-gold">🎯 Daily pick — agree or disagree?</b>{d.me && d.me.played > 0 && <span className="text-[11.5px] text-mute">You: {d.me.right}/{d.me.played} right</span>}</div>
    {d.open.map(p => { const tot = p.agree + p.disagree, pc = tot ? Math.round(100 * p.agree / tot) : 50;
      return <div key={p.id} className="mt-2"><p className="rounded-xl bg-card2 px-3 py-2 text-[14.5px] font-bold">“{p.statement}”</p>
        <div className="mt-1.5 grid grid-cols-2 gap-2"><button className={p.mine === true ? 'btn-gold' : 'btn-ghost'} onClick={() => vote(p.id, true)}>👍 Agree{p.mine !== null ? ` · ${p.agree}` : ''}</button><button className={p.mine === false ? 'btn-gold' : 'btn-ghost'} onClick={() => vote(p.id, false)}>👎 Disagree{p.mine !== null ? ` · ${p.disagree}` : ''}</button></div>
        {p.mine !== null && <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-card2"><span className="bg-gold" style={{ width: `${pc}%` }} /><span className="flex-1 bg-blue/70" /></div>}
        <div className="mt-1 text-[11.5px] text-mute">⏱ {left(p.closes_at)} · the in-form batter from this season's scorecards · you can change your answer until the match starts</div></div>; })}
    {last && <div className="mt-2 text-[12.5px] text-sub">Last pick: “{last.statement}” — {nice(last.player_name)} scored <b>{last.actual}</b>, {last.outcome ? 'it came true ✅' : 'it didn’t ❌'}{last.mine !== null ? (last.mine === last.outcome ? ' · you called it 🎉' : ' · you missed it') : ''}</div>}
    {d.top.length > 0 && <div className="mt-1 text-[11.5px] text-mute">Best callers: {d.top.slice(0, 3).map(t => `${nice(t.name)} ${t.right}/${t.played}`).join(' · ')}</div>}
    {err && <p className="mt-1 text-[12.5px] text-red">{err}</p>}
  </div>;
}

// first visit: three steps and a nudge to throw a first challenge
function Tour({ go }: { go: (t: Tab) => void }) {
  const K = 'lcl.arena.tour'; const [show, setShow] = useState(() => { try { return !localStorage.getItem(K); } catch { return false; } });
  if (!show) return null;
  const done = () => { try { localStorage.setItem(K, '1'); } catch { /* */ } setShow(false); };
  const steps: [string, string, string, Tab][] = [['💬', 'Chat', 'Talk cricket in the general room, match rooms and your team room.', 'chat'],
    ['⚔️', 'Challenge', 'Pick a real S09 match and make a call — another member accepts or anyone can take an open one.', 'create'],
    ['❤️', 'Back a side', 'Support the side you agree with, vote on the daily pick and climb the monthly table.', 'board']];
  return <div className="card border-gold/50 bg-gold/5 p-3.5">
    <div className="flex items-start justify-between gap-2"><b>👋 New here? The Arena in 3 steps</b><button className="text-[12px] text-mute" onClick={done}>Skip</button></div>
    <div className="mt-2 grid gap-2 sm:grid-cols-3">{steps.map(([ic, h, d, t], i) => <button key={h} onClick={() => go(t)} className="rounded-xl bg-card2 p-2.5 text-left"><div className="text-[13.5px] font-bold">{i + 1}. {ic} {h}</div><div className="mt-0.5 text-[12px] text-mute">{d}</div></button>)}</div>
    <div className="mt-2.5 flex gap-2"><button className="btn-gold flex-1" onClick={() => { done(); go('create'); }}>⚔️ Throw your first challenge</button><button className="btn-ghost" onClick={done}>Got it</button></div>
    <p className="mt-1.5 text-[11px] text-mute">Just for fun — points never touch real cricket stats, and there's no money involved.</p>
  </div>;
}

// each member chooses which Arena alerts they get
function AlertPrefs() {
  const [p, setP] = useState<Record<string, boolean> | null>(null), [err, setErr] = useState('');
  useEffect(() => { arena.prefs().then(setP); }, []);
  if (!p) return null;
  const L: [string, string, string][] = [['challenges', '⚔️ Challenges', 'Someone challenged you, accepted, declined, or a challenge is closing'], ['results', '🏆 Results', 'Your challenge was decided'],
    ['mentions', '@ Mentions', 'Someone mentioned you'], ['chat', '💬 Replies & challenge chat', 'Replies to you and messages in your challenge rooms'], ['matchday', '🔥 Match-day reminder', '2 hours before each match'], ['weekly', '📅 Weekly digest & champion', 'Tuesday round-up and the monthly champion']];
  const flip = async (k: string) => { const n = { ...p, [k]: !p[k] }; setP(n); setErr(''); try { setP(await arena.setPrefs({ [k]: n[k] })); } catch (e: any) { setP(p); setErr(missing(e.message) ? 'Run 22 dec25e.sql in Supabase first.' : e.message); } };
  return <div className="card p-3"><b className="text-[14px]">🔔 My Arena alerts</b><p className="text-[12px] text-mute">Switch off anything you don't want — the rest still arrives.</p>
    <div className="mt-2 divide-y divide-line/60">{L.map(([k, l, d]) => <label key={k} className="flex cursor-pointer items-center gap-3 py-2"><span className="min-w-0 flex-1"><b className="block text-[13.5px]">{l}</b><span className="text-[11.5px] text-mute">{d}</span></span>
      <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--gold))]" checked={p[k] !== false} onChange={() => flip(k)} /></label>)}</div>
    {err && <p className="text-[12.5px] text-red">{err}</p>}</div>;
}

// all-time Arena records
function HallOfFame() {
  const { M } = useData(); const [h, setH] = useState<any>(null);
  useEffect(() => { arena.hof().then(setH); }, []);
  if (!h) return null;
  const R: [string, string, (x: any) => string][] = [['wins', '🏆 Most wins', x => `${x.n} won`], ['points', '⭐ Most points', x => `${x.n} pts`], ['streak', '💪 Longest winning run', x => `${x.n} in a row`],
    ['caller', '🎯 Best caller', x => `${x.n} of ${x.of} daily picks`], ['doubles', '🎲 Double-or-nothing king', x => `${x.n} won`], ['maker', '⚔️ Most challenges thrown', x => `${x.n} thrown`]];
  const rows = R.filter(([k]) => h[k]);
  if (!rows.length && !h.upset && !h.rivalry) return null;
  return <div className="mt-4 space-y-2"><b className="text-[11.5px] uppercase tracking-wider text-gold">🏛️ Arena Hall of Fame</b>
    <div className="grid gap-2 sm:grid-cols-2">{rows.map(([k, l, v]) => <div key={k} className="card flex items-center gap-3 p-3"><Avatar p={h[k].key && M ? P(M, h[k].key) || undefined : undefined} name={nice(h[k].name)} size={38} />
      <span className="min-w-0 flex-1"><span className="block text-[11px] font-bold uppercase tracking-wide text-mute">{l}</span><b className="block truncate">{nice(h[k].name)}</b></span><b className="text-gold">{v(h[k])}</b></div>)}</div>
    {h.upset && <Link to={`/arena/c/${h.upset.id}`} className="card block p-3 text-[13px]"><span className="block text-[11px] font-bold uppercase tracking-wide text-mute">😮 Biggest upset ever</span>“{h.upset.statement}” — <b>{nice(h.upset.name)}</b> won with {h.upset.for} backer{h.upset.for === 1 ? '' : 's'} against {h.upset.against}</Link>}
    {h.rivalry && <div className="card p-3 text-[13px]"><span className="block text-[11px] font-bold uppercase tracking-wide text-mute">🤼 Biggest rivalry</span><b>{nice(h.rivalry.a)} v {nice(h.rivalry.b)}</b> · {h.rivalry.n} challenges</div>}
  </div>;
}

// captain's pinned announcement in the team room (supabase/dec25g.sql)
function TeamNote({ team }: { team: string }) {
  const [d, setD] = useState<Awaited<ReturnType<typeof arena.teamNote>>>(null), [edit, setEdit] = useState(false), [txt, setTxt] = useState(''), [alert, setAlert] = useState(true), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const load = () => arena.teamNote(team).then(setD);
  useEffect(() => { load(); }, [team]);
  if (!d || (!d.note && !d.can)) return null;
  const save = async (body: string) => { setBusy(true); setErr(''); try { await arena.setTeamNote(team, body, alert); setEdit(false); await load(); } catch (e: any) { setErr(e.message); } setBusy(false); };
  return <div className="card border-gold/50 p-3">
    <div className="flex items-center justify-between gap-2"><b className="text-[11.5px] uppercase tracking-wider text-gold">📢 Captain's message{d.captain ? ` · ${d.captain}` : ''}</b>
      {d.can && !edit && <button className="text-[12px] text-gold underline" onClick={() => { setTxt(d.note?.body || ''); setEdit(true); }}>{d.note ? 'Edit' : 'Post a message'}</button>}</div>
    {!edit && d.note && <><p className="mt-1 whitespace-pre-wrap text-[14px]">{d.note.body}</p><span className="text-[11px] text-mute">{nice(d.note.by)} · {new Date(d.note.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></>}
    {!edit && !d.note && <p className="mt-1 text-[12.5px] text-mute">Only the captain (and admins) can post here — playing XI, practice time or a message to the team. The whole team gets an alert.</p>}
    {edit && <div className="mt-2 space-y-2"><textarea className="input min-h-[90px]" maxLength={500} value={txt} onChange={e => setTxt(e.target.value)} placeholder="e.g. Playing XI tonight: … / Practice 7 PM" />
      <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={alert} onChange={e => setAlert(e.target.checked)} /> Send an alert to the team</label>
      <div className="flex gap-2"><button className="btn-gold btn-sm" disabled={busy || txt.trim().length < 2} onClick={() => save(txt)}>Post</button>{d.note && <button className="btn-ghost btn-sm" disabled={busy} onClick={() => save('')}>Remove</button>}<button className="btn-ghost btn-sm" onClick={() => setEdit(false)}>Cancel</button></div></div>}
    {err && <p className="text-[12.5px] text-red">{err}</p>}
  </div>;
}
