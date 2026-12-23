import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/data';
import { toursByDate, useSeasonLeaders } from '../lib/hooks';
import { site, type SiteInfo } from '../lib/extras';
import { Avatar, PlayerLink, TeamBadge } from './ui';

// Between seasons, Home leads with the last season's story and the date of the next one.
// It shows by itself when no match is coming in the next 3 weeks and none was played in the last 2 weeks.
export function useOffSeason() {
  const { M, fixtures } = useData();
  return useMemo(() => {
    if (!M || !M.matches.length) return false;
    const now = Date.now();
    const soon = fixtures.some((f: any) => (f.status === 'upcoming' && f.start && +f.start - now < 21 * 864e5) || f.status === 'awaiting');
    const last = Date.parse(M.matches[M.matches.length - 1].date || '');
    return !soon && isFinite(last) && now - last > 14 * 864e5;
  }, [M, fixtures]);
}

export default function OffSeason() {
  const { M } = useData(); const off = useOffSeason(); const [info, setInfo] = useState<SiteInfo | null>(null);
  useEffect(() => { if (off) site.get().then(setInfo).catch(() => { }); }, [off]);
  const t = useMemo(() => M ? toursByDate(M).find((x: any) => /lcl|legendary/i.test(x.name) && x.tier === 1 && x.category === 'Domestic') || null : null, [M]);
  const L = useSeasonLeaders(t);
  if (!off || !M) return null;
  const days = info?.next_season_on ? Math.ceil((Date.parse(info.next_season_on + 'T00:00:00+05:30') - Date.now()) / 864e5) : null;
  const top = [['Most runs', L.runs[0], (r: any) => `${r.bat.r} runs`], ['Most wickets', L.wkts[0], (r: any) => `${r.bowl.w} wickets`], ['Most sixes', L.six[0], (r: any) => `${r.bat.s6} sixes`]] as const;
  return <section className="relative overflow-hidden rounded-3xl border border-gold/40 bg-[linear-gradient(135deg,#2a2210,#0b1328_60%)] p-5 sm:p-7">
    <div className="text-[11px] font-bold uppercase tracking-[.22em] text-gold">Between seasons</div>
    <h2 className="mt-1 font-disp text-[28px] font-extrabold uppercase leading-none text-white sm:text-[40px]">{days !== null && days > 0 ? `Next season in ${days} day${days === 1 ? '' : 's'}` : days !== null && days <= 0 ? 'The new season is here' : 'See you next season'}</h2>
    {info?.next_season_on && <p className="mt-1 text-[13.5px] text-white/75">Starts {new Date(info.next_season_on + 'T12:00:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}{info.next_season_note ? ` · ${info.next_season_note}` : ''}</p>}
    {!info?.next_season_on && info?.next_season_note && <p className="mt-1 text-[13.5px] text-white/75">{info.next_season_note}</p>}
    {t && <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_2fr]">
      <Link to={`/tournaments/${t.key}`} className="flex items-center gap-3 rounded-2xl bg-white/5 p-3 hover:bg-white/10">
        {t._champ ? <TeamBadge t={t._champ} size={52} /> : <span className="text-[36px]">🏆</span>}
        <span className="min-w-0"><span className="block text-[10.5px] font-bold uppercase tracking-wider text-gold">{t.name} {t._champ ? 'champions' : ''}</span><b className="block truncate text-[16px] text-white">{t._champ ? t._champ.name : 'Season recap'}</b></span>
      </Link>
      <div className="grid grid-cols-3 gap-2">{top.map(([l, r, f]) => r ? <div key={l} className="rounded-2xl bg-white/5 p-2.5 text-center"><Avatar p={r.p} size={40} className="mx-auto" /><div className="mt-1 truncate text-[12.5px] font-semibold text-white"><PlayerLink p={r.p} /></div><div className="text-[11px] text-white/60">{l} · {f(r)}</div></div> : null)}</div>
    </div>}
    <div className="mt-4 flex flex-wrap gap-2">
      {t && <Link to={`/tournaments/${t.key}`} className="btn-gold btn-sm">Season recap</Link>}
      <Link to="/records" className="btn btn-sm border border-white/20 bg-white/10 text-white hover:bg-white/15">Record book</Link>
      <Link to="/quiz" className="btn btn-sm border border-white/20 bg-white/10 text-white hover:bg-white/15">Quiz Night</Link>
    </div>
  </section>;
}
