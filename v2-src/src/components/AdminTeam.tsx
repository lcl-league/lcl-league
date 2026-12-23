import { useEffect, useMemo, useState } from 'react';
import { Crown, Loader2, Search, ShieldCheck, UserMinus, UserPlus, History } from 'lucide-react';
import { api, type TeamAdmin } from '../lib/supabase';
import { ago, dfmt } from '../lib/format';
import { Avatar, Section } from './ui';

// Admin team: the head admin adds and removes admins; everyone else sees who is on the team
export function AdminTeam() {
  const [d, setD] = useState<{ me_head: boolean; admins: TeamAdmin[] } | undefined | null>(null);
  const [q, setQ] = useState(''), [hits, setHits] = useState<any[]>([]), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const load = () => api.adminTeam().then(setD).catch(e => { setErr(e.message); setD({ me_head: false, admins: [] }); });
  useEffect(() => { load(); }, []);
  useEffect(() => { if (!d?.me_head || q.trim().length < 2) { setHits([]); return; } const t = setTimeout(() => api.adminTeamSearch(q.trim()).then(setHits).catch(() => setHits([])), 250); return () => clearTimeout(t); }, [q, d?.me_head]);
  if (d === null) return null;
  if (d === undefined) return <Section title="Admin team"><div className="card card-pad text-[13.5px]">Run <b>supabase/admin_team.sql</b> in Supabase to turn on the admin team.</div></Section>;
  const act = async (k: string, fn: () => Promise<void>) => { setBusy(k); setErr(''); try { await fn(); await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(''); } };
  return <Section title="Admin team" eyebrow={d.me_head ? 'You are the head admin' : `${d.admins.length} admins`}>
    <div className="card divide-y divide-line/70">
      {d.admins.map(a => <div key={a.id} className="flex items-center gap-3 px-4 py-3">
        <Avatar name={a.name || 'Admin'} src={null} size={38} />
        <div className="min-w-0 flex-1"><div className="flex items-center gap-1.5 truncate font-semibold">{a.name || 'Admin'}{a.head && <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-bold text-gold"><Crown size={12} />Head admin</span>}</div>
          <div className="truncate text-[12px] text-mute">{a.mobile || ''}{a.blocked ? ' · blocked' : ''}</div></div>
        {d.me_head && !a.head && <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => { if (confirm(`Remove ${a.name} from the admin team? They become a normal member.`)) act('r' + a.id, () => api.adminTeamSet(a.id, false)); }}>{busy === 'r' + a.id ? <Loader2 size={14} className="animate-spin" /> : <UserMinus size={14} />}Remove</button>}
      </div>)}
    </div>
    {d.me_head ? <div className="card card-pad space-y-2">
      <div className="flex items-center gap-2 text-[13.5px] font-semibold"><UserPlus size={16} className="text-gold" />Add an admin</div>
      <label className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" /><input className="input pl-9" placeholder="Player name, member name or mobile" value={q} onChange={e => setQ(e.target.value)} /></label>
      {hits.map(h => <div key={h.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-card2"><Avatar name={h.name || '?'} src={null} size={34} /><div className="min-w-0 flex-1"><div className="truncate text-[14px] font-semibold">{h.name}</div><div className="truncate text-[12px] text-mute">{h.player ? `🏏 ${h.player} · ` : ''}{h.mobile || ''}{h.role === 'team_owner' ? ' · team owner' : ''}</div></div>
        <button className="btn-gold btn-sm" disabled={!!busy} onClick={() => { if (confirm(`Make ${h.name} an LCL admin? They can approve requests, upload scorecards and use the admin tools. Everything they change is recorded for you.`)) act('a' + h.id, async () => { await api.adminTeamSet(h.id, true, h.name); setQ(''); }); }}>{busy === 'a' + h.id ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}Make admin</button></div>)}
      {q.trim().length >= 2 && !hits.length && <p className="text-[12.5px] text-mute">No linked member found. Only members whose player profile link is approved can be admins — ask them to link their profile first (Profile page).</p>}
      <p className="text-[12px] text-mute">Only members with an approved player link can be admins. Admins can approve player links and profile updates, upload scorecards and use every admin tool. Only you can add or remove admins, and you can see everything they change below.</p>
    </div> : <p className="text-[12.5px] text-mute">Only the head admin can add or remove admins.</p>}
    {err && <p className="rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-[13px]">{err}</p>}
  </Section>;
}

// what each area of the log means, in plain words
const AREA: Record<string, string> = {
  profiles: 'Members', users: 'Members', prediction_matches: 'Prediction matches', team_players: 'Team lists', app_settings: 'Game settings',
  lcl_scorecard_uploads: 'Scorecards', lcl_player_links: 'Player links', lcl_player_edits: 'Profile updates', lcl_player_public: 'Published profiles',
  lcl_coin_log: 'Gold coins', scheduled_notifications: 'Notifications', lcl_ai_settings: 'AI settings', lcl_celebrations: 'Wishes list', lcl_player_private: 'Private dates'
};
const VERB: Record<string, string> = { insert: 'added', update: 'changed', delete: 'removed' };
function describe(r: any): string {
  const d = r.detail || {}, area = r.area;
  if (area === 'profiles' && d.role) return `${r.target_name || 'a member'}: role ${d.role.from || '—'} → ${d.role.to || '—'}`;
  if (area === 'profiles' && d.blocked) return `${r.target_name || 'a member'}: ${d.blocked.to === 'true' ? 'blocked' : 'unblocked'}`;
  if (area === 'lcl_player_edits' && d.status) return `profile update #${r.target} ${d.status.to}${d.published?.to ? ` (${d.published.to})` : ''}`;
  if (area === 'lcl_player_links' && d.status) return `player link ${d.status.to}`;
  if (area === 'lcl_scorecard_uploads' && r.action === 'insert') return `uploaded ${d.file_name || 'a scorecard'}`;
  if (area === 'lcl_coin_log' && r.action === 'insert') return `${d.delta ?? d.amount ?? ''} coins · ${d.kind || d.reason || ''}`.trim();
  if (area === 'lcl_player_private') return `private dates saved for ${d.name || r.target}`;
  if (area === 'users') return `${r.target_name || 'a member'}: ${String(r.action).replace(/_/g, ' ')}${d.to ? ` → ${d.to}` : ''}`;
  if (r.action === 'update') { const ks = Object.keys(d).slice(0, 3); return `${r.target ? r.target + ': ' : ''}${ks.map(k => `${k} ${String(d[k]?.from ?? '').slice(0, 30)} → ${String(d[k]?.to ?? '').slice(0, 30)}`).join(', ')}`; }
  return `${VERB[r.action] || r.action} ${r.target || ''}`;
}

// head admin: everything admins changed
export function AdminActivity() {
  const [rows, setRows] = useState<any[] | null | undefined>(null), [who, setWho] = useState(''), [area, setArea] = useState(''), [n, setN] = useState(30);
  useEffect(() => { api.adminTeam().then(t => { if (!t?.me_head) { setRows(undefined); return; } api.adminActivity().then(setRows).catch(() => setRows(undefined)); }).catch(() => setRows(undefined)); }, []);
  const admins = useMemo(() => [...new Set((rows || []).map(r => r.actor_name).filter(Boolean))], [rows]);
  const areas = useMemo(() => [...new Set((rows || []).map(r => r.area))], [rows]);
  if (!rows) return null;
  const list = rows.filter(r => (!who || r.actor_name === who) && (!area || r.area === area));
  return <Section title="Admin activity" eyebrow="Head admin only">
    <div className="flex flex-wrap gap-2">
      <select className="select h-10" value={who} onChange={e => setWho(e.target.value)}><option value="">All admins</option>{admins.map(a => <option key={a}>{a}</option>)}</select>
      <select className="select h-10" value={area} onChange={e => setArea(e.target.value)}><option value="">Everything</option>{areas.map(a => <option key={a} value={a}>{AREA[a] || a}</option>)}</select>
    </div>
    <div className="card divide-y divide-line/70">{list.slice(0, n).map((r, i) => <div key={i} className="flex gap-3 px-4 py-2.5 text-[13px]">
      <History size={15} className="mt-0.5 shrink-0 text-mute" />
      <div className="min-w-0 flex-1"><div className="truncate"><b>{r.actor_name || 'Admin'}</b> <span className="text-mute">·</span> <span className="text-gold">{AREA[r.area] || r.area}</span></div><div className="truncate text-sub">{describe(r)}</div></div>
      <span className="shrink-0 text-[11.5px] text-mute" title={dfmt(r.at)}>{ago(r.at)}</span>
    </div>)}{!list.length && <div className="p-4 text-[13px] text-mute">Nothing recorded yet. Changes made by admins appear here.</div>}</div>
    {list.length > n && <button className="btn-ghost btn-sm" onClick={() => setN(n + 30)}>Show more</button>}
  </Section>;
}
