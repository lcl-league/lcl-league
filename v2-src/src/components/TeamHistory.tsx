import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { LCL, useData } from '../lib/data';
import { PlayerLink } from './ui';

// Every tournament a team played: finish, record, captain, top run-scorer and wicket-taker.
const short = (n: string) => String(n || '').replace(/Legendary Cricket League/i, 'LCL').replace(/\bSeason\s*0?(\d+)/i, 'Season $1');
export default function TeamHistory({ t }: { t: any }) {
  const { M } = useData();
  const rows = useMemo(() => {
    if (!M) return [];
    const by = new Map<any, any[]>();
    t.matches.forEach((m: any) => { if (m._tour) (by.get(m._tour) || by.set(m._tour, []).get(m._tour))!.push(m); });
    const P = (n: string, d: string) => M.players.get(M.canonKey(n, d));
    return [...by.entries()].map(([tour, ms]) => {
      const w = ms.filter((m: any) => m._winner === t).length, l = ms.filter((m: any) => m._winner && m._winner !== t).length;
      const tab = LCL.pointsTable(M, tour) as any[], pos = tab.findIndex(r => r.t === t) + 1;
      const fin = tour.matches.filter((m: any) => m._final).pop(), ko = ms.filter((m: any) => m._ko);
      const finish = tour._champ === t ? { s: '🏆 Champions', c: 'text-gold' } : fin && fin.innings.some((i: any) => i._team === t) ? { s: '🥈 Runners-up', c: 'text-ink' }
        : ko.length ? { s: ko[ko.length - 1].title || 'Knockouts', c: 'text-sub' } : pos ? { s: `#${pos} of ${tab.length}`, c: 'text-sub' } : { s: '–', c: 'text-mute' };
      const cap = new Map<string, number>(), runs = new Map<string, number>(), wk = new Map<string, number>(), pl = new Map<string, any>();
      ms.forEach((m: any) => m.innings.forEach((i: any) => {
        if (i._team === t) i.batting.forEach((e: any) => { if (e.placeholder) return; const p = P(e.name, m.date); if (!p) return; pl.set(p.key, p); runs.set(p.key, (runs.get(p.key) || 0) + (e.r || 0)); if (e.captain) cap.set(p.key, (cap.get(p.key) || 0) + 1); });
        else (i.bowling || []).forEach((e: any) => { const p = P(e.name, m.date); if (!p) return; pl.set(p.key, p); wk.set(p.key, (wk.get(p.key) || 0) + (e.w || 0)); });
      }));
      const top = (mp: Map<string, number>) => { const x = [...mp.entries()].sort((a, b) => b[1] - a[1])[0]; return x && x[1] > 0 ? { p: pl.get(x[0]), v: x[1] } : null; };
      const last = ms[ms.length - 1];
      return { tour, n: ms.length, w, l, finish, cap: top(cap), bat: top(runs), bowl: top(wk), last: String(last.date || '') };
    }).sort((a, b) => b.last.localeCompare(a.last));
  }, [M, t]);
  if (!rows.length) return null;
  const titles = rows.filter(r => r.tour._champ === t).length;
  return <div className="space-y-3">
    <div className="grid grid-cols-3 gap-2">{[['Tournaments', rows.length], ['Titles', titles], ['Finals', rows.filter(r => r.finish.s.includes('🏆') || r.finish.s.includes('🥈')).length]].map(([l, v]) => <div key={l as string} className="card p-3 text-center"><div className="score text-[26px] text-gold">{v}</div><div className="text-[11px] font-bold uppercase tracking-wider text-mute">{l}</div></div>)}</div>
    <div className="card divide-y divide-line/70">{rows.map(r => <div key={r.tour.key} className="p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><Link to={`/tournaments/${encodeURIComponent(r.tour.key)}`} className="font-semibold hover:text-gold">{short(r.tour.name)}</Link><b className={`text-[13px] ${r.finish.c}`}>{r.finish.s}</b></div>
      <div className="mt-0.5 text-[12px] text-mute">{r.n} matches · {r.w} won · {r.l} lost · {String(r.last).slice(0, 4)}</div>
      <div className="mt-1.5 grid gap-1 text-[12.5px] sm:grid-cols-3">
        <span className="truncate">👑 {r.cap ? <PlayerLink p={r.cap.p} /> : <span className="text-mute">–</span>}</span>
        <span className="truncate">🏏 {r.bat ? <><PlayerLink p={r.bat.p} /> <span className="text-mute">{r.bat.v} runs</span></> : <span className="text-mute">–</span>}</span>
        <span className="truncate">🎯 {r.bowl ? <><PlayerLink p={r.bowl.p} /> <span className="text-mute">{r.bowl.v} wkts</span></> : <span className="text-mute">–</span>}</span>
      </div></div>)}</div>
    <p className="text-[11.5px] text-mute">👑 captain in most matches · 🏏 most runs · 🎯 most wickets for the team in that tournament, from the uploaded scorecards.</p>
  </div>;
}
