import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../lib/data';
import { playerBalls } from '../lib/balls';
import { Avatar, Section } from './ui';

// Ball-by-ball profile: dot and boundary rates, scoring by phase, and best/worst match-ups (from every match with ball data).
const pct = (a: number, b: number) => b ? Math.round(a / b * 100) : 0;
const PH: [string, string][] = [['pp', 'Powerplay'], ['mid', 'Middle overs'], ['death', 'Death overs']];
export default function PlayerBalls({ p, mode }: { p: any; mode: 'bat' | 'bowl' }) {
  const { M } = useData();
  const d = useMemo(() => M ? playerBalls(M, p) : null, [M, p]);
  if (!d) return null;
  const L = mode === 'bat' ? d.bat : d.bowl, inns = mode === 'bat' ? d.batInns : d.bowlInns;
  if (L.balls < 6) return <Section title="Ball by ball"><div className="card card-pad text-[13px] text-mute">Ball-by-ball numbers appear once {p.name} has {mode === 'bat' ? 'faced' : 'bowled'} a few balls in matches with full scorecards.</div></Section>;
  const ph = mode === 'bat' ? d.bPh : d.wPh, sr = L.balls ? L.runs / L.balls * 100 : 0, econ = L.balls ? L.runs / L.balls * 6 : 0;
  const tile = (v: string, l: string) => <div className="card p-3 text-center"><div className="score text-[24px] leading-none text-gold">{v}</div><div className="mt-1 text-[10.5px] uppercase tracking-wide text-mute">{l}</div></div>;
  const mu = (mode === 'bat' ? d.vs : d.vsBat).filter(v => v.balls >= 6);
  const rate = (v: any) => v.balls ? v.runs / v.balls * 100 : 0;
  const best = mu.slice().sort((a, b) => mode === 'bat' ? rate(b) - rate(a) : (b.outs - a.outs) || (rate(a) - rate(b))).slice(0, 4);
  const worst = mu.slice().sort((a, b) => mode === 'bat' ? (b.outs - a.outs) || (rate(a) - rate(b)) : rate(b) - rate(a)).slice(0, 4);
  const Row = ({ v }: { v: any }) => { const inner = <><Avatar p={v.p} name={v.name} size={30} /><span className="min-w-0 flex-1"><b className="block truncate text-[13px]">{v.name}</b><span className="text-[11px] text-mute">{v.runs} runs · {v.balls} balls{v.outs ? ` · ${v.outs} out` : ''}</span></span><b className="text-[13px] text-gold">SR {Math.round(rate(v))}</b></>;
    return v.p ? <Link to={`/players/${v.p.slug}`} className="flex items-center gap-2.5 px-3 py-2 hover:bg-card2">{inner}</Link> : <div className="flex items-center gap-2.5 px-3 py-2">{inner}</div>; };
  return <Section title="Ball by ball" eyebrow={`${inns} innings with every ball recorded`}><div className="space-y-3">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{mode === 'bat'
      ? <>{tile(`${pct(L.dots, L.balls)}%`, 'Dot balls')}{tile(`${pct(L.f4 + L.s6, L.balls)}%`, 'Boundary balls')}{tile(L.s6 ? (L.balls / L.s6).toFixed(1) : '–', 'Balls per six')}{tile(Math.round(sr).toString(), 'Strike rate')}</>
      : <>{tile(`${pct(L.dots, L.balls)}%`, 'Dot balls')}{tile(`${pct(L.f4 + L.s6, L.balls)}%`, 'Boundaries conceded')}{tile(L.outs ? (L.balls / L.outs).toFixed(1) : '–', 'Balls per wicket')}{tile(econ.toFixed(2), 'Economy')}</>}</div>
    <div className="card divide-y divide-line/60">{PH.map(([k, l]) => { const x = ph[k]; return <div key={k} className="flex items-center gap-3 px-3 py-2.5 text-[13px]"><span className="w-28 font-semibold">{l}</span>
      {x.balls ? <><span className="flex-1 text-mute">{x.runs} runs · {x.balls} balls{x.outs ? ` · ${x.outs} ${mode === 'bat' ? 'out' : 'wkts'}` : ''}</span><b className="text-gold">{mode === 'bat' ? `SR ${Math.round(x.runs / x.balls * 100)}` : `Econ ${(x.runs / x.balls * 6).toFixed(1)}`}</b></> : <span className="flex-1 text-mute">—</span>}</div>; })}</div>
    {mu.length > 0 && <div className="grid gap-3 sm:grid-cols-2">
      <div><div className="mb-1 text-[12px] font-semibold text-pitch">{mode === 'bat' ? 'Scores fastest against' : 'Best against'}</div><div className="card divide-y divide-line/60">{best.map((v, i) => <Row key={i} v={v} />)}</div></div>
      <div><div className="mb-1 text-[12px] font-semibold text-red">{mode === 'bat' ? 'Toughest bowlers' : 'Struggles against'}</div><div className="card divide-y divide-line/60">{worst.map((v, i) => <Row key={i} v={v} />)}</div></div>
    </div>}
    <p className="text-[11px] text-mute">Covers Season 9 and older matches where every ball can be matched to a batter. Match-ups need at least 6 balls. {mode === 'bowl' ? 'Wickets here include run-outs in his overs.' : 'Powerplay = first quarter of the overs, death = last quarter.'}</p>
  </div></Section>;
}
