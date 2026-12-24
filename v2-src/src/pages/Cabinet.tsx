import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LCL, useData } from '../lib/data';
import { DataTable, Loading, PageHead, Section, Seg, TeamBadge, TeamLink } from '../components/ui';

// Trophy cabinets (from the old site's Team legacy): the prestige index and every team's titles and runner-up finishes.
const short = (n: string) => String(n || '').replace(/Legendary Cricket League/i, 'LCL').replace(/\bSeason\s*0?(\d+)/i, 'Season $1');
const pct = (x: number) => Math.round(x * 100) + '%';
export default function Cabinet() {
  const { M } = useData(); const [cat, setCat] = useState('Domestic');
  const rows = useMemo(() => {
    if (!M) return [];
    const G = LCL.legacy(M), g = LCL.goat(M) as any[], tier = (r: any) => LCL.hofTier(r.score, r.n);
    // a Hall of Famer belongs to the team he played most matches for (domestic and international counted separately)
    const main = new Map<any, { hof: any[]; imm: any[]; top10: any[] }>();
    g.filter(tier).forEach(r => [true, false].forEach(intl => { const c = new Map<any, number>(); r.p.matches.forEach((x: any) => { if (!x.team || (x.team.category === 'International') !== intl) return; c.set(x.team, (c.get(x.team) || 0) + 1); });
      const b = [...c.entries()].sort((a, b) => b[1] - a[1])[0]; if (!b) return; const o = main.get(b[0]) || { hof: [], imm: [], top10: [] }; main.set(b[0], o); o.hof.push(r); if (tier(r)?.k === 'immortal') o.imm.push(r); if (r.rank <= 10) o.top10.push(r); }));
    return ([...G.team.values()] as any[]).filter(o => o.p >= 5).map(o => { const h = main.get(o.t) || { hof: [], imm: [], top10: [] }; const pc = o.w + o.l ? o.w / (o.w + o.l) : 0;
      const prestige = Math.round(o.titles.length * 12 + o.runnerUp.length * 5 + o.finals * 2 + pc * 30 + h.hof.length * 4 + h.imm.length * 8 + Math.min(10, o.seasons.size));
      return { ...o, pc, hof: h.hof, imm: h.imm, top10: h.top10, prestige }; }).sort((a, b) => b.prestige - a.prestige);
  }, [M]);
  if (!M) return <Loading />;
  const list = rows.filter(o => (o.t.category === 'International') === (cat === 'International'));
  const tl = (z: any) => <Link key={z.t.key} to={`/tournaments/${encodeURIComponent(z.t.key)}`} className="block hover:text-gold">{short(z.t.name)}</Link>;
  return <div className="space-y-5">
    <PageHead eyebrow="Stats & history" title="Trophy cabinets" sub="Every team's titles and runner-up finishes across all competitions, and the prestige index: titles, finals, win rate and the Hall of Famers each team produced." />
    <div className="flex flex-wrap items-center gap-2"><Seg label="Teams" value={cat} onChange={setCat} options={[['Domestic', 'Franchises'], ['International', 'International teams']]} />
      <Link to="/trophies" className="btn-ghost btn-sm ml-auto">🏆 Series trophies ›</Link></div>
    <Section title="Trophy cabinets">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.filter(o => o.titles.length || o.runnerUp.length).map(o => <div key={o.t.name} className="card card-pad">
        <div className="mb-2 flex items-center gap-2.5"><TeamBadge t={o.t} size={36} /><TeamLink t={o.t} className="min-w-0 flex-1 truncate font-bold" /><span className="text-[13px] font-bold text-gold">🏆 {o.titles.length}</span></div>
        <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
          <span className="text-mute">🏆 Champions</span><span>{o.titles.length ? o.titles.map(tl) : '–'}</span>
          <span className="text-mute">🥈 Runner-up</span><span>{o.runnerUp.length ? o.runnerUp.map(tl) : '–'}</span>
        </div></div>)}</div>
      {!list.some(o => o.titles.length || o.runnerUp.length) && <p className="text-[13px] text-mute">No titles recorded yet.</p>}
    </Section>
    <Section title="Prestige index">
      <DataTable rank rowKey={(o: any) => o.t.name} rows={list} initial="pr" cols={[
        { k: 't', h: 'Team', l: true, f: (o: any) => <span className="flex items-center gap-2"><TeamBadge t={o.t} size={24} /><TeamLink t={o.t} /></span> },
        { k: 'pr', h: 'Prestige', f: (o: any) => <b className="text-ink">{o.prestige}</b>, v: (o: any) => o.prestige },
        { k: 'p', h: 'Mat', f: (o: any) => o.p, v: (o: any) => o.p, hideSm: true }, { k: 'w', h: 'Won', f: (o: any) => o.w, v: (o: any) => o.w, hideSm: true },
        { k: 'pc', h: 'Win %', f: (o: any) => pct(o.pc), v: (o: any) => o.pc },
        { k: 'ti', h: 'Titles', f: (o: any) => o.titles.length || '–', v: (o: any) => o.titles.length },
        { k: 'ru', h: 'Runner-up', f: (o: any) => o.runnerUp.length || '–', v: (o: any) => o.runnerUp.length },
        { k: 'fi', h: 'Finals', f: (o: any) => o.finals || '–', v: (o: any) => o.finals, hideSm: true },
        { k: 'h', h: 'Hall of Famers', f: (o: any) => o.hof.length || '–', v: (o: any) => o.hof.length, hideSm: true },
      ]} />
    </Section>
    <p className="text-[12px] text-mute">Titles come from each tournament's champion; runner-up is the losing finalist when the final is on record. Prestige = 12 per title, 5 per runner-up, 2 per final, up to 30 for win rate, 4 per Hall of Famer (8 more for an Immortal) and 1 per season (up to 10). A Hall of Famer counts for the team he played most matches for.</p>
  </div>;
}
