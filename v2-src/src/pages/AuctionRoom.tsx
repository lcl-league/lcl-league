import { SponsorStrip } from '../components/Sponsors';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Download, Gavel, Loader2, Maximize, Mic, MicOff, Pause, Printer, Settings2, Share2, Star, Tv, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import { LCL, photoOf, useData, type Model } from '../lib/data';
import { useAuth } from '../lib/auth';
import { auctionApi, change, clientId, downloadCsv, money, nice, REACTS, say, sounds, useAuction, type ALot, type AState } from '../lib/auction';
import { awardsPoster, sharePng, soldPoster, squadPoster } from '../lib/auctionposter';
import { hasMlVoice, tr, useLang, useT, voiceLines } from '../lib/auctioni18n';
import { Empty, Loading, TeamBadge } from '../components/ui';
import { R } from '../lib/root';
import AuctionAdmin from '../components/AuctionAdmin';
import PurseBoard from '../components/PurseBoard';

// One auction: the live room (captains bid, members watch), the waiting room before it starts,
// the TV screen (?tv=1), the leaderboard, players and full history, and the closing ceremony.
const secs = (ms: number) => Math.ceil(ms / 1000);
const pl = (M: Model | null, key: string | null) => (M && key ? M.players.get(key) : null) || null;
function stats(M: Model | null, key: string | null) {
  const p = pl(M, key); if (!M || !p) return null;
  try { const c = LCL.playerScopes(M, p).find((s: any) => s.kind === 'career')?.s; if (!c) return null;
    return [['Matches', c.m], ['Runs', c.r], ['Best', c.hs != null ? `${c.hs}${c.hsNo ? '*' : ''}` : '–'], ['Strike rate', c.b ? (100 * c.r / c.b).toFixed(1) : '–'], ['Wickets', c.w], ['Economy', c.balls ? (c.rc / (c.balls / 6)).toFixed(2) : '–'], ['POTM', c.potm]] as [string, any][];
  } catch { return null; }
}
const team = (s: AState, id: number | null | undefined) => s.teams.find(t => t.id === id) || null;
const byCode = (s: AState, code: string | null | undefined) => s.teams.find(t => t.code === code) || null;
// a bidding war: the last 4 bids came quickly from just two teams taking turns
export function isWar(s: AState) { const b = s.bids.filter(x => !x.cancelled).slice(0, 4); if (b.length < 4) return false;
  const teams = new Set(b.map(x => x.team_id)); return teams.size === 2 && Date.parse(b[0].at) - Date.parse(b[3].at) < 15000; }
export function moment(price: number | null | undefined, base: number | null | undefined, inc: number) { if (!price || !base) return null; if (price <= base + inc) return 'Steal!'; if (price >= base * 3) return 'Big money!'; return null; }
// career totals for a player (for squad strength and awards)
export function careerOf(M: Model | null, key: string | null) { const p = pl(M, key); if (!M || !p) return null; try { return LCL.playerScopes(M, p).find((x: any) => x.kind === 'career')?.s || null; } catch { return null; } }
// a team crest that posters can copy
const Crest = ({ t, size }: { t: any; size: number }) => <span data-crest={t.code} className="inline-flex shrink-0"><TeamBadge t={t} size={size} /></span>;
const photoSrc = (M: Model | null, lot: { player_key: string | null; photo?: string | null }) => { const p = pl(M, lot.player_key); return lot.photo || (p && M ? photoOf(M, p) : null); };
async function sharePlayer(s: AState, M: Model | null, l: { name: string; player_key: string | null; photo?: string | null; price: number | null; team_id: number | null; note?: string | null; prev_price?: number | null; prev_unit?: string | null; retained?: boolean; rtm_used?: boolean }) {
  const t = team(s, l.team_id); if (!t || l.price == null) return;
  const b = await soldPoster({ auction: s.auction.name, name: l.name, photo: photoSrc(M, l), team: t.name, code: t.code, price: l.price, unit: s.auction.unit, note: l.note || undefined,
    change: change(l.price, l.prev_price, s.auction.unit, l.prev_unit), tag: l.retained ? 'RETAINED' : l.rtm_used ? 'SOLD · RTM' : 'SOLD!' });
  await sharePng(b, `${l.name} - sold.png`, `🔨 ${l.name} → ${t.name} for ${money(l.price, s.auction.unit)}`);
}

export function Photo({ M, lot, size }: { M: Model | null; lot: { player_key: string | null; name: string; photo?: string | null }; size: number }) {
  const p = pl(M, lot.player_key); const src = lot.photo || (p && M ? photoOf(M, p) : null);
  return src ? <img src={src} alt="" className="rounded-full object-cover ring-4 ring-gold/70 shadow-glow" style={{ width: size, height: size }} />
    : <span className="grid place-items-center rounded-full bg-card2 font-disp font-extrabold text-gold ring-4 ring-gold/50" style={{ width: size, height: size, fontSize: size / 3 }}>{lot.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()}</span>;
}

export function Timer({ left, total, paused, big }: { left: number; total: number; paused: boolean; big?: boolean }) {
  const s = secs(left), r = big ? 70 : 44, c = 2 * Math.PI * r, warn = !paused && s <= 5 && left > 0;
  return <div className={`relative grid place-items-center ${warn ? 'animate-pulse' : ''}`} style={{ width: r * 2 + 16, height: r * 2 + 16 }}>
    <svg width={r * 2 + 16} height={r * 2 + 16} className="-rotate-90"><circle cx={r + 8} cy={r + 8} r={r} stroke="rgb(255 255 255 / .1)" strokeWidth={big ? 12 : 8} fill="none" />
      <circle cx={r + 8} cy={r + 8} r={r} stroke={paused ? '#8aa0c0' : warn ? '#ef4444' : '#f5b942'} strokeWidth={big ? 12 : 8} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, left / (total * 1000)))} style={{ transition: 'stroke-dashoffset .2s linear' }} /></svg>
    <span className={`absolute score ${big ? 'text-[64px]' : 'text-[34px]'} ${warn ? 'text-red' : paused ? 'text-sub' : 'text-ink'}`}>{paused ? <Pause size={big ? 52 : 28} /> : s}</span>
  </div>;
}

// SOLD / UNSOLD moment, shown to everyone for a few seconds
export function Result({ s, M, tv }: { s: AState; M: Model | null; tv?: boolean }) {
  const T = useT();
  const [show, setShow] = useState<AState['last']>(null), seen = useRef<number | null | undefined>(undefined);
  useEffect(() => { const l = s.last, lid = l?.id ?? null;
    if (seen.current === undefined) { seen.current = lid; return; }       // what was already finished when the page opened
    if (l && lid !== seen.current) { seen.current = lid; setShow(l); const t = setTimeout(() => setShow(null), 6500); return () => clearTimeout(t); } }, [s.last?.id]);
  if (!show) return null;
  const t = team(s, show.team_id), sold = show.status === 'sold';
  return createPortal(<div className="fixed inset-0 z-[130] grid place-items-center bg-black/75 p-4 backdrop-blur-sm" onClick={() => setShow(null)}>
    <div className={`auc-pop w-full max-w-md rounded-3xl border-2 p-6 text-center shadow-2xl ${sold ? 'border-gold bg-[linear-gradient(160deg,#1d2b4f,#0b1328)]' : 'border-line bg-card'} ${tv ? 'max-w-2xl p-10' : ''}`}>
      <div className={`font-disp font-extrabold uppercase tracking-wider ${sold ? 'text-gold' : 'text-sub'} ${tv ? 'text-[110px]' : 'text-[64px]'} leading-none`}>{T(sold ? 'SOLD!' : 'UNSOLD')}</div>
      {sold && !show.retained && moment(show.price, show.base_price, s.auction.increment) && <div className={`mt-1 inline-block rounded-full bg-gold/20 px-3 py-0.5 font-bold text-gold ${tv ? 'text-[28px]' : 'text-[14px]'}`}>{T(moment(show.price, show.base_price, s.auction.increment)!)}</div>}
      <div className="mt-4 flex justify-center"><Photo M={M} lot={show} size={tv ? 180 : 110} /></div>
      <div className={`mt-3 font-disp font-bold uppercase ${tv ? 'text-[48px]' : 'text-[28px]'}`}>{show.name}</div>
      {sold && t && <><div className="mt-3 flex items-center justify-center gap-3"><TeamBadge t={t as any} size={tv ? 90 : 56} /><span className={`font-bold ${tv ? 'text-[40px]' : 'text-[22px]'}`}>{t.name}</span></div>
        <div className={`score mt-2 text-gold ${tv ? 'text-[80px]' : 'text-[46px]'}`}>{money(show.price, s.auction.unit)}</div>
        {show.rtm_used && <div className="text-[13px] font-bold uppercase tracking-wider text-blue">Right to Match used</div>}
        {change(show.price, show.prev_price, s.auction.unit, show.prev_unit) && <div className={`${tv ? 'text-[24px]' : 'text-[13px]'} text-sub`}>Last auction {money(show.prev_price, show.prev_unit || '')} · <b className="text-ink">{change(show.price, show.prev_price, s.auction.unit, show.prev_unit)}</b></div>}
        {!tv && <button className="btn-ghost btn-sm mt-3" onClick={e => { e.stopPropagation(); sharePlayer(s, M, show); }}><Share2 size={14} /> Share poster</button>}</>}
      {!sold && <p className="mt-2 text-sub">{T('No team bid for this player.')}</p>}
    </div>
  </div>, document.body);
}

export function TeamStrip({ s, compact, tv }: { s: AState; compact?: boolean; tv?: boolean }) {
  const lot = s.lot?.status === 'live' ? s.lot : null;
  return <div className={`grid gap-2 ${tv ? 'grid-cols-4 xl:grid-cols-5' : compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 lg:grid-cols-4'}`}>{s.teams.map(t => {
    const lead = lot?.team_id === t.id, out = !!lot && s.leaves.includes(t.id), full = t.players >= s.auction.max_squad, on = t.captains.some(c => c.online);
    return <div key={t.id} className={`relative rounded-xl border p-2.5 transition ${lead ? 'border-gold bg-gold/15 shadow-glow' : out ? 'border-line opacity-45' : 'border-line bg-card'}`}>
      <div className="flex items-center gap-2"><Crest t={t} size={tv ? 46 : 32} /><span className="min-w-0 flex-1"><b className={`block truncate ${tv ? 'text-[20px]' : 'text-[13px]'}`}>{t.code}</b>
        <span className={`block truncate ${tv ? 'text-[15px]' : 'text-[11px]'} text-sub`}>{money(t.left, '')} left · {t.players}/{s.auction.max_squad}{t.rtm_left ? ` · RTM ${t.rtm_left}` : ''}</span>
        {lot && t.max_bid != null && !out && !lead && <span className={`block truncate ${tv ? 'text-[14px]' : 'text-[10.5px]'} text-mute`}>can bid up to {money(t.max_bid, '')}</span>}</span>
        {!tv && <span title={on ? 'Captain online' : 'Captain offline'} className={`h-2.5 w-2.5 rounded-full ${on ? 'bg-pitch' : 'bg-red/70'}`} />}</div>
      {lot && <div className={`mt-1 ${tv ? 'text-[14px]' : 'text-[10.5px]'} font-bold uppercase tracking-wide ${lead ? 'text-gold' : out ? 'text-red' : full ? 'text-mute' : 'text-sub'}`}>{lead ? '★ Highest bid' : out ? 'Out of bidding' : full ? 'Squad full' : 'In bidding'}</div>}
    </div>; })}</div>;
}

export function BidList({ s, max = 8, tv }: { s: AState; max?: number; tv?: boolean }) {
  if (!s.bids.length) return <p className={`text-center ${tv ? 'text-[20px]' : 'text-[13px]'} text-mute`}>No bids yet.</p>;
  const top = s.bids.find(b => !b.cancelled)?.id;
  return <ol className="space-y-1">{s.bids.slice(0, max).map(b => { const t = team(s, b.team_id);
    return <li key={b.id} className={`auc-in flex items-center gap-2 rounded-lg px-3 py-1.5 ${tv ? 'text-[22px]' : 'text-[13.5px]'} ${b.cancelled ? 'line-through opacity-50' : b.id === top ? 'bg-gold/15 font-bold text-gold' : 'bg-card2'}`}>
      {t && <TeamBadge t={t as any} size={tv ? 30 : 20} />}<span className="min-w-0 flex-1 truncate">{t?.name}</span><span className="score">{money(b.amount, '')}</span>{b.cancelled && <span className="text-[11px] no-underline">cancelled</span>}</li>; })}</ol>;
}

// the captain's two buttons
function CaptainPanel({ s, id, take, targets }: { s: AState; id: number; take: (s: AState) => void; targets: Record<string, number> }) {
  const T = useT();
  const my = team(s, s.me?.team_id), lot = s.lot?.status === 'live' ? s.lot : null;
  const [busy, setBusy] = useState(''), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [ask, setAsk] = useState(false);
  useEffect(() => { setMsg(null); setAsk(false); }, [lot?.id]);
  if (!my) return null;
  const rtmLot = s.lot?.status === 'rtm' ? s.lot : null, myRtm = !!rtmLot && rtmLot.prev_team === my.code;
  const decide = async (use: boolean) => { if (!rtmLot) return; if (use && !confirm(`Use your Right to Match and buy ${rtmLot.name} for ${money(rtmLot.price, s.auction.unit)}?`)) return;
    setBusy('rtm'); try { await auctionApi.rtm(id, rtmLot.id, use); setMsg({ t: use ? 'Right to Match used ✓' : 'You passed.' }); auctionApi.state(id).then(take).catch(() => { }); } catch (e: any) { setMsg({ t: nice(e.message), bad: true }); } setBusy(''); };
  const timeout = async () => { if (!confirm(`Take your team's timeout? The countdown stops for ${s.auction.timeout_secs || 60} seconds for everyone.`)) return;
    setBusy('to'); try { await auctionApi.timeout(id); auctionApi.state(id).then(take).catch(() => { }); } catch (e: any) { setMsg({ t: nice(e.message), bad: true }); } setBusy(''); };
  const tgt = lot ? targets[String(lot.id)] : undefined;
  const lead = !!lot && lot.team_id === my.id, out = !!lot && s.leaves.includes(my.id), full = my.players >= s.auction.max_squad;
  const next = lot ? (lot.price == null ? lot.base_price : lot.price) + s.auction.increment : 0;
  const reserve = Math.max(0, s.auction.min_squad - my.players - 1) * s.auction.base_price, afford = my.left - next >= reserve;
  const canBid = !!lot && s.auction.status === 'live' && !s.auction.paused && !lead && !out && !full && afford && !busy;
  const bid = async () => { if (!lot || !canBid) return; setBusy('bid'); setMsg(null); const cid = clientId();
    try { const r = await auctionApi.bid(id, lot.id, cid); if (r?.ok) { setMsg({ t: r.duplicate ? 'Bid already in ✓' : `Bid accepted ✓ ${money(r.amount, s.auction.unit)}` }); try { navigator.vibrate?.(40); } catch { /* */ } }
      auctionApi.state(id).then(take).catch(() => { }); } catch (e: any) { setMsg({ t: nice(e.message), bad: true }); auctionApi.state(id).then(take).catch(() => { }); } setBusy(''); };
  const leave = async () => { if (!lot) return; setAsk(false); setBusy('leave'); try { await auctionApi.leave(id, lot.id); setMsg({ t: 'You are out of bidding for this player.' }); auctionApi.state(id).then(take).catch(() => { }); } catch (e: any) { setMsg({ t: nice(e.message), bad: true }); } setBusy(''); };
  return <div className="sticky bottom-[64px] z-30 -mx-3 border-t border-gold/40 bg-bg/95 px-3 pb-3 pt-2.5 backdrop-blur lg:bottom-0 lg:mx-0 lg:rounded-2xl lg:border">
    <div className="mb-2 flex items-center gap-2 text-[12.5px]"><TeamBadge t={my as any} size={24} /><b className="min-w-0 flex-1 truncate">You bid for {my.name}</b>
      <span className="text-sub">{money(my.left, s.auction.unit)} left · {my.players}/{s.auction.max_squad}</span></div>
    {lot && <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]"><span className="text-sub">{T('You can bid up to')} <b className="text-ink">{money(my.max_bid ?? my.left, '')}</b></span>
      {tgt != null && <span className={next > tgt ? 'font-bold text-red' : 'text-gold'}><Star size={11} className="mr-0.5 inline" />Your limit {money(tgt, '')}{next > tgt ? ' — next bid is over it!' : next + s.auction.increment > tgt ? ' — nearly there' : ''}</span>}
      {(my.timeouts_left ?? 0) > 0 && !s.auction.paused && <button className="ml-auto rounded-full border border-line px-2.5 py-0.5 text-[11.5px] text-sub" disabled={!!busy} onClick={timeout}>⏸ Timeout ({my.timeouts_left} left)</button>}</div>}
    {rtmLot ? (myRtm ? <div className="space-y-2"><p className="text-center text-[13.5px]"><b className="text-blue">Right to Match:</b> buy <b>{rtmLot.name}</b> for <b className="text-gold">{money(rtmLot.price, s.auction.unit)}</b>?</p>
        <div className="grid grid-cols-2 gap-2"><button className="h-14 rounded-2xl bg-blue text-[16px] font-extrabold uppercase text-white" disabled={!!busy} onClick={() => decide(true)}>Use RTM</button>
          <button className="h-14 rounded-2xl border-2 border-line text-[16px] font-extrabold uppercase text-sub" disabled={!!busy} onClick={() => decide(false)}>Pass</button></div></div>
      : <p className="rounded-xl bg-card2 p-3 text-center text-[14px] text-sub">Waiting for {byCode(s, rtmLot.prev_team)?.name || 'the former team'} to decide Right to Match…</p>)
    : !lot ? <p className="rounded-xl bg-card2 p-3 text-center text-[14px] text-sub">{s.auction.status === 'live' ? T('Waiting for the next player…') : s.auction.status === 'completed' ? 'The auction is over.' : 'Bidding opens when the admin starts the auction.'}</p>
      : out ? <div className="rounded-xl bg-red/15 p-3 text-center text-[17px] font-extrabold uppercase tracking-wide text-red">{T('Out of bidding')}<span className="block text-[12px] font-normal normal-case text-sub">{T('You can bid again on the next player.')}</span></div>
      : <div className="grid grid-cols-[1fr_auto] gap-2">
        <button onClick={bid} disabled={!canBid} className={`h-16 rounded-2xl text-[20px] font-extrabold uppercase tracking-wide transition active:scale-[.97] ${canBid ? 'bg-pitch text-white shadow-[0_0_24px_rgb(34_197_94_/_.45)]' : 'bg-card2 text-mute'}`}>
          {busy === 'bid' ? <Loader2 className="mx-auto animate-spin" /> : lead ? T('★ You lead') : s.auction.paused ? T('Paused') : full ? 'Squad full' : !afford ? 'Not enough budget' : <>{T('BID')} <span className="score ml-1">{money(next, '')}</span></>}</button>
        <button onClick={() => setAsk(true)} disabled={lead || !!busy || s.auction.paused} className={`h-16 rounded-2xl border-2 px-4 text-[14px] font-extrabold uppercase leading-tight ${lead || s.auction.paused ? 'border-line text-mute' : 'border-red text-red active:scale-[.97]'}`}>{T('Leave bid')}</button>
      </div>}
    {lead && lot && <p className="mt-1.5 text-center text-[12px] text-gold">You have the highest bid. You can't leave while you lead.</p>}
    {msg && <p className={`mt-1.5 text-center text-[13px] font-semibold ${msg.bad ? 'text-red' : 'text-pitch'}`}>{msg.t}</p>}
    {ask && lot && createPortal(<div className="fixed inset-0 z-[131] grid place-items-center bg-black/70 p-4" onClick={() => setAsk(false)}><div className="w-full max-w-sm rounded-2xl border border-line bg-card p-5" onClick={e => e.stopPropagation()}>
      <div className="text-[18px] font-bold">Leave bidding for {lot.name}?</div>
      <p className="mt-2 text-[14px] text-sub">Are you sure you want to leave bidding for this player? You cannot bid again for this player.</p>
      <div className="mt-4 grid grid-cols-2 gap-2"><button className="btn-ghost h-12" onClick={() => setAsk(false)}>Stay in</button><button className="h-12 rounded-xl bg-red font-bold text-white" onClick={leave}>Yes, leave</button></div></div></div>, document.body)}
  </div>;
}

// fans: guess the buyer in the first seconds of each player
function GuessBox({ s, id, mine, setMine }: { s: AState; id: number; mine: Record<string, { team_id: number; paid: number | null }>; setMine: (f: (m: any) => any) => void }) {
  const lot = s.lot; const [err, setErr] = useState('');
  if (!lot || lot.status !== 'live' || !lot.opened_at) return null;
  const end = Date.parse(lot.opened_at) + (s.auction.guess_secs || 10) * 1000, open = Date.now() < end, my = mine[String(lot.id)];
  const g = s.guesses || {}, total = Object.values(g).reduce((a, b) => a + b, 0);
  if (!open && !my) return null;
  const pick = async (tid: number) => { setErr(''); try { await auctionApi.guess(id, lot.id, tid); setMine(m => ({ ...m, [String(lot.id)]: { team_id: tid, paid: null } })); } catch (e: any) { setErr(nice(e.message)); } };
  return <div className="card p-3">
    <div className="flex items-center justify-between text-[13px]"><b>🔮 {tr('Who will buy')} {lot.name}?</b>{open && <span className="text-[11.5px] text-gold">{Math.ceil((end - Date.now()) / 1000)}s to guess</span>}</div>
    {s.auction.mode === 'real' && (s.auction.guess_gold || 0) > 0 && <p className="text-[11.5px] text-mute">Right guesses win {s.auction.guess_gold} Gold.</p>}
    <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-5">{s.teams.map(t => { const n = g[String(t.id)] || 0, mineT = my?.team_id === t.id;
      return <button key={t.id} disabled={!open} onClick={() => pick(t.id)} className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[12px] ${mineT ? 'border-gold bg-gold/15 font-bold' : 'border-line'} disabled:cursor-default`}>
        <TeamBadge t={t as any} size={20} /><span className="flex-1 text-left">{t.code}</span>{my && total > 0 && <span className="text-mute">{Math.round(100 * n / total)}%</span>}</button>; })}</div>
    {err && <p className="mt-1 text-[12px] text-red">{err}</p>}
  </div>;
}

// floating emoji reactions (from everyone watching) and the buttons to send them
function Reactions({ reacts, react, bar = true }: { reacts: { k: number; e: string; x: number }[]; react?: (e: string) => void; bar?: boolean }) {
  return <>{createPortal(<div className="pointer-events-none fixed inset-0 z-[125] overflow-hidden">{reacts.map(r => <span key={r.k} className="auc-float absolute bottom-24 text-[34px]" style={{ left: r.x + '%' }}>{r.e}</span>)}</div>, document.body)}
    {bar && react && <div className="flex justify-center gap-1.5">{REACTS.map(e => <button key={e} onClick={() => react(e)} className="grid h-10 w-10 place-items-center rounded-full bg-card2 text-[20px] active:scale-90">{e}</button>)}</div>}</>;
}

// "Set 2: Bowlers" when a new set begins
function SetIntro({ s, tv, voice }: { s: AState; tv?: boolean; voice?: boolean }) {
  const [show, setShow] = useState<string | null>(null), prev = useRef<number | null | undefined>(undefined);
  useEffect(() => { const n = s.lot?.set_no ?? null; if (prev.current === undefined) { prev.current = n; return; }
    if (n != null && n !== prev.current && s.lot?.set_name) { const t = `Set ${n}: ${s.lot.set_name}`; setShow(t); if (voice) say(voiceLines.set(t)); const k = setTimeout(() => setShow(null), 3500); prev.current = n; return () => clearTimeout(k); } prev.current = n; }, [s.lot?.set_no]);
  if (!show) return null;
  return createPortal(<div className="pointer-events-none fixed inset-0 z-[128] grid place-items-center bg-black/50"><div className="auc-pop rounded-3xl border-2 border-gold bg-[#0b1328] px-10 py-6 text-center">
    <div className="text-[12px] font-bold uppercase tracking-[.3em] text-gold">{tr('Next set')}</div><div className={`font-disp font-extrabold uppercase ${tv ? 'text-[90px]' : 'text-[44px]'}`}>{show}</div></div></div>, document.body);
}

export function LiveStage({ s, M, left, tv }: { s: AState; M: Model | null; left: number; tv?: boolean }) {
  const T = useT();
  const lot = s.lot, live = lot?.status === 'live', lead = team(s, lot?.team_id), st = stats(M, lot?.player_key || null);
  const [bump, setBump] = useState(0); const prevPrice = useRef<number | null>(null);
  useEffect(() => { if (lot?.price != null && prevPrice.current !== null && lot.price !== prevPrice.current) setBump(b => b + 1); prevPrice.current = lot?.price ?? null; }, [lot?.price]);
  if (!lot) return <div className="card p-8 text-center"><Gavel className="mx-auto text-gold" size={40} /><p className="mt-2 text-sub">The next player appears here.</p></div>;
  const rtm = lot.status === 'rtm', former = byCode(s, lot.prev_team);
  const label = T(live ? 'Player on auction' : rtm ? 'Right to Match' : lot.status === 'sold' ? 'Sold' : lot.status === 'unsold' ? 'Unsold' : 'Next up');
  const war = live && isWar(s) ? <span className={`auc-pulse rounded-full bg-red px-3 py-0.5 font-extrabold uppercase text-white ${tv ? 'text-[22px]' : 'text-[11px]'}`}>🔥 {T('Bidding war!')}</span> : null;
  const setChip = lot.set_name ? <span className={`rounded-full bg-gold/15 px-2.5 py-0.5 font-bold uppercase tracking-wider text-gold ${tv ? 'text-[18px]' : 'text-[10.5px]'}`}>{lot.set_no ? `Set ${lot.set_no} · ` : ''}{lot.set_name}</span> : null;
  const prevLine = lot.prev_price ? <span>{T('Last auction')} <b className="text-ink">{money(lot.prev_price, lot.prev_unit || '')}</b>{former ? ` (${former.code})` : lot.prev_team ? ` (${lot.prev_team})` : ''}</span> : null;
  const rtmBox = rtm && former ? <div className={`mt-3 rounded-2xl border-2 border-blue bg-blue/15 text-center ${tv ? 'p-5 text-[28px]' : 'p-3 text-[14px]'}`}><b className="text-blue">RIGHT TO MATCH</b> — {former.name} can take {lot.name} for <b>{money(lot.price, s.auction.unit)}</b>. Waiting for their decision…</div> : null;
  const price = <div key={bump} className={`score auc-bump text-gold leading-none ${tv ? 'text-[110px]' : 'text-[42px]'}`}>{money(lot.price ?? lot.base_price, '')}</div>;
  if (tv) return <div className="relative overflow-hidden rounded-3xl border border-gold/30 bg-[radial-gradient(900px_400px_at_20%_0%,rgb(245_185_66_/_.18),transparent_60%),linear-gradient(160deg,#13213f,#070d1c)] p-10">
    <div className="text-[22px] font-bold uppercase tracking-[.25em] text-gold">{label}{lot.round > 1 ? ` · round ${lot.round}` : ''}</div>
    <div className="mt-4 flex items-center gap-12"><Photo M={M} lot={lot} size={260} />
      <div className="min-w-0 flex-1"><div className="font-disp text-[84px] font-extrabold uppercase leading-none">{lot.name}</div>{lot.note && <div className="mt-1 text-[24px] text-sub">{lot.note}</div>}
        {st && <div className="mt-3 flex flex-wrap gap-2">{st.map(([k, v]) => <span key={k} className="rounded-lg bg-white/5 px-3 py-1 text-[20px]"><span className="text-mute">{k} </span><b>{v ?? '–'}</b></span>)}</div>}
        <div className="mt-2 text-[22px] text-sub">Starting price <b className="text-ink">{money(lot.base_price, s.auction.unit)}</b>{prevLine ? <> · {prevLine}</> : null}</div>{setChip && <div className="mt-3">{setChip}</div>}</div>
      {(live || rtm) && <Timer left={left} total={rtm ? (s.auction.rtm_secs || 20) : s.auction.countdown_secs} paused={s.auction.paused} big />}</div>
    {rtmBox}
    <div className="mt-6 grid grid-cols-2 items-center gap-4 rounded-2xl bg-black/25 p-6"><div><div className="flex items-center gap-3 text-[18px] uppercase text-mute">{T(lot.price == null ? 'Starting price' : 'Current bid')}{war}</div>{price}<div className="text-[18px] text-mute">{s.auction.unit}</div></div>
      <div className="flex items-center justify-end gap-4">{lead ? <><TeamBadge t={lead as any} size={110} /><span><span className="block text-[18px] uppercase text-mute">{T('Leading')}</span><b className="block text-[40px]">{lead.name}</b></span></> : <span className="text-[26px] text-sub">{live ? T('No bids yet') : '–'}</span>}</div></div>
  </div>;
  // phones: who, how much, how long, who leads — all at the top
  return <div className="relative overflow-hidden rounded-3xl border border-gold/30 bg-[radial-gradient(600px_300px_at_20%_0%,rgb(245_185_66_/_.18),transparent_60%),linear-gradient(160deg,#13213f,#070d1c)] p-3.5 sm:p-5">
    <div className="flex items-center justify-center gap-2 text-center text-[11px] font-bold uppercase tracking-[.25em] text-gold">{label}{lot.round > 1 ? ` · round ${lot.round}` : ''}{setChip}</div>
    <div className="mt-2 flex items-center gap-3"><Photo M={M} lot={lot} size={84} />
      <div className="min-w-0 flex-1"><div className="font-disp text-[28px] font-extrabold uppercase leading-none">{lot.name}</div>{lot.note && <div className="mt-0.5 text-[12.5px] text-sub">{lot.note}</div>}
        <div className="mt-1 text-[12px] text-sub">{T('Starts at')} <b className="text-ink">{money(lot.base_price, '')}</b> · +{money(s.auction.increment, '')} a bid</div>{prevLine && <div className="text-[12px] text-sub">{prevLine}</div>}</div></div>
    <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-2 rounded-2xl bg-black/30 p-3">
      <div className="min-w-0"><div className="flex items-center gap-2 text-[11px] uppercase text-mute">{T(lot.price == null ? 'Starting price' : 'Current bid')} · {s.auction.unit}{war}</div>{price}
        <div className="mt-1.5 flex items-center gap-2">{lead ? <><TeamBadge t={lead as any} size={28} /><span className="min-w-0 truncate text-[14px]"><span className="text-mute">{T('Leading')}: </span><b>{lead.name}</b></span></> : <span className="text-[13px] text-sub">{live ? T('No bids yet') : '–'}</span>}</div></div>
      {(live || rtm) && <Timer left={left} total={rtm ? (s.auction.rtm_secs || 20) : s.auction.countdown_secs} paused={s.auction.paused} />}
    </div>
    {rtmBox}
    {st && <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">{st.map(([k, v]) => <span key={k} className="rounded-lg bg-white/5 px-2 py-0.5 text-[11.5px]"><span className="text-mute">{k} </span><b>{v ?? '–'}</b></span>)}</div>}
  </div>;
}

function Waiting({ s, serverNow }: { s: AState; serverNow: number }) {
  const caps = s.teams.flatMap(t => t.captains), on = caps.filter(c => c.online).length, start = s.auction.starts_at ? Date.parse(s.auction.starts_at) : null;
  const d = start ? Math.max(0, start - serverNow) : 0, h = Math.floor(d / 36e5), m = Math.floor(d % 36e5 / 6e4), sec = Math.floor(d % 6e4 / 1000);
  return <div className="space-y-4">
    <div className="rounded-3xl border border-gold/30 bg-[linear-gradient(160deg,#13213f,#070d1c)] p-6 text-center">
      <div className="text-[11.5px] font-bold uppercase tracking-[.25em] text-gold">Waiting room</div>
      <h2 className="mt-1 font-disp text-[34px] font-extrabold uppercase leading-tight">{s.auction.name}</h2>
      {start && <p className="text-[14px] text-sub">{new Date(start).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>}
      <div className="score mt-3 text-[46px] text-gold">{start && d > 0 ? `${h ? h + 'h ' : ''}${m}m ${String(sec).padStart(2, '0')}s` : 'Starting soon'}</div>
      <p className="mt-1 text-[13px] font-semibold text-pitch">{on} of {caps.length} captains connected · {s.watching} watching</p>
      <p className="mt-1 text-[12px] text-mute">The auction starts here automatically when the admin presses Start.</p>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">{s.teams.map(t => <div key={t.id} className="card flex items-center gap-3 p-3"><TeamBadge t={t as any} size={42} />
      <span className="min-w-0 flex-1"><b className="block truncate">{t.name}</b><span className="block text-[12px] text-sub">Budget {money(t.budget, s.auction.unit)}</span>
        {t.captains.map(c => <span key={c.user_id} className="mr-2 inline-flex items-center gap-1 text-[12px]"><span className={`h-2 w-2 rounded-full ${c.online ? 'bg-pitch' : 'bg-red/70'}`} />{c.name}{c.online ? '' : ' (offline)'}</span>)}
        {!t.captains.length && <span className="block text-[12px] text-red">No captain yet</span>}</span></div>)}</div>
    <Rules s={s} />
  </div>;
}

function Rules({ s }: { s: AState }) {
  const a = s.auction;
  return <div className="card card-pad"><div className="eyebrow">Auction rules</div><ul className="mt-2 grid gap-1.5 text-[13.5px] text-sub sm:grid-cols-2">
    <li>🟢 <b className="text-ink">BID</b> raises the price by {money(a.increment, a.unit)} — the website works out the amount.</li>
    <li>🔴 <b className="text-ink">LEAVE BID</b> takes your team out for this player for good (you can bid on the next one).</li>
    <li>⏱️ {a.countdown_secs} seconds after the last bid, the player is sold to the highest bid. No bids = unsold.</li>
    <li>★ The team with the highest bid can't bid again or leave until another team outbids it.</li>
    <li>💰 Each team has {money(a.budget, a.unit)} and up to {a.max_squad} players{a.min_squad ? `; keep enough money to reach ${a.min_squad} players` : ''}.</li>
    <li>📱 Only the captains chosen by the admins can bid; everyone else watches live.</li>
  </ul></div>;
}

function Board({ s, lots, M }: { s: AState; lots: ALot[] | null; M: Model | null }) {
  const sold = (lots || []).filter(l => l.status === 'sold'), top = [...sold].sort((a, b) => (b.price || 0) - (a.price || 0))[0];
  const bySpend = [...s.teams].sort((a, b) => b.spent - a.spent), byCount = [...s.teams].sort((a, b) => b.players - a.players);
  const u = s.auction.unit;
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{[['Players sold', s.counts.sold], ['Unsold', s.counts.unsold], ['Still to come', s.counts.pending], ['Total spent', money(s.counts.spent, '')],
      ['Most expensive', top ? `${top.name} · ${money(top.price, '')}` : '–'], ['Top spender', bySpend[0]?.spent ? bySpend[0].code : '–']].map(([k, v]) => <div key={k as string} className="card p-3"><div className="text-[11px] font-bold uppercase text-mute">{k}</div><div className="mt-0.5 truncate text-[17px] font-bold">{v}</div></div>)}</div>
    <div className="card overflow-x-auto"><table className="w-full text-[13.5px]"><thead><tr className="text-left text-[11px] uppercase text-mute"><th className="p-3">Team</th><th>Bought</th><th>Spent</th><th className="pr-3">Left</th></tr></thead>
      <tbody>{bySpend.map(t => <tr key={t.id} className="border-t border-line/60"><td className="p-3"><span className="flex items-center gap-2"><TeamBadge t={t as any} size={26} /><b>{t.name}</b></span></td><td>{t.players}</td><td className="text-gold">{money(t.spent, '')}</td><td className="pr-3">{money(t.left, '')}</td></tr>)}</tbody></table></div>
    <Strength s={s} lots={lots} M={M} />
    <p className="text-[12px] text-mute">All amounts in {u}. Most players bought: {byCount[0]?.players ? `${byCount[0].name} (${byCount[0].players})` : '–'}.</p>
  </div>;
}

function Squads({ s, lots, M, captain, targets, setTarget }: { s: AState; lots: ALot[] | null; M: Model | null; captain: boolean; targets: Record<string, number>; setTarget: (l: ALot) => void }) {
  const [busy, setBusy] = useState('');
  if (!lots) return <Loading />;
  const pending = lots.filter(l => l.status === 'pending'), sets = [...new Set(pending.map(l => l.set_name || ''))];
  const squadShare = async (t: any) => { setBusy(t.code); try { const mine = lots.filter(l => l.status === 'sold' && l.team_id === t.id);
    const b = await squadPoster({ auction: s.auction.name, team: t.name, code: t.code, unit: s.auction.unit, spent: t.spent, left: t.left, players: mine.map(l => ({ name: l.name, price: l.price, tag: l.retained ? `R ${money(l.price, '')}` : undefined })) });
    await sharePng(b, `${t.name} - squad.png`, `🏏 ${t.name} squad — ${s.auction.name}`); } finally { setBusy(''); } };
  return <div className="space-y-4">
    <div className="grid gap-3 md:grid-cols-2">{s.teams.map(t => { const mine = lots.filter(l => l.status === 'sold' && l.team_id === t.id);
      return <div key={t.id} className="card p-3"><div className="flex items-center gap-2"><Crest t={t} size={32} /><b className="flex-1">{t.name}</b><span className="text-[12px] text-sub">{mine.length} · {money(t.spent, s.auction.unit)}</span>
        {mine.length > 0 && <button className="text-mute hover:text-gold" title="Squad poster" disabled={!!busy} onClick={() => squadShare(t)}>{busy === t.code ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />}</button>}</div>
        <ul className="mt-2 space-y-1">{mine.map(l => <li key={l.id} className="flex items-center gap-2 text-[13px]"><Photo M={M} lot={l} size={26} /><span className="min-w-0 flex-1 truncate">{l.name}{l.retained && <span className="ml-1 rounded bg-blue/20 px-1 text-[10px] font-bold text-blue">RETAINED</span>}{l.rtm_used && <span className="ml-1 rounded bg-blue/20 px-1 text-[10px] font-bold text-blue">RTM</span>}</span>
          <span className="text-gold">{money(l.price, '')}</span>{change(l.price, l.prev_price, s.auction.unit, l.prev_unit) && <span className="text-[11px] text-mute">{change(l.price, l.prev_price, s.auction.unit, l.prev_unit)}</span>}
          <button className="text-mute hover:text-gold" title="Poster" onClick={() => sharePlayer(s, M, l)}><Share2 size={13} /></button></li>)}
          {!mine.length && <li className="text-[12.5px] text-mute">No players yet.</li>}</ul></div>; })}</div>
    {pending.length > 0 && <div><div className="eyebrow mb-1.5">Still to come · {pending.length}{captain ? ' — tap ☆ to set your private top price' : ''}</div>
      {sets.map(sn => <div key={sn} className="mb-2">{sn && <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-gold">{sn}</div>}
        <div className="flex flex-wrap gap-1.5">{pending.filter(l => (l.set_name || '') === sn).map(l => { const tg = targets[String(l.id)];
          return <span key={l.id} className={`flex items-center gap-1 rounded-full px-3 py-1 text-[12.5px] ${tg != null ? 'bg-gold/15' : 'bg-card2'}`}>{l.name} <span className="text-mute">{money(l.base_price, '')}</span>
            {captain && <button onClick={() => setTarget(l)} className="text-gold" title="My top price">{tg != null ? <><Star size={12} className="inline fill-current" /> {money(tg, '')}</> : <Star size={12} className="inline" />}</button>}</span>; })}</div></div>)}</div>}
    {[['Unsold', lots.filter(l => l.status === 'unsold')], ['Skipped', lots.filter(l => l.status === 'skipped')]].map(([h, L]: any) => L.length > 0 && <div key={h}><div className="eyebrow mb-1.5">{h} · {L.length}</div>
      <div className="flex flex-wrap gap-1.5">{L.map((l: ALot) => <span key={l.id} className="rounded-full bg-card2 px-3 py-1 text-[12.5px]">{l.name} <span className="text-mute">{money(l.base_price, '')}</span></span>)}</div></div>)}
  </div>;
}

function History({ s, id }: { s: AState; id: number }) {
  const [h, setH] = useState<{ bids: any[]; log: any[] } | null>(null);
  useEffect(() => { auctionApi.history(id).then(setH).catch(() => setH({ bids: [], log: [] })); }, [id, s.counts.sold, s.counts.unsold]);
  const exportResults = async () => { const L = await auctionApi.lots(id); downloadCsv(`${s.auction.name} - results.csv`, [['Order', 'Round', 'Player', 'Status', 'Team', `Price (${s.auction.unit})`, `Starting price (${s.auction.unit})`, 'Bids'],
    ...L.map(l => [l.ord, l.round, l.name, l.status, team(s, l.team_id)?.name || '', l.price, l.base_price, l.bids ?? 0]), [], ['Team', 'Players', 'Spent', 'Left'], ...s.teams.map(t => [t.name, t.players, t.spent, t.left] as any)]); };
  const exportBids = () => h && downloadCsv(`${s.auction.name} - all bids.csv`, [['Bid', 'Time', 'Player', 'Team', `Amount (${s.auction.unit})`, 'Cancelled', 'Reason'], ...h.bids.map(b => [b.id, new Date(b.at).toLocaleString(), b.player, b.team, b.amount, b.cancelled ? 'yes' : '', b.reason || ''])]);
  const KIND: Record<string, string> = { rtm_offer: 'Right to Match offered', rtm_used: 'Right to Match used', rtm_pass: 'Right to Match passed', timeout: 'Team timeout', squads_published: 'Squads published', squads_restored: 'Old squads restored', reopen_auction: 'Auction reopened', bid: 'Bid', leave: 'Left bidding', sold: 'SOLD', unsold: 'UNSOLD', player_open: 'Now on auction', pause: 'Paused', resume: 'Resumed', start: 'Auction started', finish: 'Auction completed', cancel_bid: 'Bid cancelled', reopen: 'Player reopened', skip: 'Skipped', announce: 'Announcement', grant: 'Captain added', revoke: 'Captain removed', new_round: 'New round', settings: 'Settings changed', readd_team: 'Team allowed back', reset: 'Practice reset' };
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2"><button className="btn-ghost btn-sm" onClick={exportResults}><Download size={14} /> Results (Excel)</button><button className="btn-ghost btn-sm" disabled={!h} onClick={exportBids}><Download size={14} /> All bids (Excel)</button>
      <button className="btn-ghost btn-sm" onClick={() => window.print()}><Printer size={14} /> PDF / print</button></div>
    {!h ? <Loading /> : <ol className="card divide-y divide-line/50 text-[13px]">{[...h.log].filter(g => g.kind !== 'squads_backup').reverse().slice(0, 300).map((g, i) => { const d = g.detail || {};
      return <li key={i} className="flex gap-3 px-3 py-2"><span className="w-16 shrink-0 text-[11.5px] text-mute">{new Date(g.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</span>
        <span className="min-w-0 flex-1"><b className={g.kind === 'sold' ? 'text-gold' : g.kind === 'cancel_bid' || g.kind === 'reopen' ? 'text-red' : ''}>{KIND[g.kind] || g.kind}</b>{' '}
          <span className="text-sub">{[d.name, d.team, d.amount != null ? money(d.amount, '') : null, d.price != null ? money(d.price, '') : null, d.reason, d.text].filter(Boolean).join(' · ')}{d.admin ? ' (by admin, practice)' : ''}{g.by && ['cancel_bid', 'reopen', 'pause', 'resume', 'start', 'finish', 'announce', 'grant', 'revoke', 'skip', 'readd_team'].includes(g.kind) ? ` — ${g.by}` : ''}</span></span></li>; })}</ol>}
  </div>;
}

// team strength: what the players each team bought have done in their LCL careers (no role labels, just numbers)
function strength(s: AState, lots: ALot[] | null, M: Model | null) {
  return s.teams.map(t => { const mine = (lots || []).filter(l => l.status === 'sold' && l.team_id === t.id); const tot = { r: 0, w: 0, potm: 0, m: 0 };
    mine.forEach(l => { const c = careerOf(M, l.player_key); if (c) { tot.r += c.r || 0; tot.w += c.w || 0; tot.potm += c.potm || 0; tot.m += c.m || 0; } }); return { t, n: mine.length, ...tot }; });
}
function Strength({ s, lots, M }: { s: AState; lots: ALot[] | null; M: Model | null }) {
  const L = strength(s, lots, M); if (!L.some(x => x.n)) return null;
  const mx = { r: Math.max(1, ...L.map(x => x.r)), w: Math.max(1, ...L.map(x => x.w)), potm: Math.max(1, ...L.map(x => x.potm)), m: Math.max(1, ...L.map(x => x.m)) };
  const bars: [keyof typeof mx, string, string][] = [['r', 'Runs', 'bg-gold'], ['w', 'Wickets', 'bg-blue'], ['potm', 'Player of the Match', 'bg-pitch'], ['m', 'Matches played', 'bg-sub']];
  return <div className="card card-pad"><div className="eyebrow">Squad strength</div><p className="mb-2 text-[12px] text-mute">LCL career totals of the players each team has bought — where a team is strong, and what it still needs.</p>
    <div className="space-y-3">{L.map(x => <div key={x.t.id}><div className="mb-1 flex items-center gap-2 text-[13px]"><TeamBadge t={x.t as any} size={22} /><b className="flex-1">{x.t.code}</b><span className="text-mute">{x.n} players</span></div>
      <div className="grid gap-1">{bars.map(([k, l, c]) => <div key={k} className="flex items-center gap-2 text-[11.5px]"><span className="w-32 shrink-0 text-sub">{l}</span><span className="h-2.5 flex-1 overflow-hidden rounded-full bg-card2"><span className={`block h-full rounded-full ${c}`} style={{ width: `${100 * x[k] / mx[k]}%` }} /></span><span className="w-12 text-right">{x[k].toLocaleString()}</span></div>)}</div></div>)}</div></div>;
}
function awards(s: AState, lots: ALot[] | null, M: Model | null) {
  const sold = (lots || []).filter(l => l.status === 'sold' && !l.retained && l.price), u = s.auction.unit, out: { title: string; who: string; detail: string; code?: string }[] = [];
  const top = [...sold].sort((a, b) => (b.price || 0) - (a.price || 0))[0]; const tm = (l: ALot) => team(s, l.team_id);
  if (top) out.push({ title: 'Most expensive', who: top.name, detail: `${money(top.price, u)} · ${tm(top)?.name || ''}`, code: tm(top)?.code });
  const val = sold.map(l => { const c = careerOf(M, l.player_key); return { l, c, v: c ? ((c.r || 0) + 25 * (c.w || 0) + 10 * (c.potm || 0)) / (l.price || 1) : 0 }; }).filter(x => x.c && x.c.m >= 5).sort((a, b) => b.v - a.v)[0];
  if (val) out.push({ title: 'Best buy', who: val.l.name, detail: `${val.c.r} runs, ${val.c.w} wickets for ${money(val.l.price, u)}`, code: tm(val.l)?.code });
  const jump = sold.map(l => ({ l, ch: l.prev_price && (!l.prev_unit || l.prev_unit === u) ? ((l.price || 0) - l.prev_price) / l.prev_price : null })).filter(x => x.ch != null).sort((a, b) => b.ch! - a.ch!)[0];
  if (jump && jump.ch! > 0) out.push({ title: 'Biggest jump from last auction', who: jump.l.name, detail: `${money(jump.l.prev_price, u)} → ${money(jump.l.price, u)} (+${Math.round(100 * jump.ch!)}%)`, code: tm(jump.l)?.code });
  else { const hot = [...sold].sort((a, b) => (b.bids || 0) - (a.bids || 0))[0]; if (hot?.bids) out.push({ title: 'Hottest bidding', who: hot.name, detail: `${hot.bids} bids · ${money(hot.price, u)}`, code: tm(hot)?.code }); }
  const st = strength(s, lots, M).filter(x => x.n >= 2), R = st.reduce((a, x) => a + x.r, 0) || 1, Wk = st.reduce((a, x) => a + x.w, 0) || 1;
  const bal = st.map(x => { const a = x.r / R, b = x.w / Wk; return { x, b: Math.min(a, b) / Math.max(a, b, 1e-9) * Math.min(1, (a + b) * st.length / 2) }; }).sort((a, b) => b.b - a.b)[0];
  if (bal) out.push({ title: 'Best-balanced squad', who: bal.x.t.name, detail: `${bal.x.r.toLocaleString()} career runs · ${bal.x.w} wickets`, code: bal.x.t.code });
  const spend = [...s.teams].sort((a, b) => b.spent - a.spent)[0]; if (spend?.spent) out.push({ title: 'Biggest spender', who: spend.name, detail: `${money(spend.spent, u)} on ${spend.players} players`, code: spend.code });
  return out;
}

function Ceremony({ s, lots, M }: { s: AState; lots: ALot[] | null; M: Model | null }) {
  const sold = (lots || []).filter(l => l.status === 'sold' && !l.retained).sort((a, b) => (b.price || 0) - (a.price || 0));
  return <div className="rounded-3xl border border-gold/40 bg-[radial-gradient(800px_400px_at_50%_0%,rgb(245_185_66_/_.25),transparent_60%),linear-gradient(160deg,#13213f,#070d1c)] p-6 text-center">
    <div className="text-[12px] font-bold uppercase tracking-[.3em] text-gold">LCL auction completed</div>
    <h2 className="mt-1 font-disp text-[36px] font-extrabold uppercase leading-tight">{s.auction.name}</h2>
    <div className="mx-auto mt-4 grid max-w-lg grid-cols-3 gap-2">{[['Players sold', s.counts.sold], ['Total spent', money(s.counts.spent, '')], ['Teams', s.teams.length]].map(([k, v]) => <div key={k as string} className="rounded-xl bg-black/25 p-3"><div className="score text-[26px] text-gold">{v}</div><div className="text-[11px] uppercase text-mute">{k}</div></div>)}</div>
    {sold[0] && <div className="mt-5"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">Highest price</div><div className="mt-2 flex items-center justify-center gap-3"><Photo M={M} lot={sold[0]} size={70} />
      <span className="text-left"><b className="block text-[20px]">{sold[0].name}</b><span className="text-gold">{money(sold[0].price, s.auction.unit)} · {team(s, sold[0].team_id)?.name}</span></span></div></div>}
    {sold.length > 1 && <div className="mt-4 flex flex-wrap justify-center gap-1.5">{sold.slice(1, 6).map(l => <span key={l.id} className="rounded-full bg-black/25 px-3 py-1 text-[12.5px]">{l.name} · <b className="text-gold">{money(l.price, '')}</b></span>)}</div>}
    {(() => { const A = awards(s, lots, M); if (!A.length) return null; return <div className="mt-6 text-left"><div className="mb-2 text-center text-[12px] font-bold uppercase tracking-[.3em] text-gold">Auction awards</div>
      <div className="grid gap-2 sm:grid-cols-2">{A.map(a => <div key={a.title} className="flex items-center gap-3 rounded-xl bg-black/25 p-3">{a.code && <Crest t={s.teams.find(t => t.code === a.code)} size={36} />}
        <span className="min-w-0"><span className="block text-[11px] font-bold uppercase text-gold">{a.title}</span><b className="block truncate">{a.who}</b><span className="block truncate text-[12px] text-sub">{a.detail}</span></span></div>)}</div>
      <div className="mt-3 text-center"><button className="btn-gold btn-sm" onClick={async () => { const b = await awardsPoster({ auction: s.auction.name, items: A }); await sharePng(b, `${s.auction.name} - awards.png`, `🏆 ${s.auction.name} — auction awards`); }}><Share2 size={14} /> Share awards poster</button></div></div>; })()}
  </div>;
}

export default function AuctionRoom() {
  const { id: sid = '' } = useParams(); const id = +sid;
  const [sp, setSp] = useSearchParams(); const tv = sp.get('tv') === '1';
  const { M } = useData(); const { session, isAdmin } = useAuth();
  const { st: s, err, live, push, ms, take, left, serverNow, reload, reacts, react } = useAuction(id);
  const [lang, setLang] = useLang();
  const langBtn = <button className="rounded-full border border-line px-2.5 py-1 text-[12px] font-bold text-sub" onClick={() => setLang(lang === 'en' ? 'ml' : 'en')} title="English / മലയാളം">{lang === 'en' ? 'മല' : 'EN'}</button>;
  // my guesses and private targets
  const [mine, setMine] = useState<{ guesses: Record<string, { team_id: number; paid: number | null }>; targets: Record<string, number> }>({ guesses: {}, targets: {} });
  const loadMine = () => auctionApi.mine(id).then(setMine).catch(() => { });
  useEffect(() => { loadMine(); }, [id, s?.last?.id]);
  const [toast, setToast] = useState('');
  const toasted = useRef<number | null>(null);
  useEffect(() => { const l = s?.last; if (!l || toasted.current === l.id) return; const g = mine.guesses[String(l.id)];
    if (g && l.status === 'sold' && Date.now() - Date.parse(l.closed_at) < 30000) { toasted.current = l.id; setToast(g.team_id === l.team_id ? `🔮 You guessed right!${g.paid ? ` +${g.paid} Gold` : ''}` : '🔮 Not this time — guess the next one!'); setTimeout(() => setToast(''), 5000); } }, [mine, s?.last?.id]);
  const setTarget = async (l: ALot) => { const cur = mine.targets[String(l.id)]; const v = prompt(`Your private top price for ${l.name} (only you see it). Leave empty to remove.`, cur != null ? String(cur) : '');
    if (v === null) return; const n = v.trim() === '' ? null : Number(v); if (n !== null && !(n > 0)) return; await auctionApi.target(id, l.id, n).catch(e => alert(nice(e.message))); loadMine(); };
  // the auctioneer's voice (TV screen)
  const [purse, setPurse] = useState(false);
  const [voice, setVoice] = useState(false), spokeLot = useRef<number | null>(null), spokeRes = useRef<number | null>(null);
  useEffect(() => { if (!voice || !s?.lot || s.lot.status !== 'live' || spokeLot.current === s.lot.id) return; spokeLot.current = s.lot.id; setTimeout(() => say(voiceLines.next(s.lot!.name, s.lot!.base_price, s.auction.unit)), 1200); }, [voice, s?.lot?.id, s?.lot?.status]);
  useEffect(() => { const l = s?.last; if (!voice || !l || spokeRes.current === l.id) return; spokeRes.current = l.id; const t = s && team(s, l.team_id);
    say(l.status === 'sold' && t ? voiceLines.sold(l.name, t.name, l.price || 0, s!.auction.unit, l.rtm_used) : voiceLines.unsold(l.name)); }, [voice, s?.last?.id]);
  const warSaid = useRef<number | null>(null);
  useEffect(() => { if (voice && s && s.lot && isWar(s) && warSaid.current !== s.lot.id) { warSaid.current = s.lot.id; say(voiceLines.war()); } }, [voice, s?.bids[0]?.id]);
  useEffect(() => { if (voice && s?.lot?.status === 'rtm') { const f = s.teams.find(t => t.code === s.lot!.prev_team); if (f) say(voiceLines.rtm(f.name, s.lot.name, s.lot.price || 0, s.auction.unit)); } }, [voice, s?.lot?.status]);
  const [tab, setTab] = useState(sp.get('tab') || 'live'), [lots, setLots] = useState<ALot[] | null>(null);
  const [sound, setSound] = useState(() => { try { return localStorage.getItem('lcl.auc.sound') !== '0'; } catch { return true; } });
  useEffect(() => { if (!s) return; auctionApi.lots(id).then(setLots).catch(() => { }); }, [id, s?.counts.sold, s?.counts.unsold, s?.counts.pending, s?.auction.status]);
  // sounds: each new bid, the last 5 seconds, the hammer
  const lastBid = useRef<number | null>(null), lastWarn = useRef(''), lastRes = useRef<number | null>(null);
  useEffect(() => { const b = s?.bids.find(x => !x.cancelled)?.id ?? null; if (lastBid.current !== null && b && b !== lastBid.current && sound) sounds.bid(); lastBid.current = b; }, [s?.bids[0]?.id]);
  useEffect(() => { const k = s?.lot?.id + ':' + secs(left); if (sound && s?.lot?.status === 'live' && !s.auction.paused && left > 0 && secs(left) <= 5 && lastWarn.current !== k) { lastWarn.current = k; sounds.warn(); } }, [left]);
  useEffect(() => { const l = s?.last; if (!l) return; if (lastRes.current !== null && l.id !== lastRes.current && sound) (l.status === 'sold' ? sounds.sold : sounds.unsold)(); lastRes.current = l.id; }, [s?.last?.id]);
  if (!session) return <Empty title="Sign in to join the auction" icon="🔨"><Link to="/account" className="btn-gold mt-3">Sign in</Link></Empty>;
  if (!s) return err ? <Empty title="Auction not available" icon="🔨">{err}</Empty> : <Loading />;
  const a = s.auction, captain = !!s.me?.team_id, admin = !!s.me?.admin || isAdmin;
  const head = <div className="flex flex-wrap items-center gap-2">
    <span className="min-w-0 flex-1"><span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-gold">{a.mode === 'mock' ? '🧪 Practice auction' : 'LCL Auction Center'}
      {a.status === 'live' && <span className={`rounded-full px-2 py-0.5 text-white ${a.paused ? 'bg-sub' : 'bg-red'}`}>{a.paused ? 'Paused' : '● Live'}</span>}</span>
      <b className="block truncate font-disp text-[24px] uppercase leading-tight">{a.name}</b></span>
    {admin && <span title="Admins: people watching · live push · server speed" className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${ms && ms > 3000 ? 'bg-red/15 text-red' : 'bg-card2 text-sub'}`}>👥 {s.watching} · {push ? 'push ✓' : 'asking'} · {ms ?? '–'} ms</span>}
    <span title={live ? 'Live connection' : 'Reconnecting — updates every 1.5 s'} className={live ? 'text-pitch' : 'text-gold'}>{live ? <Wifi size={17} /> : <WifiOff size={17} />}</span>
    <button className="grid h-9 w-9 place-items-center rounded-full text-sub hover:bg-card2" aria-label={sound ? 'Sound off' : 'Sound on'} onClick={() => { const v = !sound; setSound(v); try { localStorage.setItem('lcl.auc.sound', v ? '1' : '0'); } catch { /* */ } }}>{sound ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
    {langBtn}<Link to={`/auction-center/${id}?tv=1`} className="btn-ghost btn-sm"><Tv size={14} /> TV</Link>
  </div>;
  const toTeam = a.timeout_team ? team(s, a.timeout_team) : null, toLeft = a.timeout_until ? Math.max(0, Math.ceil((Date.parse(a.timeout_until) - serverNow) / 1000)) : 0;
  const banner = <>{a.paused && <div className="rounded-xl bg-gold/20 p-3 text-center font-extrabold uppercase tracking-wider text-gold">{toTeam ? `⏸ ${toTeam.code} timeout — ${toLeft}s` : tr('⏸ Auction paused', lang)}</div>}
    {a.announcement && <div className="rounded-xl border border-blue/40 bg-blue/10 p-3 text-[14px]"><b className="text-blue">📢 Admin: </b>{a.announcement}</div>}</>;

  const showPurse = a.status === 'live' && (purse || ((!s.lot || !['live', 'rtm'].includes(s.lot.status)) && !(a.lot_closed_at && serverNow - Date.parse(a.lot_closed_at) < 10000)));
  if (tv) return createPortal(<div className="fixed inset-0 z-[120] overflow-y-auto bg-[#050b18] p-8 pt-[calc(var(--sat)+2rem)] text-ink">
    <div className="flex items-center gap-4"><img src={R + "data/brand/lcl-icon.png"} alt="" className="h-16 w-16" /><div className="flex-1"><div className="text-[18px] font-bold uppercase tracking-[.3em] text-gold">LCL Auction</div><div className="font-disp text-[44px] font-extrabold uppercase leading-none">{a.name}</div></div>
      {langBtn}<button className={`btn-ghost ${voice ? 'text-gold' : ''}`} onClick={() => { const v = !voice; setVoice(v); if (v) { if (lang === 'ml' && !hasMlVoice()) alert('This device has no Malayalam voice, so the auctioneer will speak Malayalam with an English voice (or you can switch to EN).'); say(lang === 'ml' ? 'ലേലക്കാരന്റെ ശബ്ദം ഓൺ.' : 'Auctioneer voice on.'); } else try { speechSynthesis.cancel(); } catch { /* */ } }}>{voice ? <Mic size={18} /> : <MicOff size={18} />} Auctioneer voice</button>
      <button className={`btn-ghost ${purse ? 'text-gold' : ''}`} onClick={() => setPurse(!purse)} title="Show the purse board all the time (it also shows by itself between players)">💰 Purse board</button><button className="btn-ghost" onClick={() => document.documentElement.requestFullscreen?.()}><Maximize size={18} /> Full screen</button><button className="btn-ghost" onClick={() => setSp({})}>Exit TV</button></div>
    <div className="mt-6 space-y-6">{banner}
      {a.status === 'completed' ? <Ceremony s={s} lots={lots} M={M} /> : showPurse ? <PurseBoard s={s} lots={lots} /> : a.status === 'live' ? <div className="grid gap-6 xl:grid-cols-[1fr_420px]"><LiveStage s={s} M={M} left={left} tv /><div className="rounded-3xl bg-card/60 p-5"><div className="mb-3 text-[20px] font-bold uppercase text-gold">Live bids</div><BidList s={s} max={9} tv /></div></div>
        : <Waiting s={s} serverNow={serverNow} />}
      {!showPurse && <TeamStrip s={s} tv />}<SponsorStrip spot="auction" dark size={44} className="pt-2" /></div>
    <Result s={s} M={M} tv /><SetIntro s={s} tv voice={voice} /><Reactions reacts={reacts} bar={false} />
  </div>, document.body);

  const tabs: [string, string][] = [['live', a.status === 'completed' ? 'Summary' : 'Live'], ['board', 'Leaderboard'], ['squads', 'Squads & players'], ['history', 'History'], ...(admin ? [['admin', 'Control room'] as [string, string]] : [])];
  return <div className="space-y-4 pb-4">
    {head}
    <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3">{tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`shrink-0 rounded-full border px-3.5 py-2 text-[13px] font-semibold ${tab === k ? 'border-gold bg-gold text-[#14100a]' : 'border-line bg-card2 text-sub'}`}>{k === 'admin' && <Settings2 size={13} className="mr-1 inline" />}{l}</button>)}</div>
    {banner}
    {tab === 'live' && (a.status === 'completed' ? <><Ceremony s={s} lots={lots} M={M} /><Squads s={s} lots={lots} M={M} captain={false} targets={{}} setTarget={() => { }} /></>
      : a.status === 'live' ? <><LiveStage s={s} M={M} left={left} />{!captain && <GuessBox s={s} id={id} mine={mine.guesses} setMine={f => setMine(m => ({ ...m, guesses: f(m.guesses) }))} />}
        <Reactions reacts={reacts} react={react} /><TeamStrip s={s} compact /><div className="card p-3"><div className="eyebrow mb-2">Bidding history</div><BidList s={s} /></div>
        {s.upcoming.length > 0 && <div className="text-[12.5px] text-sub"><b className="text-ink">Coming up: </b>{s.upcoming.slice(0, 5).map(u => u.name).join(' · ')}</div>}
        {!captain && <p className="text-center text-[12px] text-mute">You are watching live{s.watching ? ` with ${s.watching - 1} others` : ''}. Only the captains chosen by the admins can bid.</p>}</>
      : <Waiting s={s} serverNow={serverNow} />)}
    {tab === 'board' && <Board s={s} lots={lots} M={M} />}
    {tab === 'squads' && <Squads s={s} lots={lots} M={M} captain={captain} targets={mine.targets} setTarget={setTarget} />}
    {tab === 'history' && <History s={s} id={id} />}
    {tab === 'admin' && admin && <AuctionAdmin id={id} s={s} take={take} reload={reload} lots={lots} />}
    {captain && tab === 'live' && a.status !== 'completed' && <CaptainPanel s={s} id={id} take={take} targets={mine.targets} />}
    <Result s={s} M={M} /><SetIntro s={s} />
    {toast && createPortal(<div className="fixed inset-x-0 top-[calc(80px+var(--sat))] z-[132] mx-auto w-fit rounded-full border border-gold bg-[#0b1328] px-5 py-2.5 text-[14px] font-bold text-gold shadow-xl">{toast}</div>, document.body)}
  </div>;
}
