import { useEffect, useMemo, useState } from 'react';
import { Share2 } from 'lucide-react';
import { C_NAMES, c4, ct, fantasyDetail, feeFor, fx, payout, pname, teamCap, TIERS, tcode, type CMine, type CStatus, type Games, type MyTeam, type PMatch } from '../lib/games';

// Gold battles and private challenges for one match. Joining, leaving and payouts all run in the database.
const MAX_MINE = 4, MAX_SETS = 10;
const SITE = 'https://lcl-league.github.io/lcl-league/';

export default function Battles({ G, m, teams, initCode = '' }: { G: Games; m: PMatch; teams: MyTeam[]; initCode?: string }) {
  const [st, setSt] = useState<CStatus[] | null>(null), [mine, setMine] = useState<CMine[]>([]), [coins, setCoins] = useState(0), [err, setErr] = useState('');
  const [busy, setBusy] = useState(''), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [n, setN] = useState(0);
  const [tsel, setTsel] = useState<Record<number, number>>({}), [code, setCode] = useState(initCode), [chSize, setChSize] = useState(0), [chFee, setChFee] = useState(0);
  const nos = teams.map(t => t.team_no).sort(), [play, setPlay] = useState(nos[0] || 1);
  useEffect(() => { if (!nos.includes(play) && nos.length) setPlay(nos[0]); }, [nos.join()]);
  useEffect(() => { let dead = false;
    Promise.all([ct.status(m.match_id), ct.mine(), fx.wallet()]).then(([a, b, w]) => { if (dead) return; setSt(a); setMine(b.filter(x => x.match_id === m.match_id)); setCoins(w ? +w.coins : 0); })
      .catch(e => { if (!dead) setErr(/function|schema cache|does not exist/i.test(e.message) ? 'Battles open soon.' : e.message); });
    return () => { dead = true; }; }, [m.match_id, n]);
  const run = async (key: string, f: () => Promise<string | void>) => { setBusy(key); setMsg(null); try { const t = await f(); if (t) setMsg({ t }); } catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(''); setN(x => x + 1); };
  const memb = useMemo(() => { const o: Record<number, CMine[]> = {}; mine.forEach(r => { (o[r.contest_id] = o[r.contest_id] || []).push(r); }); return o; }, [mine]);
  const myTs = (id: number) => (memb[id] || []).filter(x => x.is_me).map(x => x.team_no || 1);
  const saved = teams.length > 0, mfee = feeFor(m);
  if (err) return <div className="card card-pad text-[13px] text-mute">{err}</div>;
  if (!st) return <div className="card card-pad text-[13px] text-mute">Loading battles…</div>;
  const bySize: Record<number, CStatus[]> = {}; st.forEach(r => { (bySize[r.size] = bySize[r.size] || []).push(r); });
  const pick = (sz: number) => { const rows = bySize[sz]; return rows.find(r => (r.fee ?? 0) === tsel[sz]) || rows.find(r => r.mine) || [...rows].filter(r => r.open_id && r.open_filled > 0).sort((a, b) => b.open_filled / b.size - a.open_filled / a.size || (b.fee || 0) - (a.fee || 0))[0] || rows[0]; };
  const pub = (sz: number, fee: number | null) => Object.entries(memb).filter(([, rows]) => !rows[0].is_private && rows[0].size === sz && (rows[0].fee || 0) === (fee || 0)).map(([id, rows]) => ({ id: +id, rows, no: rows[0].no, members: rows[0].members })).sort((a, b) => (a.no || 0) - (b.no || 0));
  const priv = Object.entries(memb).filter(([, rows]) => rows[0].is_private).map(([id, rows]) => ({ id: +id, rows, ...rows[0] }));
  const lcl = Object.values(memb).find(rows => rows[0].size === 100);
  const tag = (f: number) => f ? `🪙${f}` : 'Free';
  const Chip = ({ r }: { r: CMine }) => <span className={`rounded-full px-2 py-0.5 text-[11.5px] ${r.is_me ? 'bg-gold/20 font-semibold text-gold' : 'bg-card2 text-sub'}`}>{r.name}{r.is_me ? ' (you)' : ''}{(r.team_no || 1) > 1 ? ` T${r.team_no}` : ''}</span>;
  const MineRow = ({ c, size, fee, label }: { c: { id: number; rows: CMine[]; members: number }; size: number; fee: number; label: string }) => { const ts = myTs(c.id), fans = new Set(c.rows.map(x => x.who || x.name)).size;
    return <div className="mt-2 rounded-xl border border-gold/30 bg-gold/[.06] p-2.5">
      <div className="flex items-center justify-between gap-2 text-[12.5px]"><b>{label} {ts.map(t => <span key={t} className="ml-1 rounded bg-gold/20 px-1.5 text-[10.5px] text-gold">Team {t}</span>)}</b><span className={c.members >= size ? 'font-semibold text-pitch' : 'text-mute'}>{c.members >= size ? `Full ${c.members}/${size} ✓` : `${fans} fan${fans === 1 ? '' : 's'} · ${c.members}/${size}${fans >= 2 ? ' · ✓ eligible' : ' · needs 1 more fan'}`}</span></div>
      <div className="mt-1.5 flex flex-wrap gap-1">{c.rows.map((r, i) => <Chip key={i} r={r} />)}</div>
      <div className="mt-2 flex flex-wrap gap-3 text-[12px]">
        {c.members < size && ts.map(t => <button key={t} className="font-semibold text-red" disabled={!!busy} onClick={() => confirm(`Take Team ${t} out of ${label}?${fee ? ' Its entry comes back.' : ''}`) && run('lv' + c.id, async () => { const back = await ct.leave(c.id, ts.length > 1 ? t : null); return `Team ${t} left ${label}${back ? ` · 🪙${back} back` : ''}`; })}>{ts.length > 1 ? `Take out Team ${t}` : 'Leave'}{fee ? ' · coin back' : ''}</button>)}
        {teams.length > 1 && ts.length === 1 && play !== ts[0] && !ts.includes(play) && <button className="font-semibold text-sub" disabled={!!busy} onClick={() => run('sw' + c.id, async () => { await ct.switchTeam(c.id, play); return `Team ${play} now plays in ${label} ✓`; })}>⇄ Play Team {play} here instead</button>}
      </div></div>; };
  const Card = ({ sz }: { sz: number }) => { const r = pick(sz), f = +(r.fee ?? mfee) || 0, left = r.size - (r.open_filled || 0), full10 = !r.open_id && r.contests >= MAX_SETS, mineC = pub(sz, r.fee);
    const myIn = r.open_id ? myTs(r.open_id) : [], canAdd = r.in_open && myIn.length < teamCap(sz) && !myIn.includes(play);
    // the chosen team isn't in the open battle: it can join (the next open battle, or a new one, if it can't go in this one)
    const btn = !saved ? null : r.mine >= MAX_MINE ? <span className="text-[12px] font-semibold text-pitch">✓ Max 4</span>
      : r.in_open && myIn.includes(play) ? <span className="text-[12px] font-semibold text-pitch">✓ Team {play} in #{r.open_no}</span>
      : full10 ? <span className="text-[12px] text-mute">All full</span>
      : <button className={canAdd ? 'btn-ghost btn-sm' : 'btn-gold btn-sm'} disabled={!!busy || coins < f} onClick={() => run('j' + sz, async () => { await ct.join(m.match_id, sz, play, r.fee ?? null); return canAdd ? `Team ${play} added to the ${sz}-player battle ✓` : r.in_open ? `Team ${play} joined another ${sz}-player battle ✓ (your teams can't play each other in a 2-player battle)` : `You joined a ${sz}-player battle with Team ${play} ✓`; })}>{canAdd ? `+ Add Team ${play}` : r.in_open ? `+ Team ${play} in a new battle` : `Join${r.open_id ? ` #${r.open_no}` : ''}${teams.length > 1 ? ` with Team ${play}` : ''}`} · {tag(f)}</button>;
    return <div className={`card p-3 ${r.mine ? 'border-gold/50' : ''}`}>
      <div className="flex items-baseline justify-between gap-2"><b className="text-[14.5px]">{C_NAMES[sz]}</b><span className="text-[11.5px] text-mute">{sz} spots</span></div>
      {bySize[sz].length > 1 && <div className="mt-2 flex gap-1.5 overflow-x-auto no-scrollbar">{bySize[sz].map(x => { const on = x === r, fe = +(x.fee || 0);
        return <button key={fe} onClick={() => setTsel({ ...tsel, [sz]: fe })} className={`relative shrink-0 rounded-lg border px-2.5 py-1 text-center ${on ? 'border-gold bg-gold/15' : 'border-line bg-card2'}`}><b className="block text-[12.5px]">🪙{fe}</b><small className="block text-[10px] text-mute">🏆{c4(payout(sz, fe)[0]).replace(/\.?0+$/, '')}</small>{x.mine ? <i className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-pitch text-[9px] not-italic text-white">✓</i> : x.open_id && x.open_filled > 0 ? <i className="absolute -right-1 -top-1 rounded bg-red px-1 text-[9px] not-italic text-white">{x.open_filled}/{sz}</i> : null}</button>; })}</div>}
      <p className="mt-2 text-[11.5px] text-mute">Entry {tag(f)}{f ? ` · pool 🪙${c4(0.75 * sz * f)} if full · top ${Math.max(1, Math.floor(sz / 2))} paid` : ''}</p>
      {r.open_id ? <div className="mt-2 h-1.5 overflow-hidden rounded bg-card2"><i className="block h-full bg-gold" style={{ width: Math.round((r.open_filled || 0) / sz * 100) + '%' }} /></div> : null}
      <div className="mt-2 flex items-center justify-between gap-2"><span className={`text-[12px] ${r.open_id && left <= 1 ? 'font-semibold text-red' : 'text-sub'}`}>{full10 ? `All ${MAX_SETS} battles are full` : r.open_id ? `#${r.open_no}: ${r.open_filled}/${sz} joined · ${left} spot${left === 1 ? '' : 's'} left` : `Battle #${r.contests + 1} opens when you join`}</span>{btn}</div>
      <div className="mt-1 text-[10.5px] text-mute">{r.contests} of {MAX_SETS} battles started · you: {r.mine}/{MAX_MINE}</div>
      {mineC.map(c => <MineRow key={c.id} c={c} size={sz} fee={f} label={`#${c.no}`} />)}
    </div>; };
  const sizes = [2, 3, 5, 10].filter(s => bySize[s]?.length);
  const share = (c: { code: string | null; size: number; fee: number | null }) => `⚔️ I challenge you in LCL fantasy! ${tcode(G.ix, m.team_a)} v ${tcode(G.ix, m.team_b)}\nJoin my ${c.size}-player challenge with code *${c.code}*${c.fee ? ` (${c.fee} gold coin${c.fee === 1 ? '' : 's'} entry)` : ''} before the match starts 🔥\nNew here? You get 10 free gold coins when you sign up.\n\n👉 ${SITE}#/fantasy?join=${c.code}`;
  return <section className="space-y-3">
    <div className="flex items-center justify-between"><h2 className="score text-[22px] uppercase">⚔️ Gold battles</h2><span className="rounded-full bg-gold/15 px-3 py-1 text-[13px] font-bold text-gold">🪙 {c4(coins)}</span></div>
    {!saved ? <div className="card card-pad border-gold/40 text-[13px]"><b>Save your team first</b> — then you can join battles and challenges with it.</div> : <>
      <p className="text-[12px] text-sub">Your saved team plays in every battle. A battle plays with whoever joined by the lock — it needs at least <b className="text-ink">2 different fans</b> (otherwise everyone gets their coins back). <b className="text-ink">Prize pool = 75% of all entries</b>, and the <b className="text-ink">top half of the teams are paid</b>; tied teams share. Up to 4 of your teams per battle (each pays its entry), always leaving one spot for another fan.</p>
      {teams.length > 1 && <div className="sticky top-[calc(68px+var(--sat))] z-10 flex flex-wrap items-center gap-1.5 rounded-xl border border-gold/50 bg-card p-2.5 shadow-lg"><span className="text-[12.5px] font-bold text-gold">Which team joins?</span>{nos.map(t => <button key={t} onClick={() => setPlay(t)} className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold ${t === play ? 'border-gold bg-gold text-[#14100a]' : 'border-line bg-card2 text-sub'}`}>Team {t}</button>)}
        <span className="w-full text-[11px] text-mute">The Join buttons below use Team {play} · C {pname(G.ix, teams.find(t => t.team_no === play)?.captain)} · VC {pname(G.ix, teams.find(t => t.team_no === play)?.vice)}</span></div>}
    </>}
    {msg && <div className={`card p-2.5 text-center text-[13px] ${msg.bad ? 'text-red' : 'font-semibold text-gold'}`}>{msg.t}</div>}
    <div className={`card p-3 ${lcl ? 'border-gold/50' : ''}`}><div className="flex items-baseline justify-between"><b className="text-[14.5px]">👑 LCL Battle</b><span className="text-[11.5px] text-mute">Free</span></div>
      <p className="mt-1 text-[12px] text-sub">{lcl ? `You’re in · ${lcl[0].members} fan${lcl[0].members === 1 ? '' : 's'} so far` : 'Join any battle or challenge below and you’re in automatically — free.'}</p></div>
    {saved && <div className="grid gap-3 md:grid-cols-2">{sizes.map(sz => <Card key={sz} sz={sz} />)}</div>}

    <h3 className="score pt-2 text-[19px] uppercase">🤝 Challenge your friends</h3>
    <p className="text-[12px] text-sub">Make a private battle and send the code — only people with the code can join. Same rules and prizes.</p>
    {priv.map(c => { const ts = myTs(c.id), canAdd = c.members < c.size && ts.length < teamCap(c.size) && !ts.includes(play) && saved;
      return <div key={c.id} className="card p-3"><div className="flex items-center justify-between gap-2"><b className="text-[14px]">Code <span className="tracking-widest text-gold">{c.code}</span></b><span className="text-[11.5px] text-mute">{c.members}/{c.size} joined{c.fee ? ` · 🪙${c.fee}` : ''}</span></div>
        <div className="mt-1.5 flex flex-wrap gap-1">{c.rows.map((r, i) => <Chip key={i} r={r} />)}</div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2"><a className="btn-gold btn-sm" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(share(c))}`}><Share2 size={14} /> Send code</a>
          {canAdd && <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => run('ca' + c.id, async () => { await ct.joinCode(c.code!, play); return `Team ${play} added to challenge ${c.code} ✓`; })}>+ Add Team {play}{c.fee ? ` · 🪙${c.fee}` : ''}</button>}
          {c.members < c.size && ts.map(t => <button key={t} className="text-[12px] font-semibold text-red" disabled={!!busy} onClick={() => confirm(`Take Team ${t} out of challenge ${c.code}?`) && run('cl' + c.id, async () => { const back = await ct.leave(c.id, ts.length > 1 ? t : null); return `Left challenge ${c.code}${back ? ` · 🪙${back} back` : ''}`; })}>{ts.length > 1 ? `Take out T${t}` : 'Leave'}</button>)}
        </div></div>; })}
    {saved && <div className="card space-y-2.5 p-3">
      <b className="block text-[13.5px]">Create a challenge</b>
      <div className="flex flex-wrap gap-1.5">{(mfee ? [2, 3, 5, 10] : [3, 5, 10]).map(s => <button key={s} onClick={() => { setChSize(s); setChFee(mfee ? TIERS(s)[0] : 0); }} className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold ${chSize === s ? 'border-gold bg-gold/15' : 'border-line bg-card2'}`}>{s} players</button>)}</div>
      {chSize > 0 && mfee > 0 && <div className="flex flex-wrap gap-1.5">{TIERS(chSize).map(fe => <button key={fe} disabled={coins < fe} onClick={() => setChFee(fe)} className={`rounded-lg border px-2.5 py-1 text-[12px] disabled:opacity-40 ${chFee === fe ? 'border-gold bg-gold/15' : 'border-line bg-card2'}`}>🪙{fe} <span className="text-mute">· 🏆{c4(payout(chSize, fe)[0]).replace(/\.?0+$/, '')}</span></button>)}</div>}
      {chSize > 0 && <button className="btn-gold btn-sm" disabled={!!busy || coins < chFee} onClick={() => run('cn', async () => { const c = await ct.create(m.match_id, chSize, play, mfee ? chFee : null); setChSize(0); return `Challenge created: code ${c}. Tap “Send code” to share it!`; })}>Create {chSize}-player challenge · {tag(mfee ? chFee : 0)} · Team {play}</button>}
      <div className="flex gap-2 border-t border-line/60 pt-2.5"><input className="input h-10 min-w-0 flex-1 uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal" maxLength={8} placeholder="Have a code? e.g. 7KD3QX" value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
        <button className="btn-ghost btn-sm h-10" disabled={!code.trim() || !!busy} onClick={() => run('jc', async () => { await ct.joinCode(code.trim(), play); setCode(''); return 'You joined the challenge ✓'; })}>Join</button></div>
    </div>}
    {saved && coins < 1 && mfee > 0 && <p className="text-center text-[11.5px] text-mute">No gold coins left — claim your mined gold in the Gold tab.</p>}
    <p className="text-center text-[11px] text-mute">Gold coins are free and just for fun: they can’t be bought, sold or exchanged for money.</p>
  </section>;
}

// finished battles of one match: everyone's points and your place
export function BattleResults({ G, m, mine }: { G: Games; m: PMatch; mine: CMine[] }) {
  const rows = mine.filter(r => r.match_id === m.match_id); if (!rows.length) return null;
  const res = G.ix.result[m.match_id], byWho: Record<string, any> = {}; G.gf.filter(r => r.match_id === m.match_id).forEach(r => { byWho[r.who + '|' + (r.team_no || 1)] = r; });
  const groups: Record<number, { size: number; no: number | null; code: string | null; fee: number; members: number; settled?: boolean; rows: CMine[] }> = {};
  rows.forEach(r => { (groups[r.contest_id] = groups[r.contest_id] || { size: r.size, no: r.no, code: r.code, fee: r.fee || 0, members: r.members, settled: r.settled, rows: [] }).rows.push(r); });
  return <div className="space-y-2">{Object.entries(groups).map(([id, g]) => { const list = g.rows.map(r => { const t = byWho[r.who + '|' + (r.team_no || 1)]; return { ...r, pts: res && t ? fantasyDetail(G.ix, t, res).total : null }; }).sort((a, b) => (b.pts ?? -1) - (a.pts ?? -1));
    const me = list.findIndex(r => r.is_me), fans = new Set(g.rows.map(x => x.who)).size;
    const paid = g.fee && g.size !== 100 ? payout(g.members, g.fee) : [];
    return <div key={id} className="rounded-xl border border-line bg-card2/60 p-2.5">
      <div className="flex items-center justify-between gap-2 text-[12.5px]"><b>{g.code ? `🤝 Challenge ${g.code}` : `${C_NAMES[g.size] || 'Battle'}${g.no ? ` #${g.no}` : ''}${g.fee ? ` · 🪙${g.fee}` : ''}`}</b><span className="text-mute">{res && me >= 0 ? `You: #${me + 1} of ${list.length}` : 'Points after the scorecard'}</span></div>
      {g.fee > 0 && fans < 2 && g.size !== 100 && <p className="mt-1 text-[11.5px] text-mute">↩️ Fewer than 2 fans · entries refunded</p>}
      {res && paid.length > 0 && fans >= 2 && me >= 0 && <p className="mt-1 text-[11.5px] font-semibold text-gold">{me < paid.length ? `🏆 Top ${paid.length} paid · you’re in the prizes${g.settled ? '' : ' · paid shortly'}` : 'Better luck next match 🍀'}</p>}
      <div className="mt-1.5 divide-y divide-line/40">{list.map((r, i) => <div key={i} className={`flex justify-between py-1 text-[12px] ${r.is_me ? 'font-semibold text-gold' : ''}`}><span>{res ? `${i + 1}. ` : ''}{r.name}{(r.team_no || 1) > 1 ? ` T${r.team_no}` : ''}{r.is_me ? ' (you)' : ''}</span><span>{r.pts ?? '—'}</span></div>)}</div>
    </div>; })}</div>;
}
