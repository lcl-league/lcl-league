import { PeriodPick } from '../components/PeriodPick';
import { dismissals, kindsText } from '../lib/more3';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Swords, X } from 'lucide-react';
import { LCL, useData, resultText, type Model } from '../lib/data';
import { currentTour } from '../lib/hooks';
import { dfmt, fx, n0 } from '../lib/format';
import { Avatar, Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';

// Head-to-head: any two players or any two teams, side by side
export default function Compare() {
  const { M, fixtures } = useData();
  const [sp, setSp] = useSearchParams();
  const mode = sp.get('t') === 'teams' ? 'teams' : 'players';
  const set = (k: string, v: string | null) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const tour = useMemo(() => M ? currentTour(M, fixtures) : null, [M, fixtures]);
  if (!M) return <Loading />;
  return <div className="space-y-5">
    <PageHead eyebrow="Compare" title="Head to Head" sub="Pick two players or two teams to see who comes out on top — all from recorded scorecards." />
    <div className="seg !flex max-w-xs">{(['players', 'teams'] as const).map(k => <button key={k} aria-pressed={mode === k} className="!flex-1" onClick={() => { const n = new URLSearchParams(); if (k === 'teams') n.set('t', 'teams'); setSp(n, { replace: true }); }}>{k === 'players' ? 'Players' : 'Teams'}</button>)}</div>
    {mode === 'players' ? <Players M={M} tour={tour} a={sp.get('a')} b={sp.get('b')} scope={sp.get('s') || 'all'} set={set} /> : <Teams M={M} a={sp.get('a')} b={sp.get('b')} set={set} />}
  </div>;
}

function Pick({ M, value, onPick, label, kind }: { M: Model; value: any; onPick: (k: string | null) => void; label: string; kind: 'player' | 'team' }) {
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase(); if (s.length < 2) return [];
    const src: any[] = kind === 'player' ? [...M.players.values()] : [...M.teams.values()].filter((t: any) => t.matches?.length !== 0);
    return src.filter(x => x.name.toLowerCase().includes(s) || (x.code && x.code.toLowerCase() === s)).sort((a, b) => (b.matches?.length || 0) - (a.matches?.length || 0)).slice(0, 8);
  }, [M, q, kind]);
  if (value) return <div className="card flex items-center gap-3 p-3">
    {kind === 'player' ? <Avatar p={value} size={52} /> : <TeamBadge t={value} size={52} />}
    <div className="min-w-0 flex-1"><div className="truncate text-[16px] font-bold">{value.name}</div><div className="truncate text-[12px] text-mute">{kind === 'player' ? (value.dom?.name || '') : `${value.code}`}</div></div>
    <button aria-label="Change" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-card2" onClick={() => onPick(null)}><X size={16} /></button>
  </div>;
  return <div className="card p-3"><div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-mute">{label}</div>
    <label className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" /><input className="input pl-9" placeholder={kind === 'player' ? 'Type a player name' : 'Type a team name'} value={q} onChange={e => setQ(e.target.value)} /></label>
    {hits.map((x: any) => <button key={x.key || x.code} onClick={() => { onPick(kind === 'player' ? x.slug : x.code); setQ(''); }} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-card2">
      {kind === 'player' ? <Avatar p={x} size={28} /> : <TeamBadge t={x} size={28} />}<span className="min-w-0 flex-1 truncate text-[13.5px]">{x.name}</span><span className="text-[11px] text-mute">{x.matches?.length || 0} m</span></button>)}
  </div>;
}

// one stat row: values for A and B, the better one highlighted
function Bar({ label, a, b, fmt = (v: number) => n0(v), lower = false }: { label: string; a: number | null; b: number | null; fmt?: (v: number) => string; lower?: boolean }) {
  const va = a ?? null, vb = b ?? null;
  const win = va == null || vb == null || va === vb ? 0 : (lower ? va < vb : va > vb) ? -1 : 1;
  const tot = Math.abs(va || 0) + Math.abs(vb || 0), pa = tot ? Math.abs(va || 0) / tot : .5;
  return <div className="py-2">
    <div className="flex items-baseline justify-between text-[14px]"><b className={win === -1 ? 'text-gold' : ''}>{va == null ? '–' : fmt(va)}</b><span className="text-[11.5px] uppercase tracking-wider text-mute">{label}</span><b className={win === 1 ? 'text-gold' : ''}>{vb == null ? '–' : fmt(vb)}</b></div>
    <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-card2"><div className={win === -1 ? 'bg-gold' : 'bg-white/25'} style={{ width: `${pa * 100}%` }} /><div className="w-0.5" /><div className={`flex-1 ${win === 1 ? 'bg-gold' : 'bg-white/25'}`} /></div>
  </div>;
}

function Players({ M, tour, a, b, scope, set }: { M: Model; tour: any; a: string | null; b: string | null; scope: string; set: (k: string, v: string | null) => void }) {
  const A = a ? M.playerBySlug.get(a) : null, B = b ? M.playerBySlug.get(b) : null;
  const cat = tour?.matches?.[0]?._cat;
  const [yr, setYr] = useState('all'), [mo, setMo] = useState('all');
  const f = { ...(scope === 'season' && tour ? { tour: tour.key } : scope === 'league' && cat ? { cat } : {}), year: yr, month: mo };
  const agg = useMemo(() => A && B ? LCL.aggregate(M, f) : [], [M, A, B, scope, yr, mo]);
  const ra = agg.find((r: any) => r.p === A), rb = agg.find((r: any) => r.p === B);
  const mu = useMemo(() => A && B ? LCL.matchups(M) : null, [M, A, B]);
  const meet = useMemo(() => {
    if (!A || !B) return null;
    const ms = new Map<any, any>(); B.matches.forEach((x: any) => ms.set(x.m, x));
    const against: any[] = [], together: any[] = [];
    A.matches.forEach((x: any) => { const y = ms.get(x.m); if (!y) return; (x.team && y.team && x.team !== y.team ? against : together).push({ m: x.m, xa: x, xb: y }); });
    return { against, together, aWins: against.filter(o => o.m._winner === o.xa.team).length, bWins: against.filter(o => o.m._winner === o.xb.team).length };
  }, [A, B]);
  const cards = useMemo(() => LCL.playerCards(M).rows, [M]);
  const ca = cards.find((r: any) => r.p === A), cb = cards.find((r: any) => r.p === B);
  const ab = mu && A && B ? mu.get(A.key, B.key) : null, ba = mu && A && B ? mu.get(B.key, A.key) : null;
  return <div className="space-y-5">
    <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]"><Pick M={M} value={A} onPick={v => set('a', v)} label="Player 1" kind="player" /><Swords className="mx-auto text-gold" /><Pick M={M} value={B} onPick={v => set('b', v)} label="Player 2" kind="player" /></div>
    {A && B ? <>
      <div className="seg !flex max-w-md">{([['all', 'All matches'], ['league', 'LCL league'], ['season', 'This season']] as const).map(([k, t]) => <button key={k} aria-pressed={scope === k} className="!flex-1" onClick={() => set('s', k === 'all' ? null : k)}>{t}</button>)}</div>
      <div className="flex flex-wrap gap-2"><PeriodPick year={yr} month={mo} set={(y, m) => { setYr(y); setMo(m); }} /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Batting"><div className="card card-pad divide-y divide-line/50">
          <Bar label="Matches" a={ra?.m ?? 0} b={rb?.m ?? 0} />
          <Bar label="Runs" a={ra?.bat.r ?? 0} b={rb?.bat.r ?? 0} />
          <Bar label="Average" a={ra?.bat.avg ?? null} b={rb?.bat.avg ?? null} fmt={v => fx(v, 1)} />
          <Bar label="Strike rate" a={ra?.bat.sr ?? null} b={rb?.bat.sr ?? null} fmt={v => fx(v, 1)} />
          <Bar label="Highest" a={ra && ra.bat.hs >= 0 ? ra.bat.hs : null} b={rb && rb.bat.hs >= 0 ? rb.bat.hs : null} />
          <Bar label="50s / 100s" a={(ra?.bat.f50 || 0) + (ra?.bat.f100 || 0)} b={(rb?.bat.f50 || 0) + (rb?.bat.f100 || 0)} />
          <Bar label="Sixes" a={ra?.bat.s6 ?? 0} b={rb?.bat.s6 ?? 0} />
        </div></Section>
        <Section title="Bowling & awards"><div className="card card-pad divide-y divide-line/50">
          <Bar label="Wickets" a={ra?.bowl.w ?? 0} b={rb?.bowl.w ?? 0} />
          <Bar label="Economy" a={ra?.bowl.balls ? ra.bowl.econ : null} b={rb?.bowl.balls ? rb.bowl.econ : null} fmt={v => fx(v, 2)} lower />
          <Bar label="Bowling avg" a={ra?.bowl.w ? ra.bowl.avg : null} b={rb?.bowl.w ? rb.bowl.avg : null} fmt={v => fx(v, 1)} lower />
          <Bar label="3+ wicket hauls" a={(ra?.bowl.w3 || 0) + (ra?.bowl.w5 || 0)} b={(rb?.bowl.w3 || 0) + (rb?.bowl.w5 || 0)} />
          <Bar label="Player of the Match" a={ra?.potm ?? 0} b={rb?.potm ?? 0} />
          <Bar label="Player rating" a={ca?.ovr ?? null} b={cb?.ovr ?? null} />
        </div></Section>
      </div>
      {meet && <Section title="When they met" eyebrow="Opposite teams">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="card card-pad text-center"><div className="score text-[40px] text-gold">{meet.aWins}</div><div className="text-[12.5px] text-mute">{A.name}'s team won</div></div>
          <div className="card card-pad text-center"><div className="score text-[40px]">{meet.against.length}</div><div className="text-[12.5px] text-mute">matches against each other</div></div>
          <div className="card card-pad text-center"><div className="score text-[40px] text-gold">{meet.bWins}</div><div className="text-[12.5px] text-mute">{B.name}'s team won</div></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card card-pad text-[14px]"><b>{B.name}</b> dismissed <b>{A.name}</b> <span className="score text-[22px] text-gold">{ab?.n || 0}</span> time{ab?.n === 1 ? '' : 's'}<span className="block text-[12px] text-mute">in {ab?.meet || 0} innings where {A.name} batted while {B.name} bowled</span></div>
          <div className="card card-pad text-[14px]"><b>{A.name}</b> dismissed <b>{B.name}</b> <span className="score text-[22px] text-gold">{ba?.n || 0}</span> time{ba?.n === 1 ? '' : 's'}<span className="block text-[12px] text-mute">in {ba?.meet || 0} innings where {B.name} batted while {A.name} bowled</span></div>
        </div>
        {meet.against.length > 0 && <div className="card divide-y divide-line/60">{meet.against.slice(-6).reverse().map((o: any) => { const sa = o.xa.bat.reduce((s: number, x: any) => s + x.e.r, 0), sb = o.xb.bat.reduce((s: number, x: any) => s + x.e.r, 0), wa = o.xa.bowl.reduce((s: number, x: any) => s + x.e.w, 0), wb = o.xb.bowl.reduce((s: number, x: any) => s + x.e.w, 0);
          return <Link key={o.m.id} to={`/matches/${encodeURIComponent(o.m.id)}`} className="block px-4 py-2.5 hover:bg-card2"><div className="flex justify-between text-[12px] text-mute"><span>{dfmt(o.m.date)} · {o.m._tour?.name}</span></div>
            <div className="text-[13.5px]">{resultText(o.m)}</div>
            <div className="mt-0.5 flex justify-between text-[12.5px]"><span>{A.name}: <b>{o.xa.bat.length ? sa : 'DNB'}</b>{o.xa.bowl.length ? ` · ${wa} wkt` : ''}</span><span>{B.name}: <b>{o.xb.bat.length ? sb : 'DNB'}</b>{o.xb.bowl.length ? ` · ${wb} wkt` : ''}</span></div></Link>; })}</div>}
        {meet.together.length > 0 && <p className="text-[12.5px] text-mute">They have also played {meet.together.length} match{meet.together.length === 1 ? '' : 'es'} on the same team.</p>}
      </Section>}
      <OutH2H M={M} A={A} B={B} />
    </> : <Empty title="Pick two players" icon="⚔️">Search for any two LCL players to compare them.</Empty>}
  </div>;
}

function Teams({ M, a, b, set }: { M: Model; a: string | null; b: string | null; set: (k: string, v: string | null) => void }) {
  const tf = (c: string | null) => c ? [...M.teams.values()].find((t: any) => t.code === c) || null : null;
  const A: any = tf(a), B: any = tf(b);
  const h = useMemo(() => A && B ? LCL.headToHead(M, A.name, B.name, 'all') : null, [M, A, B]);
  return <div className="space-y-5">
    <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]"><Pick M={M} value={A} onPick={v => set('a', v)} label="Team 1" kind="team" /><Swords className="mx-auto text-gold" /><Pick M={M} value={B} onPick={v => set('b', v)} label="Team 2" kind="team" /></div>
    {h ? (h.played ? <>
      <div className="grid grid-cols-3 gap-3">
        <div className="card card-pad text-center"><TeamBadge t={A} size={44} className="mx-auto" /><div className="score mt-1 text-[40px] text-gold">{h.sides[A.name].w}</div><div className="text-[12px] text-mute">wins</div></div>
        <div className="card card-pad text-center"><div className="score text-[44px]">{h.played}</div><div className="text-[12px] text-mute">matches{h.ties ? ` · ${h.ties} tied` : ''}{h.nr ? ` · ${h.nr} no result` : ''}</div></div>
        <div className="card card-pad text-center"><TeamBadge t={B} size={44} className="mx-auto" /><div className="score mt-1 text-[40px] text-gold">{h.sides[B.name].w}</div><div className="text-[12px] text-mute">wins</div></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Records"><div className="card card-pad space-y-2 text-[13.5px]">{[A, B].map(t => { const s = h.sides[t.name]; return <div key={t.code} className="rounded-xl bg-card2/60 p-3"><div className="mb-1 flex items-center gap-2 font-semibold"><TeamBadge t={t} size={20} />{t.name}</div>
          <div className="text-sub">Highest total: <b>{s.hi ? `${s.hi.total}/${s.hi.wkts}` : '–'}</b>{s.byRuns ? <> · Biggest win: <b>{s.byRuns.v} runs</b></> : null}{s.byWkts ? <> · <b>{s.byWkts.v} wickets</b></> : null}{s.chase ? <> · Best chase: <b>{s.chase.total}</b></> : null}</div></div>; })}</div></Section>
        <Section title="Top performers in these games"><div className="card card-pad text-[13.5px]">
          <div className="mb-1 text-[11.5px] font-semibold uppercase tracking-wider text-mute">Most runs</div>
          {h.bat.slice(0, 4).map((o: any) => <div key={o.ref.key + o.team} className="flex justify-between py-1"><span>{o.ref.name} <span className="text-mute">({tf2(M, o.team)})</span></span><b>{o.r} <span className="font-normal text-mute">in {o.inns}</span></b></div>)}
          <div className="mb-1 mt-3 text-[11.5px] font-semibold uppercase tracking-wider text-mute">Most wickets</div>
          {h.bowl.slice(0, 4).map((o: any) => <div key={o.ref.key + o.team} className="flex justify-between py-1"><span>{o.ref.name} <span className="text-mute">({tf2(M, o.team)})</span></span><b>{o.w}</b></div>)}
        </div></Section>
      </div>
      <Section title="Latest meetings"><div className="card divide-y divide-line/60">{h.ms.slice(-8).reverse().map((m: any) => <Link key={m.id} to={`/matches/${encodeURIComponent(m.id)}`} className="block px-4 py-2.5 hover:bg-card2"><div className="text-[12px] text-mute">{dfmt(m.date)} · {m._tour?.name}</div><div className="text-[13.5px]">{resultText(m)}</div></Link>)}</div></Section>
    </> : <Empty title="They haven't played each other yet" icon="🤝" />) : <Empty title="Pick two teams" icon="⚔️">Search for any two teams to see their head-to-head record.</Empty>}
  </div>;
}
const tf2 = (M: Model, name: string) => ([...M.teams.values()].find((t: any) => t.name === name) as any)?.code || name;

// who got whom out between the two players (the scorecard names the bowler; run outs are not counted)
function OutH2H({ M, A, B }: { M: Model; A: any; B: any }) {
  const D = useMemo(() => dismissals(M), [M]);
  const ab = D.find(d => d.bat === A && d.bowl === B), ba = D.find(d => d.bat === B && d.bowl === A);
  const row = (bat: any, bowl: any, d: any) => <div className="flex items-center gap-3 rounded-xl bg-card2/60 p-3 text-[13.5px]">
    <span className="min-w-0 flex-1"><b>{bowl.name}</b> got <b>{bat.name}</b> out</span>
    <span className="text-right">{d ? <><b className="score text-[22px] text-gold">{d.n}×</b><span className="block text-[11.5px] text-mute">{kindsText(d.kinds)} · last {dfmt(String(d.last.date).slice(0, 10))}</span></> : <b className="text-mute">never</b>}</span></div>;
  return <Section title="Batter v bowler" eyebrow="Dismissals from the scorecards (run outs not counted)"><div className="card card-pad space-y-2">
    {row(A, B, ab)}{row(B, A, ba)}
    <p className="text-[11.5px] text-mute">STUMPS scorecards name the bowler for each wicket, but not who faced each ball, so runs scored off one bowler can't be shown.</p>
  </div></Section>;
}
