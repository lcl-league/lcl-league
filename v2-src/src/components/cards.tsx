import { useQuickResults } from '../lib/more';
import { Link } from 'react-router-dom';
import { Calendar, Clock, Trophy } from 'lucide-react';
import { oversOf, resultText, teamScore, type Fixture, type Match } from '../lib/data';
import { dday, dfmt, tfmt } from '../lib/format';
import { LiveDot, Pill, TeamBadge } from './ui';

// result card for a played match
export function MatchCard({ m, compact = false }: { m: Match; compact?: boolean }) {
  const [a, b] = m._teams;
  const row = (t: any) => {
    const won = m._winner === t;
    return (
      <div className="flex items-center gap-2.5">
        <TeamBadge t={t} size={compact ? 28 : 32} />
        <span className={`flex-1 truncate text-[14px] ${won ? 'font-bold text-ink' : 'text-sub'}`}>{t?.name}</span>
        <span className={`score text-[20px] ${won ? 'text-ink' : 'text-sub'}`}>{t ? teamScore(m, t) : ''}</span>
        {!compact && <span className="w-14 text-right text-[11px] text-mute tabular-nums">{t ? oversOf(m, t) : ''}</span>}
      </div>
    );
  };
  return (
    <Link to={`/matches/${encodeURIComponent(m.id)}`} className="card card-pad block transition hover:-translate-y-0.5 hover:border-gold/50">
      <div className="mb-3 flex items-center justify-between gap-2 text-[11px] text-mute">
        <span className="min-w-0 truncate font-semibold uppercase tracking-wider">{m._tour?.name}</span>
        <span className="flex shrink-0 items-center gap-1.5"><Pill>{m.format === 'Club' ? (m._tour?.league || 'League') : m.format}</Pill>{dfmt(m.date)}</span>
      </div>
      <div className="space-y-2">{row(a)}{b && row(b)}</div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[12.5px]">
        <span className="font-semibold text-gold truncate">{resultText(m)}</span>
        {m.potm && <span className="flex items-center gap-1 text-mute shrink-0"><Trophy size={12} /> {m.potm}</span>}
      </div>
    </Link>
  );
}

// scorecards are published within a week of the match
export const dueBy = (start: Date | null) => start ? new Date(+start + 7 * 864e5).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) : 'within a week';

// fixture card: upcoming, or waiting for its scorecard
export function FixtureCard({ f }: { f: Fixture }) {
  const live = f.status === 'live', awaiting = f.status === 'awaiting';
  const { Q } = useQuickResults(); const q = awaiting ? Q[f.id] : null;
  const inner = (
    <>
      <div className="mb-3 flex items-center justify-between gap-2 text-[11px] text-mute">
        <span className="min-w-0 truncate font-semibold uppercase tracking-wider">{f.T?.name || f.tournament}{f.title ? ` · ${f.title}` : ''}</span>
        {live ? <Pill tone="live"><LiveDot /> In progress</Pill> : awaiting ? <Pill tone="gold">Scorecard coming</Pill> : f.result ? <Pill tone="win">Result</Pill> : <Pill tone="blue">Upcoming</Pill>}
      </div>
      <div className="flex items-center gap-3">
        <div className="flex flex-1 flex-col items-center gap-1.5 text-center min-w-0"><TeamBadge t={f.A} size={46} /><span className="line-clamp-2 w-full text-[13px] font-semibold leading-tight">{f.A.name}</span></div>
        <div className="text-center">
          {f.result ? <div className="score text-[15px] text-gold">{teamScore(f.result, f.result._teams[0])} – {teamScore(f.result, f.result._teams[1])}</div>
            : <div className="score text-[22px] text-mute">VS</div>}
          {f.start && <div className="mt-0.5 text-[11px] text-mute whitespace-nowrap">{dfmt(f.date, false)}</div>}
        </div>
        <div className="flex flex-1 flex-col items-center gap-1.5 text-center min-w-0"><TeamBadge t={f.B} size={46} /><span className="line-clamp-2 w-full text-[13px] font-semibold leading-tight">{f.B.name}</span></div>
      </div>
      {f.result ? <div className="mt-3 border-t border-line pt-2 text-center text-[12.5px] font-semibold text-gold">{resultText(f.result)}</div>
        : live ? <div className="mt-3 border-t border-line pt-2 text-center text-[12px] text-mute">Playing now. The full scorecard appears here once the match report is uploaded.</div>
        : awaiting ? <div className="mt-3 border-t border-line pt-2 text-center text-[12px] text-mute">{q && <div className="mb-1 text-[12.5px] font-semibold text-gold">🏁 {q.text}{q.potm ? ` · POTM ${q.potm}` : ''}</div>}Scorecard due by <b className="text-sub">{dueBy(f.start)}</b></div>
        : <div className="mt-3 flex items-center justify-center gap-3 border-t border-line pt-2 text-[12px] text-mute">
            {f.start ? <span className="flex items-center gap-1"><Clock size={12} />Starts {dday(f.date)} {tfmt(f.start)}</span> : <span className="flex items-center gap-1"><Calendar size={12} />Date to be confirmed</span>}
            {f.umpire && <span>· Umpire duty: {f.umpire}</span>}
          </div>}
    </>
  );
  return f.result ? <Link to={`/matches/${encodeURIComponent(f.result.id)}`} className="card card-pad block transition hover:-translate-y-0.5 hover:border-gold/50">{inner}</Link>
    : <div className={`card card-pad ${live ? 'border-red/40 ring-1 ring-red/20' : ''}`}>{inner}</div>;
}
