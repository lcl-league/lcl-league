import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { R } from '../lib/root';
import { useData } from '../lib/data';
import { useAuth } from '../lib/auth';
import { trade, type TOffer, type TPlayer, type TState, type TSwap } from '../lib/trade';
import { api } from '../lib/supabase';
import { Avatar, Empty, Loading, PageHead, Seg } from '../components/ui';

// International trade window: captains release players, players can list themselves, captains buy with their wallet,
// the player accepts, admins approve. Admins can run a TRIAL window and act as any captain or player to see how it works.
const FLAG: Record<string, string> = { India: '🇮🇳', Australia: '🇦🇺', England: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', Ireland: '🇮🇪', 'New Zealand': '🇳🇿', 'South Africa': '🇿🇦', 'Sri Lanka': '🇱🇰', Afghanistan: '🇦🇫' };
const cr = (n: number) => `${(+n).toFixed(2).replace(/\.00$/, '')} Cr`;
const when = (t: string) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const until = (t?: string | null) => { if (!t) return ''; const ms = Date.parse(t) - Date.now(); if (ms <= 0) return ''; const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; };
const dayOf = (t: string) => new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
const left = (t: string) => { const h = (Date.parse(t) - Date.now()) / 36e5; return h <= 0 ? 'expired' : h < 1 ? `${Math.round(h * 60)} min left` : `${Math.floor(h)}h left`; };
const OFFER: Record<string, string> = { player: '⏳ Waiting for the player', admin: '🛡️ Waiting for admins', approved: '✅ Approved', declined: '👎 Player declined', expired: '⌛ Expired', cancelled: '✖️ Cancelled', rejected: '❌ Admins said no' };
const LIST: Record<string, string> = { pending: '🛡️ Waiting for admins', listed: '🟢 On the trade list', sold: '✅ Sold', rejected: '❌ Admins said no', withdrawn: '↩️ Taken back' };

export default function Trade() {
  const { M } = useData(); const { isAdmin } = useAuth();
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') || 'list') as 'list' | 'teams' | 'mine' | 'feed' | 'admin';
  const [win, setWin] = useState<number | null>(null), [as, setAs] = useState<string>(''), [s, setS] = useState<TState | null>(null);
  const [err, setErr] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const [head, setHead] = useState(true), [swapOk, setSwapOk] = useState(true);
  useEffect(() => { trade.swapsReady().then(setSwapOk); }, []);
  useEffect(() => { api.adminTeam().then(d => setHead(!!d?.me_head)).catch(() => { }); }, []);
  const [owners, setOwners] = useState<Record<string, { id: string; name: string; me: boolean }>>({});
  useEffect(() => { if (s?.win?.trial) trade.trialAdmins(s.win.id).then(setOwners); else setOwners({}); }, [s?.win?.id, s?.win?.trial]);
  const [swaps, setSwaps] = useState<TSwap[]>([]), [swapFor, setSwapFor] = useState<string | null>(null);
  const [q, setQ] = useState(''), [ft, setFt] = useState('all'), [sort, setSort] = useState<'new' | 'hi' | 'lo'>('new'), [how, setHow] = useState(false);
  const load = useCallback(() => trade.state(win, as || null).then(async x => { setS(x); setErr(''); setSwaps(x.win ? await trade.swaps(x.win.id, as || null) : []); }).catch(e => setErr(e.message)), [win, as]);
  useEffect(() => { load(); const i = setInterval(load, 30000); return () => clearInterval(i); }, [load]);
  const act = async (f: () => Promise<any>, done?: string) => { setBusy(true); setMsg(''); try { const r = await f(); setMsg('✓ ' + (typeof r === 'string' ? r : done || 'Done.')); await load(); } catch (e: any) { setMsg('⚠️ ' + e.message); } setBusy(false); };
  useEffect(() => { if (!msg) return; const i = setTimeout(() => setMsg(''), msg.startsWith('⚠️') ? 12000 : 6000); return () => clearTimeout(i); }, [msg]);
  const P = useMemo(() => new Map((s?.players || []).map(p => [p.k, p])), [s]);
  const slug = (k: string) => (M?.players.get(k) as any)?.slug;
  const nm = (k?: string | null) => (k && P.get(k)?.name) || k || '—';
  const go = (t: string) => setSp(t === 'list' ? {} : { tab: t });

  if (err && !s) return <div className="space-y-4"><PageHead eyebrow="International" title="Trade window" /><Empty title="Trade window not available" icon="🔁">{err}</Empty></div>;
  if (!s) return <Loading />;
  const w = s.win, trial = !!w?.trial, as_ = as || null;
  const myTeam = s.teams.find(t => s.me && (t.captain === s.me || t.vc === s.me));
  const listed = s.listings.filter(l => l.status === 'listed');
  const offersTo = (id: number) => s.offerCount[String(id)] || 0;
  const pendL = s.listings.filter(l => l.status === 'pending'), pendO = s.offers.filter(o => o.status === 'admin'), waitP = s.offers.filter(o => o.status === 'player');
  const pendS = swaps.filter(x => x.status === 'admin'), waitS = swaps.filter(x => x.status === 'players');
  const names = (ks: string[]) => ks.map(k => nm(k)).join(' + ');

  const Pl = ({ p, right }: { p: TPlayer; right?: React.ReactNode }) => <div className="flex items-center gap-3 py-2.5">
    <Avatar p={M?.players.get(p.k) as any} name={p.name} size={38} />
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-1.5">{slug(p.k) ? <Link to={`/players/${slug(p.k)}`} className="font-bold hover:text-gold">{p.name}</Link> : <b>{p.name}</b>}
        {s.teams.some(t => t.team === p.team && t.captain === p.k) && <span className="rounded bg-gold/20 px-1.5 text-[10.5px] font-bold text-gold">C</span>}
        {s.teams.some(t => t.team === p.team && t.vc === p.k) && <span className="rounded bg-card2 px-1.5 text-[10.5px] font-bold text-sub">VC</span>}
        {p.home !== p.team && <span className="text-[11px] text-mute">from {FLAG[p.home]} {p.home}</span>}</div>
      <div className="text-[12px] text-sub">{p.role || '—'}{p.info?.m12 ? ` · ${p.info.m12} intl matches, ${p.info.r12} runs, ${p.info.w12} wkts (12 mo)` : ''}</div>
    </div>
    <span className="shrink-0 rounded-lg border border-gold/40 bg-gold/10 px-2 py-0.5 text-[13.5px] font-extrabold tabular-nums text-gold">{cr(p.price)}</span>{right}</div>;

  const Btn = ({ onClick, children, kind = 'ghost' }: { onClick: () => void; children: React.ReactNode; kind?: 'ghost' | 'gold' | 'red' }) =>
    <button disabled={busy} onClick={onClick} className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-bold disabled:opacity-50 ${kind === 'gold' ? 'bg-gold text-[#14100a]' : kind === 'red' ? 'border border-red/50 text-red' : 'border border-line text-ink hover:border-gold'}`}>{children}</button>;

  return <div className="space-y-4">
    <PageHead eyebrow="International" title="Trade window" sub="Release players, buy and swap with your team wallet. Fixed prices from 5 to 10 Cr, set by each player's performance and activity." />
    <div className="card overflow-hidden"><button onClick={() => setHow(!how)} className="flex w-full items-center justify-between px-4 py-2.5 text-[13px] font-semibold"><span>📘 How a trade works</span><span className="text-mute">{how ? '▲' : '▼'}</span></button>
      {how && <ol className="grid gap-2 border-t border-line/60 p-3 text-[12.5px] sm:grid-cols-4">{[['📤', 'Release', 'Captain releases a player (or a player asks to leave). Admins approve; his price goes into the team wallet.'], ['🛒', 'Buy or swap', 'Another captain sends a buy or swap request. The money is held from his wallet.'], ['✋', 'Player agrees', 'The player accepts or declines in “My requests”.'], ['🛡️', 'Admins approve', 'Admins check and approve. The move appears in the Trade feed.']].map(([i, t, d], n) =>
        <li key={n} className="rounded-xl bg-card2 p-2.5"><div className="text-[18px]">{i}</div><b className="block">{n + 1}. {t}</b><span className="text-sub">{d}</span></li>)}</ol>}</div>
    {s.windows.length > 1 && <div className="flex flex-wrap gap-1.5">{s.windows.map(x => <button key={x.id} onClick={() => setWin(x.id)} className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${w?.id === x.id ? 'border-gold bg-gold/15 text-gold' : 'border-line text-sub'}`}>{x.trial ? '🧪 ' : ''}{x.name} · {x.status}</button>)}</div>}
    {!w ? <><Empty title="No trade window yet" icon="🔁">The next trade window opens between tournaments. Admins announce it here.</Empty>{isAdmin && <AdminSetup s={s} onDone={id => { setWin(id); go('admin'); }} act={act} busy={busy} />}{msg && <p className="text-[13px]">{msg}</p>}</> : <>
      <div className={`card card-pad flex flex-wrap items-center gap-2 ${trial ? 'border-purple-400/50' : ''}`}>
        <b className="text-[15px]">{trial ? '🧪 ' : '🔁 '}{w.name}</b>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${w.status === 'open' ? 'bg-pitch/20 text-pitch' : 'bg-card2 text-sub'}`}>{w.status === 'open' ? 'OPEN' : w.status === 'setup' ? (s.admin ? 'BEING PREPARED · hidden from fans' : 'NOT OPEN YET') : 'CLOSED'}</span>
        {trial && <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[11px] font-bold text-purple-300">TRIAL · admins only · nothing is real · players accept automatically · head admin approves</span>}
        <span className="ml-auto text-[12px] text-sub">{w.opens_at ? `Opens ${when(w.opens_at)}` : ''}{w.closes_at ? ` · closes ${when(w.closes_at)}` : ''} · each team must release {w.min_release}+ before buying</span>
        {w.status === 'open' && until(w.closes_at) && <div className="w-full text-[12.5px]">⏳ Closes in <b className="text-gold">{until(w.closes_at)}</b></div>}
        <div className="grid w-full grid-cols-4 gap-2 pt-1 text-center">{([['Listed', listed.length], ['Transfers', s.events.filter(e => e.kind === 'sold').length], ['Swaps', s.events.filter(e => e.kind === 'swap').length], ['Spent', cr(s.events.filter(e => e.kind === 'sold').reduce((a, e) => a + (+(e.price || 0)), 0))]] as [string, any][]).map(([l, v]) =>
          <div key={l} className="rounded-xl bg-card2 px-1 py-2"><b className="block text-[16px] tabular-nums">{v}</b><span className="text-[10.5px] uppercase tracking-wide text-mute">{l}</span></div>)}</div>
      </div>
      {trial && s.admin && <div className="card card-pad flex flex-wrap items-center gap-2 border-purple-400/50 bg-purple-500/10 text-[13px]">
        {Object.entries(owners).find(([, o]) => o.me) ? <div className="w-full"><b>🧑‍✈️ Your sample team:</b> {(() => { const [t] = Object.entries(owners).find(([, o]) => o.me)!; return <>{FLAG[t]} {t} — you are its captain. Release 4 players, buy from other admins' teams, and answer requests for your players in "My requests".</>; })()}</div> : null}
{s.seeall !== false && <>        <b>🎭 Act as:</b>
        <select value={as} onChange={e => setAs(e.target.value)} className="input max-w-[280px] py-1.5 text-[13px]">
          <option value="">{Object.values(owners).some(o => o.me) ? 'My sample team (captain)' : 'Me (admin)'}</option>
          {s.teams.map(t => <optgroup key={t.team} label={`${FLAG[t.team] || ''} ${t.team}`}>{s.players.filter(p => p.team === t.team).map(p => <option key={p.k} value={p.k}>{p.name}{t.captain === p.k ? ' (captain)' : t.vc === p.k ? ' (vice-captain)' : ''}</option>)}</optgroup>)}
        </select></>}
        <span className="text-sub">{as ? `You now see and do everything as ${nm(as)}${myTeam ? `, captain of ${myTeam.team}` : ''}. Switch to the player or admins to answer.` : 'Pick a captain to release or buy, a player to answer a request. Approvals are done as yourself (Admin tab).'}</span>
      </div>}
      {myTeam && <div className="card card-pad flex flex-wrap items-center gap-3 border-gold/40 text-[13px]">
        <span className="text-[22px]">{FLAG[myTeam.team]}</span><div><div className="eyebrow">Your team wallet · {myTeam.team}</div><b className="text-[20px] text-gold">{cr(myTeam.wallet ?? 0)}</b> <span className="text-sub">free{myTeam.held ? ` · ${cr(myTeam.held)} held for requests` : ''}</span></div>
        <div className="ml-auto text-right"><div className="eyebrow">Released</div><b className={myTeam.released >= w.min_release ? 'text-pitch' : 'text-red'}>{myTeam.released} / {w.min_release}</b></div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-card2"><div className={`h-full rounded-full ${myTeam.released >= w.min_release ? 'bg-pitch' : 'bg-gold'}`} style={{ width: `${Math.min(100, myTeam.released / Math.max(1, w.min_release) * 100)}%` }} /></div>
        {myTeam.released < w.min_release && <p className="w-full text-[12px] text-sub">Release {w.min_release - myTeam.released} more player{w.min_release - myTeam.released === 1 ? '' : 's'} before you can buy.</p>}
      </div>}
      {s.admin && !swapOk && <div className="rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-[13px]">⚠️ <b>Swaps are not switched on yet.</b> Run <b>52 trade swaps.sql</b> in Supabase once.</div>}
      {s.admin && head && s.seeall !== false && tab !== 'admin' && pendL.length + pendO.length + pendS.length > 0 && <button onClick={() => go('admin')} className="w-full rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-left text-[13px]">🛡️ <b>{pendL.length + pendO.length + pendS.length} waiting for your approval</b> ({pendL.length} releases / leave requests, {pendO.length} transfers, {pendS.length} swaps) — <u>open Admin</u></button>}
      {myTeam && (() => { const leaving = s.listings.filter(l => l.from_team === myTeam.team && l.kind === 'self' && ['pending', 'listed'].includes(l.status));
        return leaving.length ? <button onClick={() => go('mine')} className="w-full rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-left text-[13px]">🙋 <b>{leaving.length} of your players asked to leave:</b> {leaving.map(l => nm(l.k)).join(', ')} — see <u>My requests</u></button> : null; })()}
      <div className="overflow-x-auto no-scrollbar"><Seg label="Trade" value={tab} onChange={go} options={[['list', `Trade list (${listed.length})`], ['teams', 'Teams & wallets'], ['mine', 'My requests'], ['feed', 'Trade feed'], ...(s.admin && s.seeall !== false ? [['admin', `🛡️ Admin${pendL.length + pendO.length + pendS.length ? ` (${pendL.length + pendO.length + pendS.length})` : ''}`]] as any : [])]} /></div>
      {msg && createPortal(<div onClick={() => setMsg('')} className={`fixed inset-x-3 bottom-24 z-[95] mx-auto max-w-[520px] rounded-2xl border px-4 py-3 text-[14px] font-semibold shadow-2xl ${msg.startsWith('⚠️') ? 'border-red/60 bg-[#3a1418] text-white' : 'border-pitch/60 bg-[#0f2a1c] text-white'}`}>{msg}<div className="mt-0.5 text-[11px] font-normal text-white/60">Tap to close</div></div>, document.body)}
      {swapFor && myTeam && <SwapBox s={s} want={swapFor} myTeam={myTeam.team} wallet={myTeam.wallet ?? 0} onClose={() => setSwapFor(null)} busy={busy}
        onSend={(give, get) => { act(() => trade.swapPropose(w.id, give, get, as_)); setSwapFor(null); }} />}

      {tab === 'list' && listed.length > 0 && <div className="flex flex-wrap gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="🔍 Search player" className="input h-10 w-full text-[13px] sm:w-auto sm:flex-1" />
        <select value={ft} onChange={e => setFt(e.target.value)} className="select h-10 min-w-0 flex-1 sm:flex-none sm:w-auto" aria-label="Team"><option value="all">All teams</option>{[...new Set(listed.map(l => l.from_team))].map(t => <option key={t} value={t}>{FLAG[t]} {t}</option>)}</select>
        <select value={sort} onChange={e => setSort(e.target.value as any)} className="select h-10 min-w-0 flex-1 sm:flex-none sm:w-auto" aria-label="Sort"><option value="new">Newest</option><option value="hi">Price: high to low</option><option value="lo">Price: low to high</option></select></div>}
      {tab === 'list' && <div className="card divide-y divide-line/60 px-4">{listed.filter(l => (ft === 'all' || l.from_team === ft) && (!q.trim() || nm(l.k).toLowerCase().includes(q.trim().toLowerCase())))
        .sort((a, b) => sort === 'hi' ? b.price - a.price : sort === 'lo' ? a.price - b.price : b.created_at.localeCompare(a.created_at)).map(l => { const p = P.get(l.k)!; const mine = myTeam && s.offers.find(o => o.listing === l.id && o.to_team === myTeam.team && ['player', 'admin'].includes(o.status));
        return <div key={l.id}><div className="pt-2 text-[11px] text-mute">{FLAG[l.from_team]} {l.from_team} · {l.kind === 'self' ? 'asked to be traded' : 'released'}{offersTo(l.id) ? ` · ${offersTo(l.id)} request${offersTo(l.id) > 1 ? 's' : ''}` : ''}</div>
          <Pl p={p} right={myTeam && myTeam.team !== l.from_team && w.status === 'open' ? (mine ? <span className="text-[11.5px] text-sub">{OFFER[mine.status]}</span> : <><Btn kind="gold" onClick={() => { if (confirm(`Ask to buy ${p.name} for ${cr(l.price)}? The money is held from your wallet until he answers.`)) act(() => trade.buy(l.id, as_)); }}>Buy</Btn><Btn onClick={() => setSwapFor(p.k)}>🔄 Swap</Btn></>) : null} /></div>; })}
        {!listed.length && <p className="py-6 text-center text-[13px] text-mute">No one is on the trade list yet. Captains release players from the Teams tab.</p>}</div>}

      {tab === 'teams' && <div className="space-y-3">{s.seeall === false && <p className="rounded-xl bg-card2 px-3 py-2 text-[12.5px] text-sub">🔒 You see your own squad and wallet only. Other teams' players appear on the <b>Trade list</b> once admins approve them.</p>}
        {[...s.teams].sort((a, b) => (b.team === (myTeam?.team || s.myteam) ? 1 : 0) - (a.team === (myTeam?.team || s.myteam) ? 1 : 0)).map(t => { const cap = myTeam?.team === t.team, squad = s.players.filter(p => p.team === t.team);
        if (s.seeall === false && !cap && t.team !== s.myteam) return <div key={t.team} className="card flex flex-wrap items-center gap-2 px-4 py-3 text-[13px]"><span className="text-[20px]">{FLAG[t.team]}</span><b>{t.team}</b><span className="text-sub">C: {nm(t.captain)} · VC: {nm(t.vc)}{owners[t.team] ? ` · run by ${owners[t.team].name}` : ''}</span><span className="ml-auto text-mute">🔒 squad hidden · released {t.released}/{w.min_release}</span></div>;
        return <div key={t.team} className="card overflow-hidden"><div className="flex flex-wrap items-center gap-2 border-b border-line bg-card2 px-4 py-2.5"><span className="text-[20px]">{FLAG[t.team]}</span><b>{t.team}</b>
          <span className="text-[12px] text-sub">C: {nm(t.captain)} · VC: {nm(t.vc)}{owners[t.team] ? ` · run by ${owners[t.team].name}${owners[t.team].me ? ' (you)' : ''}` : ''}</span>
          <span className="ml-auto text-[12px]">Wallet <b className="text-gold">{t.wallet == null ? '🔒' : cr(t.wallet)}</b> · released <b className={t.released >= w.min_release ? 'text-pitch' : 'text-red'}>{t.released}/{w.min_release}</b></span></div>
          <div className="divide-y divide-line/60 px-4">{squad.map(p => { const l = s.listings.find(x => x.k === p.k && ['pending', 'listed'].includes(x.status));
            const canRel = w.status === 'open' && !l && p.k !== t.captain && p.k !== t.vc && (cap || p.k === s.me) && !s.listings.some(x => x.k === p.k && x.status === 'sold');
            const canSwap = w.status === 'open' && myTeam && myTeam.team !== t.team && p.k !== t.captain && p.k !== t.vc && !s.listings.some(x => x.k === p.k && x.status === 'sold');
            if (canSwap && !l) return <Pl key={p.k} p={p} right={<Btn onClick={() => setSwapFor(p.k)}>🔄 Swap</Btn>} />;
            return <Pl key={p.k} p={p} right={l ? <span className="text-[11.5px] text-sub">{LIST[l.status]}</span> : canRel ? <Btn onClick={() => { if (confirm(p.k === s.me ? `Put yourself on the trade list? Admins approve it first. ${t.team} is paid ${cr(p.price)} if you are sold.` : `Release ${p.name}? Admins approve it first, then ${cr(p.price)} goes to the ${t.team} wallet.`)) act(() => trade.list(w.id, p.k, as_)); }}>{p.k === s.me ? 'List me' : 'Release'}</Btn> : null} />; })}</div></div>; })}</div>}

      {tab === 'mine' && <Mine s={s} nm={nm} P={P} myTeam={myTeam?.team} act={act} as_={as_} Btn={Btn} trial={trial} swaps={swaps} names={names} />}

      {tab === 'feed' && <div className="card divide-y divide-line/60">{s.events.map((e, i) => <div key={e.id}>{(i === 0 || dayOf(s.events[i - 1].at) !== dayOf(e.at)) && <div className="bg-card2 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-mute">{dayOf(e.at)}</div>}<div className="flex gap-3 px-4 py-3">
        <span className="text-[20px]">{e.kind === 'sold' ? '🔁' : e.kind === 'swap' ? '🤝' : e.kind === 'release' ? '📤' : '🙋'}</span>
        <div className="min-w-0 flex-1"><div className={`text-[13.5px] ${e.kind === 'sold' ? 'font-bold' : ''}`}>{e.kind === 'sold' && e.from_team && e.to_team ? <>{FLAG[e.from_team]} → {FLAG[e.to_team]} </> : null}{e.text}</div>
          <div className="text-[11.5px] text-mute">{new Date(e.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div></div>{e.price ? <span className="self-center rounded-lg bg-gold/10 px-2 py-0.5 text-[12.5px] font-bold text-gold">{cr(e.price)}</span> : null}</div></div>)}
        {!s.events.length && <p className="p-6 text-center text-[13px] text-mute">Every approved release and transfer appears here.</p>}</div>}

      {tab === 'admin' && s.admin && s.seeall !== false && <div className="space-y-4">
        {trial && !head && <div className="rounded-xl bg-purple-500/10 px-3 py-2 text-[13px]">🧪 In this trial only the head admin approves. You can see what is waiting.</div>}
        {trial && head && <div className="card card-pad flex flex-wrap items-center gap-2 text-[13px]"><span className="flex-1">🙋 Make some players ask to leave their team on their own (2 per team, never the captain or vice-captain). They appear below for you to approve.</span>
          <Btn kind="gold" onClick={() => act(async () => `${await trade.leavers(w.id, 2)} players asked to leave.`)}>Add players who want to leave</Btn></div>}
        <div className="card card-pad space-y-2"><div className="eyebrow">Releases and list requests to approve ({pendL.length})</div>
          {pendL.map(l => { const p = P.get(l.k)!; return <div key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-card2 px-3 py-2 text-[13px]">
            <span className="min-w-0 flex-1"><b>{p?.name}</b> ({FLAG[l.from_team]} {l.from_team}, {cr(l.price)}) — {l.kind === 'release' ? `released by ${nm(l.by_key)}` : 'asked to be traded himself'} · {when(l.created_at)}</span>
            <Btn kind="gold" onClick={() => act(() => trade.decideListing(l.id, true), 'Approved.')}>Approve</Btn><Btn kind="red" onClick={() => act(() => trade.decideListing(l.id, false), 'Declined.')}>Decline</Btn></div>; })}
          {!pendL.length && <p className="text-[12.5px] text-mute">Nothing waiting.</p>}</div>
        <div className="card card-pad space-y-2"><div className="eyebrow">Transfers to approve ({pendO.length})</div>
          {pendO.map(o => { const p = P.get(o.k)!; return <div key={o.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-card2 px-3 py-2 text-[13px]">
            <span className="min-w-0 flex-1"><b>{p?.name}</b>: {FLAG[p?.team]} {p?.team} → {FLAG[o.to_team]} {o.to_team} for <b>{cr(o.price)}</b> · player accepted · {left(o.expires_at)}</span>
            <Btn kind="gold" onClick={() => act(() => trade.decideOffer(o.id, true), 'Transfer approved.')}>Approve</Btn><Btn kind="red" onClick={() => act(() => trade.decideOffer(o.id, false), 'Transfer declined.')}>Decline</Btn></div>; })}
          {!pendO.length && <p className="text-[12.5px] text-mute">Nothing waiting.</p>}</div>
        <div className="card card-pad space-y-2"><div className="eyebrow">Swaps to approve ({pendS.length})</div>
          {pendS.map(x => <div key={x.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-card2 px-3 py-2 text-[13px]">
            <span className="min-w-0 flex-1">🔄 <b>{names(x.give)}</b> ({FLAG[x.from_team]} → {FLAG[x.to_team]}) for <b>{names(x.gets)}</b> ({FLAG[x.to_team]} → {FLAG[x.from_team]}) · {x.diff > 0 ? `${x.from_team} pays ${cr(x.diff)}` : x.diff < 0 ? `${x.to_team} pays ${cr(-x.diff)}` : 'no money'} · all agreed · {left(x.expires_at)}</span>
            <Btn kind="gold" onClick={() => act(() => trade.decideSwap(x.id, true), 'Swap approved.')}>Approve</Btn><Btn kind="red" onClick={() => act(() => trade.decideSwap(x.id, false), 'Swap declined.')}>Decline</Btn></div>)}
          {!pendS.length && <p className="text-[12.5px] text-mute">Nothing waiting.</p>}</div>
        {!!waitS.length && <div className="card card-pad space-y-2"><div className="eyebrow">Swaps waiting for players ({waitS.length}) — answer only for a player with no linked account</div>
          {waitS.map(x => <div key={x.id} className="space-y-1 rounded-xl bg-card2 px-3 py-2 text-[13px]"><div>🔄 {names(x.give)} ↔ {names(x.gets)}</div>
            <div className="flex flex-wrap gap-1.5">{[...x.give, ...x.gets].filter(k => x.ok[k] === undefined).map(k => <Btn key={k} onClick={() => { if (confirm(`Accept for ${nm(k)}? Only after he agreed on WhatsApp.`)) act(() => trade.swapPlayer(x.id, true, k, null)); }}>Accept for {nm(k)}</Btn>)}</div></div>)}</div>}
        {!!waitP.length && <div className="card card-pad space-y-2"><div className="eyebrow">Waiting for the player ({waitP.length}) — answer only for a player who has no linked account</div>
          {waitP.map(o => <div key={o.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-card2 px-3 py-2 text-[13px]">
            <span className="min-w-0 flex-1"><b>{nm(o.k)}</b> → {o.to_team} ({cr(o.price)}) · {left(o.expires_at)}</span>
            <Btn onClick={() => { if (confirm(`Accept for ${nm(o.k)}? Only do this after he agreed on WhatsApp.`)) act(() => trade.answer(o.id, true, null)); }}>Accept for him</Btn></div>)}</div>}
        {(() => { const moves = s.offers.filter(o => o.status === 'approved'); if (!moves.length) return null;
          const txt = moves.map(o => { const l = s.listings.find(x => x.id === o.listing); return `${nm(o.k)}: ${l?.from_team} → ${o.to_team} (${(+o.price).toFixed(2)} Cr)`; }).join('\n');
          return <div className="card card-pad space-y-2 text-[13px]"><div className="eyebrow">📋 Moves to put on the website ({moves.length})</div>
            <pre className="whitespace-pre-wrap rounded-xl bg-card2 p-3 text-[12.5px]">{txt}</pre>
            <p className="text-mute">{trial ? 'Trial only — these are never put on the website.' : 'When the window has closed, send this list to Claude to move these players to their new international teams on the website.'}</p>
            <Btn onClick={() => { navigator.clipboard?.writeText(txt).then(() => setMsg('✓ Copied.'), () => setMsg('Copy did not work — select the text instead.')); }}>Copy list</Btn></div>; })()}
        <div className="card card-pad flex flex-wrap items-center gap-2 text-[13px]"><b>Window:</b>
          {w.status !== 'open' && <Btn kind="gold" onClick={() => { if (confirm('Open the trade window now?')) act(() => trade.status(w.id, 'open'), 'Window open.'); }}>Open now</Btn>}
          {w.status === 'open' && <Btn kind="red" onClick={() => { if (confirm('Close the trade window? Requests still waiting are cancelled.')) act(() => trade.status(w.id, 'closed'), 'Window closed.'); }}>Close window</Btn>}
          {trial && <Btn kind="red" onClick={() => { if (confirm('Delete this trial and everything in it?')) act(async () => { await trade.status(w.id, 'deleted'); setWin(null); setAs(''); }, 'Trial deleted.'); }}>Delete trial</Btn>}</div>
        <AdminSetup s={s} onDone={id => setWin(id)} act={act} busy={busy} edit owners={owners} />
        <AdminSetup s={s} onDone={id => { setWin(id); setAs(''); }} act={act} busy={busy} startClosed />
      </div>}
    </>}
  </div>;
}

function Mine({ s, nm, P, myTeam, act, as_, Btn, trial, swaps, names }: { s: TState; nm: (k?: string | null) => string; P: Map<string, TPlayer>; myTeam?: string; act: (f: () => Promise<any>, d?: string) => void; as_: string | null; Btn: any; trial: boolean; swaps: TSwap[]; names: (ks: string[]) => string }) {
  // trial: the admin running a team answers for its players
  const forMine = trial && myTeam ? s.offers.filter(o => o.status === 'player' && P.get(o.k)?.team === myTeam && o.k !== s.me) : [];
  const toMe = s.offers.filter(o => o.k === s.me), mine = s.offers.filter(o => myTeam && o.to_team === myTeam), lists = s.listings.filter(l => l.by_key === s.me || l.k === s.me);
  const row = (o: TOffer, who: string, extra?: React.ReactNode) => <div key={o.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-card2 px-3 py-2 text-[13px]"><span className="min-w-0 flex-1">{who} · <b>{(+o.price).toFixed(2)} Cr</b> · {OFFER[o.status]}{['player', 'admin'].includes(o.status) ? ` · ${left(o.expires_at)}` : ''}</span>{extra}</div>;
  if (!s.me) return <Empty title="Link your player profile" icon="🔗">Only linked players can take part in trades. Link your account on your <Link to="/profile" className="text-gold">Profile</Link> page.</Empty>;
  return <div className="space-y-4">
    <div className="card card-pad space-y-2"><div className="eyebrow">Teams that want you</div>
      {toMe.map(o => row(o, `${FLAG[o.to_team] || ''} ${o.to_team}`, o.status === 'player' && <><Btn kind="gold" onClick={() => { if (confirm(`Accept the move to ${o.to_team}? Admins approve it last.`)) act(() => trade.answer(o.id, true, as_), 'Accepted — now with admins.'); }}>Accept</Btn><Btn kind="red" onClick={() => act(() => trade.answer(o.id, false, as_), 'Declined.')}>Decline</Btn></>))}
      {!toMe.length && <p className="text-[12.5px] text-mute">No requests for you.</p>}</div>
    {!!forMine.length && <div className="card card-pad space-y-2 border-purple-400/50"><div className="eyebrow">🧪 Trial: other teams want your players — answer as the player</div>
      {forMine.map(o => row(o, `${nm(o.k)} → ${FLAG[o.to_team] || ''} ${o.to_team}`, <><Btn kind="gold" onClick={() => act(() => trade.answer(o.id, true, null), 'Accepted for the player — now with admins.')}>Accept</Btn><Btn kind="red" onClick={() => act(() => trade.answer(o.id, false, null), 'Declined.')}>Decline</Btn></>))}</div>}
    {(() => { const SW: Record<string, string> = { captain: '⏳ Waiting for the other captain', players: '⏳ Waiting for the players', admin: '🛡️ Waiting for admins', approved: '✅ Approved', declined: '👎 Declined', cancelled: '✖️ Cancelled', expired: '⌛ Expired', rejected: '❌ Admins said no' };
      const money = (x: TSwap) => x.diff > 0 ? `${x.from_team} pays ${(+x.diff).toFixed(2)} Cr` : x.diff < 0 ? `${x.to_team} pays ${(-x.diff).toFixed(2)} Cr` : 'no money moves';
      const toUs = swaps.filter(x => myTeam && x.to_team === myTeam), fromUs = swaps.filter(x => myTeam && x.from_team === myTeam), meIn = swaps.filter(x => s.me && [...x.give, ...x.gets].includes(s.me) && x.status === 'players' && x.ok[s.me] === undefined);
      if (!toUs.length && !fromUs.length && !meIn.length && !myTeam) return null;
      const line = (x: TSwap, extra?: React.ReactNode) => <div key={x.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-card2 px-3 py-2 text-[13px]"><span className="min-w-0 flex-1">🔄 <b>{names(x.give)}</b> ({x.from_team}) ↔ <b>{names(x.gets)}</b> ({x.to_team}) · {money(x)} · {SW[x.status]}{['captain', 'players', 'admin'].includes(x.status) ? ` · ${left(x.expires_at)}` : ''}</span>{extra}</div>;
      return <div className="card card-pad space-y-2"><div className="eyebrow">🔄 Swaps</div>
        {meIn.map(x => line(x, <><Btn kind="gold" onClick={() => act(() => trade.swapPlayer(x.id, true, null, as_), 'You agreed to the swap.')}>I agree</Btn><Btn kind="red" onClick={() => act(() => trade.swapPlayer(x.id, false, null, as_), 'You said no — the swap is off.')}>No</Btn></>))}
        {toUs.map(x => line(x, x.status === 'captain' && <><Btn kind="gold" onClick={() => { if (confirm(`Accept this swap? ${x.diff < 0 ? `${(-x.diff).toFixed(2)} Cr is held from your wallet. ` : ''}${trial ? 'It then goes to the head admin.' : 'Then every player must agree, then admins.'}`)) act(() => trade.swapCaptain(x.id, true, as_), 'Swap accepted.'); }}>Accept</Btn><Btn kind="red" onClick={() => act(() => trade.swapCaptain(x.id, false, as_), 'Swap declined.')}>Decline</Btn></>))}
        {fromUs.map(x => line(x, ['captain', 'players'].includes(x.status) && <Btn kind="red" onClick={() => act(() => trade.swapCancel(x.id, as_), 'Swap offer cancelled.')}>Cancel</Btn>))}
        {!toUs.length && !fromUs.length && !meIn.length && <p className="text-[12.5px] text-mute">No swaps yet. Tap 🔄 Swap next to another team's player to offer one.</p>}</div>; })()}
    {myTeam && <div className="card card-pad space-y-2"><div className="eyebrow">🙋 Your players who asked to leave</div>
      {s.listings.filter(l => l.from_team === myTeam && l.kind === 'self').map(l => <div key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-card2 px-3 py-2 text-[13px]"><span className="min-w-0 flex-1"><b>{P.get(l.k)?.name}</b> · {(+l.price).toFixed(2)} Cr · {LIST[l.status]}</span></div>)}
      {!s.listings.some(l => l.from_team === myTeam && l.kind === 'self') && <p className="text-[12.5px] text-mute">None of your players has asked to leave.</p>}
      <p className="text-[12px] text-mute">Admins decide on these. If he is sold, his price goes into your wallet.</p></div>}
    {myTeam && <div className="card card-pad space-y-2"><div className="eyebrow">{myTeam}'s buy requests</div>
      {mine.map(o => row(o, nm(o.k), o.status === 'player' && <Btn kind="red" onClick={() => act(() => trade.cancel(o.id, as_), 'Request cancelled — money back in the wallet.')}>Cancel</Btn>))}
      {!mine.length && <p className="text-[12.5px] text-mute">No buy requests yet.</p>}</div>}
    <div className="card card-pad space-y-2"><div className="eyebrow">Releases and list requests</div>
      {lists.map(l => <div key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-card2 px-3 py-2 text-[13px]"><span className="min-w-0 flex-1"><b>{P.get(l.k)?.name}</b> · {l.kind === 'release' ? 'released' : 'listed himself'} · {LIST[l.status]}</span>
        {l.status === 'pending' && l.by_key === s.me && <Btn onClick={() => act(() => trade.unlist(l.id, as_), 'Taken back.')}>Take back</Btn>}</div>)}
      {!lists.length && <p className="text-[12.5px] text-mute">None.</p>}</div>
  </div>;
}

// Admins: make a window (real or trial), pick the teams, captains and vice-captains. Prices come from data/trade_prices.json and are locked.
function AdminSetup({ s, onDone, act, busy, edit, startClosed, owners = {} }: { s: TState; onDone: (id: number) => void; act: (f: () => Promise<any>, d?: string) => void; busy: boolean; edit?: boolean; startClosed?: boolean; owners?: Record<string, { id: string }> }) {
  const [list, setList] = useState<TPlayer[] | null>(null), [open, setOpen] = useState(!edit && !startClosed);
  const w = edit ? s.win : undefined;
  const [f, setF] = useState({ name: w?.name || 'International trade window', trial: true, min: w?.min_release ?? 4, opens: w?.opens_at?.slice(0, 16) || '', closes: w?.closes_at?.slice(0, 16) || '' });
  const [caps, setCaps] = useState<Record<string, { on: boolean; c: string; v: string; a: string }>>({});
  const [admins, setAdmins] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => { api.adminTeam().then(d => setAdmins((d?.admins || []).filter(a => !a.blocked).map(a => ({ id: a.id, name: a.name || 'Admin' })))).catch(() => { }); }, []);
  useEffect(() => { fetch(R + 'data/trade_prices.json?t=' + Date.now()).then(r => r.json()).then(d => setList(d.players)).catch(() => setList([])); }, []);
  const teams = useMemo(() => { const c: Record<string, number> = {}; (list || []).forEach(p => { c[p.team] = (c[p.team] || 0) + 1; }); return Object.entries(c).sort(); }, [list]);
  useEffect(() => { if (!list) return; const o: typeof caps = {}; teams.forEach(([t, n]) => { const ex = s.teams.find(x => x.team === t); o[t] = { on: edit ? !!ex : n >= 10, c: ex?.captain || '', v: ex?.vc || '', a: (edit && owners[t]?.id) || '' }; }); setCaps(o); }, [list, teams, edit, s.teams, owners]);
  if (!list) return null;
  const save = () => act(async () => {
    const top = (t: string, n: number) => list.filter(p => p.team === t).sort((a, b) => b.price - a.price)[n]?.k || '';
    const trialNow = edit ? !!w?.trial : f.trial;
    const tm = Object.entries(caps).filter(([, x]) => x.on).map(([team, x]) => ({ team, captain: x.c || (trialNow ? top(team, 0) : ''), vc: x.v || (trialNow ? top(team, 1) : ''), admin: trialNow ? x.a : '' }));
    if (trialNow && !tm.some(t => t.admin)) throw new Error('Give each sample team to an admin.');
    if (!tm.length) throw new Error('Pick at least two teams.');
    const p: any = { name: f.name, min_release: f.min, opens_at: f.opens ? new Date(f.opens).toISOString() : '', closes_at: f.closes ? new Date(f.closes).toISOString() : '', teams: tm,
      players: list.filter(x => tm.some(t => t.team === x.team)).map(x => ({ k: x.k, name: x.name, team: x.team, price: x.price, role: x.role, info: (x as any).info })) };
    if (w) p.id = w.id; else p.trial = f.trial;
    const id = await trade.save(p); onDone(id); return w ? 'Saved.' : f.trial ? 'Trial window made — use "Act as" to play captains and players.' : 'Window made. Open it when ready.';
  });
  return <div className="card card-pad space-y-3 text-[13px]">
    <button onClick={() => setOpen(!open)} className="eyebrow">{edit ? '⚙️ Window settings: teams, captains, dates' : '➕ New trade window'} {open ? '▾' : '▸'}</button>
    {open && <>
      {!edit && f.trial && <div className="rounded-xl bg-purple-500/10 p-3 text-[12.5px]">🧪 <b>Trial for admins:</b> tick 4 teams and give each one to an admin. Each admin is the captain of his team (captain and vice-captain are picked for you if left empty). Nothing is shown to fans or recorded — delete the trial when done (old trials are removed after 3 days).
        <button className="ml-2 font-bold text-gold underline" onClick={() => { const o = { ...caps }; Object.keys(o).forEach((t, i) => { o[t] = { ...o[t], on: false }; }); teams.slice().sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([t], i) => { o[t] = { ...o[t], on: true, a: admins[i]?.id || '' }; }); setCaps(o); }}>Pick 4 teams for me</button></div>}
      {!edit && <div className="flex gap-2">{[[true, '🧪 Trial (admins only, to test)'], [false, '🔁 Real window']].map(([v, l]) => <button key={String(v)} onClick={() => setF({ ...f, trial: v as boolean })} className={`rounded-full border px-3 py-1.5 font-semibold ${f.trial === v ? 'border-gold bg-gold/15 text-gold' : 'border-line text-sub'}`}>{l as string}</button>)}</div>}
      <div className="grid gap-2 sm:grid-cols-2">
        <label>Name<input className="input mt-1" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label>Each team must release at least<input type="number" min={0} max={20} className="input mt-1" value={f.min} onChange={e => setF({ ...f, min: +e.target.value })} /></label>
        <label>Opens (optional)<input type="datetime-local" className="input mt-1" value={f.opens} onChange={e => setF({ ...f, opens: e.target.value })} /></label>
        <label>Closes (optional)<input type="datetime-local" className="input mt-1" value={f.closes} onChange={e => setF({ ...f, closes: e.target.value })} /></label>
      </div>
      <div className="space-y-2">{teams.map(([t, n]) => { const x = caps[t] || { on: false, c: '', v: '', a: '' }, sq = list.filter(p => p.team === t);
        const set = (y: Partial<typeof x>) => setCaps({ ...caps, [t]: { ...x, ...y } });
        return <div key={t} className={`rounded-xl border px-3 py-2 ${x.on ? 'border-gold/40' : 'border-line opacity-60'}`}>
          <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={x.on} onChange={e => set({ on: e.target.checked })} />{FLAG[t]} {t} <span className="font-normal text-mute">· {n} active players</span></label>
          {x.on && (edit ? !!w?.trial : f.trial) && <select className="input mt-2 py-1.5" value={x.a} onChange={e => set({ a: e.target.value })}><option value="">Run by admin — pick</option>{admins.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}
          {x.on && <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <select className="input py-1.5" value={x.c} onChange={e => set({ c: e.target.value })}><option value="">Captain — to be added</option>{sq.map(p => <option key={p.k} value={p.k}>{p.name} ({p.price} Cr)</option>)}</select>
            <select className="input py-1.5" value={x.v} onChange={e => set({ v: e.target.value })}><option value="">Vice-captain — to be added</option>{sq.map(p => <option key={p.k} value={p.k}>{p.name} ({p.price} Cr)</option>)}</select>
          </div>}</div>; })}</div>
      <p className="text-mute">Prices are the locked trade prices of active international players (5–10 Cr). {edit ? 'Prices cannot change once anything has been listed.' : ''}</p>
      <button disabled={busy} onClick={save} className="btn-gold btn-sm">{edit ? 'Save settings' : f.trial ? 'Make trial window' : 'Make window'}</button>
    </>}
  </div>;
}

// Swap builder: 1–2 of my players for 1–2 players of the other team; shows who pays the difference
function SwapBox({ s, want, myTeam, wallet, onClose, onSend, busy }: { s: TState; want: string; myTeam: string; wallet: number; onClose: () => void; onSend: (give: string[], get: string[]) => void; busy: boolean }) {
  const P = new Map(s.players.map(p => [p.k, p])), them = P.get(want)!.team, tm = (t: string) => s.teams.find(x => x.team === t);
  const sold = new Set(s.listings.filter(l => l.status === 'sold').map(l => l.k));
  const ok = (p: TPlayer, team: string) => p.team === team && p.k !== tm(team)?.captain && p.k !== tm(team)?.vc && !sold.has(p.k);
  const [get, setGet] = useState<string[]>([want]), [give, setGive] = useState<string[]>([]);
  const sum = (ks: string[]) => ks.reduce((a, k) => a + (P.get(k)?.price || 0), 0), diff = sum(get) - sum(give);
  const theirs = tm(them);
  const toggle = (arr: string[], set: (x: string[]) => void, k: string) => set(arr.includes(k) ? arr.filter(x => x !== k) : arr.length >= 2 ? [arr[1], k] : [...arr, k]);
  const chip = (p: TPlayer, on: boolean, click: () => void) => <button key={p.k} onClick={click} className={`rounded-full border px-2.5 py-1 text-[12px] ${on ? 'border-gold bg-gold/15 font-bold text-gold' : 'border-line text-sub'}`}>{p.name} · {p.price}</button>;
  return createPortal(<div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}><div onClick={e => e.stopPropagation()} className="card card-pad max-h-[85vh] w-full max-w-[560px] space-y-3 overflow-y-auto rounded-b-none border-gold/50 pb-8 text-[13px] sm:rounded-b-2xl">
    <div className="flex items-center"><b className="text-[15px]">🔄 Swap with {FLAG[them]} {them}</b><button onClick={onClose} className="ml-auto rounded-full border border-line px-2.5 py-1 text-sub">✕</button></div>
    <div><div className="eyebrow">You get (1 or 2)</div><div className="mt-1 flex flex-wrap gap-1.5">{s.players.filter(p => ok(p, them)).map(p => chip(p, get.includes(p.k), () => toggle(get, setGet, p.k)))}</div></div>
    <div><div className="eyebrow">You give (1 or 2)</div><div className="mt-1 flex flex-wrap gap-1.5">{s.players.filter(p => ok(p, myTeam)).map(p => chip(p, give.includes(p.k), () => toggle(give, setGive, p.k)))}</div></div>
    {!!give.length && !!get.length && <div className="rounded-xl bg-card2 px-3 py-2">{diff > 0 ? <>You pay <b className="text-gold">{diff.toFixed(2)} Cr</b> to {them} (your wallet: {wallet.toFixed(2)} Cr){diff > wallet && <span className="text-red"> — not enough</span>}</> : diff < 0 ? <>{them} pays you <b className="text-gold">{(-diff).toFixed(2)} Cr</b>{theirs && theirs.wallet != null && -diff > theirs.wallet && <span className="text-red"> — they don't have enough ({theirs.wallet.toFixed(2)} Cr)</span>}</> : 'Same value — no money moves.'}
      <div className="mt-1 text-[12px] text-mute">Then: {them}'s captain accepts → every player agrees → admins approve. Players given away count as releases.</div></div>}
    {!give.length && <p className="text-[12.5px] text-gold">👆 Pick 1 or 2 of your players to give.</p>}
    <button disabled={busy || !give.length || !get.length} onClick={() => onSend(give, get)} className="btn-gold w-full disabled:opacity-50">Send swap offer</button>
  </div></div>, document.body);
}
