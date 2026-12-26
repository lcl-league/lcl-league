import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, ChevronDown, Lock, Trophy, X } from 'lucide-react';
import { useData, type Model } from '../lib/data';
import { dfmt } from '../lib/format';
import { Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';
import { isOpen, loadGames, lockAt, pname, predPoints, savePick, seasonShares, seasonTotals, tcase, tcode, type Games, type PMatch, type Pick, type BoardRow } from '../lib/games';

// Games: match predictions and the season leaderboards. Fantasy teams and gold coins stay on the games page for now.
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const leftTxt = (ms: number) => { if (ms <= 0) return 'now'; const m = Math.floor(ms / 6e4), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d}d ${h % 24}h` : h ? `${h}h ${m % 60}m` : `${m}m`; };
const r1 = (n: number) => Math.round(n * 10) / 10;

export default function Play() {
  const { M, s09 } = useData();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'board' ? 'board' : 'predict';
  const [G, setG] = useState<Games | null>(null), [err, setErr] = useState(''), [tick, setTick] = useState(0);
  useEffect(() => { if (!s09) return; let dead = false; setErr(''); loadGames(s09).then(g => { if (!dead) setG(g); }).catch(e => { if (!dead) setErr(e.message || String(e)); }); return () => { dead = true; }; }, [s09, tick]);
  if (!M || !s09) return <Loading />;
  return <div className="space-y-5">
    <PageHead eyebrow={`Games · ${s09.season || 'S09'}`} title={tab === 'board' ? 'Leaderboard' : 'Match Predictions'} sub={tab === 'board' ? 'Season points from predictions and fantasy teams, plus gold coins.' : 'Pick the winner, Player of the Match, top run scorer and top wicket taker for every LCL match.'} />
    <div className="seg !flex max-w-sm">{([['predict', '🎯 Predict'], ['board', '🏆 Leaderboard']] as const).map(([k, l]) => <button key={k} aria-pressed={tab === k} className="!flex-1" onClick={() => setSp(k === 'board' ? { tab: 'board' } : {}, { replace: true })}>{l}</button>)}</div>
    {err ? <div className="card card-pad"><p className="text-red">{err}</p><button className="btn-ghost btn-sm mt-2" onClick={() => setTick(t => t + 1)}>Try again</button></div>
      : !G ? <Loading /> : tab === 'board' ? <Board G={G} /> : <Predict M={M} G={G} reload={() => setTick(t => t + 1)} />}
    <Link to="/fantasy" className="card flex items-center gap-3 p-3.5 hover:bg-card2"><span className="text-[24px]">⭐</span><span className="min-w-0 flex-1"><b className="block text-[14px]">Match Fantasy & Gold</b><span className="block text-[12px] text-sub">Build your teams, see your points, claim your gold</span></span><span className="text-gold">›</span></Link>
  </div>;
}

function teamOf(M: Model, name: string) { const n = name.toUpperCase().replace(/GAINTS/, 'GIANTS'); return [...M.teams.values()].find((t: any) => t.name.toUpperCase().replace(/GAINTS/, 'GIANTS') === n) || null; }

function Predict({ M, G, reload }: { M: Model; G: Games; reload: () => void }) {
  const open = G.ms.filter(isOpen).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const past = G.ms.filter(m => !isOpen(m)).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  let mine = 0, n = 0; past.forEach(m => { const p = predPoints(G.ix, G.mine[m.match_id], G.ix.result[m.match_id]); if (p) { mine += p.total; n++; } });
  const R = G.ix.rules.predict;
  const [no, setNo] = useState(4), [np, setNp] = useState(4);
  return <>
    <div className="grid grid-cols-3 gap-2">
      <div className="card p-3 text-center"><div className="score text-[26px] leading-none text-gold">{mine}</div><div className="mt-1 text-[11px] uppercase tracking-wide text-mute">Your points</div></div>
      <div className="card p-3 text-center"><div className="score text-[26px] leading-none">{n}</div><div className="mt-1 text-[11px] uppercase tracking-wide text-mute">Scored</div></div>
      <div className="card p-3 text-center"><div className="score text-[26px] leading-none">{open.length}</div><div className="mt-1 text-[11px] uppercase tracking-wide text-mute">Open now</div></div>
    </div>
    <div className="card card-pad text-[12.5px] text-sub">Points: correct winner <b className="text-ink">{R.winner}</b> · Player of the Match <b className="text-ink">{R.potm}</b> · top run scorer <b className="text-ink">{R.top_bat}</b> · top wicket taker <b className="text-ink">{R.top_bowl}</b>. Ties for top scorer or wickets: everyone tied counts. Picks lock 30 minutes before the start. Points are added when the scorecard is uploaded.</div>
    <Section title="Open now">{open.length ? <><div className="grid gap-3 md:grid-cols-2">{open.slice(0, no).map(m => <OpenCard key={m.match_id} M={M} G={G} m={m} saved={reload} />)}</div>{open.length > no && <button className="btn-ghost mt-3 w-full" onClick={() => setNo(no + 6)}>Show more matches ({open.length - no} more open)</button>}</> : <Empty title="No matches open right now">The next fixtures open here automatically.</Empty>}</Section>
    {past.length > 0 && <Section title="Played"><div className="grid gap-3 md:grid-cols-2">{past.slice(0, np).map(m => <PastCard key={m.match_id} M={M} G={G} m={m} />)}</div>{past.length > np && <button className="btn-ghost mt-3 w-full" onClick={() => setNp(np + 6)}>Show more ({past.length - np} more played)</button>}</Section>}
  </>;
}

function PlayerSelect({ G, m, value, onChange, label }: { G: Games; m: PMatch; value: string; onChange: (v: string) => void; label: string }) {
  const sides = [m.team_a, m.team_b].map(t => G.ix.team[t]).filter(Boolean);
  return <label className="block"><span className="label">{label}</span>
    <select className="select h-10 w-full" value={value} onChange={e => onChange(e.target.value)}><option value="">Choose a player</option>
      {sides.map((t: any) => <optgroup key={t.name} label={tcase(t.name)}>{t.players.map((p: any) => <option key={p.id} value={p.id}>{p.name}{p.src === 'auction' ? ' (yet to play)' : ''}</option>)}</optgroup>)}
    </select></label>;
}

function OpenCard({ M, G, m, saved }: { M: Model; G: Games; m: PMatch; saved: () => void }) {
  const mine = G.mine[m.match_id];
  const [d, setD] = useState<Pick>(() => ({ match_id: m.match_id, pick: mine?.pick || '', potm: mine?.potm || '', top_bat: mine?.top_bat || '', top_bowl: mine?.top_bowl || '' }));
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const dirty = (['pick', 'potm', 'top_bat', 'top_bowl'] as const).some(k => (d[k] || '') !== ((mine && mine[k]) || ''));
  const t = G.tally[m.match_id] || {}, total = (t[m.team_a] || 0) + (t[m.team_b] || 0), pc = (k: string) => total ? Math.round((t[k] || 0) / total * 100) : 0;
  const fx = G.ix.fxById[m.match_id];
  const save = async () => { setBusy(true); setMsg(''); try { await savePick({ match_id: m.match_id, pick: d.pick, potm: d.potm || null, top_bat: d.top_bat || null, top_bowl: d.top_bowl || null }); setMsg('Saved ✓'); saved(); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  return <article className="card card-pad space-y-3">
    <div className="flex items-center justify-between gap-2 text-[12px] text-mute"><span className="truncate">{fx?.title || m.title || 'Match'} · {when(m.starts_at)}</span><span className="flex shrink-0 items-center gap-1 text-red"><Lock size={12} /> locks in {leftTxt(lockAt(m) - Date.now())}</span></div>
    <div className="grid grid-cols-2 gap-2">{[m.team_a, m.team_b].map(k => { const T = teamOf(M, k), on = d.pick === k;
      return <button key={k} type="button" aria-pressed={on} onClick={() => setD({ ...d, pick: k })} className={`relative overflow-hidden rounded-xl border p-3 text-left transition ${on ? 'border-gold bg-gold/15' : 'border-line bg-card2 hover:border-gold/50'}`}>
        <span className="flex items-center gap-2">{T && <TeamBadge t={T} size={30} />}<b className="min-w-0 flex-1 text-[13.5px] leading-tight">{tcase(k)}</b>{on && <Check size={16} className="text-gold" />}</span>
        {mine && total > 0 && <><span className="mt-1.5 block text-[11px] text-mute">{pc(k)}% of fans</span><i className="absolute bottom-0 left-0 h-[3px] bg-gold/70" style={{ width: pc(k) + '%' }} /></>}
      </button>; })}</div>
    <div className="grid gap-2 sm:grid-cols-3">
      <PlayerSelect G={G} m={m} label="Player of the Match" value={d.potm || ''} onChange={v => setD({ ...d, potm: v })} />
      <PlayerSelect G={G} m={m} label="Top run scorer" value={d.top_bat || ''} onChange={v => setD({ ...d, top_bat: v })} />
      <PlayerSelect G={G} m={m} label="Top wicket taker" value={d.top_bowl || ''} onChange={v => setD({ ...d, top_bowl: v })} />
    </div>
    <div className="flex items-center justify-between gap-2"><span className="text-[11.5px] text-mute">{msg || (mine ? 'Saved — you can change it until it locks' : !d.pick ? 'Pick a winner first' : 'Not saved yet')}</span>
      <button className="btn-gold btn-sm" disabled={!d.pick || !dirty || busy} onClick={save}>{busy ? 'Saving…' : mine ? 'Update picks' : 'Save picks'}</button></div>
  </article>;
}

function PastCard({ M, G, m }: { M: Model; G: Games; m: PMatch }) {
  const mine = G.mine[m.match_id], r = G.ix.result[m.match_id], pts = predPoints(G.ix, mine, r), ix = G.ix;
  const [show, setShow] = useState(false);
  const fans = G.gp.filter(x => x.match_id === m.match_id && x.pick);
  const Mark = ({ good }: { good: boolean | null }) => good == null ? null : good ? <Check size={14} className="text-pitch" /> : <X size={14} className="text-mute" />;
  const line = (label: string, v: string | null, good: boolean | null) => <div className="flex items-center justify-between gap-2 py-1 text-[13px]"><span className="text-mute">{label}</span><span className="flex items-center gap-1 font-medium">{v || <span className="text-mute">—</span>}{v && <Mark good={good} />}</span></div>;
  const A = teamOf(M, m.team_a), B = teamOf(M, m.team_b);
  return <article className="card card-pad">
    <div className="flex items-center gap-2">{A && <TeamBadge t={A} size={26} />}<b className="text-[14px]">{tcode(ix, m.team_a)} v {tcode(ix, m.team_b)}</b>{B && <TeamBadge t={B} size={26} />}<span className="ml-auto text-[11.5px] text-mute">{dfmt(m.starts_at.slice(0, 10), false)}</span></div>
    <p className={`mt-1.5 text-[13px] ${r ? 'font-semibold text-gold' : 'text-mute'}`}>{r ? tcase(r.text || (r.winner ? r.winner + ' won' : 'No result')) : 'Scorecard is added after the match.'}</p>
    <div className="mt-2 divide-y divide-line/50">{mine ? <>
      {line('Your winner', tcase(mine.pick), r ? mine.pick === r.winner : null)}
      {line('Player of the Match', mine.potm && pname(ix, mine.potm), r ? mine.potm === r.potm : null)}
      {line('Top run scorer', mine.top_bat && pname(ix, mine.top_bat), r ? r.top_bat.includes(mine.top_bat!) : null)}
      {line('Top wicket taker', mine.top_bowl && pname(ix, mine.top_bowl), r ? r.top_bowl.includes(mine.top_bowl!) : null)}
    </> : <p className="py-1 text-[12.5px] text-mute">You didn’t predict this match.</p>}</div>
    {r && <p className="mt-2 text-[11.5px] text-mute">Actual: POTM {pname(ix, r.potm)} · top scorer {r.top_bat.map(x => pname(ix, x)).join(', ') || '—'} · top wickets {r.top_bowl.map(x => pname(ix, x)).join(', ') || '—'}</p>}
    {pts && <p className="mt-2 text-[13.5px]"><b className="text-gold">{pts.total} points</b>{pts.parts.length > 0 && <span className="text-[11.5px] text-mute"> ({pts.parts.join(', ')})</span>}</p>}
    {fans.length > 0 && <>
      <button className="mt-2 flex w-full items-center gap-1 text-[12.5px] font-semibold text-sub" onClick={() => setShow(!show)}>👥 Everyone’s picks · {fans.length} fan{fans.length === 1 ? '' : 's'}<ChevronDown size={14} className={`ml-auto transition ${show ? 'rotate-180' : ''}`} /></button>
      {show && <div className="mt-2 space-y-1.5">
        {[m.team_a, m.team_b].map(k => { const c = fans.filter(x => x.pick === k).length, p = Math.round(c / fans.length * 100); return <div key={k} className="text-[12px]"><div className="flex justify-between"><span>{tcode(ix, k)} {r?.winner === k && <Check size={12} className="inline text-pitch" />}</span><span><b>{p}%</b> <span className="text-mute">({c})</span></span></div><div className="h-1.5 overflow-hidden rounded bg-card2"><i className="block h-full bg-gold/70" style={{ width: p + '%' }} /></div></div>; })}
        <div className="divide-y divide-line/40 pt-1">{fans.map(x => ({ x, p: r ? predPoints(ix, x, r)!.total : null })).sort((a, b) => (b.p || 0) - (a.p || 0) || a.x.name.localeCompare(b.x.name)).map(({ x, p }) =>
          <div key={x.who} className={`flex items-center gap-2 py-1.5 text-[12px] ${x.is_me ? 'text-gold' : ''}`}><b className="w-20 shrink-0 truncate">{x.name}{x.is_me ? ' (you)' : ''}</b><span className="min-w-0 flex-1 truncate text-mute">{tcode(ix, x.pick)} · {pname(ix, x.potm)}</span>{p != null && <b>{p}</b>}</div>)}</div>
      </div>}
    </>}
  </article>;
}

function Board({ G }: { G: Games }) {
  const { pred, fan } = useMemo(() => seasonTotals(G.ix, G.gp, G.gf), [G]);
  const meP = pred.findIndex(r => r.me), meF = fan.findIndex(r => r.me), sh = seasonShares(pred.length), pool = 200;
  const Table = ({ rows }: { rows: BoardRow[] }) => rows.length ? <div className="card divide-y divide-line/60">{rows.map((r, i) =>
    <div key={r.who} className={`flex items-center gap-3 px-3 py-2.5 ${r.me ? 'bg-gold/10' : ''}`}>
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[12px] font-bold ${i < 3 ? 'bg-gold text-[#14100a]' : 'bg-card2 text-sub'}`}>{i + 1}</span>
      <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{r.name}{r.me && <span className="ml-1.5 rounded bg-gold/20 px-1.5 text-[10.5px] text-gold">YOU</span>}</b><span className="text-[11.5px] text-mute">{r.n} match{r.n === 1 ? '' : 'es'} · best {r1(r.best)}</span></span>
      <span className="score text-[22px] text-gold">{r1(r.pts)}</span></div>)}</div>
    : <Empty title="No scored matches yet">Points appear once a match you picked has its scorecard on the website.</Empty>;
  return <>
    <Link to="/leagues" className="card flex items-center gap-3 border-gold/50 bg-gold/10 p-3 hover:border-gold"><span className="text-[24px]">🏆</span><span className="min-w-0 flex-1"><b className="block text-[14px]">Mini-leagues</b><span className="block text-[12px] text-sub">Compete with just your friends — join with a code or make your own</span></span><span className="text-[12px] font-bold text-gold">Open ›</span></Link>
    <div className="grid grid-cols-2 gap-2">
      <div className="card p-3 text-center"><div className="score text-[28px] leading-none text-gold">{meP >= 0 ? '#' + (meP + 1) : '–'}</div><div className="mt-1 text-[11px] uppercase tracking-wide text-mute">You in predictions</div></div>
      <div className="card p-3 text-center"><div className="score text-[28px] leading-none text-gold">{meF >= 0 ? '#' + (meF + 1) : '–'}</div><div className="mt-1 text-[11px] uppercase tracking-wide text-mute">You in fantasy</div></div>
    </div>
    <FanOfSeason pred={pred} fan={fan} />
    <div className="grid gap-5 md:grid-cols-2">
      <Section title="🎯 Predictions"><Table rows={pred} /></Section>
      <Section title="⭐ Fantasy"><Table rows={fan} /></Section>
    </div>
    {G.coins && G.coins.length > 0 && <Section title="🪙 Gold coins"><div className="card divide-y divide-line/60">{G.coins.map((r, i) => <div key={i} className={`flex items-center gap-3 px-3 py-2.5 ${r.is_me ? 'bg-gold/10' : ''}`}><span className="w-6 text-center text-[13px] font-bold text-sub">{i + 1}</span><b className="min-w-0 flex-1 truncate text-[14px]">{r.name}{r.is_me && <span className="ml-1.5 rounded bg-gold/20 px-1.5 text-[10.5px] text-gold">YOU</span>}</b><b className="text-gold">🪙 {(+r.coins).toFixed(2)}</b></div>)}</div></Section>}
    {pred.length > 0 && <Section title={<span className="flex items-center gap-2"><Trophy size={18} className="text-gold" /> Season prize pool · 🪙{pool}</span>}>
      <p className="mb-2 text-[12.5px] text-sub">Paid after the Season 09 final by the final predictions table. Last place gets 1 share, the next 2 shares … 1st gets {pred.length} shares. Projection from today’s table:</p>
      <div className="card divide-y divide-line/60">{pred.map((r, i) => <div key={r.who} className={`flex items-center gap-3 px-3 py-2 text-[13px] ${r.me ? 'bg-gold/10' : ''}`}><span className="w-6 text-center font-bold text-sub">{i + 1}</span><span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span><span className="text-mute">{(sh[i] * 100).toFixed(1)}%</span><b className="w-20 text-right text-gold">🪙{(Math.floor(pool * sh[i] * 100) / 100).toFixed(2)}</b></div>)}</div>
    </Section>}
    <p className="text-center text-[11.5px] text-mute">Members are shown by first name. Picks become visible to others once a match starts. <Link to="/play" className="link">Make your picks</Link></p>
  </>;
}

// Fan of the Season: predictions and fantasy combined. Each table gives up to 100 points by position
// (1st = 100, last ≈ 0), so both games count the same however their point scales differ.
function FanOfSeason({ pred, fan }: { pred: BoardRow[]; fan: BoardRow[] }) {
  const rows = useMemo(() => {
    const by = new Map<string, { who: string; name: string; me: boolean; p: number | null; f: number | null; pts: number }>();
    const add = (L: BoardRow[], k: 'p' | 'f') => L.forEach((r, i) => { const o = by.get(r.who) || { who: r.who, name: r.name, me: !!r.me, p: null, f: null, pts: 0 }; by.set(r.who, o); const v = Math.round(100 * (L.length - i) / L.length); o[k] = i + 1; o.pts += v; });
    add(pred, 'p'); add(fan, 'f');
    return [...by.values()].sort((a, b) => b.pts - a.pts || (a.p ?? 999) - (b.p ?? 999));
  }, [pred, fan]);
  if (rows.length < 3) return null;
  const me = rows.findIndex(r => r.me), show = rows.slice(0, 10);
  if (me >= 10) show.push(rows[me]);
  return <Section title="🏅 Fan of the Season" eyebrow={me >= 0 ? `You are #${me + 1} of ${rows.length}` : `${rows.length} fans`}>
    <div className="card divide-y divide-line/60">{show.map(r => { const i = rows.indexOf(r); return <div key={r.who} className={`flex items-center gap-3 px-3 py-2.5 ${r.me ? 'bg-gold/10' : ''}`}>
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[12px] font-bold ${i < 3 ? 'bg-gold text-[#14100a]' : 'bg-card2 text-sub'}`}>{i === 0 ? '👑' : i + 1}</span>
      <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{r.name}{r.me && <span className="ml-1.5 rounded bg-gold/20 px-1.5 text-[10.5px] text-gold">YOU</span>}</b>
        <span className="text-[11.5px] text-mute">Predictions {r.p ? '#' + r.p : '–'} · Fantasy {r.f ? '#' + r.f : '–'}</span></span>
      <span className="score text-[22px] text-gold">{r.pts}</span></div>; })}</div>
    <p className="mt-1.5 text-[11.5px] text-mute">Predictions and fantasy count equally: 1st place in a table gives 100 points, the last gives the fewest. Play both to climb. The leader at the end of the season is the Fan of the Season.</p>
  </Section>;
}
