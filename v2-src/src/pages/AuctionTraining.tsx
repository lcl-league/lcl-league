import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LCL, useData, type Model } from '../lib/data';
import { money, sounds, type AState, type ALot, type ABid, type ATeam } from '../lib/auction';
import { useT } from '../lib/auctioni18n';
import { PageHead, TeamBadge } from '../components/ui';
import { BidList, LiveStage, Result, TeamStrip } from './AuctionRoom';

// Captain training: a practice auction on your own phone against computer teams.
// Nothing is saved and nothing goes to the server — it is just for learning BID and LEAVE BID.
const tc = (s: string) => String(s || '').toLowerCase().replace(/\bgaints\b/g, 'giants').replace(/\b\w/g, c => c.toUpperCase());
type Sim = { teams: ATeam[]; lots: ALot[]; cur: number; bids: ABid[]; leaves: number[]; ends: number; last: AState['last']; closedAt: number | null; done: boolean; value: Record<number, number> };
const COUNT = 10, INC = 100, BASE = 1000, BUDGET = 10000, SQUAD = 5;

function quality(M: Model, key: string) {   // 0..1 from career runs and wickets per match
  try { const c: any = LCL.playerScopes(M, M.players.get(key)!).find((x: any) => x.kind === 'career')?.s; if (!c?.m) return 0.3; return Math.min(1, (c.r / c.m) / 30 * 0.6 + (c.w / c.m) / 1.5 * 0.6); } catch { return 0.3; }
}

export default function AuctionTraining() {
  const { M, s09 } = useData(); const T = useT();
  const teamsAll: { code: string; name: string }[] = (s09?.teams || []).map((t: any) => ({ code: t.code, name: tc(t.name) }));
  const [mine, setMine] = useState(''), [sim, setSim] = useState<Sim | null>(null), [now, setNow] = useState(Date.now()), [ask, setAsk] = useState(false), [msg, setMsg] = useState('');
  const simRef = useRef<Sim | null>(null); simRef.current = sim;
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, []);
  const start = () => {
    if (!M) return;
    const others = teamsAll.filter(t => t.code !== mine).sort(() => Math.random() - 0.5).slice(0, 3), pick = [teamsAll.find(t => t.code === mine)!, ...others];
    const teams: ATeam[] = pick.map((t, i) => ({ id: i + 1, code: t.code, name: t.name, budget: BUDGET, spent: 0, left: BUDGET, players: 0, max_bid: BUDGET, captains: [{ user_id: i ? 'bot' + i : 'me', name: i ? 'Computer' : 'You', online: true }] }));
    const pool: any[] = []; M.players.forEach((p: any) => { if ((p.matches?.length || 0) >= 25) pool.push(p); });
    const chosen = pool.sort(() => Math.random() - 0.5).slice(0, COUNT);
    const lots: ALot[] = chosen.map((p, i) => ({ id: i + 1, ord: i + 1, round: 1, player_key: p.key, name: p.name, photo: null, note: null, base_price: BASE, status: 'pending', price: null, team_id: null, ends_at: null, closed_at: null }));
    const value: Record<number, number> = {}; lots.forEach(l => { value[l.id] = BASE * (1 + quality(M, l.player_key!) * 3.2 * (0.6 + Math.random() * 0.8)); });
    lots[0].status = 'live';
    setSim({ teams, lots, cur: 0, bids: [], leaves: [], ends: Date.now() + 10000, last: null, closedAt: null, done: false, value }); setMsg('');
  };
  const st: AState | null = useMemo(() => { if (!sim) return null; const lot = sim.lots[sim.cur];
    return { server_now: new Date().toISOString(), rev: 0, me: { team_id: 1, admin: false },
      auction: { id: 0, name: 'Captain training', mode: 'mock', status: sim.done ? 'completed' : 'live', paused: false, paused_left_ms: null, starts_at: null, unit: 'points', countdown_secs: 10, increment: INC, base_price: BASE, budget: BUDGET,
        max_squad: SQUAD, min_squad: 0, auto_next: true, announcement: null, announcement_at: null, lot_closed_at: sim.closedAt ? new Date(sim.closedAt).toISOString() : null, started_at: null, completed_at: null },
      lot: lot ? { ...lot, ends_at: lot.status === 'live' ? new Date(sim.ends).toISOString() : null } : null, leaves: sim.leaves, bids: sim.bids, last: sim.last,
      teams: sim.teams.map(t => ({ ...t, left: t.budget - t.spent, max_bid: t.players >= SQUAD ? 0 : t.budget - t.spent })),
      counts: { total: COUNT, sold: sim.lots.filter(l => l.status === 'sold').length, unsold: sim.lots.filter(l => l.status === 'unsold').length, pending: sim.lots.filter(l => l.status === 'pending').length, spent: sim.teams.reduce((a, t) => a + t.spent, 0) },
      upcoming: sim.lots.filter(l => l.status === 'pending').slice(0, 5).map(l => ({ id: l.id, name: l.name, base_price: l.base_price, player_key: l.player_key })), watching: 1 }; }, [sim, now]);

  const placeBid = (team: number) => setSim(x => { if (!x) return x; const lot = x.lots[x.cur]; if (!lot || lot.status !== 'live' || lot.team_id === team || x.leaves.includes(team)) return x;
    const amt = (lot.price ?? lot.base_price) + INC, t = x.teams.find(z => z.id === team)!; if (t.budget - t.spent < amt || t.players >= SQUAD) return x;
    const lots = x.lots.map((l, i) => i === x.cur ? { ...l, price: amt, team_id: team } : l);
    return { ...x, lots, bids: [{ id: Date.now() + team, team_id: team, amount: amt, at: new Date().toISOString(), cancelled: false, reason: null }, ...x.bids], ends: Date.now() + 10000 }; });
  // the computer teams, and the countdown
  useEffect(() => {
    const x = simRef.current; if (!x || x.done) return;
    const lot = x.lots[x.cur];
    if (lot?.status === 'live') {
      const others = x.teams.filter(t => t.id !== 1 && t.id !== lot.team_id && !x.leaves.includes(t.id) && t.players < SQUAD);
      if (Date.now() >= x.ends || x.teams.filter(t => t.id !== lot.team_id && !x.leaves.includes(t.id) && t.players < SQUAD).length === 0) {   // close
        const sold = lot.team_id != null;
        setSim(y => y && { ...y, lots: y.lots.map((l, i) => i === y.cur ? { ...l, status: sold ? 'sold' : 'unsold', closed_at: new Date().toISOString() } : l),
          teams: y.teams.map(t => t.id === lot.team_id ? { ...t, spent: t.spent + (lot.price || 0), players: t.players + 1 } : t),
          last: { id: lot.id, name: lot.name, player_key: lot.player_key, photo: null, status: sold ? 'sold' : 'unsold', price: lot.price, team_id: lot.team_id, closed_at: new Date().toISOString(), base_price: BASE }, closedAt: Date.now() });
        if (lot.team_id === 1) setMsg(`✅ You bought ${lot.name} for ${money(lot.price, 'points')}!`);
        return;
      }
      if (Math.random() < 0.22 && Date.now() < x.ends - 900) {   // a computer team thinks…
        const next = (lot.price ?? lot.base_price) + INC, bot = others[Math.floor(Math.random() * others.length)];
        if (bot) { if (next <= x.value[lot.id] * (0.85 + Math.random() * 0.3) && bot.budget - bot.spent >= next) { placeBid(bot.id); sounds.bid(); }
          else if (Math.random() < 0.5) setSim(y => y && { ...y, leaves: [...y.leaves, bot.id] }); }
      }
    } else if (x.closedAt && Date.now() - x.closedAt > 4500) {   // next player
      const nxt = x.lots.findIndex(l => l.status === 'pending');
      if (nxt < 0) setSim(y => y && { ...y, done: true });
      else setSim(y => y && { ...y, cur: nxt, lots: y.lots.map((l, i) => i === nxt ? { ...l, status: 'live' } : l), bids: [], leaves: [], ends: Date.now() + 10000, closedAt: null });
    }
  }, [now]);

  if (!M) return null;
  const head = <PageHead eyebrow="Auction Center · practice" title="Captain training" sub="Practise BID and LEAVE BID against three computer teams. Nothing is saved — try as often as you like." />;
  if (!sim || !st) return <div className="space-y-4">{head}
    <div className="card card-pad space-y-3"><b>Choose your team</b>
      <div className="flex flex-wrap gap-1.5">{teamsAll.map(t => <button key={t.code} onClick={() => setMine(t.code)} className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] ${mine === t.code ? 'border-gold bg-gold/15 font-bold' : 'border-line text-sub'}`}><TeamBadge t={t as any} size={22} />{t.code}</button>)}</div>
      <ul className="list-disc space-y-1 pl-5 text-[13px] text-sub"><li>{COUNT} LCL players come up one by one. Each starts at {money(BASE, 'points')}; every BID adds {INC}.</li><li>10 seconds after the last bid, the player is sold. LEAVE BID takes you out for that player only.</li><li>You have {money(BUDGET, 'points')} and room for {SQUAD} players. The computer teams bid more for better players.</li></ul>
      <button className="btn-gold" disabled={!mine} onClick={start}>Start training</button>
    </div>
    <Link to="/auction-center" className="text-[13px] text-sub underline">← Auction Center</Link></div>;
  const me = st.teams[0], lot = st.lot?.status === 'live' ? st.lot : null, lead = lot?.team_id === 1, out = !!lot && sim.leaves.includes(1);
  const next = lot ? (lot.price ?? lot.base_price) + INC : 0, can = !!lot && !lead && !out && me.left >= next && me.players < SQUAD;
  const left = lot ? Math.max(0, sim.ends - now) : 0;
  if (sim.done) { const my = sim.lots.filter(l => l.status === 'sold' && l.team_id === 1);
    return <div className="space-y-4">{head}<div className="card card-pad text-center"><div className="text-[12px] font-bold uppercase tracking-[.3em] text-gold">Training finished</div>
      <p className="mt-2 text-[15px]">You bought <b>{my.length}</b> players for <b className="text-gold">{money(me.spent, 'points')}</b>.</p>
      <ul className="mt-2 space-y-1 text-[13.5px]">{my.map(l => <li key={l.id}>{l.name} · <b className="text-gold">{money(l.price, '')}</b></li>)}</ul>
      <div className="mt-4 flex justify-center gap-2"><button className="btn-gold" onClick={start}>Play again</button><button className="btn-ghost" onClick={() => setSim(null)}>Change team</button></div></div>
      <TeamStrip s={st} compact /></div>; }
  return <div className="space-y-3 pb-4">{head}
    <LiveStage s={st} M={M} left={left} /><TeamStrip s={st} compact /><div className="card p-3"><div className="eyebrow mb-2">{T('Bidding history')}</div><BidList s={st} /></div>
    <div className="sticky bottom-[64px] z-30 -mx-3 border-t border-gold/40 bg-bg/95 px-3 pb-3 pt-2.5 backdrop-blur lg:bottom-0 lg:mx-0 lg:rounded-2xl lg:border">
      <div className="mb-2 flex items-center gap-2 text-[12.5px]"><TeamBadge t={me as any} size={24} /><b className="flex-1">Practice: {me.name}</b><span className="text-sub">{money(me.left, '')} left · {me.players}/{SQUAD}</span></div>
      {!lot ? <p className="rounded-xl bg-card2 p-3 text-center text-[14px] text-sub">{T('Waiting for the next player…')}</p>
        : out ? <div className="rounded-xl bg-red/15 p-3 text-center text-[17px] font-extrabold uppercase text-red">{T('Out of bidding')}<span className="block text-[12px] font-normal normal-case text-sub">{T('You can bid again on the next player.')}</span></div>
        : <div className="grid grid-cols-[1fr_auto] gap-2"><button disabled={!can} onClick={() => { placeBid(1); sounds.bid(); }} className={`h-16 rounded-2xl text-[20px] font-extrabold uppercase ${can ? 'bg-pitch text-white' : 'bg-card2 text-mute'}`}>{lead ? T('★ You lead') : me.players >= SQUAD ? 'Squad full' : me.left < next ? 'Not enough budget' : <>{T('BID')} {money(next, '')}</>}</button>
          <button disabled={lead} onClick={() => setAsk(true)} className={`h-16 rounded-2xl border-2 px-4 text-[14px] font-extrabold uppercase ${lead ? 'border-line text-mute' : 'border-red text-red'}`}>{T('Leave bid')}</button></div>}
      {lead && <p className="mt-1.5 text-center text-[12px] text-gold">You have the highest bid. You can't leave while you lead.</p>}
      {msg && <p className="mt-1.5 text-center text-[13px] font-semibold text-pitch">{msg}</p>}
    </div>
    {ask && lot && <div className="fixed inset-0 z-[131] grid place-items-center bg-black/70 p-4" onClick={() => setAsk(false)}><div className="w-full max-w-sm rounded-2xl border border-line bg-card p-5" onClick={e => e.stopPropagation()}>
      <div className="text-[18px] font-bold">Leave bidding for {lot.name}?</div><p className="mt-2 text-[14px] text-sub">You cannot bid again for this player.</p>
      <div className="mt-4 grid grid-cols-2 gap-2"><button className="btn-ghost h-12" onClick={() => setAsk(false)}>Stay in</button><button className="h-12 rounded-xl bg-red font-bold text-white" onClick={() => { setSim(y => y && { ...y, leaves: [...y.leaves, 1] }); setAsk(false); }}>Yes, leave</button></div></div></div>}
    <Result s={st} M={M} />
  </div>;
}
