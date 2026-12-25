import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { arena, BADGES, monthName, nice, STATUS, thisMonth, useArenaCan, type BoardRow, type Ch } from '../lib/arena';
import { Section } from './ui';
import ArenaCard from './ArenaCard';

// ⚔️ Challenge statistics on a player profile (only when the Challenge Arena is open for the viewer)
export function ArenaProfile({ p }: { p: any }) {
  const can = useArenaCan(); const [d, setD] = useState<any>(null), [b, setB] = useState<string[]>([]);
  useEffect(() => { if (can) arena.profile(p.key).then(x => { setD(x); if (x?.user) arena.badges(x.user).then(setB); }).catch(() => setD(null)); }, [can, p.key]);
  if (!can || !d) return null;
  const make = <Link to={`/arena?tab=create&type=runs&player=${encodeURIComponent(p.key)}`} className="btn-ghost w-full">⚔️ Make a challenge on {nice(p.name)}</Link>;
  if (!d.linked) return <div className="card p-3">{make}</div>;
  const s = d.stats || {};
  const cell = (l: string, v: any) => <div className="rounded-xl bg-card2 p-2 text-center"><div className="score text-[20px]">{v ?? 0}</div><div className="text-[10.5px] font-bold uppercase tracking-wide text-mute">{l}</div></div>;
  return <Section title="⚔️ Challenge statistics" eyebrow="Challenge Arena">
    <div className="card card-pad space-y-3">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{cell('Played', s.played)}{cell('Won', s.won)}{cell('Lost', s.lost)}{cell('Win %', s.played ? Math.round(100 * s.won / s.played) + '%' : '–')}{cell('Points', s.points)}{cell('Rank', d.rank ? '#' + d.rank : '–')}</div>
      <div className="text-[12.5px] text-sub">Current streak {s.streak || 0} · best {s.best || 0}</div>
      {b.length > 0 && <div className="flex flex-wrap gap-1.5">{b.map(k => BADGES[k] && <span key={k} className="rounded-full bg-gold/15 px-2.5 py-1 text-[12px]">{BADGES[k][0]} {BADGES[k][1]}</span>)}</div>}
      {(d.recent || []).slice(0, 3).map((c: Ch) => <ArenaCard key={c.id} c={c} compact />)}
      {!d.me && d.can && d.user && <H2H other={d.user} />}
      {make}
      {!d.me && d.can && <Link to={`/arena?tab=create&vs=${d.user}&player=${encodeURIComponent(p.key)}`} className="btn-gold w-full">🔥 Challenge {nice(d.name)}</Link>}
    </div>
  </Section>;
}

// 🔥 Hot challenges on the Home page (three most active, the leader, recent chat)
export function ArenaHome() {
  const can = useArenaCan(); const [hot, setHot] = useState<Ch[] | null>(null), [lead, setLead] = useState<BoardRow | null>(null), [wait, setWait] = useState(0), [wk, setWk] = useState<{ name: string; points: number } | null>(null), [mon, setMon] = useState<{ name: string; points: number } | null>(null);
  useEffect(() => { if (!can) return; arena.feed('trending').then(x => setHot(x.length ? x.slice(0, 3) : null)).catch(() => { });
    arena.board().then(b => setLead(b.find(r => r.points > 0) || null)).catch(() => { }); arena.week().then(w => setWk(w?.top || null)).catch(() => { }); arena.boardMonth(thisMonth()).then(r => setMon(r[0] || null)).catch(() => { }); arena.feed('pending').then(x => setWait(x.length)).catch(() => { }); }, [can]);
  if (!can) return null;
  return <Section title="🔥 Hot challenges" eyebrow="Challenge Arena" action={<Link to="/arena" className="text-[13px] text-gold">Explore ›</Link>}>
    <div className="space-y-2">
      {wait > 0 && <Link to="/arena?tab=feed" className="card block border-gold/50 bg-gold/10 p-3 text-[13.5px]">⚔️ <b>{wait} challenge{wait > 1 ? 's' : ''}</b> waiting for your answer ›</Link>}
      {hot ? <div className="grid gap-2 md:grid-cols-3">{hot.map(c => <ArenaCard key={c.id} c={c} compact />)}</div>
        : <Link to="/arena?tab=create" className="card block p-3 text-[13.5px] text-sub">No challenges yet — <b className="text-gold">throw the first one ›</b></Link>}
      {(wk || mon || lead) && <Link to="/arena?tab=board" className="card grid grid-cols-2 gap-2 p-3 text-[12.5px]">
        <div><div className="text-[10.5px] font-bold uppercase tracking-wider text-gold">👑 Leader this week</div><b className="text-[14px]">{wk ? nice(wk.name) : '—'}</b>{wk && <span className="text-mute"> +{wk.points}</span>}</div>
        <div><div className="text-[10.5px] font-bold uppercase tracking-wider text-gold">🏆 {monthName(thisMonth()).split(' ')[0]} season</div><b className="text-[14px]">{mon ? nice(mon.name) : lead ? nice(lead.name) : '—'}</b><span className="text-mute"> {mon ? `${mon.points} pts` : lead ? `${lead.points} pts all-time` : ''}</span></div></Link>}
      <Link to="/arena" className="btn-gold w-full">EXPLORE CHALLENGE ARENA</Link>
    </div>
  </Section>;
}

// Admin → Challenge Arena: who can use it, points, bad words, reports, results to check, bans
export function AdminArena() {
  const [d, setD] = useState<any>(null), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [n, setN] = useState(0), [open, setOpen] = useState(false);
  useEffect(() => { if (open) arena.admin().then(setD).catch(e => setMsg(e.message)); }, [open, n]);
  const run = async (a: string, p: any = {}, done = 'Saved ✓') => { setBusy(true); setMsg(''); try { await arena.adminDo(a, p); setMsg(done); setN(x => x + 1); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  const s = d?.settings;
  return <Section title="🔥 Challenge Arena" eyebrow="Admins">
    <div className="card card-pad space-y-3 text-[13px]">
      {!open ? <button className="btn-ghost w-full" onClick={() => setOpen(true)}>Open Challenge Arena controls</button> : !d ? <Loader2 className="animate-spin" /> : d.missing ? <p>Run <b>supabase/arena.sql</b> in Supabase to set it up.</p> : <>
        <div className={`rounded-xl p-2.5 ${s.audience === 'admins' ? 'bg-gold/15' : 'bg-pitch/15'}`}><b>Who can use it now: {s.audience === 'admins' ? '🧪 Admins only (testing)' : s.audience === 'linked' ? '✅ Linked members' : '✅ Every member'}</b>
          <div className="mt-2 flex flex-wrap gap-2">{[['admins', 'Admins only'], ['linked', 'Open to linked members'], ['all', 'Open to every member']].map(([k, l]) => <button key={k} disabled={busy || s.audience === k} className={s.audience === k ? 'btn-gold btn-sm' : 'btn-ghost btn-sm'} onClick={() => { if (confirm(`Set the Challenge Arena to: ${l}?`)) run('settings', { audience: k }); }}>{l}</button>)}</div></div>
        <LaunchPack />
        <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">{[['Messages', d.counts.messages], ['Today', d.counts.messages_today], ['Challenges', d.counts.challenges], ['Open', d.counts.open], ['Chatting', d.counts.members]].map(([l, v]) => <div key={l} className="rounded-xl bg-card2 p-2"><div className="score text-[18px]">{v}</div><div className="text-[10.5px] uppercase text-mute">{l}</div></div>)}</div>
        <div className="text-[12px] text-mute">Results job: {d.auto?.last_run ? new Date(d.auto.last_run).toLocaleTimeString() : 'not run yet'} · {d.auto?.last_note || ''}</div>
        <div className="flex flex-wrap gap-2"><label className="flex items-center gap-1.5"><input type="checkbox" checked={s.chat_on} onChange={e => run('settings', { chat_on: e.target.checked })} /> Chat on</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={s.challenges_on} onChange={e => run('settings', { challenges_on: e.target.checked })} /> New challenges on</label></div>
        <details><summary className="cursor-pointer font-semibold">Points</summary><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{[['pts_win', 'Win'], ['pts_predict', 'Right team pick'], ['pts_streak3', '3 in a row'], ['pts_streak5', '5 in a row']].map(([k, l]) =>
          <label key={k}><span className="text-[11px] text-mute">{l}</span><input className="input" type="number" defaultValue={s[k]} onBlur={e => +e.target.value !== s[k] && run('settings', { [k]: +e.target.value })} /></label>)}</div></details>
        <details><summary className="cursor-pointer font-semibold">Blocked words ({s.blocked_words.length})</summary><textarea className="input mt-2 h-20 py-2 text-[12px]" defaultValue={s.blocked_words.join(', ')} onBlur={e => run('settings', { blocked_words: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} /><p className="text-[11.5px] text-mute">Comma separated. Messages and challenges with these words are refused.</p></details>
        <div><b>🚩 Reports ({d.reports.length})</b>{!d.reports.length ? <p className="text-mute">None.</p> : d.reports.map((r: any) => <div key={r.id} className="mt-2 rounded-xl border border-line p-2">
          <div className="text-[12px] text-mute">{r.by} reported{r.reason ? `: “${r.reason}”` : ''}</div>
          {r.message_id ? <div className="mt-1"><b>{r.author}</b>: {r.deleted ? <i>deleted</i> : r.body}</div> : <Link className="text-gold" to={`/arena/c/${r.challenge_id}`}>Challenge #{r.challenge_id}</Link>}
          <div className="mt-1.5 flex flex-wrap gap-2">{r.message_id && !r.deleted && <button className="btn-ghost btn-sm text-red" onClick={async () => { await arena.del(r.message_id).catch(() => { }); run('report_done', { id: r.id }, 'Message removed'); }}>Remove message</button>}
            {r.author_id && <button className="btn-ghost btn-sm" onClick={() => { const days = prompt('Pause this member from the arena for how many days? (0 = until you lift it)', '3'); if (days !== null) run('ban', { user: r.author_id, days: +days || 0, reason: r.reason }, 'Member paused'); }}>Pause member</button>}
            <button className="btn-ghost btn-sm" onClick={() => run('report_done', { id: r.id }, 'Closed')}>Close report</button></div></div>)}</div>
        <div><b>⚠️ Results to check ({d.review.length})</b>{!d.review.length ? <p className="text-mute">None.</p> : d.review.map((c: Ch) => <div key={c.id} className="mt-2 rounded-xl border border-line p-2">
          <Link to={`/arena/c/${c.id}`} className="font-semibold">“{c.statement}”</Link><div className="text-[12px] text-mute">{nice(c.creator_name)} v {nice(c.opponent_name) || 'everyone'} · {STATUS[c.status]?.[1]}</div>
          <div className="mt-1.5 flex flex-wrap gap-2"><button className="btn-ghost btn-sm" onClick={() => run('decide', { id: c.id, result: 'a', note: prompt('Note (what happened)?') || '' }, 'Decided')}>It came true ({nice(c.creator_name)} wins)</button>
            <button className="btn-ghost btn-sm" onClick={() => run('decide', { id: c.id, result: 'b', note: prompt('Note (what happened)?') || '' }, 'Decided')}>It didn't ({nice(c.opponent_name) || 'other side'} wins)</button>
            <button className="btn-ghost btn-sm" onClick={() => run('decide', { id: c.id, result: 'void', note: prompt('Why is there no result?') || '' }, 'Cancelled')}>No result</button></div></div>)}</div>
        <div><b>⏸️ Paused members ({d.bans.length})</b>{d.bans.map((b: any) => <div key={b.user} className="mt-1 flex items-center justify-between"><span>{b.name}{b.until ? ` until ${new Date(b.until).toLocaleDateString()}` : ''}</span><button className="btn-ghost btn-sm" onClick={() => run('unban', { user: b.user }, 'Lifted')}>Lift</button></div>)}</div>
        <p className="text-[11.5px] text-mute">To correct a finished result, open the challenge number below and decide it again — its points are taken back first. Every action here is saved in the admin log.</p>
        <div className="flex gap-2"><input id="arena-fix" className="input flex-1" placeholder="Challenge number" inputMode="numeric" /><button className="btn-ghost btn-sm" onClick={() => { const id = +(document.getElementById('arena-fix') as HTMLInputElement).value; const r = prompt('Result: a (came true / creator wins), b (did not / opponent wins) or void'); if (id && r && ['a', 'b', 'void'].includes(r)) run('decide', { id, result: r, note: prompt('Note?') || 'Corrected by an admin' }, 'Corrected'); }}>Correct a result</button></div>
      </>}
      {msg && <p className="text-[12.5px] text-sub">{msg}</p>}
    </div>
  </Section>;
}

const LAUNCH_EN = `🔥 *NEW: LCL CHALLENGE ARENA* 🔥

The LCL website now has its own arena for all of us:
💬 *Chat* with every LCL member — general, match and team rooms
⚔️ *Challenge* a member on a real S09 match — "Sreeraj will not score more than 50", "RCB will beat MI"…
❤️ *Back your side* and talk it out in the comments
🏆 Results come straight from the official scorecards — win points, badges and climb the leaderboard

Open the website → Menu → 🔥 Challenge Arena
${'https://lcl-league.github.io/lcl-league/#/arena'}

Just for fun — no money, keep it friendly 🤝`;
const LAUNCH_ML = `🔥 *പുതിയത്: LCL CHALLENGE ARENA* 🔥

💬 എല്ലാ LCL അംഗങ്ങളുമായും *ചാറ്റ്* ചെയ്യാം
⚔️ S09 മത്സരങ്ങളിൽ ഒരു അംഗത്തെ *ചലഞ്ച്* ചെയ്യാം
❤️ നിങ്ങളുടെ ടീമിനെ / കളിക്കാരനെ *പിന്തുണയ്ക്കാം*
🏆 ഫലം ഔദ്യോഗിക സ്കോർകാർഡിൽ നിന്ന് — പോയിന്റുകളും ബാഡ്ജുകളും നേടാം

വെബ്സൈറ്റ് → Menu → 🔥 Challenge Arena
https://lcl-league.github.io/lcl-league/#/arena

വെറും വിനോദത്തിന് — പണമില്ല, സൗഹൃദത്തോടെ 🤝`;
function LaunchPack() {
  const [w, setW] = useState<string | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { arena.welcome().then(setW); }, []);
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); setNote('Copied ✓'); } catch { setNote('Could not copy — use Share'); } };
  const wa = (t: string) => window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener');
  return <details className="rounded-xl border border-line p-2.5"><summary className="cursor-pointer font-semibold">🚀 Launch pack (WhatsApp message, poster, welcome note)</summary>
    <div className="mt-2 space-y-2.5">
      {[['English', LAUNCH_EN], ['Malayalam', LAUNCH_ML]].map(([l, t]) => <div key={l}><div className="text-[11px] font-bold uppercase text-mute">{l}</div>
        <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-card2 p-2 text-[12px]">{t}</pre>
        <div className="mt-1 flex gap-2"><button className="btn-ghost btn-sm" onClick={() => copy(t)}>Copy</button><button className="btn-ghost btn-sm" onClick={() => wa(t)}>Share on WhatsApp</button></div></div>)}
      <button className="btn-ghost btn-sm w-full" disabled={busy} onClick={async () => { setBusy(true); try { const { arenaLaunchPoster } = await import('../lib/rankposter'); const { sharePng } = await import('../lib/quizposter'); await sharePng(await arenaLaunchPoster(), 'lcl-challenge-arena.png', 'LCL Challenge Arena'); } finally { setBusy(false); } }}>🖼️ Launch poster</button>
      {w !== null && <div><div className="text-[11px] font-bold uppercase text-mute">📌 Pinned welcome note in General chat</div>
        <textarea className="input mt-1 h-20 py-2 text-[12.5px]" maxLength={400} defaultValue={w} onBlur={async e => { if (e.target.value !== w) { try { await arena.adminWelcome(e.target.value); setW(e.target.value); setNote('Welcome note saved ✓'); } catch (x: any) { setNote(x.message); } } }} /></div>}
      {note && <p className="text-[12px] text-sub">{note}</p>}
    </div></details>;
}

// my record against this member
function H2H({ other }: { other: string }) {
  const [h, setH] = useState<Awaited<ReturnType<typeof arena.h2h>>>(null);
  useEffect(() => { arena.h2h(other).then(setH); }, [other]);
  if (!h || (!h.total && !h.active)) return null;
  return <div className="rounded-xl border border-gold/40 bg-gold/5 p-3 text-center">
    <div className="text-[11px] font-bold uppercase tracking-wider text-gold">⚔️ You v {nice(h.name)}</div>
    <div className="mt-1 flex items-center justify-center gap-4"><span><span className="score text-[28px] text-gold">{h.me}</span><span className="block text-[10.5px] text-mute">You</span></span><span className="text-mute">–</span><span><span className="score text-[28px] text-blue">{h.them}</span><span className="block text-[10.5px] text-mute">{nice(h.name)}</span></span></div>
    <div className="text-[12px] text-mute">{h.total} decided{h.active ? ` · ${h.active} still open` : ''}{h.last ? ` · last: ${nice(h.last.winner)} won “${h.last.statement}”` : ''}</div>
  </div>;
}
