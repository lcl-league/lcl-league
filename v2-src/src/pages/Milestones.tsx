import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { R } from '../lib/root';
import { useData } from '../lib/data';
import { Empty, Loading, PageHead, Seg, TeamBadge } from '../components/ui';
import { dfmt, titleCase } from '../lib/format';

// Admin only: players close to their next career milestone, and milestones reached recently.
// Data: data/milestones.json (written on every scorecard import); admins also get a notification for each new one.
type Up = { k: string; n: string; s: string; stat: string; label: string; st?: string; w?: string; lv?: string; v: number; next: number; need: number; step?: number; t: string };
type Done = { id: string; k: string; n: string; s: string; stat: string; label: string; st?: string; w?: string; lv?: string; v: number; first?: boolean; d: string; mid: string; vs: string; t: string };
const ICON: Record<string, string> = { r: '🏏', w: '🎯', f4: '4️⃣', s6: '6️⃣', m: '🧢', f50: '5️⃣0️⃣', f100: '💯', w5: '🖐️', potm: '🏅', cw: '👑' };
const ONE: Record<string, string> = { runs: 'run', wickets: 'wicket', fours: 'four', sixes: 'six', matches: 'match', fifties: 'fifty', hundreds: 'hundred', 'five-wicket hauls': 'five-wicket haul', 'Player of the Match awards': 'Player of the Match award', 'wins as captain': 'win as captain' };
const LEVELS: [string, string][] = [['all', 'All levels'], ['career', '🌍 Career'], ['intl', '🌐 International'], ['dom', '🏟️ Domestic & LCL'], ['team', '🛡️ For a team'], ['fmt', '📋 Format'], ['tour', '🏆 Tournament'], ['season', '📅 This season'], ['vs', '⚔️ Against a team']];
const what = (x: Up | Done) => x.lv && x.lv !== 'career' ? `${x.st} ${x.w}` : `career ${x.st || x.label}`;
const STATS: [string, string][] = [['all', 'All'], ['r', 'Runs'], ['w', 'Wickets'], ['s6', 'Sixes'], ['f4', 'Fours'], ['m', 'Matches'], ['f50', 'Fifties'], ['f100', 'Hundreds'], ['w5', '5-wicket hauls'], ['potm', 'Player of the Match'], ['cw', 'Captain wins']];

export default function Milestones() {
  const { M } = useData();
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') === 'done' ? 'done' : 'up') as 'up' | 'done';
  const [d, setD] = useState<{ updated?: string; achieved: Done[]; upcoming: Up[] } | null>(null), [stat, setStat] = useState('all'), [lv, setLv] = useState('all'), [err, setErr] = useState(false);
  useEffect(() => { fetch(R + 'data/milestones.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject()).then(setD).catch(() => setErr(true)); }, []);
  const teamOf = useMemo(() => (raw: string) => { if (!M || !raw) return null; const n = raw.toUpperCase().replace(/GAINTS/, 'GIANTS'); return [...M.teams.values()].find((t: any) => t.name.toUpperCase().replace(/GAINTS/, 'GIANTS') === n || t.code === raw) || null; }, [M]);
  if (err) return <Empty title="Milestones not available yet">They appear after the next scorecard import.</Empty>;
  if (!d) return <Loading />;
  const ok = (x: Up | Done) => (stat === 'all' || x.stat === stat) && (lv === 'all' || (x.lv || 'career') === lv);
  const up = d.upcoming.filter(ok), done = d.achieved.filter(ok);
  const team = (raw: string) => { const T = teamOf(raw); return T ? <TeamBadge t={T} size={18} /> : raw ? <span className="text-[11px] text-mute">{titleCase(raw)}</span> : null; };
  return <div className="space-y-5">
    <PageHead eyebrow="Admins only" title="Milestones" sub="Who is about to reach a milestone — in their career, internationally, for their country or LCL team, in a format, tournament, the LCL, this season or against one team; fifties, hundreds, five-wicket hauls, Player of the Match awards and captain wins too — and who just did (🥇 = first to get there this season) — for posters, shout-outs and commentary. Admins get a notification for every new milestone." />
    <div className="flex flex-wrap items-center gap-2">
      <Seg label="View" value={tab} onChange={v => setSp(v === 'done' ? { tab: 'done' } : {})} options={[['up', `Upcoming (${d.upcoming.length})`], ['done', `Achieved (${d.achieved.length})`]]} />
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{STATS.map(([k, l]) => <button key={k} onClick={() => setStat(k)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${stat === k ? 'border-gold bg-gold text-[#14100a]' : 'border-line text-sub'}`}>{l}</button>)}</div>
      <div className="flex w-full gap-1.5 overflow-x-auto no-scrollbar">{LEVELS.map(([k, l]) => <button key={k} onClick={() => setLv(k)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${lv === k ? 'border-gold bg-gold/15 text-gold' : 'border-line text-sub'}`}>{l}</button>)}</div>
    </div>
    {tab === 'up' ? <div className="card divide-y divide-line/60">{up.map((x, i) => {
      const step = x.step || (x.stat === 'r' ? 500 : 50), frac = Math.min(1, (x.v - (x.next - step)) / step);
      return <Link key={i} to={`/players/${x.s}`} className="block px-4 py-3 hover:bg-card2">
        <div className="flex items-center gap-2"><span className="text-[18px]">{ICON[x.stat]}</span><b className="truncate text-[14.5px]">{x.n}</b>{team(x.t)}
          <span className="ml-auto shrink-0 rounded-full bg-gold/15 px-2.5 py-0.5 text-[12px] font-bold text-gold">needs {x.need} {x.need === 1 ? ONE[x.st || x.label] || x.st : x.st || x.label}</span></div>
        <div className="mt-2 flex items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-card2"><div className="h-full rounded-full bg-gold" style={{ width: `${Math.round(frac * 100)}%` }} /></div>
          <span className="shrink-0 text-[12px] tabular-nums text-sub">{x.v.toLocaleString()} / <b className="text-ink">{x.next.toLocaleString()}</b> {what(x)}</span></div>
      </Link>; })}{!up.length && <p className="p-4 text-[13px] text-mute">Nobody is close to a milestone right now.</p>}</div>
      : <div className="card divide-y divide-line/60">{done.map(x => <div key={x.id} className="flex items-center gap-3 px-4 py-3">
        <span className="text-[22px]">{ICON[x.stat]}</span>
        <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><Link to={`/players/${x.s}`} className="truncate text-[14.5px] font-bold hover:text-gold">{x.n}</Link>{team(x.t)}</div>
          <div className="text-[12.5px] text-sub">Reached <b className="text-gold">{x.v.toLocaleString()} {what(x)}</b>{x.first ? <span className="ml-1.5 rounded-full bg-gold px-2 py-0.5 text-[10.5px] font-extrabold text-[#14100a]">🥇 FIRST THIS SEASON</span> : null}{x.vs ? ` · ${x.vs}` : ''}</div></div>
        <div className="shrink-0 text-right"><div className="text-[12px] text-mute">{dfmt(x.d)}</div>{x.mid && <Link to={`/matches/${encodeURIComponent(x.mid)}`} className="text-[12px] font-semibold text-gold hover:underline">Match ›</Link>}</div>
      </div>)}{!done.length && <p className="p-4 text-[13px] text-mute">No milestones in the last 60 days.</p>}</div>}
    <p className="text-center text-[11.5px] text-mute">Upcoming = within 60 runs, 5 wickets, 5 sixes, 6 fours or 3 matches of the next milestone at any level (every 500 runs; 50 wickets, fours, sixes and matches; 5 fifties; every hundred; 5 five-wicket hauls; 10 Player of the Match awards; 25 wins as captain — in a season every 100 runs and 10 wickets, fours and sixes), for players active in the last 45 days. Updated with each scorecard import{d.updated ? ` · ${dfmt(d.updated)}` : ''}.</p>
  </div>;
}
