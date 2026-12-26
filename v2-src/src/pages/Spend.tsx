import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Gift, Loader2, Repeat, Search, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { shop, type Board } from '../lib/more';
import { KINDS, bannerStyle, bubbleStyle, frameStyle, looks, nameStyle, sellValue, type Item, type Kind, type Mine } from '../lib/looks';
import { Avatar, Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';

// Spend Gold: the shop (frames, titles, name colours, badges, banners, chat bubbles, team fan packs), my items (wear, sell back),
// gifts to friends, trades with other members, and the team support meter. Looks only — never an advantage in a game.
type Tab = 'shop' | 'auctions' | 'mine' | 'trades' | 'support';
const TABS: [Tab, string][] = [['shop', '🛍️ Shop'], ['auctions', '🔨 Auctions'], ['mine', '🎒 My items'], ['trades', '🔁 Trades'], ['support', '📣 Support meter']];
const CAME: Record<string, string> = { auction: '🔨 won at auction', gift: '🎁 gift', trade: '🔁 traded', pack: '🛡️ from a pack' };

export default function Spend() {
  const { M, s09 } = useData(); const { profile, photo } = useAuth();
  const [sp, setSp] = useSearchParams(); const tab = (sp.get('tab') as Tab) || 'shop'; const setTab = (t: Tab) => setSp(t === 'shop' ? {} : { tab: t });
  const [B, setB] = useState<Board | null | undefined>(null), [L, setL] = useState<Mine | null | undefined>(null), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [busy, setBusy] = useState('');
  const [team, setTeam] = useState(''), [amt, setAmt] = useState(5), [cat, setCat] = useState<Kind | 'all'>('all'), [gift, setGift] = useState<Item | null>(null), [offer, setOffer] = useState(false);
  const load = (fresh = true) => { shop.board().then(setB).catch(e => setMsg({ t: e.message, bad: true })); looks.mine(fresh).then(setL).catch(e => setMsg({ t: e.message, bad: true })); };
  useEffect(() => load(false), []);
  const teams = useMemo(() => (s09?.teams || []).map((t: any) => t.name as string), [s09]);
  const tObj = (name: string) => M ? [...M.teams.values()].find((t: any) => String(t.raw || t.name).toUpperCase().replace('GAINTS', 'GIANTS') === name.toUpperCase().replace('GAINTS', 'GIANTS')) || null : null;
  const run = async (k: string, f: () => Promise<any>, ok: string) => { setBusy(k); setMsg(null); try { await f(); setMsg({ t: ok }); load(); window.dispatchEvent(new Event('lcl-wallet')); } catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(''); };
  if (!M) return <Loading />;
  if (B === undefined || L === undefined) return <Empty title="The Gold shop is not open yet" icon="🪙">An admin needs to run the latest database update first.</Empty>;
  const C = L?.catalog || [], worn = L?.worn || {}, owned = new Set(L?.owned || []);
  const it = (k?: string | null) => C.find(c => c.item === k);
  const hasAll = (c: Item) => c.kind === 'pack' ? (c.meta.items || []).every((i: string) => owned.has(i)) : owned.has(c.item);
  const openIn = (L?.trades || []).filter(t => t.status === 'open' && !t.mine).length;
  const AU = L?.auctions || [], live = AU.filter(a => a.status === 'open'), auOf = (k: string) => live.find(a => a.item === k), need = L?.settings?.requests_needed || 5;
  const me = profile?.full_name || 'You', max = Math.max(1, ...(B?.teams || []).map(t => t.total));
  const Preview = () => <div className="card overflow-hidden"><div className="relative h-24" style={bannerStyle(it(worn.banner)?.meta) || { background: 'linear-gradient(135deg,rgb(var(--card2)),rgb(var(--card)))' }} />
    <div className="flex gap-4 px-4 pb-4"><span className="relative z-10 -mt-10 shrink-0 self-start rounded-full" style={frameStyle(it(worn.frame)?.meta)}><Avatar src={photo} name={me} size={84} /></span>
      <div className="min-w-0 pt-2"><b className="block truncate text-[21px]" style={nameStyle(it(worn.color)?.meta)}>{me} {it(worn.badge)?.meta?.emoji || ''}</b>
        {worn.title && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-gold">{it(worn.title)?.name}</span>}
        <div className="mt-1.5 inline-block rounded-2xl rounded-bl-md bg-card2 px-3 py-1 text-[12.5px]" style={bubbleStyle(it(worn.bubble)?.meta)}>Hi! This is how my chat messages look 👋</div></div></div></div>;
  const Look = ({ c, size = 44 }: { c: Item; size?: number }) => c.kind === 'frame' ? <span className="rounded-full" style={frameStyle(c.meta)}><Avatar src={photo} name={me} size={size} /></span>
    : c.kind === 'color' ? <b className="text-[18px]" style={nameStyle(c.meta)}>Aa</b> : c.kind === 'badge' ? <span className="text-[30px] leading-none">{c.meta.emoji}</span>
    : c.kind === 'banner' ? <span className="block h-11 w-full rounded-lg" style={bannerStyle(c.meta)} /> : c.kind === 'bubble' ? <span className="rounded-2xl rounded-bl-md px-3 py-1 text-[12px]" style={bubbleStyle(c.meta)}>Hello!</span>
    : c.kind === 'pack' ? <span className="grid h-12 w-12 place-items-center rounded-full text-[13px] font-black" style={{ background: `linear-gradient(135deg,${c.meta.c1},${c.meta.c2})`, color: '#fff', textShadow: '0 1px 2px #0008' }}>{c.meta.code}</span>
    : <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10.5px] font-bold uppercase text-gold">{c.name}</span>;
  const wearKind = (c: Item) => c.kind as Exclude<Kind, 'pack'>;

  return <div className="space-y-5">
    <PageHead eyebrow="Gold" title="Gold shop" sub="Dress up your profile, send gifts to friends, trade items and back your team. Everything here is just for fun: it never gives an advantage in predictions, fantasy or battles, and Gold has no cash value." />
    <div className="hscroll-hint no-scrollbar flex gap-1.5 overflow-x-auto pb-1">{TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold ${tab === k ? 'bg-gold text-deep' : 'bg-card2 text-sub'}`}>{l}{k === 'trades' && openIn ? ` (${openIn})` : k === 'auctions' && live.length ? ` (${live.length})` : ''}</button>)}</div>
    {msg && <div className={`card card-pad text-[13.5px] ${msg.bad ? 'text-red' : 'text-pitch'}`}>{msg.t}</div>}

    {(tab === 'shop' || tab === 'mine') && L && <Preview />}

    {tab === 'shop' && L && <>
      <div className="flex gap-1.5 overflow-x-auto pb-1">{[['all', '✨', 'All'] as const, ...KINDS.map(k => [k.k, k.icon, k.label] as const)].map(([k, i, l]) => <button key={k} onClick={() => setCat(k as any)} className={`shrink-0 rounded-full px-3 py-1.5 text-[12.5px] ${cat === k ? 'bg-gold/20 font-bold text-gold ring-1 ring-gold' : 'bg-card2 text-sub'}`}>{i} {l}</button>)}</div>
      {KINDS.filter(k => cat === 'all' || cat === k.k).map(k => { const list = C.filter(c => c.kind === k.k && !c.hidden); if (!list.length) return null;
        return <Section key={k.k} title={`${k.icon} ${k.label}`} eyebrow={k.hint}><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{list.map(c => { const own = hasAll(c), on = c.kind !== 'pack' && (worn as any)[c.kind] === c.item;
          return <div key={c.item} className={`card flex flex-col items-center gap-1.5 p-3 text-center ${on ? 'border-gold' : ''}`}>
            <div className="grid h-14 w-full place-items-center"><Look c={c} /></div>
            <span className="text-[12.5px] font-semibold leading-tight">{c.name}</span>
            {c.kind === 'pack' && <span className="text-[10.5px] text-mute">frame + "{c.meta.code} Ultra" + name colour</span>}
            {c.left != null && !own && <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${c.left === 0 ? 'bg-red/15 text-red' : c.left <= 3 ? 'bg-gold/20 text-gold' : 'bg-card2 text-mute'}`}>{c.left === 0 ? 'Sold out' : c.left <= 3 ? `Only ${c.left} left!` : `📦 ${c.left} left`}</span>}
            {!own && c.left === 0 ? (auOf(c.item) ? <button className="btn-gold btn-sm w-full" onClick={() => setTab('auctions')}>🔨 In auction — bid</button>
              : <button className={`btn-sm w-full ${c.my_request ? 'btn-ghost' : 'btn-gold'}`} disabled={!!busy} onClick={() => run('rq' + c.item, () => looks.request(c.item, !c.my_request), c.my_request ? 'Request taken back.' : `Requested! When ${need} members ask, a ${L.settings?.hours || 48}-hour auction starts — you'll get a notification.`)}>{c.my_request ? `✓ Requested (${c.requests}/${need})` : `🙋 Request (${c.requests || 0}/${need})`}</button>)
            : own ? (c.kind === 'pack' ? <span className="text-[12px] font-bold text-pitch">✓ You have it</span>
              : <button className={`btn-sm w-full ${on ? 'btn-gold' : 'btn-ghost'}`} disabled={!!busy} onClick={() => run(c.item, () => looks.wear(wearKind(c), on ? null : c.item), on ? 'Taken off.' : 'Now wearing ' + c.name + '.')}>{on ? <><Check size={14} />Wearing</> : 'Wear'}</button>)
              : <button className="btn-gold btn-sm w-full" disabled={!!busy} onClick={() => { if (confirm(`Buy ${c.name} for 🪙${c.price}?`)) run(c.item, () => looks.buy(c.item), `You bought ${c.name}!`); }}>{busy === c.item ? <Loader2 size={14} className="animate-spin" /> : `Buy 🪙${c.price}`}</button>}
            {c.left !== 0 && <button className="text-[11.5px] font-semibold text-gold" onClick={() => setGift(c)}><Gift size={12} className="mr-1 inline" />Gift to a friend</button>}
          </div>; })}</div></Section>; })}
    </>}

    {tab === 'auctions' && L && <>
      <div className="card card-pad text-[13px] text-sub"><b className="block text-[15px] text-ink">🔨 How auctions work</b>Every item has limited stock. When one sells out, tap <b>🙋 Request</b>. Once {need} members have asked, a <b>{L.settings?.hours || 48}-hour auction</b> opens with {L.settings?.copies || 3} new copies. Bids start at the shop price; the top {L.settings?.copies || 3} bids win and pay what they bid. Your coins are held while you bid and come back if you don't win.</div>
      {!AU.length && <Empty title="No auctions right now" icon="🔨">They start when enough members request a sold-out item.</Empty>}
      {AU.map(a => <AuctionCard key={a.id} a={a} c={it(a.item)} run={run} busy={busy} owned={hasAll(it(a.item) || ({ kind: 'x', meta: {}, item: a.item } as any))} Look={Look} />)}
    </>}

    {tab === 'mine' && L && <>
      <label className="card flex items-center gap-3 p-3 text-[13px]"><input type="checkbox" checked={worn.showcase !== false} onChange={e => run('sc', () => looks.setShowcase(e.target.checked), e.target.checked ? 'Your collection is shown on your player page.' : 'Your collection is hidden from your player page.')} />
        <span><b>Show my collection on my player page</b><span className="block text-[11.5px] text-mute">Others can see your items (and ask you for a trade). What you wear always shows.</span></span></label>
      {!owned.size ? <Empty title="No items yet" icon="🎒">Buy something in the <button className="text-gold underline" onClick={() => setTab('shop')}>Shop</button> — or ask a friend for a gift 😉</Empty>
        : KINDS.filter(k => k.k !== 'pack').map(k => { const list = C.filter(c => c.kind === k.k && owned.has(c.item)); if (!list.length) return null;
          return <Section key={k.k} title={`${k.icon} ${k.label}`}><div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{list.map(c => { const on = (worn as any)[c.kind] === c.item, v = sellValue(c, C);
            return <div key={c.item} className={`card flex flex-col items-center gap-1.5 p-3 text-center ${on ? 'border-gold' : ''}`}>
              <div className="grid h-14 w-full place-items-center"><Look c={c} /></div>
              <span className="text-[12.5px] font-semibold leading-tight">{c.name}</span>{L.came[c.item] && CAME[L.came[c.item]] && <span className="text-[10.5px] text-mute">{CAME[L.came[c.item]]}</span>}
              <button className={`btn-sm w-full ${on ? 'btn-gold' : 'btn-ghost'}`} disabled={!!busy} onClick={() => run(c.item, () => looks.wear(wearKind(c), on ? null : c.item), on ? 'Taken off.' : 'Now wearing ' + c.name + '.')}>{on ? <><Check size={14} />Wearing</> : 'Wear'}</button>
              <button className="text-[11.5px] text-mute underline" disabled={!!busy} onClick={() => { if (confirm(`Sell ${c.name} back for 🪙${v}? (half its price) It will be gone from your items.`)) run('sell' + c.item, () => looks.sell(c.item), `Sold — 🪙${v} back in your wallet.`); }}>Sell back · 🪙{v}</button>
            </div>; })}</div></Section>; })}
      {!!L.gifts.length && <Section title="🎁 Gifts you got"><div className="card divide-y divide-line/60">{L.gifts.map((g, i) => <div key={i} className="px-3 py-2 text-[13px]"><b>{g.from}</b> sent you <b>{it(g.item)?.name || g.item}</b>{g.note ? ` — "${g.note}"` : ''}<span className="block text-[11px] text-mute">{new Date(g.at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></div>)}</div></Section>}
    </>}

    {tab === 'trades' && L && <>
      <div className="card card-pad flex flex-wrap items-center justify-between gap-3"><div><b className="text-[15px]">🔁 Swap items with other members</b><p className="text-[12.5px] text-sub">Offer one of your items for one of theirs. If they accept, the items change hands at once — no Gold involved.</p></div>
        <button className="btn-gold" disabled={!owned.size} onClick={() => setOffer(true)}><Repeat size={15} /> Make an offer</button></div>
      {!owned.size && <p className="text-[12.5px] text-mute">You need at least one item to trade.</p>}
      {(['in', 'out', 'done'] as const).map(g => { const list = L.trades.filter(t => g === 'done' ? t.status !== 'open' : t.status === 'open' && (g === 'in' ? !t.mine : t.mine)); if (!list.length) return null;
        return <Section key={g} title={g === 'in' ? '📥 Offers for you' : g === 'out' ? '📤 Your open offers' : '🗂️ Recent'}><div className="card divide-y divide-line/60">{list.map(t => <div key={t.id} className="flex flex-wrap items-center gap-3 p-3 text-[13px]">
          <span className="min-w-0 flex-1">{t.mine ? <>You offer <b>{it(t.give)?.name}</b> to <b>{t.who}</b> for their <b>{it(t.want)?.name}</b></> : <><b>{t.who}</b> offers <b>{it(t.give)?.name}</b> for your <b>{it(t.want)?.name}</b></>}{t.note ? <span className="block text-mute">"{t.note}"</span> : null}
            {g === 'done' && <span className="block text-[11.5px] font-semibold text-mute">{({ accepted: '✅ Done', declined: '❌ Declined', cancelled: 'Cancelled', expired: '⌛ Expired' } as any)[t.status]}</span>}</span>
          {g === 'in' && <><button className="btn-gold btn-sm" disabled={!!busy} onClick={() => run('t' + t.id, () => looks.answer(t.id, true), 'Trade done! The items have swapped.')}>Accept</button><button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => run('t' + t.id, () => looks.answer(t.id, false), 'Offer declined.')}>Decline</button></>}
          {g === 'out' && <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => run('t' + t.id, () => looks.answer(t.id, false), 'Offer cancelled.')}><X size={14} /> Cancel</button>}
        </div>)}</div></Section>; })}
      {!L.trades.length && <p className="text-[13px] text-mute">No trades yet.</p>}
    </>}

    {tab === 'support' && <>
    <Section title="📣 Team support meter" eyebrow="This season · which team has the loudest fans?">
      <div className="card card-pad space-y-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <select className="select h-11" value={team} onChange={e => setTeam(e.target.value)} aria-label="Team"><option value="">Choose a team…</option>{teams.map((t: string) => <option key={t} value={t}>{tObj(t)?.name || t}</option>)}</select>
          <div className="flex items-center gap-1">{[1, 5, 10, 25].map(v => <button key={v} type="button" onClick={() => setAmt(v)} className={`chip !h-11 !px-3 ${amt === v ? '!border-gold !bg-gold/15 !text-gold' : ''}`}>🪙{v}</button>)}</div>
          <button className="btn-gold h-11" disabled={!team || !!busy} onClick={() => run('sup', () => shop.support(team, amt), `Thanks! You gave 🪙${amt} to ${tObj(team)?.name || team}.`)}>{busy === 'sup' ? <Loader2 size={15} className="animate-spin" /> : null}Back them</button>
        </div>
        <p className="text-[11.5px] text-mute">Up to 🪙100 a day{B ? ` · you gave 🪙${Number(B.today).toFixed(0)} today` : ''}.</p>
      </div>
      {B === null ? <div className="card card-pad"><Loader2 className="animate-spin" /></div> : !B.teams.length ? <div className="card card-pad text-[13px] text-mute">No support yet this season — be the first!</div>
        : <div className="card mt-3 divide-y divide-line/70">{B.teams.map((t, i) => { const T = tObj(t.team); return <div key={t.team} className="p-3">
          <div className="flex items-center gap-3"><span className="w-5 text-center text-[13px] font-bold text-mute">{i + 1}</span>{T && <TeamBadge t={T} size={32} />}<b className="min-w-0 flex-1 truncate text-[14px]">{T?.name || t.team}</b><span className="score text-[18px] text-gold">🪙{Number(t.total).toFixed(0)}</span></div>
          <div className="ml-8 mt-1.5 h-2 overflow-hidden rounded-full bg-card2"><div className="h-full rounded-full bg-gradient-to-r from-gold/70 to-gold" style={{ width: `${Math.max(3, t.total / max * 100)}%` }} /></div>
          <div className="ml-8 mt-1 text-[11.5px] text-mute">{t.fans} fan{t.fans === 1 ? '' : 's'} · top: {t.top.map((u, k) => `${['🥇', '🥈', '🥉'][k]} ${u.name} ${Number(u.amt).toFixed(0)}`).join('  ')}{B.mine[t.team] ? ` · you: 🪙${Number(B.mine[t.team]).toFixed(0)}` : ''}</div>
        </div>; })}</div>}
    </Section>

    </>}

    {gift && L && <GiftBox c={gift} onClose={() => setGift(null)} run={run} busy={busy} />}
    {offer && L && <OfferBox L={L} onClose={() => setOffer(false)} run={run} busy={busy} />}
    <p className="text-center text-[11.5px] text-mute">Every item has limited stock — sold out? Request it, and enough requests start a 48-hour auction. Selling back returns half the price (an item from a fan pack: half of a third of the pack) and puts the copy back in the shop. Up to 10 gifts a day and 5 open trade offers.</p>
  </div>;
}

function AuctionCard({ a, c, run, busy, owned, Look }: any) {
  const [now, setNow] = useState(Date.now()); useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const full = a.top.length >= a.copies, lowWin = full ? a.top[a.copies - 1].amount : null, floor = Math.max(a.min_bid, a.mine != null && a.top.slice(0, a.copies).some((t: any) => t.me) ? a.mine + 1 : lowWin != null ? lowWin + 1 : a.min_bid);
  const [amt, setAmt] = useState<number>(floor); useEffect(() => setAmt(floor), [floor]);
  const ms = Date.parse(a.ends) - now, h = Math.max(0, Math.floor(ms / 36e5)), m = Math.max(0, Math.floor(ms % 36e5 / 6e4)), open = a.status === 'open' && ms > 0;
  const winning = a.mine != null && a.top.slice(0, a.copies).some((t: any) => t.me);
  if (!c) return null;
  return <div className={`card p-4 ${open ? 'border-gold/50' : ''}`}><div className="flex items-center gap-3"><div className="grid h-14 w-20 shrink-0 place-items-center"><Look c={c} /></div>
    <div className="min-w-0 flex-1"><b className="block text-[15px]">{c.name}</b><span className="text-[12px] text-mute">{a.copies} copies · {a.bids} bid{a.bids === 1 ? '' : 's'} · starts at 🪙{a.min_bid}</span></div>
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${open ? 'bg-red text-white' : 'bg-card2 text-mute'}`}>{open ? `⏱ ${h}h ${m}m` : 'Ended'}</span></div>
    <div className="mt-3 divide-y divide-line/60 rounded-xl bg-card2/50 text-[13px]">{a.top.length ? a.top.map((t: any, i: number) => <div key={i} className={`flex justify-between px-3 py-1.5 ${t.me ? 'font-bold text-gold' : ''}`}><span>{i < a.copies ? '🏅' : '·'} {t.me ? 'You' : t.name}</span><span>🪙{Number(t.amount)}{!open && t.won != null ? (t.won ? ' · won' : '') : ''}</span></div>) : <p className="px-3 py-2 text-mute">No bids yet — be the first!</p>}</div>
    {open && (owned ? <p className="mt-2 text-[12.5px] text-mute">You already have this item.</p> : <div className="mt-3">
      {a.mine != null && <p className={`mb-2 text-[12.5px] font-semibold ${winning ? 'text-pitch' : 'text-red'}`}>{winning ? `✅ You're winning with 🪙${a.mine}` : `⚠️ Outbid — your 🪙${a.mine} is not in the top ${a.copies}. Raise your bid!`}</p>}
      <div className="flex gap-2"><input type="number" className="input flex-1" min={floor} value={amt} onChange={e => setAmt(+e.target.value)} />
        <button className="btn-gold" disabled={!!busy || !(amt >= floor)} onClick={() => run('bid' + a.id, () => looks.bid(a.id, amt), `Bid placed: 🪙${amt}. ${a.mine != null ? `Only 🪙${amt - a.mine} more was held.` : 'The coins are held until the auction ends.'}`)}>{a.mine != null ? 'Raise bid' : 'Bid'}</button></div>
      <p className="mt-1 text-[11.5px] text-mute">Lowest bid that gets in now: 🪙{floor}. Coins are held now; you get them all back if you don't win.</p></div>)}
    {!open && a.mine != null && <p className={`mt-2 text-[12.5px] font-semibold ${a.my_won ? 'text-pitch' : 'text-mute'}`}>{a.my_won ? '🏆 You won it — it\'s in My items.' : `Your bid didn't win — 🪙${a.mine} was returned.`}</p>}
  </div>;
}

function Picker({ onPick }: { onPick: (m: { id: string; name: string; player: string | null }) => void }) {
  const [q, setQ] = useState(''), [L, setL] = useState<{ id: string; name: string; player: string | null }[]>([]);
  useEffect(() => { const t = setTimeout(() => looks.members(q.trim()).then(setL).catch(() => setL([])), 300); return () => clearTimeout(t); }, [q]);
  return <div className="space-y-2"><div className="relative"><Search size={15} className="absolute left-3 top-3 text-mute" /><input className="input pl-9" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Type a member's or player's name…" /></div>
    <div className="max-h-56 space-y-1 overflow-y-auto">{L.map(m => <button key={m.id} className="block w-full rounded-lg bg-card2 px-3 py-2 text-left text-[13.5px] hover:bg-gold/10" onClick={() => onPick(m)}><b>{m.name}</b>{m.player ? <span className="text-mute"> · {m.player}</span> : ''}</button>)}
      {q.trim().length >= 2 && !L.length && <p className="text-[12.5px] text-mute">No member found.</p>}</div></div>;
}
function Sheet({ title, onClose, children }: any) {
  return <div className="fixed inset-0 z-[60] grid place-items-end bg-black/60 sm:place-items-center" onClick={onClose}><div className="card max-h-[88vh] w-full max-w-md overflow-y-auto rounded-b-none p-4 sm:rounded-b-2xl" onClick={e => e.stopPropagation()}>
    <div className="mb-3 flex items-center justify-between"><b className="text-[16px]">{title}</b><button onClick={onClose} aria-label="Close"><X size={18} /></button></div>{children}</div></div>;
}
function GiftBox({ c, onClose, run, busy }: any) {
  const [to, setTo] = useState<any>(null), [note, setNote] = useState('');
  return <Sheet title={`🎁 Gift: ${c.name} (🪙${c.price})`} onClose={onClose}>
    {!to ? <Picker onPick={setTo} /> : <div className="space-y-3"><p className="text-[13.5px]">To <b>{to.name}</b>{to.player ? ` (${to.player})` : ''} <button className="text-[12px] text-gold" onClick={() => setTo(null)}>change</button></p>
      <input className="input" maxLength={120} value={note} onChange={e => setNote(e.target.value)} placeholder="Add a message (optional)" />
      <button className="btn-gold w-full" disabled={!!busy} onClick={async () => { await run('gift', () => looks.gift(c.item, to.id, note), `🎁 Sent ${c.name} to ${to.name}! They'll get a notification.`); onClose(); }}>Send gift · 🪙{c.price}</button>
      <p className="text-[11.5px] text-mute">You pay; the item goes straight into their items (and they wear it if that slot is empty).</p></div>}
  </Sheet>;
}
function OfferBox({ L, onClose, run, busy }: { L: Mine; onClose: () => void; run: any; busy: string }) {
  const [to, setTo] = useState<any>(null), [theirs, setTheirs] = useState<string[] | null>(null), [want, setWant] = useState(''), [give, setGive] = useState(''), [note, setNote] = useState('');
  useEffect(() => { if (to) looks.itemsOf(to.id).then(setTheirs).catch(() => setTheirs([])); }, [to]);
  const nm = (k: string) => L.catalog.find(c => c.item === k)?.name || k;
  const mineOk = L.owned.filter(k => !(theirs || []).includes(k)), wantOk = (theirs || []).filter(k => !L.owned.includes(k));
  return <Sheet title="🔁 Make a trade offer" onClose={onClose}>
    {!to ? <Picker onPick={setTo} /> : <div className="space-y-3"><p className="text-[13.5px]">With <b>{to.name}</b> <button className="text-[12px] text-gold" onClick={() => { setTo(null); setTheirs(null); setWant(''); }}>change</button></p>
      {theirs === null ? <Loader2 className="animate-spin" /> : !wantOk.length ? <p className="text-[13px] text-mute">{to.name} has no items you don't have yet (or keeps the collection hidden).</p> : <>
        <label className="block text-[12px] text-sub">You want<select className="select mt-1 w-full" value={want} onChange={e => setWant(e.target.value)}><option value="">Pick one of their items…</option>{wantOk.map(k => <option key={k} value={k}>{nm(k)}</option>)}</select></label>
        <label className="block text-[12px] text-sub">You give<select className="select mt-1 w-full" value={give} onChange={e => setGive(e.target.value)}><option value="">Pick one of your items…</option>{mineOk.map(k => <option key={k} value={k}>{nm(k)}</option>)}</select></label>
        <input className="input" maxLength={120} value={note} onChange={e => setNote(e.target.value)} placeholder="Add a message (optional)" />
        <button className="btn-gold w-full" disabled={!!busy || !want || !give} onClick={async () => { await run('offer', () => looks.offer(to.id, give, want, note), `Offer sent to ${to.name}. You'll get a notification when they answer.`); onClose(); }}>Send offer</button></>}
    </div>}
  </Sheet>;
}
