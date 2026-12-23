import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useMyLink } from '../components/PlayerLink';
import { PageHead } from '../components/ui';

// Quiz area: placeholder until the first quiz is announced.
const ROUNDS: [string, string, string][] = [
  ['🏏', 'LCL Quiz', 'Questions on LCL seasons, records, players, teams and the rule book.'],
  ['🌍', 'Real Cricket Quiz', 'International and IPL cricket: history, legends, records and current matches.'],
];

export default function Quiz() {
  const { session } = useAuth();
  const { link, ready } = useMyLink();
  const st = !session ? 'out' : !ready ? 'wait' : link?.status === 'approved' ? 'ok' : link?.status === 'pending' ? 'pending' : 'none';
  return <div className="space-y-5">
    <PageHead eyebrow="Games" title="Quiz" sub="Quiz nights for the whole LCL family on days without matches. LCL and real-cricket questions — details coming soon.">
      <span className="inline-flex items-center gap-2 rounded-full bg-gold px-3.5 py-1.5 text-[13px] font-extrabold uppercase tracking-wider text-[#1a1200]">⏳ Coming soon</span>
    </PageHead>

    <div className="card card-pad flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="eyebrow">How to take part</div>
        <p className="mt-1 text-[15px] font-semibold">Link your profile to participate</p>
        <p className="mt-0.5 text-[13px] text-sub">Only members with a linked LCL profile can play, so every score goes to the right person.</p>
      </div>
      {st === 'out' && <Link to="/account" className="btn-gold shrink-0">Sign in to get ready</Link>}
      {st === 'none' && <Link to="/profile" className="btn-gold shrink-0">Link your profile</Link>}
      {st === 'pending' && <Link to="/profile" className="btn-ghost shrink-0">⏳ Link waiting for approval</Link>}
      {st === 'ok' && <span className="shrink-0 rounded-xl bg-pitch/15 px-4 py-2.5 text-[14px] font-bold text-pitch">✓ You're ready — {link?.player_name}</span>}
    </div>

    <div className="grid gap-4 sm:grid-cols-2">{ROUNDS.map(([i, t, d]) => <div key={t} className="card relative overflow-hidden p-5">
      <span className="absolute right-4 top-4 rounded-full bg-card2 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wider text-gold ring-1 ring-gold/40">Coming soon</span>
      <div className="text-[40px] leading-none">{i}</div>
      <h3 className="mt-3 font-disp text-[26px] font-bold uppercase">{t}</h3>
      <p className="mt-1 text-[13.5px] text-sub">{d}</p>
    </div>)}</div>

    <div className="card card-pad">
      <div className="eyebrow">What to expect</div>
      <ul className="mt-2 grid gap-2 text-[13.5px] text-sub sm:grid-cols-3">
        <li>⏱️ Timed multiple-choice questions</li><li>🏆 Live leaderboard after every quiz</li><li>🎁 Prizes to be announced</li>
      </ul>
      <p className="mt-3 text-[12.5px] text-mute">Dates and format will be announced here and in the app notifications. Turn on notifications in Settings so you don't miss it.</p>
    </div>
  </div>;
}
