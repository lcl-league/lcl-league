import { Link } from 'react-router-dom';
import { MessageCircle, Share2 } from 'lucide-react';
import { left, nice, shareChallenge, STATUS, type Ch } from '../lib/arena';
import { LCL, P, useData } from '../lib/data';
import { Avatar } from './ui';

// one challenge as a card in the feed (tap to open it)
export default function ArenaCard({ c, compact = false }: { c: Ch; compact?: boolean }) {
  const { M } = useData();
  const team = (raw: string) => M ? LCL.teamInfo(raw, M.cfg) : { name: nice(raw), code: '' };
  const pa = c.creator_key && M ? P(M, c.creator_key) : null, pb = c.opponent_key && M ? P(M, c.opponent_key) : null;
  const [ic, st] = STATUS[c.status] || ['', c.status];
  const open = ['pending', 'active'].includes(c.status);
  const tot = c.sup_a + c.sup_b, pa_ = tot ? Math.round(100 * c.sup_a / tot) : 50;
  const pl = c.kind !== 'team', sideA = pl ? nice(c.creator_name) : nice(c.team || ''), sideB = pl ? (nice(c.opponent_name) || '🎯 Anyone?') : nice(c.team && c.team === c.team_a ? c.team_b : c.team_a);
  return <div className="card overflow-hidden transition hover:border-gold/50">
    <Link to={`/arena/c/${c.id}`} className="block p-3">
      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider"><span className="text-gold">{c.pinned ? '📌 ' : ''}{pl && !c.opponent ? '🎯 Open challenge' : pl ? '🔥 Player challenge' : '🔥 Team rivalry'}{(c.stake || 1) > 1 ? ' · 🎲 x2' : ''}</span><span className="text-mute">{ic} {st}</span></div>
      <div className="mt-2 flex items-center gap-2">
        {pl ? <Avatar p={pa || undefined} name={nice(c.creator_name)} size={compact ? 34 : 40} /> : <span className="text-[22px]">🛡️</span>}
        <b className="min-w-0 flex-1 truncate text-[14.5px]">{sideA}</b><span className="text-[18px]">⚔️</span><b className="min-w-0 flex-1 truncate text-right text-[14.5px]">{sideB}</b>
        {pl ? <Avatar p={pb || undefined} name={nice(c.opponent_name)} size={compact ? 34 : 40} /> : <span className="text-[22px]">🛡️</span>}
      </div>
      <p className="mt-2 rounded-xl bg-card2 px-3 py-2 text-[14px] font-semibold">“{c.statement}”</p>
      {!compact && <div className="mt-1.5 text-[12px] text-mute">🏏 {team(c.team_a).name} v {team(c.team_b).name}{open ? ` · ⏱ ${left(c.closes_at)}` : ''}</div>}
      {c.status === 'completed' && <div className="mt-1.5 text-[13px]"><b className="text-gold">🏆 {pl ? `${nice(c.winner_name)} wins` : c.outcome ? 'It came true' : 'It did not happen'}</b>{c.actual?.text ? <span className="text-sub"> · {c.actual.text}</span> : null}</div>}
      {c.status === 'void' && c.void_reason && <div className="mt-1.5 text-[12.5px] text-mute">{c.void_reason} — no points.</div>}
      <div className="mt-2"><div className="flex justify-between text-[11.5px] text-sub"><span>❤️ {c.sup_a} back {sideA}</span><span>{c.sup_b} back {sideB} 🔥</span></div>
        <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-card2"><span className="bg-gold" style={{ width: `${pa_}%` }} /><span className="flex-1 bg-blue/70" /></div></div>
    </Link>
    {!compact && <div className="flex border-t border-line text-[12.5px] text-sub">
      <Link to={`/arena/c/${c.id}#talk`} className="flex flex-1 items-center justify-center gap-1.5 py-2 hover:bg-card2"><MessageCircle size={14} /> {c.comments} comments</Link>
      <button onClick={() => shareChallenge(c)} className="flex flex-1 items-center justify-center gap-1.5 border-l border-line py-2 hover:bg-card2"><Share2 size={14} /> Share</button>
    </div>}
  </div>;
}
