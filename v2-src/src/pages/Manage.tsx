import { useEffect, useMemo, useState } from 'react';
import { BlackDayWarn } from '../components/BlackDay';
import { GapCheck, GapWarn } from '../components/GapWarn';
import type { Fx } from '../lib/schedule';
import { useSearchParams } from 'react-router-dom';
import { Check, Copy, KeyRound, Lock, RefreshCw, Trash2, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { ago, cleanRole } from '../lib/format';
import { COUNTRIES, realEmail } from '../lib/supabase';
import { Empty, Loading, PageHead, Section } from '../components/ui';
import { sb } from '../lib/supabase';
import { mg, NAUD, NCAT, NPAGES, type Member, type PMatchRow, type SquadRow } from '../lib/manage';

// Management tools for admins (and squads + fan votes for team owners).
const ROLE: Record<string, string> = { admin: 'Admin', team_owner: 'Team owner', user: 'Member' };
const IST = (t: string) => new Date(t).toLocaleString([], { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const toLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fromLocal = (v: string) => new Date(v).toISOString();
const Msg = ({ m }: { m: { t: string; bad?: boolean } | null }) => m ? <p className={`text-center text-[13px] ${m.bad ? 'text-red' : 'text-gold'}`}>{m.t}</p> : null;

// the S09 fixture file spells it "Gaints"
const fixName = (t: string) => String(t || '').replace(/\bGAINTS\b/g, 'GIANTS').replace(/\bGaints\b/g, 'Giants');

export default function Manage() {
  const { profile, isAdmin } = useAuth();
  const owner = profile?.role === 'team_owner';
  const [sp, setSp] = useSearchParams();
  if (!isAdmin && !owner) return <Empty title="Administrators and team owners only" icon="🔒" />;
  const tabs: [string, string][] = isAdmin ? [['members', '👥 Members'], ['matches', '🏏 Matches'], ['squads', '🛡️ Squads'], ['votes', '🗳️ Fan votes'], ['alerts', '📣 Alerts'], ['stats', '📊 Stats'], ['log', '🕘 Log']] : [['squads', '🛡️ My squad'], ['votes', '🗳️ Fan votes']];
  const tab = tabs.find(t => t[0] === sp.get('tab'))?.[0] || tabs[0][0];
  return <div className="space-y-5">
    <PageHead eyebrow={isAdmin ? 'Administrators' : 'Team owner'} title={isAdmin ? 'Management' : `My team${profile?.team ? ' · ' + profile.team : ''}`} />
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{tabs.map(([k, l]) => <button key={k} onClick={() => setSp({ tab: k }, { replace: true })} className={`shrink-0 rounded-full border px-3.5 py-2 text-[13px] font-semibold ${tab === k ? 'border-gold bg-gold text-[#14100a]' : 'border-line bg-card2 text-sub'}`}>{l}</button>)}</div>
    {tab === 'members' && <Members />}
    {tab === 'matches' && <Matches />}
    {tab === 'squads' && <Squads admin={isAdmin} myTeam={(profile?.team as string) || ''} />}
    {tab === 'votes' && <Votes admin={isAdmin} myTeam={(profile?.team as string) || ''} />}
    {tab === 'alerts' && <Alerts />}
    {tab === 'stats' && <Stats />}
    {tab === 'log' && <Log />}
  </div>;
}

// ---------------- members ----------------
function Members() {
  const { profile } = useAuth();
  const [us, setUs] = useState<Member[] | null>(null), [q, setQ] = useState(''), [r, setR] = useState(''), [n, setN] = useState(0), [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [busy, setBusy] = useState(''), [temp, setTemp] = useState<{ name: string; pw: string } | null>(null);
  const [edit, setEdit] = useState<{ role: string; team: string }>({ role: 'user', team: '' });
  useEffect(() => { mg.users().then(setUs).catch(e => setMsg({ t: e.message, bad: true })); }, [n]);
  const teams = useMemo(() => [...new Set((us || []).map(u => u.team).filter(Boolean) as string[])].sort(), [us]);
  if (!us) return msg ? <Msg m={msg} /> : <Loading />;
  const s = q.toLowerCase().replace(/\s/g, ''), list = us.filter(u => (!r || (r === 'blocked' ? u.blocked : u.role === r)) && (!s || [u.full_name, u.mobile, u.email].some(x => String(x || '').toLowerCase().replace(/\s/g, '').includes(s))));
  const cnt = (k: string) => us.filter(u => u.role === k).length;
  const act = async (key: string, f: () => Promise<string | void>) => { setBusy(key); setMsg(null); try { const t = await f(); if (t) setMsg({ t }); setN(x => x + 1); } catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(''); };
  return <>
    <p className="text-[13px] text-sub">{us.length} accounts · {cnt('admin')} admin · {cnt('team_owner')} team owners · {us.filter(u => u.blocked).length} blocked</p>
    <div className="flex gap-2"><input className="input h-11 min-w-0 flex-1" placeholder="Search name, mobile or email…" value={q} onChange={e => setQ(e.target.value)} />
      <select className="select h-11" value={r} onChange={e => setR(e.target.value)}><option value="">All</option><option value="admin">Admins</option><option value="team_owner">Team owners</option><option value="user">Members</option><option value="blocked">Blocked</option></select></div>
    <Msg m={msg} />
    {temp && <div className="card card-pad border-gold/50 text-center"><p className="text-[13px] text-sub">Temporary password for <b className="text-ink">{temp.name}</b> — share it privately. It won’t be shown again.</p><div className="score my-2 select-all text-[26px] tracking-wider text-gold">{temp.pw}</div>
      <div className="flex justify-center gap-2"><button className="btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(temp.pw)}><Copy size={14} /> Copy</button><button className="btn-ghost btn-sm" onClick={() => setTemp(null)}>Close</button></div></div>}
    <div className="card divide-y divide-line/60">{list.slice(0, 200).map(u => { const me = u.id === profile?.id, isOpen = open === u.id;
      return <div key={u.id} className="px-3 py-2.5">
        <button className="flex w-full items-center gap-3 text-left" onClick={() => { setOpen(isOpen ? null : u.id); setEdit({ role: u.role, team: u.team || '' }); }}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-card2 text-[13px] font-bold text-sub">{(u.full_name || '?').split(' ').map(x => x[0]).slice(0, 2).join('')}</span>
          <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{u.full_name}{me && <span className="font-normal text-mute"> (you)</span>}</b><span className="block truncate text-[11.5px] text-mute">{u.mobile || '—'} · {realEmail(u.email) || 'no email'}</span></span>
          <span className="flex shrink-0 flex-col items-end gap-0.5">{u.role !== 'user' && <span className="rounded bg-gold/15 px-1.5 text-[10.5px] font-bold text-gold">{ROLE[u.role]}{u.team ? ' · ' + u.team : ''}</span>}{u.blocked && <span className="rounded bg-red/15 px-1.5 text-[10.5px] font-bold text-red">Blocked</span>}</span>
        </button>
        {isOpen && <div className="mt-2.5 space-y-2 rounded-xl bg-card2/70 p-3">
          {!me && <div className="flex flex-wrap items-center gap-2"><select className="select h-9" value={edit.role} onChange={e => setEdit({ ...edit, role: e.target.value })}><option value="user">Member</option><option value="team_owner">Team owner</option><option value="admin">Admin</option></select>
            {edit.role === 'team_owner' && <><input className="input h-9 w-44 px-3 text-[13px]" list="teamlist" placeholder="Team name" value={edit.team} onChange={e => setEdit({ ...edit, team: e.target.value })} /><datalist id="teamlist">{teams.map(t => <option key={t} value={t} />)}</datalist></>}
            <button className="btn-gold btn-sm" disabled={!!busy || (edit.role === u.role && edit.team === (u.team || ''))} onClick={() => { if (edit.role === 'team_owner' && !edit.team.trim()) return setMsg({ t: 'Type the team this owner manages.', bad: true }); if (edit.role === 'admin' && u.role !== 'admin' && !confirm(`Make ${u.full_name} an admin? They can manage every account.`)) return; act('role', async () => { await mg.adminUser({ action: 'set_role', user_id: u.id, role: edit.role, team: edit.team.trim() }); return 'Role saved ✓'; }); }}>Save role</button></div>}
          <div className="flex flex-wrap gap-2">
            {!me && <button className={`btn-sm rounded-lg border px-3 font-semibold ${u.blocked ? 'border-line' : 'border-red/50 text-red'}`} disabled={!!busy} onClick={() => { if (!u.blocked && !confirm(`Block ${u.full_name}? They are signed out everywhere until unblocked.`)) return; act('blk', async () => { await mg.adminUser({ action: u.blocked ? 'unblock' : 'block', user_id: u.id }); return u.blocked ? 'Account unblocked ✓' : 'Account blocked ✓'; }); }}><Lock size={13} className="mr-1 inline" />{u.blocked ? 'Unblock' : 'Block'}</button>}
            {realEmail(u.email) && <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => act('re', async () => { await mg.adminUser({ action: 'reset_password', user_id: u.id, mode: 'email' }); return 'Reset link sent to their email ✓'; })}><KeyRound size={13} /> Email reset link</button>}
            <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => { if (!confirm(`Create a temporary password for ${u.full_name}?`)) return; act('rt', async () => { const x = await mg.adminUser({ action: 'reset_password', user_id: u.id, mode: 'temp' }); if (x?.temp_password) setTemp({ name: u.full_name, pw: x.temp_password }); }); }}><KeyRound size={13} /> Temporary password</button>
            {!me && <button className="btn-sm rounded-lg border border-red/50 px-3 font-semibold text-red" disabled={!!busy} onClick={() => { const t = prompt(`Delete ${u.full_name} for good, with their profile, picks and teams? This can’t be undone (use Block to only stop sign-in).\n\nType DELETE to confirm`); if ((t || '').trim() !== 'DELETE') return; act('del', async () => { await mg.adminUser({ action: 'delete', user_id: u.id }); setOpen(null); return 'Account deleted ✓'; }); }}><Trash2 size={13} className="mr-1 inline" />Delete</button>}
          </div>
          {!me && 'lcl_player' in (u as any) && <div className="flex flex-wrap items-center gap-2 text-[12.5px]"><span className="text-mute">LCL player?</span>
            <select className="select h-9" value={(u as any).lcl_player == null ? '' : (u as any).lcl_player ? 'yes' : 'no'} disabled={!!busy} onChange={e => { const v = e.target.value; act('lp', async () => { const r = await sb.rpc('admin_set_lcl_player', { p_user: u.id, p_yes: v === '' ? null : v === 'yes' }); if (r.error) throw new Error(r.error.message); (u as any).lcl_player = v === '' ? null : v === 'yes'; return v === '' ? 'They will be asked again ✓' : v === 'yes' ? 'Marked as a player — they must link their profile ✓' : 'Marked as a fan ✓'; }); }}>
              <option value="">Not answered (ask again)</option><option value="yes">Yes — player (must link profile)</option><option value="no">No — fan</option></select></div>}
          <p className="text-[11px] text-mute">Joined {ago(u.created_at)}{u.last_seen ? ` · last seen ${ago(u.last_seen)}` : ''} · gift coins from the Admin page</p>
        </div>}
      </div>; })}{!list.length && <p className="p-3 text-[13px] text-mute">No matching accounts.</p>}</div>
  </>;
}

// ---------------- prediction matches ----------------
function Matches() {
  const { s09 } = useData();
  const [ms, setMs] = useState<PMatchRow[] | null>(null), [n, setN] = useState(0), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [ed, setEd] = useState<Record<string, Partial<PMatchRow>>>({});
  const [nw, setNw] = useState({ title: '', a: '', b: '', at: '' });
  useEffect(() => { mg.matches().then(setMs).catch(e => setMsg({ t: e.message, bad: true })); }, [n]);
  if (!ms) return msg ? <Msg m={msg} /> : <Loading />;
  const t0 = Date.now(), soon = (m: PMatchRow) => Date.parse(m.starts_at) > t0 - 3 * 36e5;
  const list = ms.filter(soon).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).concat(ms.filter(m => !soon(m)).sort((a, b) => b.starts_at.localeCompare(a.starts_at)));
  // every known match for the 23-hour gap check: prediction matches + the S09 fixture list (same id counted once)
  const fxAll: Fx[] = (() => { const m = new Map<string, Fx>(); for (const f of (s09?.fixtures || []) as any[]) if (f.start) m.set(f.id, { id: f.id, a: f.a, b: f.b, at: Date.parse(f.start) });
    for (const x of ms) m.set(x.match_id, { id: x.match_id, a: x.team_a, b: x.team_b, at: Date.parse(x.starts_at) }); return [...m.values()]; })();
  const run = async (f: () => Promise<string>) => { setMsg(null); try { setMsg({ t: await f() }); setN(x => x + 1); } catch (e: any) { setMsg({ t: e.message, bad: true }); } };
  return <>
    <div className="card card-pad flex flex-wrap items-center gap-3"><p className="min-w-0 flex-1 text-[12.5px] text-sub">Time boxes below use your phone’s time zone. S09 fixtures are copied from the website automatically whenever an admin opens the site (new matches open for predictions and fantasy; changed times are updated). Playoffs appear once both teams are known.</p>
      <button className="btn-ghost btn-sm" onClick={() => run(async () => { const k = await mg.syncFixtures(s09); return k ? `${k} match${k === 1 ? '' : 'es'} added or updated ✓` : 'Schedule already up to date ✓'; })}><RefreshCw size={14} /> Sync now</button></div>
    <Msg m={msg} />
    <GapCheck list={fxAll} />
    <Section title="All prediction matches"><div className="space-y-2">{list.map(m => { const e = { ...m, ...(ed[m.match_id] || {}) }, dirty = !!ed[m.match_id];
      return <div key={m.match_id} className="card p-3">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><b className="block text-[14px]">{fixName(m.team_a)} v {fixName(m.team_b)}</b><span className="text-[11.5px] text-mute">{m.title || m.match_id} · {IST(m.starts_at)} IST</span></div>
          <button role="switch" aria-checked={e.open} onClick={() => setEd({ ...ed, [m.match_id]: { ...ed[m.match_id], open: !e.open } })} className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold ${e.open ? 'bg-pitch/20 text-pitch' : 'bg-card2 text-mute'}`}>{e.open ? '● Open' : 'Closed'}</button></div>
        <div className="mt-2 flex flex-wrap items-center gap-2"><input type="datetime-local" title="Start time in your phone’s time zone" className="input h-9 w-auto px-2 text-[13px]" value={toLocal(e.starts_at)} onChange={x => x.target.value && setEd({ ...ed, [m.match_id]: { ...ed[m.match_id], starts_at: fromLocal(x.target.value) } })} />
          <select className="select h-9 text-[13px]" value={e.result || ''} onChange={x => setEd({ ...ed, [m.match_id]: { ...ed[m.match_id], result: x.target.value || null } })}><option value="">No result</option><option value={m.team_a}>{m.team_a}</option><option value={m.team_b}>{m.team_b}</option></select>
          {dirty && <button className="btn-gold btn-sm" onClick={() => run(async () => { await mg.saveMatches([{ ...m, ...ed[m.match_id] }]); setEd({ ...ed, [m.match_id]: undefined as any }); return 'Match saved ✓'; })}>Save</button>}
          <button className="ml-auto text-[12px] text-red" onClick={() => confirm('Delete this match and every vote on it?') && run(async () => { await mg.deleteMatch(m.match_id); return 'Match deleted ✓'; })}>Delete</button></div><BlackDayWarn at={e.starts_at} />{dirty && <GapWarn m={{ id: m.match_id, a: e.team_a, b: e.team_b, at: Date.parse(e.starts_at) }} list={fxAll} />}
      </div>; })}{!list.length && <p className="text-[13px] text-mute">No matches yet.</p>}</div></Section>
    <Section title="Add a match by hand"><div className="card card-pad space-y-2">
      <input className="input h-10" placeholder="Title, e.g. Tri Series · Match 4" maxLength={80} value={nw.title} onChange={e => setNw({ ...nw, title: e.target.value })} />
      <div className="grid grid-cols-2 gap-2"><input className="input h-10" placeholder="Team A" maxLength={60} value={nw.a} onChange={e => setNw({ ...nw, a: e.target.value })} /><input className="input h-10" placeholder="Team B" maxLength={60} value={nw.b} onChange={e => setNw({ ...nw, b: e.target.value })} /></div>
      <label className="block"><span className="label">Starts (your time)</span><input type="datetime-local" className="input h-10" value={nw.at} onChange={e => setNw({ ...nw, at: e.target.value })} /></label><BlackDayWarn at={nw.at} /><GapWarn m={{ a: nw.a, b: nw.b, at: nw.at ? new Date(nw.at).getTime() : 0 }} list={fxAll} />
      <button className="btn-gold w-full" disabled={!nw.a.trim() || !nw.b.trim() || nw.a.trim() === nw.b.trim() || !nw.at} onClick={() => run(async () => { await mg.saveMatches([{ match_id: 'm-' + Date.now().toString(36), title: nw.title.trim() || null, team_a: nw.a.trim(), team_b: nw.b.trim(), starts_at: fromLocal(nw.at), open: true, result: null }]); setNw({ title: '', a: '', b: '', at: '' }); return 'Match added ✓'; })}>Add match</button>
    </div></Section>
  </>;
}

// ---------------- squads ----------------
function Squads({ admin, myTeam }: { admin: boolean; myTeam: string }) {
  const [all, setAll] = useState<SquadRow[] | null>(null), [team, setTeam] = useState(admin ? '' : myTeam), [n, setN] = useState(0), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [nw, setNw] = useState({ name: '', role: 'Batter', jersey: '', cap: false }), [ed, setEd] = useState<number | null>(null), [ev, setEv] = useState<Partial<SquadRow>>({});
  useEffect(() => { mg.squad(admin ? undefined : myTeam).then(setAll).catch(e => setMsg({ t: e.message, bad: true })); }, [n]);
  if (!admin && !myTeam) return <Empty title="No team assigned yet">An LCL admin will link your account to your team.</Empty>;
  if (!all) return msg ? <Msg m={msg} /> : <Loading />;
  const teams = [...new Set(all.map(r => r.team))].sort(), pend = all.filter(r => r.status === 'pending'), rows = all.filter(r => r.team === team);
  const run = async (f: () => Promise<string>) => { setMsg(null); try { setMsg({ t: await f() }); setN(x => x + 1); } catch (e: any) { setMsg({ t: e.message, bad: true }); } };
  const Row = ({ r, showTeam }: { r: SquadRow; showTeam?: boolean }) => ed === r.id ? <div className="space-y-2 px-3 py-2.5">
    <input className="input h-9 text-[13px]" value={ev.player_name ?? r.player_name} onChange={e => setEv({ ...ev, player_name: e.target.value })} />
    <div className="flex flex-wrap gap-2"><select className="select h-9 text-[13px]" value={cleanRole(ev.role ?? r.role) ?? 'Batter'} onChange={e => setEv({ ...ev, role: e.target.value })}>{['Batter', 'Bowler', 'All-rounder'].map(x => <option key={x}>{x}</option>)}</select>
      <input className="input h-9 w-24 px-2 text-[13px]" type="number" min={0} max={999} placeholder="Jersey" value={ev.jersey ?? r.jersey ?? ''} onChange={e => setEv({ ...ev, jersey: e.target.value === '' ? null : +e.target.value })} />
      <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={ev.is_captain ?? r.is_captain} onChange={e => setEv({ ...ev, is_captain: e.target.checked })} /> Captain</label></div>
    <div className="flex gap-2"><button className="btn-gold btn-sm" onClick={() => run(async () => { await mg.updatePlayer(r.id, { ...ev, ...(admin ? {} : { status: 'pending' }) }); setEd(null); return admin ? 'Player saved ✓' : 'Change sent for approval ✓'; })}>Save</button><button className="btn-ghost btn-sm" onClick={() => setEd(null)}>Cancel</button></div>
  </div> : <div className="flex items-center gap-2 px-3 py-2.5">
    <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{r.player_name}{r.is_captain && <span className="ml-1 text-[10.5px] text-gold">(C)</span>}</b><span className="text-[11.5px] text-mute">{cleanRole(r.role) || '—'}{r.jersey != null ? ` · #${r.jersey}` : ''}{showTeam ? ` · ${r.team}` : ''}</span></span>
    <span className={`rounded px-1.5 text-[10.5px] font-bold ${r.status === 'approved' ? 'bg-pitch/15 text-pitch' : r.status === 'pending' ? 'bg-gold/15 text-gold' : 'bg-red/15 text-red'}`}>{r.status}</span>
    {admin && r.status !== 'approved' && <button aria-label="Approve" className="grid h-8 w-8 place-items-center rounded-lg text-pitch hover:bg-card2" onClick={() => run(async () => { await mg.updatePlayer(r.id, { status: 'approved' }); return 'Approved ✓'; })}><Check size={16} /></button>}
    {admin && r.status === 'pending' && <button aria-label="Reject" className="grid h-8 w-8 place-items-center rounded-lg text-red hover:bg-card2" onClick={() => run(async () => { await mg.updatePlayer(r.id, { status: 'rejected' }); return 'Rejected'; })}><X size={16} /></button>}
    <button className="text-[12px] text-sub" onClick={() => { setEd(r.id); setEv({}); }}>Edit</button>
    <button aria-label="Remove" className="grid h-8 w-8 place-items-center text-mute hover:text-red" onClick={() => confirm(`Remove ${r.player_name} from the squad?`) && run(async () => { await mg.removePlayer(r.id); return 'Player removed ✓'; })}><Trash2 size={15} /></button>
  </div>;
  return <>
    <Msg m={msg} />
    {admin && <Section title={`Waiting for approval · ${pend.length}`}><div className="card divide-y divide-line/60">{pend.length ? pend.map(r => <Row key={r.id} r={r} showTeam />) : <p className="p-3 text-[13px] text-mute">All caught up — when team owners add or change players, they show up here.</p>}</div><p className="mt-2 text-[11.5px] text-mute">Fan requests to link their account to a player are on the Admin page.</p></Section>}
    {admin && <div className="flex gap-2"><input className="input h-11 min-w-0 flex-1" list="sqteams" placeholder="Choose a team to manage its squad" value={team} onChange={e => setTeam(e.target.value)} /><datalist id="sqteams">{teams.map(t => <option key={t} value={t} />)}</datalist></div>}
    {team && <>
      <Section title={`${team} · ${rows.filter(r => r.status === 'approved').length} approved${rows.some(r => r.status === 'pending') ? ` · ${rows.filter(r => r.status === 'pending').length} waiting` : ''}`}><div className="card divide-y divide-line/60">{rows.length ? rows.map(r => <Row key={r.id} r={r} />) : <p className="p-3 text-[13px] text-mute">No players yet.</p>}</div></Section>
      <Section title="Add a player"><div className="card card-pad space-y-2">
        <p className="text-[12px] text-mute">{admin ? 'Players you add are approved straight away.' : 'New players and changes go to the LCL admin for approval before they count.'}</p>
        <input className="input h-10" placeholder="Player name" maxLength={60} value={nw.name} onChange={e => setNw({ ...nw, name: e.target.value })} />
        <div className="flex flex-wrap gap-2"><select className="select h-10" value={nw.role} onChange={e => setNw({ ...nw, role: e.target.value })}>{['Batter', 'Bowler', 'All-rounder'].map(x => <option key={x}>{x}</option>)}</select>
          <input className="input h-10 w-28" type="number" min={0} max={999} placeholder="Jersey no." value={nw.jersey} onChange={e => setNw({ ...nw, jersey: e.target.value })} />
          <label className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={nw.cap} onChange={e => setNw({ ...nw, cap: e.target.checked })} /> Captain</label></div>
        <button className="btn-gold w-full" disabled={nw.name.trim().length < 2} onClick={() => run(async () => { await mg.addPlayer({ team, player_name: nw.name.trim(), role: nw.role, jersey: nw.jersey === '' ? null : +nw.jersey, is_captain: nw.cap, ...(admin ? { status: 'approved' } : {}) }); setNw({ name: '', role: 'Batter', jersey: '', cap: false }); return admin ? 'Player added ✓' : 'Player sent for approval ✓'; })}>Add player</button>
      </div></Section></>}
  </>;
}

// ---------------- fan votes ----------------
function Votes({ admin, myTeam }: { admin: boolean; myTeam: string }) {
  const [ms, setMs] = useState<PMatchRow[] | null>(null), [T, setT] = useState<Record<string, Record<string, number>>>({});
  useEffect(() => { Promise.all([mg.matches(), mg.tally()]).then(([a, b]) => { setMs(a); setT(b); }).catch(() => setMs([])); }, []);
  if (!ms) return <Loading />;
  const real = (m: PMatchRow) => !/winner|loser|table\s*\d|\b\d+(st|nd|rd|th)\b|\btbd\b/i.test(m.team_a + ' ' + m.team_b);
  const t0 = Date.now(), soon = (m: PMatchRow) => Date.parse(m.starts_at) > t0 - 3 * 36e5;
  const mine = ms.filter(m => real(m) && (admin || m.team_a === myTeam || m.team_b === myTeam));
  const list = mine.filter(soon).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).concat(mine.filter(m => !soon(m)).sort((a, b) => b.starts_at.localeCompare(a.starts_at)));
  const total = list.reduce((s, m) => s + Object.values(T[m.match_id] || {}).reduce((a, b) => a + b, 0), 0), backing = myTeam ? list.reduce((s, m) => s + ((T[m.match_id] || {})[myTeam] || 0), 0) : 0;
  return <>
    <p className="text-[13px] text-sub">{myTeam && !admin ? <><b className="text-gold">{backing}</b> of {total} fan votes backed {myTeam}</> : `${total} votes across ${list.length} matches`}</p>
    <div className="space-y-2">{list.map(m => { const t = T[m.match_id] || {}, a = t[m.team_a] || 0, b = t[m.team_b] || 0, k = a + b;
      return <div key={m.match_id} className="card p-3"><b className="text-[13.5px]"><span className="text-gold">{fixName(m.team_a)}</span> v <span className="text-blue">{fixName(m.team_b)}</span></b><div className="text-[11.5px] text-mute">{IST(m.starts_at)} IST{m.result ? ` · ${m.result} won` : ''}</div>
        <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-card2"><i className="bg-gold" style={{ width: (k ? a / k * 100 : 50) + '%' }} /><i className="bg-blue" style={{ width: (k ? b / k * 100 : 50) + '%' }} /></div>
        <div className="mt-1 flex justify-between gap-3 text-[12px]"><span className="text-gold"><b>{k ? Math.round(a / k * 100) : 0}%</b> {a}</span><span className="text-mute">{k} vote{k === 1 ? '' : 's'}</span><span className="text-right text-blue">{b} <b>{k ? Math.round(b / k * 100) : 0}%</b></span></div></div>; })}
      {!list.length && <Empty title="No votes yet">Votes appear once fans start predicting matches.</Empty>}</div>
  </>;
}

// ---------------- notifications & maintenance ----------------
function Alerts() {
  const [o, setO] = useState<any>(null), [tpl, setTpl] = useState<any[]>([]), [n, setN] = useState(0), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [busy, setBusy] = useState(false);
  const [f, setF] = useState({ title: '', body: '', category: 'tournament', priority: 'normal', audience: 'all', url: 'index.html', date: '', time: '', popup: false }), [sel, setSel] = useState<string[]>([]), [fq, setFq] = useState('');
  const [mt, setMt] = useState({ date: '', a: '', b: '', services: '', message: '' });
  useEffect(() => { mg.notifyOverview().then(setO).catch(e => setMsg({ t: e.message, bad: true })); mg.templates().then(setTpl).catch(() => { }); }, [n]);
  if (!o) return msg ? <Msg m={msg} /> : <Loading />;
  const T = o.totals || {}, D = o.deliveries || {}, fans: any[] = o.fans || [], sch = (o.scheduled || []).filter((s: any) => s.status === 'scheduled'), m0 = o.maintenance || {};
  const today = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
  const send = async (now: boolean) => {
    const at = !now && f.date ? new Date(`${f.date}T${f.time || '09:00'}:00+05:30`).toISOString() : null;
    if (!now && !at) return setMsg({ t: 'Choose the scheduled date and time (IST).', bad: true });
    if (f.audience === 'selected' && !sel.length) return setMsg({ t: 'Tick at least one fan.', bad: true });
    const who = f.audience === 'selected' ? `${sel.length} selected fan${sel.length === 1 ? '' : 's'}` : (NAUD.find(a => a[0] === f.audience) || ['', ''])[1].toLowerCase();
    if (!confirm(`${at ? 'Schedule' : 'Send'} “${f.title}” to ${who}${at ? ' on ' + IST(at) + ' IST' : ' now'}?`)) return;
    setBusy(true); setMsg(null);
    try { const r = await mg.notifySend({ ...f, users: sel, at }); if (r.scheduled) setMsg({ t: 'Scheduled ✓' }); else { setMsg({ t: `Sent to ${r.sent} fan${r.sent === 1 ? '' : 's'} ✓ — delivering to phones…` }); const dd = await mg.pushFlush(); if (dd) setMsg({ t: `Sent to ${r.sent} fans ✓ · 📲 delivered to ${dd.sent} device${dd.sent === 1 ? '' : 's'}${dd.failed ? `, ${dd.failed} failed` : ''}` }); }
      setF({ ...f, title: '', body: '', date: '', time: '' }); setSel([]); setN(x => x + 1); } catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(false);
  };
  const box = (v: any, l: string) => <div className="card p-3 text-center"><div className="score text-[24px] leading-none text-gold">{v}</div><div className="mt-1 text-[10.5px] uppercase tracking-wide text-mute">{l}</div></div>;
  return <>
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">{box(T.created || 0, 'Created')}{box(sch.length, 'Scheduled')}{box(D.ok || 0, 'Delivered')}{box(D.failed || 0, 'Failed')}{box(fans.reduce((a, x) => a + (+x.devices || 0), 0), 'Devices')}</div>
    <Msg m={msg} />
    <div className="grid gap-5 lg:grid-cols-2">
      <Section title="📣 Send a notification"><div className="card card-pad space-y-2.5">
        {tpl.length > 0 && <select className="select h-10 w-full" value="" onChange={e => { const x = tpl.find(t => t.id === e.target.value); if (x) setF({ ...f, title: x.title, body: x.body, category: x.category, url: NPAGES.some(p => p[0] === x.url) ? x.url : f.url }); }}><option value="">Start from a template…</option>{tpl.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select>}
        <input className="input h-11" placeholder="Title, e.g. 🏏 MATCH STARTING SOON!" maxLength={120} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
        <textarea className="input h-24 py-3" placeholder="Message fans will see" maxLength={600} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} />
        <div className="grid grid-cols-2 gap-2"><select className="select h-10" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{Object.entries(NCAT).map(([k, [i, t]]) => <option key={k} value={k}>{i} {t}</option>)}</select>
          <select className="select h-10" value={f.priority} onChange={e => setF({ ...f, priority: e.target.value })}><option value="normal">Normal</option><option value="high">High (wakes the phone)</option><option value="low">Low</option></select></div>
        <select className="select h-10 w-full" value={f.audience} onChange={e => setF({ ...f, audience: e.target.value })}>{NAUD.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        {f.audience === 'selected' && <div className="rounded-xl border border-line p-2"><input className="input mb-2 h-9 text-[13px]" placeholder="Search fans…" value={fq} onChange={e => setFq(e.target.value)} />
          <div className="max-h-48 space-y-1 overflow-auto">{fans.filter(x => !fq || x.name.toLowerCase().includes(fq.toLowerCase())).map(x => <label key={x.id} className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={sel.includes(x.id)} onChange={e => setSel(e.target.checked ? [...sel, x.id] : sel.filter(y => y !== x.id))} /> {x.name}{+x.devices ? ' 📲' : ''}</label>)}</div></div>}
        <select className="select h-10 w-full" value={f.url} onChange={e => setF({ ...f, url: e.target.value })}>{NPAGES.map(([k, t]) => <option key={k} value={k}>Opens: {t}</option>)}</select>
        <div className="grid grid-cols-2 gap-2"><label><span className="label">Schedule date (IST)</span><input type="date" min={today} className="input h-10" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label><label><span className="label">Time (IST)</span><input type="time" className="input h-10" value={f.time} onChange={e => setF({ ...f, time: e.target.value })} /></label></div>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={f.popup} onChange={e => setF({ ...f, popup: e.target.checked })} /> Also show as a pop-up after sign-in (7 days)</label>
        <div className="grid grid-cols-2 gap-2"><button className="btn-ghost" disabled={busy || f.title.trim().length < 2 || f.body.trim().length < 2 || !f.date} onClick={() => send(false)}>🗓 Schedule</button><button className="btn-gold" disabled={busy || f.title.trim().length < 2 || f.body.trim().length < 2} onClick={() => send(true)}>🚀 Send now</button></div>
      </div></Section>
      <div className="space-y-5">
        <Section title="⚙ Website maintenance"><div className="card card-pad space-y-2.5">
          <p className="text-[12px] text-mute">Fans get a notice 3 hours before, when it starts and when it ends. The website shows the maintenance banner and screen at these times.</p>
          {m0.from && !m0.cancelled && Date.parse(m0.to) > Date.now() && <p className="rounded-lg bg-gold/10 p-2 text-[13px]">🛠 Planned: <b>{IST(m0.from)} – {new Date(m0.to).toLocaleTimeString([], { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })} IST</b> <button className="ml-1 font-semibold text-red" onClick={async () => { await mg.maintCancel(); setMsg({ t: 'Maintenance cancelled ✓' }); setN(x => x + 1); }}>Cancel it</button></p>}
          <div className="grid grid-cols-3 gap-2"><label><span className="label">Date (IST)</span><input type="date" min={today} className="input h-10 px-2" value={mt.date} onChange={e => setMt({ ...mt, date: e.target.value })} /></label><label><span className="label">Start</span><input type="time" className="input h-10 px-2" value={mt.a} onChange={e => setMt({ ...mt, a: e.target.value })} /></label><label><span className="label">End</span><input type="time" className="input h-10 px-2" value={mt.b} onChange={e => setMt({ ...mt, b: e.target.value })} /></label></div>
          <input className="input h-10" placeholder="Affected services, e.g. Fantasy, Predictions" value={mt.services} onChange={e => setMt({ ...mt, services: e.target.value })} />
          <textarea className="input h-20 py-2" placeholder="Our website will undergo scheduled maintenance. Some features may be temporarily unavailable." value={mt.message} onChange={e => setMt({ ...mt, message: e.target.value })} />
          <button className="btn-gold w-full" disabled={!mt.date || !mt.a || !mt.b} onClick={async () => { const A = new Date(`${mt.date}T${mt.a}:00+05:30`), B = new Date(`${mt.date}T${mt.b}:00+05:30`); if (B <= A) B.setDate(B.getDate() + 1); try { await mg.maintSet(A.toISOString(), B.toISOString(), mt.message, mt.services); setMsg({ t: 'Maintenance saved ✓ — fans will be notified' }); setN(x => x + 1); } catch (e: any) { setMsg({ t: e.message, bad: true }); } }}>Save maintenance</button>
        </div></Section>
        <Section title={`🗓 Scheduled · ${sch.length}`}><div className="card divide-y divide-line/60">{sch.length ? sch.map((s: any) => <div key={s.id} className="flex items-center gap-2 px-3 py-2"><span className="min-w-0 flex-1"><b className="block truncate text-[13px]">{s.title}</b><span className="text-[11px] text-mute">{IST(s.send_at)} IST · {(NAUD.find(a => a[0] === s.audience) || [0, s.audience])[1]}</span></span><button className="btn-ghost btn-sm" onClick={async () => { await mg.notifyCancel(s.id); setN(x => x + 1); }}>Cancel</button></div>) : <p className="p-3 text-[13px] text-mute">Nothing scheduled.</p>}</div></Section>
      </div>
    </div>
    <Section title="📤 Sent by admin"><div className="card divide-y divide-line/60">{(o.batches || []).map((b: any, i: number) => <div key={i} className="px-3 py-2"><b className="block truncate text-[13px]">{b.title}</b><span className="text-[11.5px] text-mute">{ago(b.at)} · to {b.recipients} · 📲 {b.pushed} pushed · 👀 {b.opened} opened{+b.failed ? ` · ⚠ ${b.failed} failed` : ''}</span></div>)}{!(o.batches || []).length && <p className="p-3 text-[13px] text-mute">Nothing sent yet.</p>}</div></Section>
    <div className="grid gap-5 lg:grid-cols-2">
      <Section title="🤖 Automatic (last 3 days)"><div className="card divide-y divide-line/60">{(o.recent_auto || []).map((a: any, i: number) => <div key={i} className="flex justify-between gap-2 px-3 py-2 text-[12.5px]"><span className="min-w-0 truncate">{(NCAT[a.category] || ['🔔'])[0]} {a.title}</span><span className="shrink-0 text-mute">{a.n} fan{a.n === 1 ? '' : 's'} · {ago(a.at)}</span></div>)}{!(o.recent_auto || []).length && <p className="p-3 text-[13px] text-mute">None yet.</p>}</div></Section>
      <Section title="📲 Fans with phone notifications"><div className="card max-h-96 divide-y divide-line/60 overflow-auto">{fans.filter(x => +x.devices).map((x: any) => <div key={x.id} className="flex justify-between gap-2 px-3 py-2 text-[12.5px]"><span className="truncate"><b>{x.name}</b> <span className="text-mute">· {x.devices} device{+x.devices === 1 ? '' : 's'} · {x.platforms || '—'}</span></span><span className="shrink-0 text-mute">{x.push_on ? '✅' : '⏸'} {x.last_ok ? ago(x.last_ok) : ''}</span></div>)}
        <p className="p-3 text-[12px] text-mute">{fans.filter(x => +x.devices).length} of {fans.length} fans have turned on phone notifications.</p></div></Section>
    </div>
  </>;
}

// ---------------- statistics ----------------
const FLAG: Record<string, string> = { '+971': '🇦🇪', '+91': '🇮🇳', '+966': '🇸🇦', '+974': '🇶🇦', '+968': '🇴🇲', '+973': '🇧🇭', '+965': '🇰🇼', '+92': '🇵🇰', '+94': '🇱🇰', '+880': '🇧🇩', '+977': '🇳🇵', '+44': '🇬🇧', '+1': '🇺🇸', '+61': '🇦🇺' };
function Stats() {
  const [us, setUs] = useState<Member[] | null>(null);
  useEffect(() => { mg.users().then(setUs).catch(() => setUs([])); }, []);
  if (!us) return <Loading />;
  const now = Date.now(), D = 864e5, dkey = (t: number | string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });
  const age = (u: Member) => now - Date.parse(u.created_at), seen = (u: Member) => u.last_seen ? now - Date.parse(u.last_seen) : Infinity, cnt = (f: (u: Member) => boolean) => us.filter(f).length;
  const kpi: [string, number][] = [['Total accounts', us.length], ['New · 7 days', cnt(u => age(u) < 7 * D)], ['New · 30 days', cnt(u => age(u) < 30 * D)], ['Active · 7 days', cnt(u => seen(u) < 7 * D)], ['Never back', cnt(u => !u.last_seen)], ['Blocked', cnt(u => u.blocked)]];
  const days = Array.from({ length: 30 }, (_, i) => dkey(now - (29 - i) * D)), per: Record<string, number> = Object.fromEntries(days.map(d => [d, 0]));
  us.forEach(u => { const k = dkey(u.created_at); if (k in per) per[k]++; }); const mx = Math.max(1, ...Object.values(per));
  const cc = (m: string | null) => { const s = String(m || '').replace(/\s/g, ''); return COUNTRIES.map(c => c[0]).sort((a, b) => b.length - a.length).find(c => s.startsWith(c)) || ''; };
  const grp = (f: (u: Member) => string) => { const o: Record<string, number> = {}; us.forEach(u => { const k = f(u); o[k] = (o[k] || 0) + 1; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const ctry = grp(u => { const c = cc(u.mobile); return `${FLAG[c] || '🏳️'} ${(COUNTRIES.find(x => x[0] === c) || [])[1] || 'Other / not set'}`; });
  const table = (rows: [string, number][]) => <div className="card divide-y divide-line/60">{rows.map(([k, v]) => <div key={k} className="px-3 py-2"><div className="flex justify-between text-[13px]"><span>{k}</span><b>{v} <span className="font-normal text-mute">{Math.round(v / Math.max(1, us.length) * 100)}%</span></b></div><i className="mt-1 block h-1.5 rounded bg-gold/70" style={{ width: Math.max(2, v / Math.max(1, us.length) * 100) + '%' }} /></div>)}</div>;
  return <>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{kpi.map(([l, v]) => <div key={l} className="card p-3"><div className="score text-[28px] leading-none text-gold">{v}</div><div className="mt-1 text-[11px] uppercase tracking-wide text-mute">{l}</div></div>)}</div>
    <Section title="New accounts per day · last 30 days"><div className="card card-pad"><div className="flex h-36 items-end gap-[3px] border-b border-line">{days.map(d => <div key={d} title={`${d}: ${per[d]}`} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"><small className="text-[9px] text-mute">{per[d] || ''}</small><i className={`block w-full max-w-[16px] rounded-t ${per[d] ? 'bg-gold' : 'bg-card2'}`} style={{ height: per[d] ? Math.max(4, per[d] / mx * 110) : 2 }} /></div>)}</div>
      <div className="mt-1 flex justify-between text-[11px] text-mute"><span>{new Date(days[0] + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span><span>Today</span></div></div></Section>
    <div className="grid gap-5 lg:grid-cols-2"><Section title="By country">{table(ctry)}</Section><Section title="By role">{table(grp(u => ROLE[u.role] || u.role))}</Section></div>
  </>;
}

// ---------------- admin activity log ----------------
function Log() {
  const [lg, setLg] = useState<any[] | null>(null), [nm, setNm] = useState<Record<string, string>>({});
  useEffect(() => { Promise.all([mg.log(), mg.users()]).then(([l, u]) => { setLg(l); setNm(Object.fromEntries(u.map(x => [x.id, x.full_name]))); }).catch(() => setLg([])); }, []);
  if (!lg) return <Loading />;
  const label: Record<string, string> = { set_role: 'changed the role of', block: 'blocked', unblock: 'unblocked', reset_password_email: 'sent a reset email to', reset_password_temp: 'set a temporary password for', delete_user: 'deleted the account of', notify_send: 'sent a notification', notify_schedule: 'scheduled a notification', scorecard_upload: 'uploaded a scorecard', scorecard_remove: 'removed a scorecard' };
  return <><p className="text-[12.5px] text-mute">Account, notification and scorecard actions by admins. Other admin changes (squads, matches, settings) are in “Admin activity” on the Admin page.</p>
    <div className="card divide-y divide-line/60">{lg.map((l, i) => <div key={i} className="px-3 py-2.5"><b className="text-[13.5px]">{nm[l.admin_id] || 'Admin'} {label[l.action] || l.action.replace(/_/g, ' ')} {/^(notify|scorecard)_/.test(l.action) ? (l.detail?.title ? `“${l.detail.title}”` : l.detail?.file || '') : nm[l.target_id] || l.detail?.name || 'a user'}</b>
      <div className="text-[11.5px] text-mute">{ago(l.at)}{l.detail?.recipients != null ? ` · to ${l.detail.recipients} fans` : ''}{l.detail?.to ? ` · now ${ROLE[l.detail.to] || l.detail.to}${l.detail.team ? ` (${l.detail.team})` : ''}` : ''}</div></div>)}{!lg.length && <p className="p-3 text-[13px] text-mute">No admin actions yet.</p>}</div></>;
}
