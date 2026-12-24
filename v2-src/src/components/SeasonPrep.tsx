import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/data';
import { Section } from './ui';

// Admin: getting from this season to the next — what is done and what is left, each with its tool.
export function SeasonPrep() {
  const { s09, fixtures } = useData();
  const st = useMemo(() => {
    if (!s09) return null;
    const ids = new Set<string>((s09.results || []).flatMap((r: any) => r.ids || []));
    const all = (s09.fixtures || []) as any[];
    const played = all.filter(f => Date.parse(f.start) < Date.now());
    const missing = played.filter(f => !ids.has(f.id)).length;
    const left = all.filter(f => Date.parse(f.start) >= Date.now()).length;
    const last = all.map(f => Date.parse(f.start)).filter(Boolean).sort((a, b) => b - a)[0];
    return { season: s09.season, total: all.length, done: all.length - left - missing, missing, left, last };
  }, [s09, fixtures]);
  if (!st) return null;
  const next = 'S' + String((parseInt(String(st.season).replace(/\D/g, '')) || 9) + 1).padStart(2, '0');
  const steps: [boolean | null, string, string, string][] = [
    [st.missing === 0 && st.left === 0, `All ${st.season} scorecards uploaded`, st.left ? `${st.left} match${st.left === 1 ? '' : 'es'} still to play · ${st.missing} awaiting a scorecard` : st.missing ? `${st.missing} awaiting a scorecard` : 'Done', '/admin?go=a-health'],
    [null, 'Final, champions & season awards posters', 'Season finale page: champions, awards, season in numbers', '/finale'],
    [null, 'Settle Playoff picks', 'Finalists and champion picks pay out when the final scorecard is in', '/playoff-picks'],
    [null, 'Download a backup', 'Head admin: accounts, Gold, games, quiz, auctions', '/admin?go=a-ops'],
    [null, `Plan the ${next} auction`, 'Mock auction, purse board and player values', '/auction-center'],
    [null, `${next} squads & fixtures`, `Send me the ${next} team list and fixtures — I add the season file (squads, fixtures, captains) so predictions, fantasy, challenges and the auction switch over together`, '/season-guide'],
    [null, 'Tell the members', 'Season guide + WhatsApp message for the new season', '/season-guide']
  ];
  return <Section title={`🗓️ ${st.season} → ${next}`} eyebrow="Season change">
    <div className="card card-pad space-y-2 text-[13px]">
      <p className="text-[12.5px] text-sub">{st.done} of {st.total} {st.season} matches have a scorecard{st.last ? ` · last fixture ${new Date(st.last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}. Do these in order when the season ends:</p>
      {steps.map(([ok, t, d, to], i) => <Link key={i} to={to} className="flex items-start gap-2.5 rounded-xl border border-line px-3 py-2 hover:border-gold/60">
        <span className="mt-0.5 text-[15px]">{ok === true ? '✅' : ok === false ? '⏳' : `${i + 1}.`}</span>
        <span className="min-w-0 flex-1"><b className="block">{t}</b><span className="text-[12px] text-mute">{d}</span></span><span className="text-gold">›</span></Link>)}
    </div>
  </Section>;
}
