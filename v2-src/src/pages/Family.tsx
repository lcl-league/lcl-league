import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Share2 } from 'lucide-react';
import { useData, type Model } from '../lib/data';
import { community, platformOf, PLATFORM, type Channel } from '../lib/community';
import { Avatar, Empty, Loading, PageHead } from '../components/ui';

// LCL Family Corner: YouTube / Instagram channels of our players, their families and friends. Admins add them on the Admin page.
const REL = { player: 'LCL player', friend: 'Friend of LCL', family: 'LCL family' } as const;
function playerOf(M: Model | null, name: string) {
  if (!M || !name.trim()) return null; const n = name.trim().toLowerCase();
  const all = [...M.players.values()] as any[];
  return M.players.get(M.canonKey(name)) || all.find(p => p.name.toLowerCase() === n)
    || all.find(p => String(M.cfg.players[p.key]?.profile?.full || '').toLowerCase() === n) || null;
}

function Logo({ k }: { k: string }) {
  if (k === 'youtube') return <svg viewBox="0 0 24 24" className="h-4 w-4"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6z" /></svg>;
  if (k === 'instagram') return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>;
  return <span className="text-[13px] leading-none">↗</span>;
}

export default function Family() {
  const { M } = useData();
  const [list, setList] = useState<Channel[] | null>(null), [copied, setCopied] = useState(0);
  useEffect(() => { community.channels().then(setList).catch(() => setList([])); }, []);
  const rows = useMemo(() => (list || []).map(c => ({ c, p: c.relation === 'player' ? playerOf(M, c.player_name || c.name) : null, k: platformOf(c.url) })), [list, M]);
  if (!list) return <Loading />;
  const share = async (c: Channel) => {
    const text = `Support ${c.name} on ${PLATFORM[platformOf(c.url)].name} ❤️ (LCL Family Corner)`;
    if (navigator.share) { try { await navigator.share({ title: c.name, text, url: c.url }); return; } catch (e: any) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${c.url}`); setCopied(c.id); setTimeout(() => setCopied(0), 2200); } catch { window.prompt('Copy this link', c.url); }
  };
  return <div className="space-y-5">
    <PageHead eyebrow="Beyond the boundary" title="LCL Family Corner" sub="Channels of our players, their families and friends. A subscribe, a view and a share cost nothing — and mean a lot to them. ❤️" />
    {!rows.length ? <Empty title="No channels yet" icon="💛">Admins can add channels from the Admin page.</Empty> :
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{rows.map(({ c, p, k }) => {
        const pf = PLATFORM[k];
        return <div key={c.id} className="card flex flex-col p-5">
          <div className="flex items-center gap-3.5">
            {p ? <Link to={`/players/${p.slug}`}><Avatar p={p} size={58} /></Link> : <Avatar name={c.name} size={58} />}
            <div className="min-w-0">
              <h3 className="truncate font-disp text-[22px] font-bold uppercase leading-tight">{p ? <Link to={`/players/${p.slug}`} className="hover:text-gold">{c.name}</Link> : c.name}</h3>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold">
                <span className={`rounded-full px-2 py-0.5 ${c.relation === 'player' ? 'bg-gold/20 text-gold' : 'bg-[#fb7185]/20 text-[#fb7185]'}`}>{c.relation === 'player' ? '🏏 ' : '❤️ '}{REL[c.relation]}{c.team ? ` · ${c.team}` : ''}</span>
                {c.note && <span className="text-sub">{c.note}</span>}
              </div>
            </div>
          </div>
          {c.about && <p className="mt-3 flex-1 text-[13.5px] leading-relaxed text-sub">{c.about}</p>}
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
            <a href={c.url} target="_blank" rel="noopener" className="flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[14px] font-bold text-white transition hover:brightness-110" style={{ background: pf.bg }}><Logo k={k} />{pf.cta}</a>
            <button type="button" onClick={() => share(c)} className="btn-ghost btn-sm !h-auto !px-3" aria-label={`Share ${c.name}'s channel`}>{copied === c.id ? '✓ Copied' : <Share2 size={16} />}</button>
          </div>
        </div>; })}</div>}
    <p className="flex items-center justify-center gap-1.5 text-center text-[12.5px] text-mute"><Heart size={13} className="text-[#fb7185]" /> Know an LCL player or friend with a channel? Tell us on the <Link to="/feedback" className="text-gold hover:underline">Feedback</Link> page.</p>
  </div>;
}
