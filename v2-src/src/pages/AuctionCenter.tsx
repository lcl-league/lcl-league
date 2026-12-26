import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Gavel, Plus } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { pct, rehearse, auctionApi, type AListItem } from '../lib/auction';
import { Empty, Loading, PageHead } from '../components/ui';
import { AuctionEditor } from '../components/AuctionAdmin';

// LCL Auction Center: every auction (live, upcoming, practice, finished). Admins create new ones here.
const when = (iso: string | null) => iso ? new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Date to be announced';

export function AuctionNew() {
  const nav = useNavigate(); const { isAdmin } = useAuth();
  if (!isAdmin) return <Empty title="Admins only" icon="🔒" />;
  return <div className="space-y-4"><PageHead eyebrow="Auction Center · admins" title="New auction" sub="Choose the teams and their captains, the players, the money and the timer. You can change everything until the auction starts." />
    <AuctionEditor onSaved={id => nav(`/auction-center/${id}?tab=admin`)} /></div>;
}

export default function AuctionCenter() {
  const { session, isAdmin } = useAuth();
  const [L, setL] = useState<AListItem[] | null | undefined>(null);
  useEffect(() => { if (!session) return; auctionApi.list().then(setL); const t = setInterval(() => auctionApi.list().then(setL), 15000); return () => clearInterval(t); }, [session]);
  const head = <PageHead eyebrow="LCL" title="Auction Center" sub="Live player auctions: captains bid from their phones, admins run the show, and everyone watches every bid live.">
    {isAdmin && <Link to="/auction-center/new" className="btn-gold"><Plus size={16} /> New auction</Link>}</PageHead>;
  if (!session) return <div className="space-y-4">{head}<Empty title="Sign in to watch auctions" icon="🔨"><Link to="/account" className="btn-gold mt-3">Sign in</Link></Empty></div>;
  if (L === null) return <div className="space-y-4">{head}<Loading /></div>;
  if (L === undefined) return <div className="space-y-4">{head}<Empty title="Auction Center is being set up" icon="🔨">{isAdmin ? 'Run supabase/auction.sql in Supabase to turn it on.' : 'Check back soon.'}</Empty></div>;
  const live = L.filter(x => x.status === 'live'), up = L.filter(x => x.status === 'waiting' || x.status === 'draft'), done = L.filter(x => x.status === 'completed');
  const Row = ({ x }: { x: AListItem }) => <Link to={`/auction-center/${x.id}`} className={`card flex items-center gap-3 p-4 transition hover:border-gold/60 ${x.status === 'live' ? 'border-red/50' : ''}`}>
    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold"><Gavel size={22} /></span>
    <span className="min-w-0 flex-1"><b className="block truncate text-[16px]">{x.name}</b>
      <span className="block text-[12.5px] text-sub">{x.mode === 'mock' ? '🧪 Practice · ' : ''}{x.status === 'draft' ? 'Being set up (admins only) · ' : ''}{when(x.starts_at)} · {x.teams} teams · {x.players} players{x.status === 'completed' ? ` · ${x.sold} sold` : ''}</span>
      {x.my_team && <span className="mt-0.5 block text-[12.5px] font-bold text-pitch">You bid for {x.my_team}</span>}</span>
    {x.status === 'live' ? <span className="rounded-full bg-red px-3 py-1 text-[12px] font-bold text-white">{x.paused ? 'PAUSED' : '● LIVE'}</span> : x.status === 'waiting' ? <span className="rounded-full bg-gold/20 px-3 py-1 text-[12px] font-bold text-gold">Waiting room</span> : null}
  </Link>;
  return <div className="space-y-5">
    {head}
    {live.map(x => <Link key={x.id} to={`/auction-center/${x.id}`} className="block rounded-3xl border-2 border-red/60 bg-[linear-gradient(160deg,#3a1020,#0b1328)] p-5 text-center shadow-xl">
      <div className="text-[12px] font-bold uppercase tracking-[.3em] text-red">● Live now</div><div className="mt-1 font-disp text-[30px] font-extrabold uppercase">{x.name}</div>
      <span className="btn-gold mt-3 inline-flex">{x.my_team ? `Bid for ${x.my_team}` : 'Watch live auction'}</span></Link>)}
    <Link to="/auction-center/training" className="card flex items-center gap-3 p-4 transition hover:border-gold/60"><span className="text-[28px]">🎯</span>
      <span className="min-w-0 flex-1"><b className="block">Captain training</b><span className="block text-[12.5px] text-sub">Practise BID and LEAVE BID on your own phone against computer teams — any time, nothing is saved.</span></span><span className="btn-ghost btn-sm">Start</span></Link>
    {up.length > 0 && <section className="space-y-2"><div className="eyebrow">Upcoming</div>{up.map(x => <Row key={x.id} x={x} />)}</section>}
    {done.length > 0 && <section className="space-y-2"><div className="eyebrow">Results & history</div>{done.map(x => <Row key={x.id} x={x} />)}</section>}
    {isAdmin && L.length > 0 && <AuctionRehearsal list={L} />}
    {!L.length && <Empty title="No auctions yet" icon="🔨">{isAdmin ? 'Create the first one with New auction. Try a practice auction first so captains learn BID and LEAVE BID.' : 'The next auction will appear here.'}</Empty>}
    <div className="card card-pad"><div className="eyebrow">How it works</div><ul className="mt-2 grid gap-1.5 text-[13.5px] text-sub sm:grid-cols-2">
      <li>📱 Captains chosen by the admins bid from their phones with two buttons: <b className="text-ink">BID</b> and <b className="text-ink">LEAVE BID</b>.</li>
      <li>💰 Every bid adds a fixed amount — nobody types a price. Budgets and squad sizes are checked by the server.</li>
      <li>⏱️ The countdown restarts after every bid. When it runs out, the player is SOLD to the highest bid (or UNSOLD).</li>
      <li>📺 Members watch live; the TV screen is made for a big screen or projector.</li>
      <li>🧪 Practice auctions let captains learn — they never change official results.</li>
      <li>📜 Every bid and every admin action is recorded and can be exported.</li>
    </ul></div>
  </div>;
}

// admins: can the server take N people watching an auction at once? (reads only — no bids, nothing changes)
function AuctionRehearsal({ list }: { list: AListItem[] }) {
  const [n, setN] = useState(150), [r, setR] = useState<{ done: number; err: number; lat: number[]; rps: number; run: boolean } | null>(null), [e, setE] = useState('');
  const liveNow = list.some(x => x.status === 'live'), target = list.find(x => x.status === 'completed') || list[0];
  const go = async () => { setE(''); try { await rehearse(target.id, n, setR); } catch (x: any) { setE(x.message); } };
  return <div className="card card-pad"><div className="eyebrow">🧪 Admins · Auction rehearsal</div>
    <p className="mt-1 text-[12.5px] text-sub">Simulates many people watching “{target.name}” for 60 seconds from this device — the same requests their phones make (picture, time checks, “I’m here”). No bids, nothing changes. Never during a live auction.</p>
    <div className="mt-2 flex flex-wrap items-center gap-2"><select className="input !w-auto" value={n} onChange={x => setN(+x.target.value)} disabled={r?.run}>{[50, 100, 150, 200].map(x => <option key={x} value={x}>{x} watchers</option>)}</select>
      <button className="btn-ghost" disabled={r?.run || liveNow} onClick={go}>{r?.run ? 'Running…' : liveNow ? 'Not during a live auction' : 'Start rehearsal'}</button></div>
    {e && <p className="mt-2 text-[13px] text-red">{e}</p>}
    {r && <div className="mt-2 grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-5">{([['Requests', r.done], ['Per second', r.rps], ['Errors', r.err], ['Typical', pct(r.lat, 0.5) + ' ms'], ['Slowest 5%', pct(r.lat, 0.95) + ' ms']] as const).map(([l, v]) => <div key={l} className="rounded-xl bg-card2 p-2 text-center"><div className="text-[11px] uppercase text-mute">{l}</div><b className={l === 'Errors' && r.err ? 'text-red' : ''}>{v}</b></div>)}</div>}
    {r && !r.run && <p className={`mt-2 text-[13px] font-semibold ${r.err === 0 && pct(r.lat, 0.95) < 2000 ? 'text-pitch' : 'text-red'}`}>{r.err === 0 && pct(r.lat, 0.95) < 2000 ? `✓ ${n} watchers: fine — 95% of requests answered within ${pct(r.lat, 0.95)} ms.` : `⚠ ${n} watchers: ${r.err} errors, slowest 5% took ${pct(r.lat, 0.95)} ms.`}</p>}
  </div>;
}
