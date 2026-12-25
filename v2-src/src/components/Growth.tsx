import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Loader2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { api, type AdminLink } from '../lib/supabase';
import { dfmt } from '../lib/format';
import { pageUsage, type Usage } from '../lib/usage';
import { useMyLink } from './PlayerLink';
import { Section, Seg, TeamBadge } from './ui';

// ---------- Home: "link your player profile" for members who haven't ----------
export function LinkProfileCard() {
  const { session } = useAuth(); const { link, ready } = useMyLink();
  const uid = session?.user?.id || '';
  if (!uid || !ready || link === undefined || (link && link.status !== 'rejected')) return null;
  try { if (localStorage.getItem(`lcl.linknudge.no.${uid}`)) return null; } catch { /* */ }
  return <Link to="/profile" className="card flex items-center gap-3 border-gold/40 p-3.5 hover:bg-card2"><span className="text-[26px]">🏏</span>
    <span className="min-w-0 flex-1"><b className="block">Are you an LCL player? Link your profile</b>
      <span className="text-[12.5px] text-mute">Get match-day alerts, play the Quiz, see My Team, merge your old names and update your photo. An admin approves it.</span></span>
    <span className="btn-gold btn-sm shrink-0">Link now</span></Link>;
}

// ---------- Admin: this season's squad players who haven't linked an account yet ----------
const PAGE_NAMES: Record<string, string> = { '/': 'Home', '/matches/*': 'A match', '/players/*': 'A player', '/teams/*': 'A team', '/tournaments/*': 'A tournament', '/play': 'Predictions', '/play/board': 'Leaderboard', '/fantasy': 'Fantasy', '/fantasy/gold': 'Gold & Rewards', '/profile': 'Profile', '/admin': 'Admin' };
export function NotLinked() {
  const { s09, M } = useData(); const [L, setL] = useState<AdminLink[] | undefined | null>(null), [copied, setCopied] = useState(false), [open, setOpen] = useState(false);
  useEffect(() => { api.adminLinks().then(x => setL(x || [])).catch(() => setL([])); }, []);
  const rows = useMemo(() => {
    if (!s09 || !L) return [];
    const linked = new Set(L.filter(l => l.status === 'approved' || l.status === 'pending').map(l => l.player_key.toLowerCase()));
    return (s09.teams || []).map((t: any) => ({ t, miss: (t.players || []).filter((p: any) => !(p.keys || [p.id]).some((k: string) => linked.has(String(k).toLowerCase()))) })).filter((x: any) => x.miss.length);
  }, [s09, L]);
  if (!s09 || L === null) return null;
  const total = (s09.teams || []).reduce((a: number, t: any) => a + (t.players || []).length, 0), miss = rows.reduce((a: number, x: any) => a + x.miss.length, 0);
  const text = `🏏 LCL website: please link your player profile!\nOpen https://lcl-league.github.io/lcl-league → Profile → "Link your player". You get the new 🔥 Challenge Arena (chat and challenge other members), match-day alerts, the Quiz, My Team and your own stats page.\n\nStill to link:\n` + rows.map((x: any) => `${x.t.code || x.t.name}: ${x.miss.map((p: any) => p.name).join(', ')}`).join('\n');
  return <Section title="🔗 Players not linked yet" eyebrow={`${s09.season || 'This season'} squads · ${total - miss} of ${total} linked (or waiting)`}
    action={<button className="btn-ghost btn-sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>}>
    <div className="card card-pad space-y-2">
      <div className="h-2 rounded-full bg-card2"><div className="h-2 rounded-full bg-gold" style={{ width: `${total ? (total - miss) / total * 100 : 0}%` }} /></div>
      {open && <>{rows.map((x: any) => <div key={x.t.name} className="flex items-start gap-2 text-[13px]">{(() => { const tm = M && [...M.teams.values()].find((y: any) => y.name.toUpperCase() === String(x.t.name).toUpperCase()); return tm ? <TeamBadge t={tm} size={20} /> : null; })()}<span><b>{x.t.code || x.t.name}</b> <span className="text-sub">{x.miss.map((p: any) => p.name).join(', ')}</span></span></div>)}
        <button className="btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); }}><Copy size={14} /> {copied ? 'Copied ✓' : 'Copy WhatsApp reminder'}</button>
        <a className="btn-gold btn-sm ml-2" href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noreferrer">💬 Send on WhatsApp</a></>}
      {!miss && <p className="text-[12.5px] text-pitch">Every squad player has linked. 🎉</p>}
    </div>
  </Section>;
}

// ---------- Admin: which pages members use ----------
export function UsageReport() {
  const [days, setDays] = useState('7'), [U, setU] = useState<Usage | undefined | null>(null), [err, setErr] = useState('');
  useEffect(() => { setU(null); pageUsage(+days).then(setU).catch(e => { setErr(e.message); setU(undefined); }); }, [days]);
  const max = Math.max(1, ...(U?.rows || []).map(r => r.views));
  const name = (p: string) => PAGE_NAMES[p] || p.replace(/^\//, '').replace(/[-/]/g, ' ').replace(/\*/g, '…').replace(/^\w/, c => c.toUpperCase()) || 'Home';
  return <Section title="📊 Page usage" eyebrow="Which pages members open · counts only, never who" action={<Seg label="Period" value={days} onChange={setDays} options={[['7', '7 days'], ['30', '30 days']]} />}>
    <div className="card card-pad space-y-2">
      {U === null ? <Loader2 className="animate-spin text-gold" /> : U === undefined ? <p className="text-[12.5px] text-mute">{err || 'Run supabase/dec24d.sql first.'}</p> : !U.rows.length ? <p className="text-[12.5px] text-mute">No visits counted yet{U.since ? '' : ' — counting starts now'}.</p> : <>
        {U.since && <p className="text-[11.5px] text-mute">Counting since {dfmt(U.since)}. "Members" = members who opened the page each day, added up.</p>}
        <div className="space-y-1.5">{U.rows.slice(0, 40).map(r => { const ch = r.before ? Math.round((r.views - r.before) / r.before * 100) : null; return <div key={r.path} className="flex items-center gap-2 text-[12.5px]">
          <span className="min-w-0 flex-1 truncate font-semibold sm:w-36 sm:flex-none" title={r.path}>{name(r.path)}</span>
          <span className="hidden h-2 flex-1 rounded-full bg-card2 sm:block"><span className="block h-2 rounded-full bg-gold" style={{ width: `${r.views / max * 100}%` }} /></span>
          <span className="w-12 text-right tabular-nums">{r.views}</span><span className="w-16 text-right text-mute">{r.members} mem</span>
          <span className={`w-12 text-right text-[11px] ${ch == null ? 'text-mute' : ch >= 0 ? 'text-pitch' : 'text-red'}`}>{ch == null ? 'new' : `${ch >= 0 ? '+' : ''}${ch}%`}</span></div>; })}</div>
        {U.rows.length > 40 && <p className="text-[11.5px] text-mute">…and {U.rows.length - 40} more pages.</p>}
        <p className="text-[11.5px] text-mute">The % compares with the {days} days before. Pages nobody opens are candidates to hide from the menu.</p></>}
    </div>
  </Section>;
}
