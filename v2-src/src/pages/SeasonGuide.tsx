import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { LCL, useData } from '../lib/data';
import { Avatar, Empty, Loading, PageHead, PlayerLink, Section, TeamBadge } from '../components/ui';

// Season guide: every team of the current season — captain, squad, last season's finish, where it stands now and players to watch.
const title = (s: string) => String(s || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
const short = (n: string) => String(n || '').replace(/Legendary Cricket League/i, 'LCL').replace(/\bSeason\s*0?(\d+)/i, 'Season $1');
export default function SeasonGuide() {
  const { M, s09 } = useData();
  const G = useMemo(() => {
    if (!M || !s09) return null;
    const lcl = ([...M.tours.values()] as any[]).filter(t => t.league === 'LCL' && t.matches.length).sort((a, b) => String(a.matches[a.matches.length - 1].date).localeCompare(String(b.matches[b.matches.length - 1].date)));
    const cur = lcl[lcl.length - 1] || null, prev = lcl.length > 1 ? lcl[lcl.length - 2] : null;
    const tabNow = cur ? LCL.pointsTable(M, cur) as any[] : [], tabPrev = prev ? LCL.pointsTable(M, prev) as any[] : [];
    const W = LCL.rankWeek(), R = LCL.formRank(M, 'L:LCL', W.asOf);
    const rk = (k: 'bat' | 'bowl') => new Map((R[k] as any[]).map((r, i) => [r.p.key, { rank: i + 1, rating: r.rating }]));
    const bat = rk('bat'), bowl = rk('bowl');
    const teams = (s09.teams || []).map((ft: any) => {
      const t = ([...M.teams.values()] as any[]).find(x => x.name.toUpperCase() === String(ft.name).toUpperCase()) || null;
      const squad = (ft.players || []).map((sp: any) => ({ sp, p: (sp.keys || [sp.id]).map((k: string) => M.players.get(k)).find(Boolean) || null }));
      const pick = (m: Map<string, any>) => squad.filter((x: any) => x.p && m.has(x.p.key)).sort((a: any, b: any) => m.get(a.p.key).rank - m.get(b.p.key).rank)[0] || null;
      const prevFinish = !prev || !t ? null : prev._champ === t ? '🏆 Champions' : (() => { const i = tabPrev.findIndex(r => r.t === t); return i >= 0 ? `#${i + 1} of ${tabPrev.length}` : 'did not play'; })();
      const nowI = t ? tabNow.findIndex(r => r.t === t) : -1;
      return { ft, t, squad, bat: pick(bat), bowl: pick(bowl), prevFinish, now: nowI >= 0 ? { pos: nowI + 1, r: tabNow[nowI] } : null };
    }).sort((a: any, b: any) => (a.now?.pos ?? 99) - (b.now?.pos ?? 99));
    return { cur, prev, teams, bat, bowl, n: tabNow.length };
  }, [M, s09]);
  if (!M || !s09) return <Loading />;
  if (!G || !G.teams.length) return <Empty title="No season squads yet" icon="🏏">The guide appears when the season's teams are on the website.</Empty>;
  return <div className="space-y-5">
    <PageHead eyebrow="Match day" title="Season guide" sub={`${s09.title || 'This season'}: every team's captain, squad, last season's finish, where it stands now and the players to watch.`} />
    <div className="grid gap-4 lg:grid-cols-2">{G.teams.map((x: any) => <div key={x.ft.name} className="card card-pad space-y-3">
      <div className="flex items-center gap-3">{x.t && <TeamBadge t={x.t} size={48} />}<div className="min-w-0 flex-1">
        {x.t ? <Link to={`/teams/${x.t.id}`} className="block truncate text-[17px] font-bold hover:text-gold">{title(x.ft.name)}</Link> : <b className="block text-[17px]">{title(x.ft.name)}</b>}
        <div className="text-[12.5px] text-mute">👑 Captain: <b className="text-ink">{x.ft.captain || '–'}</b></div></div>
        {x.now && <div className="text-right"><div className="score text-[26px] text-gold">#{x.now.pos}</div><div className="text-[11px] text-mute">{x.now.r.pts} pts · {x.now.r.w}W {x.now.r.l}L</div></div>}</div>
      <div className="grid grid-cols-2 gap-2 text-[12.5px]">
        <div className="rounded-xl bg-card2/60 p-2"><div className="text-[10.5px] font-bold uppercase tracking-wider text-mute">Last season</div><b>{x.prevFinish || '–'}</b>{G.prev && <div className="text-[11px] text-mute">{short(G.prev.name)}</div>}</div>
        <div className="rounded-xl bg-card2/60 p-2"><div className="text-[10.5px] font-bold uppercase tracking-wider text-mute">Squad</div><b>{x.squad.length} players</b></div>
      </div>
      {(x.bat || x.bowl) && <div><div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-mute">Players to watch</div>
        {[[x.bat, G.bat, 'batting'], [x.bowl, G.bowl, 'bowling']].filter(([q]) => q).map(([q, m, k]: any) => <div key={k} className="flex items-center gap-2 py-0.5 text-[13px]"><Avatar p={q.p} size={28} /><PlayerLink p={q.p} /><span className="text-mute">#{m.get(q.p.key).rank} in LCL {k} · {m.get(q.p.key).rating}</span></div>)}</div>}
      <details><summary className="flex min-h-[40px] cursor-pointer items-center text-[13px] font-semibold text-sub">Full squad</summary>
        <div className="mt-1.5 flex flex-wrap gap-1.5">{x.squad.map(({ sp, p }: any) => <span key={sp.id} className="chip !h-9 !text-[12.5px]">{p ? <Link to={`/players/${p.slug}`} className="-my-2 py-2 hover:text-gold">{sp.name}</Link> : sp.name}{sp.captain ? ' (c)' : ''}</span>)}</div></details>
    </div>)}</div>
    <p className="text-[12px] text-mute">Players to watch = the squad's best-ranked batter and bowler in this week's LCL rankings. Teams are in table order.</p>
  </div>;
}
