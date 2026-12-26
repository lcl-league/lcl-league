import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Share2 } from 'lucide-react';
import { useData } from '../lib/data';
import { Avatar, PageHead, Section, Loading } from '../components/ui';
import { numbersPoster, wrappedPoster } from '../lib/rankposter';
import { sharePng } from '../lib/quizposter';

// LCL Wrapped: the whole league's year from the official scorecards, every list with a share poster
type Row = { p?: any; name: string; team?: string; v: number; label: string; sub?: string };
export default function Wrapped() {
  const { M } = useData(); const now = String(new Date().getFullYear());
  const years = useMemo(() => M ? [...new Set<string>(M.matches.map((m: any) => String(m.date || '').slice(0, 4)).filter(Boolean))].sort().reverse() : [], [M]);
  const [yr, setYr] = useState(now); const [busy, setBusy] = useState('');
  const W = useMemo(() => {
    if (!M) return null;
    const ms = M.matches.filter((m: any) => String(m.date || '').startsWith(yr) && !m.lite);
    let runs = 0, sixes = 0, wkts = 0, fifties = 0, hundreds = 0;
    const P = new Map<string, { p: any; runs: number; inns: number; outs: number; six: number; wk: number; m: number; potm: number; team?: string; first: string }>();
    const best: Row[] = [], bb: Row[] = [], teams = new Map<string, { t: any; w: number; p: number }>();
    [...M.players.values()].forEach((p: any) => (p.matches || []).forEach((x: any) => { if (!String(x.m.date).startsWith(yr) || x.m.lite) return;
      let s = P.get(p.key); if (!s) { s = { p, runs: 0, inns: 0, outs: 0, six: 0, wk: 0, m: 0, potm: 0, first: (p.matches.map((y: any) => String(y.m.date)).sort()[0]) || '' }; P.set(p.key, s); }
      s.m++; s.team = x.team?.name || s.team; if (x.potm) s.potm++;
      x.bat.forEach(({ e }: any) => { if (!((e.b || 0) > 0 || e.out)) return; s!.inns++; s!.runs += e.r || 0; if (e.out) s!.outs++; s!.six += e.s6 || 0; runs += e.r || 0; sixes += e.s6 || 0;
        if ((e.r || 0) >= 100) hundreds++; else if ((e.r || 0) >= 50) fifties++;
        best.push({ p, name: p.name, team: x.team?.name, v: (e.r || 0) + (e.out ? 0 : 0.5), label: `${e.r}${e.out ? '' : '*'} (${e.b})`, sub: `v ${x.m._teams?.find((t: any) => t !== x.team)?.name || ''} · ${String(x.m.date).slice(0, 10)}` }); });
      x.bowl.forEach(({ e }: any) => { s!.wk += e.w || 0; wkts += e.w || 0; if ((e.balls || 0) > 0 && e.w > 0) bb.push({ p, name: p.name, team: x.team?.name, v: e.w * 1000 - (e.r || 0), label: `${e.w}/${e.r}`, sub: `v ${x.m._teams?.find((t: any) => t !== x.team)?.name || ''} · ${String(x.m.date).slice(0, 10)}` }); }); }));
    ms.forEach((m: any) => (m._teams || []).forEach((t: any) => { const r = teams.get(t.name) || { t, w: 0, p: 0 }; r.p++; if (m._winner === t) r.w++; teams.set(t.name, r); }));
    const all = [...P.values()];
    const top = (f: (s: any) => number, lab: (s: any) => string, sub?: (s: any) => string, filt: (s: any) => boolean = () => true): Row[] => all.filter(s => filt(s) && f(s) > 0).sort((a, b) => f(b) - f(a)).slice(0, 5).map(s => ({ p: s.p, name: s.p.name, team: s.team, v: f(s), label: lab(s), sub: sub?.(s) }));
    return {
      n: ms.length, runs, sixes, wkts, fifties, hundreds, players: all.length,
      lists: [
        ['runs', '🏏 Most runs', top(s => s.runs, s => `${s.runs}`, s => `${s.inns} inns · avg ${s.outs ? (s.runs / s.outs).toFixed(1) : s.runs}`)],
        ['wkts', '🎯 Most wickets', top(s => s.wk, s => `${s.wk}`, s => `${s.m} matches`)],
        ['six', '💥 Most sixes', top(s => s.six, s => `${s.six}`)],
        ['hs', '🔥 Best innings', best.sort((a, b) => b.v - a.v).slice(0, 5)],
        ['bb', '⚡ Best bowling', bb.sort((a, b) => b.v - a.v).slice(0, 5)],
        ['potm', '⭐ Most Player of the Match', top(s => s.potm, s => `${s.potm}`)],
        ['m', '📅 Most matches', top(s => s.m, s => `${s.m}`)],
        ['new', '🌱 Best new players', top(s => s.runs + s.wk * 20, s => `${s.runs}r · ${s.wk}w`, () => 'first LCL match this year', s => s.first.startsWith(yr))],
        ['teams', '🏆 Most wins (teams)', [...teams.values()].filter(t => t.p >= 3).sort((a, b) => b.w - a.w || b.p - a.p).slice(0, 5).map(t => ({ name: t.t.name, v: t.w, label: `${t.w} won`, sub: `${t.p} played` }))],
      ] as [string, string, Row[]][],
    };
  }, [M, yr]);
  if (!M || !W) return <Loading />;
  const share = async (k: string, title: string, rows: Row[]) => { setBusy(k); try { await sharePng(await wrappedPoster(yr, title.replace(/^\S+\s/, ''), `${W.n} matches · the top 5 of ${yr}`, rows.map(r => ({ name: r.name, team: r.team, value: r.label }))), `lcl-${yr}-wrapped-${k}.png`, `LCL ${yr} Wrapped — ${title}`); } finally { setBusy(''); } };
  const shareTop = async () => { setBusy('top'); try { await sharePng(await numbersPoster({ title: `LCL ${yr} WRAPPED`, tiles: [[String(W.n), 'MATCHES'], [W.runs.toLocaleString('en-IN'), 'RUNS'], [String(W.wkts), 'WICKETS'], [String(W.sixes), W.sixes === 1 ? 'SIX' : 'SIXES'], [String(W.fifties), W.fifties === 1 ? 'FIFTY' : 'FIFTIES'], [String(W.hundreds), W.hundreds === 1 ? 'HUNDRED' : 'HUNDREDS']] }), `lcl-${yr}-wrapped.png`, `LCL ${yr} Wrapped`); } finally { setBusy(''); } };
  return <div className="space-y-5">
    <PageHead eyebrow="Year in review" title={`🎉 LCL ${yr} Wrapped`} sub={`The whole league's year from the official scorecards — ${W.n} matches, ${W.players} players.`}>
      <select className="select mt-3 w-auto" value={yr} onChange={e => setYr(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></PageHead>
    <div className="card card-pad">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{[[W.n, 'Matches'], [W.runs.toLocaleString('en-IN'), 'Runs'], [W.wkts, 'Wickets'], [W.sixes, W.sixes === 1 ? 'Six' : 'Sixes'], [W.fifties, W.fifties === 1 ? 'Fifty' : 'Fifties'], [W.hundreds, W.hundreds === 1 ? 'Hundred' : 'Hundreds']].map(([v, l]) =>
        <div key={l as string} className="rounded-xl bg-card2 p-2 text-center"><div className="score text-[22px] text-gold">{v}</div><div className="text-[10.5px] font-bold uppercase tracking-wide text-mute">{l}</div></div>)}</div>
      <button className="btn-gold mt-3 w-full" disabled={busy === 'top'} onClick={shareTop}><Share2 size={15} /> Share the {yr} numbers</button>
    </div>
    <div className="grid gap-4 md:grid-cols-2">{W.lists.filter(([, , rows]) => rows.length).map(([k, title, rows]) => <Section key={k} title={title}>
      <div className="card divide-y divide-line/70">{rows.map((r, i) => <div key={i} className="flex items-center gap-3 px-3 py-2.5">
        <span className={`w-5 text-center font-bold ${i === 0 ? 'text-gold' : 'text-mute'}`}>{i + 1}</span>{r.p ? <Avatar p={r.p} size={34} /> : null}
        <span className="min-w-0 flex-1">{r.p ? <Link to={`/players/${r.p.slug}`} className="block truncate font-semibold hover:text-gold">{r.name}</Link> : <b className="block truncate">{r.name}</b>}<span className="block truncate text-[11.5px] text-mute">{[r.team, r.sub].filter(Boolean).join(' · ')}</span></span>
        <b className="text-[15px] text-gold">{r.label}</b></div>)}
        <button className="flex w-full items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] text-sub hover:text-gold" disabled={busy === k} onClick={() => share(k, title, rows)}><Share2 size={13} /> Share poster</button></div>
    </Section>)}</div>
  </div>;
}
