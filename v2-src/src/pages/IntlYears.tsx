import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../lib/data';
import { Empty, Loading, PageHead, TeamBadge } from '../components/ui';

// Every international team, year by year, in each format (T10, T20I, ODI, Test) — from the scorecards on this site.
type Row = { team: any; year: string; m: number; w: number; l: number; d: number; runs: number; balls: number; conc: number; cballs: number; wk: number; lost: number; hi: number; lo: number | null;
  bat: Map<string, { p: any; r: number }>; bowl: Map<string, { p: any; w: number }>; potm: number };
const FMTS: [string, string][] = [['all', 'All formats'], ['T10', 'T10'], ['T20', 'T20I'], ['ODI', 'ODI'], ['Test', 'Test']];
const chip = (on: boolean) => `shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${on ? 'border-gold bg-gold/15 text-gold' : 'border-line text-mute hover:text-ink'}`;
const ov = (b: number) => b / 6;
const rr = (r: number, b: number) => b ? (r / ov(b)).toFixed(2) : '–';

export default function IntlYears() {
  const { M } = useData();
  const [sp, setSp] = useSearchParams();
  const fmt = sp.get('fmt') || 'all', view = sp.get('view') === 'year' ? 'year' : 'team';
  const set = (k: string, v: string | null) => { const n = new URLSearchParams(sp); if (v == null) n.delete(k); else n.set(k, v); setSp(n, { replace: true }); };

  const data = useMemo(() => {
    if (!M) return null;
    const rows = new Map<string, Row>(), teams = new Map<string, any>();
    const get = (t: any, y: string) => { const k = t.name + '|' + y; let r = rows.get(k); if (!r) rows.set(k, r = { team: t, year: y, m: 0, w: 0, l: 0, d: 0, runs: 0, balls: 0, conc: 0, cballs: 0, wk: 0, lost: 0, hi: 0, lo: null, bat: new Map(), bowl: new Map(), potm: 0 }); return r; };
    const ms = M.matches.filter((m: any) => m._cat === 'International' && m.date && (fmt === 'all' || m.format === fmt));
    for (const m of ms) {
      const y = String(m.date).slice(0, 4);
      for (const t of m._teams || []) {
        teams.set(t.name, t); const r = get(t, y); r.m++;
        if (m._winner) (m._winner === t ? r.w++ : r.l++); else r.d++;
        for (const i of m.innings || []) {
          const balls = i.balls ?? Math.round(Math.floor(i.overs || 0) * 6 + ((i.overs || 0) % 1) * 10);
          if (i._team === t) { r.runs += i.total || 0; r.balls += balls || 0; r.lost += i.wkts || 0; r.hi = Math.max(r.hi, i.total || 0); if (i.total != null && (r.lo == null || i.total < r.lo)) r.lo = i.total; }
          else { r.conc += i.total || 0; r.cballs += balls || 0; r.wk += i.wkts || 0; }
        }
      }
    }
    for (const p of M.players.values()) for (const x of p.matches) {
      const m = x.m; if (m._cat !== 'International' || !m.date || (fmt !== 'all' && m.format !== fmt) || !x.team) continue;
      const r = rows.get(x.team.name + '|' + String(m.date).slice(0, 4)); if (!r) continue;
      const runs = (x.bat || []).reduce((a: number, b: any) => a + (b.e?.r || 0), 0), wk = (x.bowl || []).reduce((a: number, b: any) => a + (b.e?.w || 0), 0);
      if (runs) { const o = r.bat.get(p.key) || { p, r: 0 }; o.r += runs; r.bat.set(p.key, o); }
      if (wk) { const o = r.bowl.get(p.key) || { p, w: 0 }; o.w += wk; r.bowl.set(p.key, o); }
    }
    const years = [...new Set([...rows.values()].map(r => r.year))].sort().reverse();
    return { rows: [...rows.values()], teams: [...teams.values()].sort((a, b) => a.name.localeCompare(b.name)), years };
  }, [M, fmt]);

  if (!M || !data) return <Loading />;
  if (!data.rows.length) return <Empty title="No international matches in this format yet" />;
  const team = data.teams.find(t => t.name === sp.get('team')) || data.teams[0];
  const year = data.years.includes(sp.get('year') || '') ? sp.get('year')! : data.years[0];
  const list = view === 'team' ? data.rows.filter(r => r.team === team).sort((a, b) => b.year.localeCompare(a.year))
    : data.rows.filter(r => r.year === year).sort((a, b) => b.w / b.m - a.w / a.m || b.w - a.w);
  const tot = (rs: Row[]) => rs.reduce((a, r) => ({ m: a.m + r.m, w: a.w + r.w, l: a.l + r.l, d: a.d + r.d, runs: a.runs + r.runs, balls: a.balls + r.balls, conc: a.conc + r.conc, cballs: a.cballs + r.cballs, wk: a.wk + r.wk, hi: Math.max(a.hi, r.hi) }), { m: 0, w: 0, l: 0, d: 0, runs: 0, balls: 0, conc: 0, cballs: 0, wk: 0, hi: 0 });
  const top = <T extends { p: any }>(mp: Map<string, T>, k: 'r' | 'w') => [...mp.values()].sort((a: any, b: any) => b[k] - a[k])[0] as any;
  const T = tot(list);
  const th = 'px-2.5 py-2 text-right', td = 'px-2.5 py-2 text-right tabular-nums';

  return <div className="space-y-4">
    <PageHead eyebrow="International cricket" title="Year by year" sub="Every international team's record in each year — results, runs, wickets and the year's top run-scorer and wicket-taker, from LCL scorecards." />
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{FMTS.map(([k, l]) => <button key={k} onClick={() => set('fmt', k === 'all' ? null : k)} className={chip(fmt === k)}>{l}</button>)}</div>
    <div className="flex gap-1.5"><button onClick={() => set('view', null)} className={chip(view === 'team')}>🛡️ One team, every year</button><button onClick={() => set('view', 'year')} className={chip(view === 'year')}>📅 One year, every team</button></div>
    {view === 'team' ? <div className="flex gap-2 overflow-x-auto no-scrollbar">{data.teams.map(t => <button key={t.name} onClick={() => set('team', t.name)} className={`flex shrink-0 items-center gap-1.5 ${chip(t === team)}`}><TeamBadge t={t} size={18} />{t.name}</button>)}</div>
      : <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{data.years.map(y => <button key={y} onClick={() => set('year', y)} className={chip(y === year)}>{y}</button>)}</div>}
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[760px] text-[13px]">
        <thead><tr className="text-[11px] uppercase text-mute"><th className="px-2.5 py-2 text-left">{view === 'team' ? 'Year' : 'Team'}</th><th className={th}>M</th><th className={th}>W</th><th className={th}>L</th><th className={th}>D/NR</th><th className={th}>Win %</th><th className={th}>Runs</th><th className={th}>Run rate</th><th className={th}>Wkts</th><th className={th}>Econ</th><th className={th}>Best total</th><th className="px-2.5 py-2 text-left">Top batter</th><th className="px-2.5 py-2 text-left">Top bowler</th></tr></thead>
        <tbody>{list.map(r => { const b = top(r.bat, 'r'), o = top(r.bowl, 'w'); return <tr key={r.team.name + r.year} className="border-t border-line/40">
          <td className="px-2.5 py-2 font-semibold">{view === 'team' ? r.year : <Link to={`/teams/${r.team.id}`} className="flex items-center gap-1.5 hover:text-gold"><TeamBadge t={r.team} size={20} />{r.team.name}</Link>}</td>
          <td className={td}>{r.m}</td><td className={`${td} text-green-400`}>{r.w}</td><td className={`${td} text-red-400`}>{r.l}</td><td className={td}>{r.d}</td>
          <td className={`${td} font-bold`}>{Math.round(r.w / r.m * 100)}%</td><td className={td}>{r.runs.toLocaleString('en-IN')}</td><td className={td}>{rr(r.runs, r.balls)}</td>
          <td className={td}>{r.wk}</td><td className={td}>{rr(r.conc, r.cballs)}</td><td className={td}>{r.hi}</td>
          <td className="px-2.5 py-2">{b ? <Link to={`/players/${b.p.slug}`} className="hover:text-gold">{b.p.name} <span className="text-mute">{b.r}</span></Link> : '–'}</td>
          <td className="px-2.5 py-2">{o ? <Link to={`/players/${o.p.slug}`} className="hover:text-gold">{o.p.name} <span className="text-mute">{o.w}</span></Link> : '–'}</td>
        </tr>; })}
          {view === 'team' && <tr className="border-t-2 border-line font-bold"><td className="px-2.5 py-2">All years</td><td className={td}>{T.m}</td><td className={td}>{T.w}</td><td className={td}>{T.l}</td><td className={td}>{T.d}</td><td className={td}>{T.m ? Math.round(T.w / T.m * 100) + '%' : ''}</td><td className={td}>{T.runs.toLocaleString('en-IN')}</td><td className={td}>{rr(T.runs, T.balls)}</td><td className={td}>{T.wk}</td><td className={td}>{rr(T.conc, T.cballs)}</td><td className={td}>{T.hi}</td><td /><td /></tr>}
        </tbody></table>
    </div>
    <p className="text-[11.5px] text-mute">D/NR = drawn (Test) or no result. Ties decided by a Super Over count as a win. Run rate = runs per over; Econ = runs conceded per over. Swipe the table sideways on a phone.</p>
  </div>;
}
