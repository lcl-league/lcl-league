import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Copy, Check, MessageCircle } from 'lucide-react';
import { photoOf, useData } from '../lib/data';
import { api, type AdminLink } from '../lib/supabase';
import { Avatar, Section, TeamBadge } from './ui';

// Admins: Season 9 squad players who still have no photo, by team, with whether they have linked an account
export function MissingPhotos() {
  const { M, s09 } = useData();
  const [links, setLinks] = useState<AdminLink[]>([]);
  const [open, setOpen] = useState(false), [copied, setCopied] = useState(false);
  useEffect(() => { api.adminLinks().then(l => setLinks(l || [])).catch(() => { }); }, []);
  const groups = useMemo(() => {
    if (!M || !s09?.teams) return [];
    return s09.teams.map((t: any) => {
      const team = [...M.teams.values()].find((x: any) => String(x.raw || x.name).toUpperCase() === String(t.name).toUpperCase()) || null;
      const miss = t.players.map((sp: any) => { const key = M.canonKey(sp.keys?.[0] || sp.name); const p = M.players.get(key); return { sp, key, p }; })
        .filter((x: any) => !x.sp.photo && !(x.p && photoOf(M, x.p)))
        .map((x: any) => ({ ...x, link: links.find(l => l.player_key === x.key) }));
      return { t, team, miss };
    }).filter((g: any) => g.miss.length);
  }, [M, s09, links]);
  if (!M || !s09?.teams) return null;
  const total = groups.reduce((a: number, g: any) => a + g.miss.length, 0);
  const squad = s09.teams.reduce((a: number, t: any) => a + t.players.length, 0);
  const text = `📸 *LCL Season 9 — photos needed*\nThese players don't have a photo on the website yet:\n\n${groups.map((g: any) => `*${g.team?.name || g.t.name}*: ${g.miss.map((x: any) => x.sp.name).join(', ')}`).join('\n')}\n\nLog in at https://lcl-league.github.io/lcl-league → Profile → *Your player profile* → "This is me". Once linked, tap *Update my photo & details* to send your photo. 🙏`;
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* */ } };
  return <Section title="Missing player photos" eyebrow={total ? `${total} of ${squad} Season 9 players` : 'All done'}>
    <div className="card card-pad space-y-3">
      {!total ? <p className="text-[13.5px] text-sub">Every Season 9 squad player has a photo. 🎉</p> : <>
        <p className="text-[13.5px] text-sub"><Camera size={15} className="mr-1 inline text-gold" />{total} squad players still show initials instead of a photo. Linked players can upload their own (you approve it); the rest need to link first.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-gold btn-sm" onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank')}><MessageCircle size={14} />Send list on WhatsApp</button>
          <button className="btn-ghost btn-sm" onClick={copy}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy list'}</button>
          <button className="btn-ghost btn-sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'} players</button>
        </div>
        {open && <div className="grid gap-3 sm:grid-cols-2">{groups.map((g: any) => <div key={g.t.name} className="rounded-2xl border border-line">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2 text-[13px] font-semibold">{g.team && <TeamBadge t={g.team} size={22} />}{g.team?.name || g.t.name}<span className="ml-auto text-[12px] font-normal text-mute">{g.miss.length} missing</span></div>
          {g.miss.map((x: any) => <div key={x.key} className="flex items-center gap-2.5 px-3 py-1.5 text-[13px]">
            <Avatar name={x.sp.name} src={null} size={26} />
            {x.p ? <Link to={`/players/${x.p.slug}`} className="min-w-0 flex-1 truncate hover:text-gold">{x.sp.name}</Link> : <span className="min-w-0 flex-1 truncate">{x.sp.name}</span>}
            <span className={`shrink-0 text-[11px] ${x.link?.status === 'approved' ? 'text-pitch' : x.link ? 'text-gold' : 'text-mute'}`}>{x.link?.status === 'approved' ? `Linked · ${x.link.full_name || ''}` : x.link ? 'Link pending' : 'Not linked'}</span>
          </div>)}
        </div>)}</div>}
      </>}
    </div>
  </Section>;
}
