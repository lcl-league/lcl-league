import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, ChevronDown, Lock, Plus, Share2, Trash2, X } from 'lucide-react';
import { useData, type Model } from '../lib/data';
import Battles, { BattleResults } from '../components/Battles';
import { R as ROOT } from '../lib/root';
import { dfmt } from '../lib/format';
import { Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';
import { c4, ct, draftState, rewards, type CMine, type Pool, fantasyDetail, fx, isOpen, loadGames, lockAt, mineNow, pname, REASON, roleOf, seasonTotals, tapPlayer, tcase, tcode, type Draft, type Games, type MyTeam, type PMatch, type Wallet } from '../lib/games';

// Match fantasy: build up to 4 teams per match, see past teams with points, and the gold wallet.
const hms = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(v => String(v).padStart(2, '0')).join(':'); };
const shortLeft = (ms: number) => { if (ms <= 0) return 'Locked'; const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m ${s % 60}s`; };
const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const photo = (p: any) => p?.photo ? (/^(https?:|data:)/.test(p.photo) ? p.photo : ROOT + p.photo) : null;
function useTick(ms = 1000) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set(x => x + 1), ms); return () => clearInterval(t); }, [ms]); }
function teamOf(M: Model, name: string) { const n = name.toUpperCase().replace(/GAINTS/, 'GIANTS'); return [...M.teams.values()].find((t: any) => t.name.toUpperCase().replace(/GAINTS/, 'GIANTS') === n) || null; }

export default function Fantasy() {
  const { M, s09 } = useData();
  const [sp, setSp] = useSearchParams();
  const [G, setG] = useState<Games | null>(null), [mine, setMine] = useState<MyTeam[] | null>(null), [err, setErr] = useState(''), [tick, setTick] = useState(0);
  useEffect(() => { if (!s09) return; let dead = false; setErr('');
    loadGames(s09).then(async g => { const t = await fx.myTeams(g.ix); if (!dead) { setG(g); setMine(t); } }).catch(e => { if (!dead) setErr(e.message || String(e)); });
    return () => { dead = true; }; }, [s09, tick]);
  const reload = () => setTick(t => t + 1);
  if (!M || !s09) return <Loading />;
  if (err) return <div className="card card-pad"><p className="text-red">{err}</p><button className="btn-ghost btn-sm mt-2" onClick={reload}>Try again</button></div>;
  if (!G || !mine) return <Loading />;
  const join = sp.get('join');
  if (join && !sp.get('m')) { ct.info(join).then(i => setSp(i ? { m: i.match_id, code: join } : {}, { replace: true })).catch(() => setSp({}, { replace: true })); return <Loading />; }
  const mid = sp.get('m'), tab = (['fin', 'gold'] as const).find(x => x === sp.get('tab')) || 'up';
  const m = mid ? G.ms.find(x => x.match_id === mid) : null;
  if (m && isOpen(m)) return <Builder key={m.match_id} M={M} G={G} m={m} mine={mine.filter(t => t.match_id === m.match_id)} feed={s09} onSaved={reload} back={() => setSp({}, { replace: true })} code={sp.get('code') || ''} />;
  return <div className="space-y-5">
    <PageHead eyebrow={`Games · ${G.season}`} title="Match Fantasy" sub="Pick your team for each match, choose a captain (2×) and vice-captain (1.5×), and score points from the real scorecard." />
    <Head G={G} mine={mine} />
    <div className="seg !flex">{([['up', '📅 Upcoming'], ['fin', '🏁 My past teams'], ['gold', '🪙 Gold']] as const).map(([k, l]) => <button key={k} aria-pressed={tab === k} className="!flex-1" onClick={() => setSp(k === 'up' ? {} : { tab: k }, { replace: true })}>{l}</button>)}</div>
    {tab === 'up' && <Upcoming M={M} G={G} mine={mine} open={id => setSp({ m: id })} />}
    {tab === 'fin' && <Finished M={M} G={G} mine={mine} feed={s09} />}
    {tab === 'gold' && <Gold />}
  </div>;
}

function Head({ G, mine }: { G: Games; mine: MyTeam[] }) {
  const fan = useMemo(() => seasonTotals(G.ix, G.gp, G.gf).fan, [G]), ri = fan.findIndex(r => r.me);
  let tot = 0, n = 0; G.ms.forEach(m => { const r = G.ix.result[m.match_id], ts = mine.filter(t => t.match_id === m.match_id); if (!r || !ts.length) return; n++; tot += Math.max(...ts.map(t => fantasyDetail(G.ix, t, r).total)); });
  const open = G.ms.filter(isOpen), saved = open.filter(m => mine.some(t => t.match_id === m.match_id)).length;
  const box = (v: any, l: string, s?: string) => <div className="card p-3 text-center"><div className="score text-[26px] leading-none text-gold">{v}</div><div className="mt-1 text-[10.5px] uppercase tracking-wide text-mute">{l}</div>{s && <div className="text-[10.5px] text-mute">{s}</div>}</div>;
  return <div className="grid grid-cols-3 gap-2">{box(ri >= 0 ? '#' + (ri + 1) : '–', 'Rank', fan.length ? `of ${fan.length}` : '')}{box(Math.round(tot * 10) / 10, 'Season pts', `${n} match${n === 1 ? '' : 'es'}`)}{box(`${saved}/${open.length}`, 'Teams saved', 'open matches')}</div>;
}

function Upcoming({ M, G, mine, open }: { M: Model; G: Games; mine: MyTeam[]; open: (id: string) => void }) {
  useTick();
  const list = G.ms.filter(isOpen).sort((a, b) => a.starts_at.localeCompare(b.starts_at)), nx = list[0], F = G.ix.rules.fantasy;
  return <>
    {nx && <div className="card flex items-center gap-3 border-gold/40 bg-gold/10 p-3"><span className="text-[11px] font-bold uppercase tracking-wider text-gold">⏰ Next lock</span><b className="min-w-0 flex-1 truncate text-[14px]">{tcode(G.ix, nx.team_a)} v {tcode(G.ix, nx.team_b)}</b><span className="score text-[22px] text-gold">{hms(lockAt(nx) - Date.now())}</span></div>}
    {list.length ? <div className="grid gap-3 md:grid-cols-2">{list.map(m => { const ts = mine.filter(t => t.match_id === m.match_id), A = teamOf(M, m.team_a), B = teamOf(M, m.team_b), fx2 = G.ix.fxById[m.match_id];
      return <button key={m.match_id} onClick={() => open(m.match_id)} className="card card-pad text-left transition hover:border-gold/50">
        <div className="flex items-center justify-between text-[11.5px] text-mute"><span className="truncate">{fx2?.title || 'Match'} · {when(m.starts_at)}</span><span className="flex shrink-0 items-center gap-1 text-red"><Lock size={11} />{shortLeft(lockAt(m) - Date.now())}</span></div>
        <div className="mt-2.5 flex items-center gap-2">{A && <TeamBadge t={A} size={34} />}<b className="min-w-0 flex-1 text-[14.5px] leading-tight">{tcase(m.team_a)} <span className="text-gold">v</span> {tcase(m.team_b)}</b>{B && <TeamBadge t={B} size={34} />}</div>
        <div className="mt-3 flex items-center justify-between"><span className={`text-[12px] ${ts.length ? 'font-semibold text-pitch' : 'text-mute'}`}>{ts.length ? `✓ ${ts.length} team${ts.length > 1 ? 's' : ''} saved` : 'No team yet'}</span><span className={ts.length ? 'btn-ghost btn-sm' : 'btn-gold btn-sm'}>{ts.length ? 'Edit teams' : 'Create team'}</span></div>
      </button>; })}</div> : <Empty title="No match open for fantasy right now">The next fixtures open here automatically.</Empty>}
    <details className="card card-pad text-[12.5px] text-sub"><summary className="cursor-pointer font-semibold text-ink">How points work</summary>
      <p className="mt-2"><b className="text-ink">{F.run}</b> per run · +{F.four} per four · +{F.six} per six · +{F.r25} for 25+ runs or +{F.r50} for 50+ · <b className="text-ink">{F.wicket}</b> per wicket · +{F.w3} for 3+ wickets · <b className="text-ink">{F.play}</b> for playing.</p>
      <p className="mt-1">Minus points: duck {F.duck} · strike rate under {F.sr_below} ({F.sr_min_balls}+ balls) {F.sr_pen} · economy {F.econ.map(([l, p]: number[]) => `${l}+ ${p}`).join(', ')} ({F.econ_min_balls}+ balls).</p>
      <p className="mt-1">Captain {F.captain}× · vice-captain {F.vice}×. Pick your playing players + 2 subs (1 from each team), at least 40% from each team. If a starter doesn’t play, the sub from the same team comes in. Up to 4 teams per match. Teams lock 30 minutes before the start; points are added when the scorecard is uploaded.</p></details>
  </>;
}

function Avatar2({ p, size = 40 }: { p: any; size?: number }) {
  const src = photo(p);
  return src ? <img src={src} alt="" loading="lazy" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
    : <span className="grid shrink-0 place-items-center rounded-full bg-card2 font-bold text-sub" style={{ width: size, height: size, fontSize: size * .4 }}>{(p?.name || '?')[0]}</span>;
}

function Builder({ M, G, m, mine, feed, onSaved, back, code }: { M: Model; G: Games; m: PMatch; mine: MyTeam[]; feed: any; onSaved: () => void; back: () => void; code: string }) {
  useTick();
  const ix = G.ix, nos = mine.map(t => t.team_no).sort();
  const [no, setNo] = useState(nos[0] || 1);
  const saved = mine.find(t => t.team_no === no) || null;
  const blank = (t: MyTeam | null): Draft => ({ players: [...(t?.players || [])], subs: [...(t?.subs || [])], c: t?.captain || '', vc: t?.vice || '' });
  // unsaved picks are kept on this phone, so a refresh, a page change or the site's minute-by-minute update never wipes them
  const dkey = `lcl.fxdraft.${m.match_id}.${no}`;
  const savedSig = saved ? JSON.stringify([saved.players, saved.subs, saved.captain, saved.vice]) : '';
  const fromStore = (): Draft | null => { try { const x = JSON.parse(localStorage.getItem(dkey) || 'null'); return x && x.sig === savedSig ? x.d : null; } catch { return null; } };
  const [d, setD] = useState<Draft>(() => fromStore() || blank(saved));
  // reset only when the team number or the SAVED team really changes (not on every re-render)
  useEffect(() => { setD(fromStore() || blank(mine.find(t => t.team_no === no) || null)); }, [no, savedSig]);
  useEffect(() => { try { const same = JSON.stringify(d) === JSON.stringify(blank(saved)); if (same) localStorage.removeItem(dkey); else localStorage.setItem(dkey, JSON.stringify({ sig: savedSig, d })); } catch { /* */ } }, [d, dkey, savedSig]);
  const [side, setSide] = useState(0), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [busy, setBusy] = useState(false);
  const [ps, setPs] = useState<any>(null); useEffect(() => { fx.pickStats(m.match_id).then(setPs).catch(() => setPs({ n: 0 })); }, [m.match_id]);
  const S = draftState(ix, m, d), all = [...d.players, ...d.subs];
  const dirty = !saved || JSON.stringify([...d.players].sort()) !== JSON.stringify([...saved.players].sort()) || JSON.stringify(d.subs) !== JSON.stringify(saved.subs || []) || d.c !== saved.captain || d.vc !== saved.vice;
  const last = (id: string) => { const p = ix.player[id]; let v: number | null = null; (feed.results || []).forEach((r: any) => { if (r.points[id] != null && (r.a === p?.team || r.b === p?.team)) v = r.points[id]; }); return v; };
  const pct = (id: string, k: 'sel' | 'cap' | 'vc') => ps && ps.n && ps[id] ? Math.round(ps[id][k] / ps.n * 100) : null;
  const tap = (id: string) => { const r = tapPlayer(ix, m, d, id); if (typeof r === 'string') setMsg({ t: r, bad: true }); else { setD(r); setMsg(null); } };
  const save = async () => { setBusy(true); setMsg(null);
    try { if (Date.now() >= lockAt(m)) throw new Error('This match is locked — teams can’t be changed any more.');
      await fx.save({ match_id: m.match_id, team_no: no, players: d.players, subs: d.subs, captain: d.c, vice: d.vc });
      try { localStorage.removeItem(dkey); } catch { /* */ }
      setMsg({ t: `Team ${no} saved ✓ You can change it until it locks.` }); onSaved(); }
    catch (e: any) { const t = String(e?.message || e); setMsg({ t: /row-level security|violates|policy/i.test(t) ? `Team ${no} wasn’t saved: the match may have locked, or the team doesn’t follow the rules (${S.R.size} players${S.R.subs ? ` + ${S.R.subs} subs` : ''}, captain and vice-captain). Your picks are kept — check and try again.` : /JWT|token|session|sign in/i.test(t) ? 'Your sign-in expired. Please sign in again — your picks are kept on this phone.' : /fetch|network|Failed/i.test(t) ? 'No internet connection — your picks are kept. Try Save again.' : t, bad: true }); }
    setBusy(false); };
  const del = async () => { if (!confirm(`Delete Team ${no}?`)) return; setBusy(true); try { await fx.remove(m.match_id, no); setNo(nos.find(x => x !== no) || 1); onSaved(); } catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(false); };
  const teamTabs = [...new Set([...nos, no])].sort();
  const lockT = new Date(lockAt(m)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const share = `🏏 I've made my LCL fantasy team for ${tcode(ix, m.team_a)} v ${tcode(ix, m.team_b)} ⭐\nThink you can beat me? Make your team before ${lockT} 🔥\n\n👉 https://lcl-league.github.io/lcl-league/`;
  const tside = S.sides[side] as any;
  return <div className="space-y-4">
    <button onClick={() => { if (dirty && all.length && !confirm(`Team ${no} isn’t saved yet. Leave anyway? (Your picks stay on this phone.)`)) return; back(); }} className="flex items-center gap-1.5 text-[13px] font-semibold text-sub hover:text-ink"><ArrowLeft size={16} /> All upcoming matches</button>
    <div className="card card-pad"><div className="flex items-center gap-2">{teamOf(M, m.team_a) && <TeamBadge t={teamOf(M, m.team_a)} size={36} />}<b className="min-w-0 flex-1 text-center text-[15px] leading-tight">{tcase(m.team_a)} <span className="text-gold">v</span> {tcase(m.team_b)}</b>{teamOf(M, m.team_b) && <TeamBadge t={teamOf(M, m.team_b)} size={36} />}</div>
      <div className="mt-2 text-center text-[12px] text-mute">{when(m.starts_at)} · <span className="text-red">locks in {shortLeft(lockAt(m) - Date.now())}</span></div></div>
    <div className="flex flex-wrap items-center gap-1.5">{teamTabs.map(n => <button key={n} onClick={() => setNo(n)} className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${n === no ? 'border-gold bg-gold text-[#14100a]' : 'border-line bg-card2 text-sub'}`}>Team {n}{nos.includes(n) ? '' : ' · new'}</button>)}
      {nos.length < 4 && nos.includes(no) && <button onClick={() => setNo([1, 2, 3, 4].find(x => !nos.includes(x))!)} className="flex items-center gap-1 rounded-full border border-dashed border-line px-3 py-1.5 text-[12.5px] text-sub"><Plus size={13} /> New team</button>}
      {saved && nos.length > 1 && <button onClick={del} disabled={busy} className="ml-auto flex items-center gap-1 text-[12px] text-red"><Trash2 size={13} /> Delete</button>}</div>
    <div className="sticky top-[calc(64px+var(--sat))] z-20 card flex items-center gap-3 p-3 shadow-card">
      <span className="score text-[26px] leading-none">{all.length}<small className="text-[14px] text-mute">/{S.R.total}</small></span>
      <span className={`min-w-0 flex-1 text-[12.5px] leading-tight ${msg?.bad ? 'text-red' : S.hint ? 'font-semibold text-gold' : 'text-sub'}`}>{msg?.t || S.hint || `C: ${pname(ix, d.c)} · VC: ${pname(ix, d.vc)}`}</span>
      <button className="btn-gold btn-sm shrink-0" disabled={!S.ready || !dirty || busy} onClick={save}>{busy ? 'Saving…' : saved ? (dirty ? 'Update' : 'Saved ✓') : 'Save team'}</button>
    </div>
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="space-y-3">
        <div className="seg !flex">{S.sides.map((t: any, i) => <button key={t.name} aria-pressed={side === i} className="!flex-1" onClick={() => setSide(i)}>{tcode(ix, t.name)} <small className="opacity-70">· {S.per(t.name)} picked</small></button>)}</div>
        <p className="text-[12px] text-mute">Tap a player to add him{S.R.subs ? ` · first ${S.R.size} = playing, next ${S.R.subs} = subs` : ''}. Tap again to take him out.{S.R.subs ? ` Min ${S.R.minEach}, max ${S.R.maxOne} from each team.` : ` Max ${S.R.maxOne} from one team.`}</p>
        {tside && <div className="grid gap-2 sm:grid-cols-2">{tside.players.map((p: any) => { const on = d.players.includes(p.id), sb = d.subs.indexOf(p.id), lp = last(p.id), sel = pct(p.id, 'sel');
          return <button key={p.id} onClick={() => tap(p.id)} aria-pressed={on || sb >= 0} className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition ${on ? 'border-gold bg-gold/15' : sb >= 0 ? 'border-blue bg-blue/15' : 'border-line bg-card hover:border-gold/40'}`}>
            <Avatar2 p={p} size={42} />
            <span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{p.name}{p.captain && <span className="ml-1 text-[10px] text-gold">(C)</span>}</b>
              <span className="block truncate text-[11px] text-mute">{p.src === 'auction' ? 'Yet to play in S09' : lp != null ? `Last match ${lp} pts` : roleOf(feed, p.id).slice(0, -1)}{sel != null ? ` · Sel ${sel}%` : ''}</span></span>
            {on ? <Check size={18} className="text-gold" /> : sb >= 0 ? <span className="rounded bg-blue px-1.5 text-[11px] font-bold text-white">S{sb + 1}</span> : <Plus size={16} className="text-mute" />}
          </button>; })}</div>}
      </div>
      <div className="space-y-3">
        <Section title={`Your ${S.R.size}${S.R.subs ? ` + ${S.R.subs} subs` : ''}`}>
          <div className="card divide-y divide-line/60">{d.players.length ? d.players.map(id => { const p = ix.player[id];
            return <div key={id} className="flex items-center gap-2.5 px-3 py-2"><Avatar2 p={p} size={32} /><span className="min-w-0 flex-1"><b className="block truncate text-[13px]">{pname(ix, id)}</b><span className="text-[10.5px] text-mute">{p?.code}{pct(id, 'cap') != null ? ` · C ${pct(id, 'cap')}% · VC ${pct(id, 'vc')}%` : ''}</span></span>
              <button onClick={() => setD({ ...d, c: id, vc: d.vc === id ? '' : d.vc })} className={`h-8 w-8 rounded-full border text-[12px] font-bold ${d.c === id ? 'border-gold bg-gold text-[#14100a]' : 'border-line text-sub'}`}>C</button>
              <button onClick={() => setD({ ...d, vc: id, c: d.c === id ? '' : d.c })} className={`h-8 w-9 rounded-full border text-[11px] font-bold ${d.vc === id ? 'border-gold bg-gold/70 text-[#14100a]' : 'border-line text-sub'}`}>VC</button>
              <button onClick={() => tap(id)} aria-label="Remove" className="grid h-8 w-7 place-items-center text-mute hover:text-red"><X size={15} /></button></div>; })
            : <p className="p-3 text-[12.5px] text-mute">No players picked yet — tap players on the left.</p>}</div>
          {S.R.subs > 0 && <><div className="mb-1.5 mt-3 text-[12px] font-semibold text-sub">🔁 Subs <span className="font-normal text-mute">· 1 from each team · come in if a starter doesn’t play</span></div>
            <div className="card divide-y divide-line/60">{[0, 1].map(i => { const id = d.subs[i];
              return id ? <div key={i} className="flex items-center gap-2.5 px-3 py-2"><span className="rounded bg-blue px-1.5 text-[11px] font-bold text-white">S{i + 1}</span><Avatar2 p={ix.player[id]} size={30} /><b className="min-w-0 flex-1 truncate text-[13px]">{pname(ix, id)} <span className="text-[10.5px] font-normal text-mute">{ix.player[id]?.code}</span></b>
                {i === 1 && <button onClick={() => setD({ ...d, subs: [d.subs[1], d.subs[0]] })} className="text-[11.5px] text-sub">↑ Sub 1</button>}<button onClick={() => tap(id)} className="grid h-8 w-7 place-items-center text-mute hover:text-red"><X size={15} /></button></div>
                : <div key={i} className="px-3 py-2.5 text-[12px] text-mute">Sub {i + 1} — {d.players.length < S.R.size ? `pick your ${S.R.size} first` : 'tap a player on the left'}</div>; })}</div></>}
        </Section>
        {d.players.length > 0 && <Pitch ix={ix} feed={feed} m={m} row={{ players: d.players, subs: d.subs, captain: d.c, vice: d.vc }} label={`Team ${no}${saved && !dirty ? ' · saved ✓' : ''}`} />}
        {saved && !dirty && <a className="btn-ghost w-full" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(share)}`}><Share2 size={16} /> Challenge friends on WhatsApp</a>}
        {saved && !dirty && <p className="text-center text-[11.5px] text-mute">Your players stay secret until the match starts.</p>}
      </div>
    </div>
    {code && <div className="card card-pad border-gold/50 bg-gold/10 text-[13px]">🤝 You were challenged! Code <b className="tracking-widest text-gold">{code}</b> — {mine.length ? 'type it in “Have a code?” below to join.' : 'save your team above, then type the code in “Have a code?” below.'}</div>}
    <Battles G={G} m={m} teams={mine} initCode={code} />
  </div>;
}

function Pitch({ ix, feed, m, row, label, pts }: { ix: any; feed: any; m: PMatch; row: { players: string[]; subs?: string[]; captain: string; vice: string }; label: string; pts?: ReturnType<typeof fantasyDetail> | null }) {
  const each: Record<string, any> = pts ? Object.fromEntries(pts.each.map(x => [x.id, x])) : {};
  const shown = row.players.map(id => { const e = pts?.each.find(x => x.for === id); return e ? e.id : id; });
  const groups = ['Batters', 'All-rounders', 'Bowlers'].map(g => [g, shown.filter(id => roleOf(feed, id) === g)] as const).filter(([, l]) => l.length);
  const card = (id: string, sub?: number) => { const p = ix.player[id], e = each[id], a = p?.team === m.team_a;
    return <div key={id} className="flex w-[76px] flex-col items-center text-center">
      <div className="relative"><Avatar2 p={p} size={46} />{id === row.captain && !sub ? <i className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-gold text-[10px] font-bold not-italic text-[#14100a]">C</i> : id === row.vice && !sub ? <i className="absolute -right-1 -top-1 grid h-5 w-6 place-items-center rounded-full bg-white text-[9px] font-bold not-italic text-[#14100a]">VC</i> : sub ? <i className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-blue text-[10px] font-bold not-italic text-white">S{sub}</i> : null}</div>
      <b className={`mt-1 w-full truncate rounded px-1 text-[10.5px] ${a ? 'bg-white text-[#14100a]' : 'bg-[#14100a] text-white'}`}>{pname(ix, id)}</b>
      <small className="text-[10.5px] font-semibold text-white/90">{e ? `${e.pts} pts${e.for ? ' (sub)' : ''}` : pts ? (sub ? 'not needed' : '0 pts') : p?.code}</small></div>; };
  return <div className="overflow-hidden rounded-2xl border border-line">
    <div className="flex items-center justify-between bg-card2 px-3 py-2 text-[12px]"><b>{label}</b><span className="text-mute">{tcode(ix, m.team_a)} <i className="inline-block h-2 w-2 rounded-full bg-white" /> v <i className="inline-block h-2 w-2 rounded-full bg-[#14100a] ring-1 ring-white/40" /> {tcode(ix, m.team_b)}</span></div>
    <div className="relative space-y-3 bg-[radial-gradient(ellipse_at_center,#2f8a3e_0%,#1d6a2c_55%,#14501f_100%)] px-2 py-4">
      <span className="absolute left-1/2 top-1/2 h-[60%] w-10 -translate-x-1/2 -translate-y-1/2 rounded bg-[#c9b37a]/35" aria-hidden />
      {groups.map(([g, l]) => <div key={g} className="relative"><div className="mb-1 text-center text-[9.5px] font-bold uppercase tracking-[.18em] text-white/70">{g}</div><div className="flex flex-wrap justify-center gap-1.5">{l.map(id => card(id))}</div></div>)}
    </div>
    {(row.subs || []).length > 0 && <div className="flex items-center justify-center gap-2 bg-card2 px-2 py-2"><span className="text-[10px] font-bold uppercase tracking-wider text-mute">Subs</span>{row.subs!.filter(id => !shown.includes(id)).map((id) => card(id, row.subs!.indexOf(id) + 1))}</div>}
    {pts && <div className="flex items-baseline justify-center gap-2 bg-card2 py-2"><b className="score text-[26px] text-gold">{pts.total}</b><span className="text-[12px] text-mute">total points</span></div>}
  </div>;
}

function Finished({ M, G, mine, feed }: { M: Model; G: Games; mine: MyTeam[]; feed: any }) {
  const [cts, setCts] = useState<CMine[]>([]); useEffect(() => { ct.mine().then(setCts).catch(() => { }); }, []);
  const ms = G.ms.filter(m => !isOpen(m) && mine.some(t => t.match_id === m.match_id)).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  if (!ms.length) return <Empty title="No past teams yet">Your teams show here with their points once the match is played.</Empty>;
  return <div className="grid gap-4 md:grid-cols-2">{ms.map(m => mine.filter(t => t.match_id === m.match_id).sort((a, b) => a.team_no - b.team_no).map(t => <PastTeam key={m.match_id + t.team_no} M={M} G={G} m={m} t={t} feed={feed} many={mine.filter(x => x.match_id === m.match_id).length > 1} cts={t.team_no === Math.min(...mine.filter(x => x.match_id === m.match_id).map(x => x.team_no)) ? cts : []} />))}</div>;
}
function PastTeam({ G, m, t, feed, many, cts }: { M: Model; G: Games; m: PMatch; t: MyTeam; feed: any; many: boolean; cts: CMine[] }) {
  const ix = G.ix, r = ix.result[m.match_id], pts = r ? fantasyDetail(ix, t, r) : null, [open, setOpen] = useState(false);
  const row = { players: t.players, subs: t.subs, captain: t.captain, vice: t.vice };
  const share = `⭐ My LCL fantasy team · ${tcode(ix, m.team_a)} v ${tcode(ix, m.team_b)}${pts ? ` · ${pts.total} points` : ''}\n` + t.players.map(id => { const e = pts?.each.find(x => x.id === id); return `• ${pname(ix, id)}${id === t.captain ? ' (C)' : id === t.vice ? ' (VC)' : ''}${e ? ` – ${e.pts}` : ''}`; }).join('\n') + '\n\n👉 https://lcl-league.github.io/lcl-league/';
  return <article className="card card-pad space-y-3">
    <div className="flex items-center justify-between text-[12.5px]"><b>{tcode(ix, m.team_a)} v {tcode(ix, m.team_b)} <span className="font-normal text-mute">· {dfmt(m.starts_at.slice(0, 10), false)}</span></b><span>{pts ? <b className="text-gold">{pts.total} pts</b> : <span className="text-mute">Points after the scorecard</span>}</span></div>
    <Pitch ix={ix} feed={feed} m={m} row={row} pts={pts} label={`Your team${many ? ' ' + t.team_no : ''}`} />
    <BattleResults G={G} m={m} mine={cts} />
    <div className="flex items-center gap-2"><a className="btn-ghost btn-sm" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(share)}`}><Share2 size={14} /> Share</a>
      {r && <button className="ml-auto flex items-center gap-1 text-[12.5px] font-semibold text-sub" onClick={() => setOpen(!open)}>Score details <ChevronDown size={14} className={open ? 'rotate-180' : ''} /></button>}</div>
    {open && r && <div className="divide-y divide-line/50 text-[12.5px]">{[...t.players, ...t.subs].map((id, k) => { const e = pts!.each.find(x => x.id === id), ln = (r as any).lines?.[id], isSub = k >= t.players.length, rep = pts!.each.find(x => x.for === id);
      return <div key={id} className="flex items-center justify-between gap-2 py-1.5"><span className="min-w-0 truncate">{pname(ix, id)}{id === t.captain ? ' (C)' : id === t.vice ? ' (VC)' : ''}{isSub ? ` · Sub ${k - t.players.length + 1}` : ''}{ln && <span className="text-mute"> {ln.r != null ? `${ln.r}(${ln.b})` : ''}{ln.w != null ? ` ${ln.w}/${ln.rc}` : ''}</span>}</span>
        <span className="shrink-0">{e ? <b>{e.pts}{e.m !== 1 && <span className="font-normal text-mute"> ({e.base}×{e.m})</span>}</b> : isSub ? <span className="text-mute">not needed</span> : <span className="text-mute">didn’t play{rep ? ` → ${pname(ix, rep.id)}` : ''}</span>}</span></div>; })}</div>}
  </article>;
}

function Gold() {
  useTick();
  const [w, setW] = useState<Wallet | null | undefined>(undefined), [log, setLog] = useState<any[]>([]), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const [pools, setPools] = useState<Pool[] | null>(null), [wins, setWins] = useState<any[]>([]), [fans, setFans] = useState<{ id: string; rows: any[] } | null>(null);
  useEffect(() => { (async () => { const got = await rewards.claim().catch(() => 0); if (got) setMsg(`🎁 +${c4(got)} gold from a reward pool!`); fx.wallet().then(setW); fx.coinLog().then(setLog).catch(() => { }); })();
    rewards.pools().then(setPools).catch(() => setPools(null)); rewards.feed().then(setWins).catch(() => { }); }, []);
  if (w === undefined) return <Loading />;
  if (!w) return <Empty title="Gold coins are not open yet" />;
  const mn = mineNow(w);
  const claim = async () => { setBusy(true); setMsg(''); try { const r = await fx.claim(); if (r) { setW(r); setMsg(`⛏ +${c4(r.bonus || 0)} gold claimed! Mining starts again now.`); fx.coinLog().then(setLog).catch(() => { }); } } catch (e: any) { setMsg(e.message); } setBusy(false); };
  return <div className="space-y-4">
    <div className="card overflow-hidden"><div className="bg-gradient-to-br from-gold/25 to-transparent p-5 text-center">
      <div className="text-[12px] font-bold uppercase tracking-[.16em] text-gold">Your gold</div>
      <div className="score mt-1 text-[48px] leading-none">🪙 {c4(w.coins)}</div>
      {w.diamonds ? <div className="mt-1 text-[13px] text-sub">💎 {w.diamonds} diamonds</div> : null}
    </div>
      {mn && <div className="space-y-2 border-t border-line p-4">
        <div><b className="text-[14px]">⛏ Gold mining</b><div className="text-[12px] text-mute">+{c4(mn.rate)} every hour · your mine stores up to {c4(mn.cap)}</div></div>
        <div className="h-2.5 overflow-hidden rounded-full bg-card2"><i className="block h-full rounded-full bg-gradient-to-r from-gold to-[#ffe48a]" style={{ width: (mn.got / mn.cap * 100).toFixed(1) + '%' }} /></div>
        <div className="flex items-center justify-between text-[12.5px]"><span><b className="text-gold">{c4(mn.got)}</b> stored</span><span className="text-mute">{mn.full ? 'Full — claim to keep mining' : `next +${c4(mn.rate)} in ${hms(mn.next)}`}</span></div>
        <button className="btn-gold w-full" disabled={busy || mn.got <= 0} onClick={claim}>{busy ? 'Claiming…' : mn.got > 0 ? `⛏ Claim ${c4(mn.got)} gold` : 'Mining…'}</button>
        {msg && <p className="text-center text-[12.5px] text-gold">{msg}</p>}
      </div>}
    </div>
    <p className="text-center text-[11.5px] text-mute">Gold coins are free and just for fun — they have no cash value. Use them to enter gold battles with your fantasy teams.</p>
    {pools && <Pools pools={pools} fans={fans} showFans={async (id) => setFans(fans?.id === id ? null : { id, rows: await rewards.fans(id).catch(() => []) })} />}
    {wins.length > 0 && <Section title="🏅 Recent winners · last 12 hours"><div className="card divide-y divide-line/60">{wins.map((f, i) => <div key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]"><span className="min-w-0 truncate">✅ <b>{f.name}</b> · {REASON[f.reason] || f.reason}</span><b className="text-pitch">+🪙{c4(f.amount)}</b></div>)}</div></Section>}
    {log.length > 0 && <Section title="History"><div className="card divide-y divide-line/60">{log.slice(0, 20).map((r, i) => <div key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]"><span className="min-w-0 truncate">{REASON[r.reason] || r.reason}{r.code && <span className="text-mute"> · {r.code}</span>}</span><b className={r.delta > 0 ? 'text-pitch' : 'text-red'}>{r.delta > 0 ? '+' : ''}{c4(r.delta)}</b></div>)}</div></Section>}
    <p className="text-center text-[12px]"><Link to="/play?tab=board" className="link">See the gold coins leaderboard</Link></p>
  </div>;
}

const POOL_ST: Record<string, [string, string]> = { open: ['🟢', 'Collecting fans now'], waiting: ['⏳', 'Closed · paying soon'], paying: ['✅', 'Paying now'], upcoming: ['📅', 'Upcoming'], season: ['🏆', 'After the season final'] };
const day = (d?: string) => d ? new Date(d + 'T12:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' }) : '';
function Pools({ pools, fans, showFans }: { pools: Pool[]; fans: { id: string; rows: any[] } | null; showFans: (id: string) => void }) {
  const list = pools.filter(p => p.kind !== 'template' && p.enabled && p.kind !== 'leaderboard');
  const live = list.filter(p => ['open', 'waiting', 'paying'].includes(p.status)), up = list.filter(p => p.status === 'upcoming' || p.status === 'season');
  const card = (p: Pool) => { const [ic, stt] = POOL_ST[p.status] || ['', p.status], amt = +p.amount, ent = +p.entries || 0, me = +p.my_entries || 0;
    return <div key={p.id} className="card p-3">
      <div className="flex items-baseline justify-between gap-2"><b className="text-[14px]">{p.title}</b><b className="text-gold">🪙{c4(amt)}</b></div>
      <div className="mt-0.5 text-[12px] text-sub">{ic} {stt}{p.start_day ? ` · ${p.start_day === p.end_day ? `log in on ${day(p.start_day)}` : `log in ${day(p.start_day)} – ${day(p.end_day)}`}` : ''}{p.pay_day ? ` · paid from ${day(p.pay_day)}` : ''}</div>
      {p.note && <p className="mt-1 text-[11.5px] text-mute">{p.note}</p>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px]"><span className="text-mute">👥 {p.fans} fan{p.fans === 1 ? '' : 's'} · {ent} entr{ent === 1 ? 'y' : 'ies'}{p.weighted ? ' (1 per login day)' : ''}</span>
        <span className="font-semibold text-gold">{p.my_paid != null ? `✅ You got 🪙${c4(p.my_paid)}` : me ? `${p.status === 'paying' ? 'Your share' : 'Projected'}: 🪙${c4(p.my_projected)}` : p.status === 'open' || p.status === 'upcoming' ? <span className="font-normal text-mute">Log in during the dates to be eligible</span> : ''}</span></div>
      {ent > 0 && <button className="mt-1.5 text-[11.5px] font-semibold text-sub underline" onClick={() => showFans(p.id)}>{fans?.id === p.id ? 'Hide fans' : 'See eligible fans'}</button>}
      {fans?.id === p.id && <div className="mt-1.5 divide-y divide-line/40 text-[12px]">{fans.rows.map((r, i) => <div key={i} className="flex justify-between py-1"><span>{r.name}</span><span className="text-mute">{r.entries} entr{r.entries === 1 ? 'y' : 'ies'}{r.paid != null ? ` · paid 🪙${c4(r.paid)}` : ''}</span></div>)}</div>}
    </div>; };
  return <>
    <Link to="/spend" className="card flex items-center gap-3 border-gold/50 bg-gold/10 p-3 hover:border-gold"><span className="text-[26px]">🛍️</span><span className="min-w-0 flex-1"><b className="block text-[14px]">Spend your Gold</b><span className="block text-[12px] text-sub">Back your team on the support meter · profile frames, titles and name colours</span></span><span className="text-[12px] font-bold text-gold">Open ›</span></Link>
    <Section title="🎁 Reward pools"><p className="mb-2 text-[12px] text-sub">Each pool is shared by the fans who log in during its dates. Your share = pool × your entries ÷ all entries, added automatically the next time you open the site.</p>
      <div className="space-y-2">{live.length ? live.map(card) : <p className="text-[12.5px] text-mute">No pool is collecting right now.</p>}</div></Section>
    {up.length > 0 && <Section title="📅 Upcoming rewards"><div className="space-y-2">{up.map(card)}</div><p className="mt-2 text-[11.5px] text-mute">🎂💍 Every member birthday and wedding anniversary also gets its own pool: log in that day and your share arrives the next day.</p></Section>}
  </>;
}
