import { useEffect, useMemo, useState } from 'react';
import { BlackDayWarn } from './BlackDay';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, Loader2, Plus, Search, Shuffle, Trash2, X } from 'lucide-react';
import { photoOf, useData, type Model } from '../lib/data';
import { R } from '../lib/root';
import { auctionApi, clientId, money, nice, type ALot, type AState } from '../lib/auction';
import { TeamBadge } from './ui';

// Admin Control Room: set up an auction (teams, captains, players, money, timer) and run it live.
const tc = (s: string) => String(s || '').toLowerCase().replace(/\bgaints\b/g, 'giants').replace(/\b\w/g, c => c.toUpperCase());
const local = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
type Cap = { user_id: string; team_code: string; name: string; mobile?: string };
type Pl = { player_key: string | null; name: string; note?: string; base_price: number; set_name?: string | null; prev_team?: string | null; prev_price?: number | null; prev_unit?: string | null; retain_team?: string | null; retain_price?: number | null };
type ASet = { name: string; price: number };

function MemberPick({ onPick, placeholder = 'Search a member: name, player or mobile' }: { onPick: (m: { user_id: string; name: string; mobile: string }) => void; placeholder?: string }) {
  const [q, setQ] = useState(''), [hits, setHits] = useState<any[]>([]);
  useEffect(() => { if (q.trim().length < 2) { setHits([]); return; } const t = setTimeout(() => auctionApi.members(q).then(setHits).catch(() => setHits([])), 300); return () => clearTimeout(t); }, [q]);
  return <div className="relative"><Search size={14} className="absolute left-3 top-3.5 text-mute" /><input className="input h-10 pl-8 text-[13px]" placeholder={placeholder} value={q} onChange={e => setQ(e.target.value)} />
    {hits.length > 0 && <div className="absolute z-20 mt-1 w-full divide-y divide-line/60 rounded-xl border border-line bg-card shadow-xl">{hits.map(h => <button key={h.user_id} className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] hover:bg-card2" onClick={() => { onPick(h); setQ(''); setHits([]); }}>
      <span><b>{h.name}</b>{h.player ? <span className="text-mute"> · {h.player}</span> : ''}</span><span className="text-mute">{h.mobile}</span></button>)}</div>}</div>;
}

export function AuctionEditor({ id, onSaved }: { id?: number; onSaved?: (id: number) => void }) {
  const { M, s09 } = useData();
  const [f, setF] = useState<any>({ name: 'LCL Season 10 Auction', mode: 'real', starts_at: '', unit: 'points', countdown_secs: 15, increment: 100, base_price: 1000, budget: 10000, max_squad: 15, min_squad: 0, auto_next: true,
    retain_max: 2, rtm_cards: 1, rtm_secs: 20, timeouts_per_team: 1, timeout_secs: 60, guess_gold: 0.1, guess_secs: 10 });
  const [sets, setSets] = useState<ASet[]>([]), [ns, setNs] = useState({ name: '', price: '' });
  const [teams, setTeams] = useState<{ code: string; name: string; budget?: number | '' }[]>([]), [caps, setCaps] = useState<Cap[]>([]), [players, setPlayers] = useState<Pl[]>([]);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [loaded, setLoaded] = useState(!id);
  const [pq, setPq] = useState(''), [nt, setNt] = useState({ code: '', name: '' }), [np, setNp] = useState({ name: '', note: '' });
  useEffect(() => { if (!id) return; auctionApi.detail(id).then(d => { setF({ ...d, starts_at: local(d.starts_at) }); setSets(d.sets || []); setTeams(d.teams); setCaps(d.captains); setPlayers(d.players); setLoaded(true); }).catch(e => setMsg({ t: e.message, bad: true })); }, [id]);
  const s09teams: { code: string; name: string; players: any[] }[] = (s09?.teams || []).map((t: any) => ({ code: t.code, name: tc(t.name), players: t.players || [] }));
  const hits = useMemo(() => { if (!M || pq.trim().length < 2) return []; const q = pq.toLowerCase(); const out: any[] = []; M.players.forEach((p: any) => { if (out.length < 10 && p.name.toLowerCase().includes(q)) out.push(p); }); return out; }, [M, pq]);
  const has = (k: string | null, n: string) => players.some(p => (k && p.player_key === k) || p.name.toLowerCase() === n.toLowerCase());
  const addP = (p: Pl) => { if (!has(p.player_key, p.name)) setPlayers(L => [...L, p]); };
  const addSquad = (t: { players: any[] }) => t.players.forEach((x: any) => { const k = M ? M.canonKey(x.name) : null; const p = k && M?.players.get(k); addP({ player_key: p ? p.key : null, name: p ? p.name : x.name, base_price: +f.base_price }); });
  // last auction: sets (Marque, Diamond, Gold, Silver), each player's set, former team and price
  const fillLast = async () => {
    let base: Record<string, number> = {}; try { base = (await (await fetch(R + 'data/auction.json')).json()).base || {}; } catch { /* */ }
    const S = Object.entries(base).map(([name, price]) => ({ name, price: Number(price) }));
    if (S.length && !sets.length) setSets(S);
    const info = new Map<string, { team: string; cat?: string; price?: number }>();
    (s09?.teams || []).forEach((t: any) => (t.players || []).forEach((x: any) => { (x.keys || [x.id]).forEach((k: string) => info.set(k, { team: t.code, cat: x.cat, price: x.price })); info.set(String(x.name).toLowerCase(), { team: t.code, cat: x.cat, price: x.price }); }));
    let n = 0;
    setPlayers(players.map(p => { const i = (p.player_key && info.get(p.player_key)) || info.get(p.name.toLowerCase()); if (!i) return p; n++;
      const st = (S.length ? S : sets).find(z => z.name === i.cat);
      return { ...p, prev_team: p.prev_team || i.team, prev_price: p.prev_price ?? i.price ?? null, prev_unit: p.prev_unit || 'L', set_name: p.set_name || (st ? st.name : p.set_name), base_price: st && !p.set_name ? st.price : p.base_price }; }));
    setMsg({ t: `Filled from the last auction (${n} of ${players.length} players found). Check the set prices — last time they were in lakhs (L).` });
  };
  const setOf = (i: number, name: string) => setPlayers(L => L.map((x, k) => k !== i ? x : { ...x, set_name: name || null, base_price: name ? (sets.find(z => z.name === name)?.price ?? x.base_price) : x.base_price }));
  const upd = (i: number, p: Partial<Pl>) => setPlayers(L => L.map((x, k) => k === i ? { ...x, ...p } : x));
  const move = (i: number, d: number) => setPlayers(L => { const c = [...L], j = i + d; if (j < 0 || j >= c.length) return c; [c[i], c[j]] = [c[j], c[i]]; return c; });
  const toggleTeam = (t: { code: string; name: string }) => setTeams(T => T.some(x => x.code === t.code) ? T.filter(x => x.code !== t.code) : [...T, { code: t.code, name: t.name }]);
  const save = async () => { setBusy(true); setMsg(null);
    const order = (n?: string | null) => n ? sets.findIndex(z => z.name === n) + 1 : 0;
    try { const nid = await auctionApi.save({ ...f, id: id || null, sets, starts_at: f.starts_at ? new Date(f.starts_at).toISOString() : null, teams: teams.map(t => ({ code: t.code, name: t.name, budget: t.budget === '' || t.budget == null ? null : +t.budget })), captains: caps.map(c => ({ user_id: c.user_id, team_code: c.team_code })),
      players: players.map(p => ({ ...p, set_no: order(p.set_name), retain_team: p.retain_team || null, retain_price: p.retain_team ? (p.retain_price ?? p.base_price) : null })) });
      setMsg({ t: 'Saved ✓' }); onSaved?.(nid); } catch (e: any) { setMsg({ t: nice(e.message), bad: true }); } setBusy(false); };
  if (!loaded) return <p className="text-sub">Loading…</p>;
  const num = (k: string, label: string, extra: any = {}) => <label><span className="label">{label}</span><input type="number" className="input h-11" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value === '' ? '' : +e.target.value })} {...extra} /></label>;
  return <div className="space-y-4">
    <div className="card card-pad space-y-3"><div className="font-semibold">1. Auction</div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="sm:col-span-2"><span className="label">Auction name</span><input className="input h-11" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label><span className="label">Type</span><select className="select h-11 w-full" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })} disabled={!!id}><option value="real">Real auction (official results)</option><option value="mock">Practice auction (nothing official changes)</option></select></label>
        <label><span className="label">Date and start time (your time)</span><input type="datetime-local" className="input h-11" value={f.starts_at} onChange={e => setF({ ...f, starts_at: e.target.value })} /><BlackDayWarn at={f.starts_at} /></label>
        {num('budget', 'Budget for each team')}{num('base_price', 'Default starting price')}{num('increment', 'Each bid adds')}{num('countdown_secs', 'Countdown after each bid (seconds)', { min: 5, max: 120 })}
        {num('max_squad', 'Most players per team')}{num('min_squad', 'Fewest players per team (0 = no rule)')}
        <label><span className="label">Money is shown as</span><input className="input h-11" value={f.unit} onChange={e => setF({ ...f, unit: e.target.value })} placeholder="points" /></label>
        <label className="flex items-end gap-2 pb-2 text-[13.5px]"><input type="checkbox" checked={!!f.auto_next} onChange={e => setF({ ...f, auto_next: e.target.checked })} /> Open the next player automatically 7 seconds after each SOLD/UNSOLD</label>
      </div>
      <details className="rounded-xl bg-card2 p-3"><summary className="cursor-pointer text-[13.5px] font-semibold">More rules: retentions, Right to Match, timeouts, fan guesses</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {num('retain_max', 'Players each team can retain')}{num('rtm_cards', 'Right to Match cards per team (0 = off)')}{num('rtm_secs', 'Seconds to decide Right to Match', { min: 5, max: 120 })}
          {num('timeouts_per_team', 'Timeouts per team (0 = off)')}{num('timeout_secs', 'Timeout length (seconds)', { min: 10, max: 300 })}
          {num('guess_gold', 'Gold for a right fan guess (0 = no prize)', { step: 'any' })}{num('guess_secs', 'Seconds fans have to guess', { min: 3, max: 60 })}
        </div>
        <p className="mt-2 text-[12px] text-mute">Right to Match: when the countdown ends, a player's former team can buy him at the winning price (once per card). Set each player's former team below, or tap "Fill from the last auction".</p>
      </details>
      {+f.min_squad > 0 && <p className="text-[12px] text-mute">With a minimum squad, a team must always keep {money(+f.base_price, f.unit)} for each player it still needs.</p>}
    </div>

    <div className="card card-pad space-y-3"><div className="font-semibold">2. Teams ({teams.length})</div>
      <div className="flex flex-wrap gap-1.5">{s09teams.map(t => { const on = teams.some(x => x.code === t.code); return <button key={t.code} onClick={() => toggleTeam(t)} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] ${on ? 'border-gold bg-gold/15 font-bold' : 'border-line text-sub'}`}><TeamBadge t={t as any} size={20} />{t.code}</button>; })}</div>
      <div className="flex gap-2"><input className="input h-10 w-24" placeholder="Code" value={nt.code} onChange={e => setNt({ ...nt, code: e.target.value.toUpperCase().slice(0, 5) })} /><input className="input h-10 flex-1" placeholder="Another team's name" value={nt.name} onChange={e => setNt({ ...nt, name: e.target.value })} />
        <button className="btn-ghost btn-sm" disabled={!nt.code || !nt.name} onClick={() => { if (!teams.some(t => t.code === nt.code)) setTeams([...teams, nt]); setNt({ code: '', name: '' }); }}><Plus size={14} /> Add</button></div>
      {teams.map(t => <div key={t.code} className="rounded-xl bg-card2 p-2.5">
        <div className="flex items-center gap-2"><TeamBadge t={t as any} size={28} /><b className="flex-1 text-[13.5px]">{t.name}</b>
          <input type="number" className="input h-9 w-32 text-[12.5px]" placeholder={`Budget ${f.budget}`} value={t.budget ?? ''} onChange={e => setTeams(T => T.map(x => x.code === t.code ? { ...x, budget: e.target.value === '' ? '' : +e.target.value } : x))} />
          <button className="text-mute hover:text-red" onClick={() => toggleTeam(t)} aria-label="Remove team"><X size={16} /></button></div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12.5px]"><span className="text-mute">Captains who can bid:</span>{caps.filter(c => c.team_code === t.code).map(c => <span key={c.user_id} className="flex items-center gap-1 rounded-full bg-card px-2 py-0.5">{c.name}<button onClick={() => setCaps(C => C.filter(x => x.user_id !== c.user_id))} aria-label="Remove"><X size={12} /></button></span>)}</div>
        <div className="mt-1.5"><MemberPick placeholder={`Add a captain for ${t.code}`} onPick={m => setCaps(C => [...C.filter(x => x.user_id !== m.user_id), { user_id: m.user_id, team_code: t.code, name: m.name, mobile: m.mobile }])} /></div>
      </div>)}
      <p className="text-[12px] text-mute">Each captain can bid only for their own team. A member can be captain of one team per auction. Captains use their normal LCL login.</p>
    </div>

    <div className="card card-pad space-y-3"><div className="font-semibold">3. Sets ({sets.length}) — players come up set by set</div>
      <div className="flex flex-wrap gap-1.5">{sets.map((z, i) => <span key={z.name} className="flex items-center gap-1.5 rounded-full bg-card2 px-3 py-1 text-[12.5px]"><b>{i + 1}. {z.name}</b>
        <input type="number" className="w-20 rounded bg-card px-1.5 text-[12px]" value={z.price} onChange={e => setSets(S => S.map((x, k) => k === i ? { ...x, price: +e.target.value || 0 } : x))} title="Starting price for this set" />
        <button onClick={() => setSets(S => S.filter((_, k) => k !== i))} aria-label="Remove set"><X size={12} /></button></span>)}</div>
      <div className="flex gap-2"><input className="input h-10 min-w-0 flex-1" placeholder="Set name (e.g. Bowlers)" value={ns.name} onChange={e => setNs({ ...ns, name: e.target.value })} /><input type="number" className="input h-10 w-28" placeholder="Price" value={ns.price} onChange={e => setNs({ ...ns, price: e.target.value })} />
        <button className="btn-ghost btn-sm" disabled={!ns.name.trim() || sets.some(z => z.name === ns.name.trim())} onClick={() => { setSets([...sets, { name: ns.name.trim(), price: +ns.price || +f.base_price }]); setNs({ name: '', price: '' }); }}><Plus size={14} /></button></div>
      <p className="text-[12px] text-mute">Choose a set for each player below; their starting price follows the set. Players without a set come first.</p>
    </div>

    <div className="card card-pad space-y-3"><div className="font-semibold">4. Players ({players.length}) — in auction order</div>
      <div className="relative"><Search size={14} className="absolute left-3 top-3.5 text-mute" /><input className="input h-10 pl-8 text-[13px]" placeholder="Add a player from the LCL database" value={pq} onChange={e => setPq(e.target.value)} />
        {hits.length > 0 && <div className="absolute z-20 mt-1 w-full divide-y divide-line/60 rounded-xl border border-line bg-card shadow-xl">{hits.map((p: any) => <button key={p.key} disabled={has(p.key, p.name)} className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] hover:bg-card2 disabled:opacity-40" onClick={() => { addP({ player_key: p.key, name: p.name, base_price: +f.base_price }); setPq(''); }}>
          <b>{p.name}</b><span className="text-mute">{p.matches?.length || 0} matches{has(p.key, p.name) ? ' · added' : ''}</span></button>)}</div>}</div>
      <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]"><span className="text-mute">Add a whole Season 9 squad:</span>{s09teams.map(t => <button key={t.code} className="rounded-full border border-line px-2.5 py-0.5 hover:border-gold" onClick={() => addSquad(t)}>{t.code}</button>)}</div>
      <div className="flex flex-wrap gap-2"><input className="input h-10 min-w-0 flex-1 basis-full sm:basis-0" placeholder="New player (not in LCL yet)" value={np.name} onChange={e => setNp({ ...np, name: e.target.value })} /><input className="input h-10 min-w-0 flex-1" placeholder="Note (e.g. bowler)" value={np.note} onChange={e => setNp({ ...np, note: e.target.value })} />
        <button className="btn-ghost btn-sm" disabled={np.name.trim().length < 2} onClick={() => { addP({ player_key: null, name: np.name.trim(), note: np.note.trim() || undefined, base_price: +f.base_price }); setNp({ name: '', note: '' }); }}><Plus size={14} /></button></div>
      {players.length > 0 && <button className="btn-ghost btn-sm" onClick={fillLast}>Fill from the last auction (sets, former team, last price)</button>}
      {players.length > 1 && <div className="flex flex-wrap gap-2"><button className="btn-ghost btn-sm" onClick={() => setPlayers(L => [...L].sort(() => Math.random() - 0.5))}><Shuffle size={14} /> Shuffle order</button><button className="btn-ghost btn-sm" onClick={() => setPlayers(L => L.map(p => ({ ...p, base_price: +f.base_price })))}>All at default price</button>
        <button className="btn-ghost btn-sm text-red" onClick={() => confirm('Remove all players?') && setPlayers([])}>Clear</button></div>}
      <ol className="max-h-[560px] space-y-1 overflow-y-auto pr-1">{players.map((p, i) => <li key={(p.player_key || p.name) + i} className={`rounded-lg px-2.5 py-1.5 text-[13px] ${p.retain_team ? 'bg-blue/10' : 'bg-card2'}`}>
        <div className="flex items-center gap-2"><span className="w-6 text-mute">{i + 1}.</span><span className="min-w-0 flex-1 truncate"><b>{p.name}</b>{p.note ? <span className="text-mute"> · {p.note}</span> : ''}{!p.player_key && <span className="ml-1 text-[10.5px] text-gold">new</span>}</span>
          <input type="number" className="input h-8 w-24 px-2 text-[12.5px]" value={p.base_price} onChange={e => upd(i, { base_price: +e.target.value || 0 })} title="Starting price" />
          <button onClick={() => move(i, -1)} className="text-mute hover:text-gold" aria-label="Up"><ArrowUp size={14} /></button><button onClick={() => move(i, 1)} className="text-mute hover:text-gold" aria-label="Down"><ArrowDown size={14} /></button>
          <button onClick={() => setPlayers(L => L.filter((_, k) => k !== i))} className="text-mute hover:text-red" aria-label="Remove"><Trash2 size={14} /></button></div>
        <div className="ml-8 mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px]">
          {sets.length > 0 && <select className="rounded bg-card px-1.5 py-1" value={p.set_name || ''} onChange={e => setOf(i, e.target.value)} title="Set"><option value="">No set</option>{sets.map(z => <option key={z.name} value={z.name}>{z.name}</option>)}</select>}
          <select className="rounded bg-card px-1.5 py-1" value={p.prev_team || ''} onChange={e => upd(i, { prev_team: e.target.value || null })} title="Former team (Right to Match)"><option value="">Former team: none</option>{teams.map(t => <option key={t.code} value={t.code}>Former: {t.code}</option>)}</select>
          <select className="rounded bg-card px-1.5 py-1" value={p.retain_team || ''} onChange={e => upd(i, { retain_team: e.target.value || null })} title="Retained before the auction"><option value="">Not retained</option>{teams.map(t => <option key={t.code} value={t.code}>Retained by {t.code}</option>)}</select>
          {p.retain_team && <input type="number" className="w-24 rounded bg-card px-1.5 py-1" value={p.retain_price ?? p.base_price} onChange={e => upd(i, { retain_price: +e.target.value || 0 })} title="Retention price" />}
          {p.prev_price != null && <span className="text-mute">last {money(p.prev_price, p.prev_unit || '')}</span>}
        </div></li>)}</ol>
    </div>
    <button className="btn-gold w-full" disabled={busy || teams.length < 2 || !players.length || !String(f.name).trim()} onClick={save}>{busy && <Loader2 size={15} className="animate-spin" />}{id ? 'Save changes' : 'Create auction'}</button>
    {teams.length < 2 && <p className="text-center text-[12px] text-mute">Choose at least 2 teams and add players.</p>}
    {msg && <p className={`text-center text-[13px] ${msg.bad ? 'text-red' : 'text-pitch'}`}>{msg.t}</p>}
  </div>;
}

// before the start: everything that could go wrong on auction day, in one list
function Readiness({ s, lots, M }: { s: AState; lots: ALot[] | null; M: Model | null }) {
  if (!lots) return null;
  const a = s.auction, caps = s.teams.flatMap(t => t.captains.map(c => ({ ...c, team: t.code })));
  const noCap = s.teams.filter(t => !t.captains.length).map(t => t.code);
  const never = caps.filter(c => !(c as any).seen).map(c => `${c.name} (${c.team})`);
  const noPhoto = lots.filter(l => !l.photo && !(M && l.player_key && M.players.get(l.player_key) && photoOf(M, M.players.get(l.player_key)!))).map(l => l.name);
  const zero = lots.filter(l => l.status === 'pending' && !(l.base_price > 0)).map(l => l.name);
  const pool = lots.filter(l => l.status === 'pending').length, need = s.teams.reduce((n, t) => n + Math.max(0, a.min_squad - t.players), 0);
  const poor = s.teams.filter(t => t.left < Math.max(0, a.min_squad - t.players) * a.base_price).map(t => t.code);
  const names = lots.map(l => l.name.toLowerCase()), dup = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  const start = a.starts_at ? Date.parse(a.starts_at) : null;
  const rows: [boolean, string, string[]?][] = [
    [!noCap.length, noCap.length ? `${noCap.length} team(s) without a captain` : 'Every team has a captain', noCap],
    [!never.length, never.length ? `${never.length} captain(s) have never opened this auction — send them the link` : 'Every captain has opened the auction', never],
    [!!start && start > Date.now(), !start ? 'No start time set' : start > Date.now() ? `Starts ${new Date(start).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : 'The start time has passed'],
    [!zero.length, zero.length ? `${zero.length} player(s) with no starting price` : 'Every player has a starting price', zero],
    [pool >= need, pool >= need ? `${pool} players for ${need} minimum squad places` : `Only ${pool} players for ${need} minimum squad places`],
    [!poor.length, poor.length ? `Budget too small for the minimum squad: ${poor.join(', ')}` : 'Every team can afford its minimum squad'],
    [!dup.length, dup.length ? `Same name twice: ${dup.join(', ')}` : 'No duplicate players'],
    [noPhoto.length === 0, noPhoto.length ? `${noPhoto.length} player(s) without a photo (they show initials)` : 'Every player has a photo', noPhoto],
  ];
  const bad = rows.filter(r => !r[0]).length;
  return <div className="card card-pad space-y-1.5"><div className="flex items-center justify-between"><b>Ready for auction day?</b><span className={`text-[12.5px] font-bold ${bad ? 'text-gold' : 'text-pitch'}`}>{bad ? `${bad} to check` : 'All good ✓'}</span></div>
    {rows.map(([ok, t, L], i) => <details key={i} className="text-[13px]"><summary className={`cursor-pointer list-none ${ok ? 'text-sub' : 'font-semibold text-gold'}`}>{ok ? '✓' : '⚠'} {t}</summary>{L && L.length > 0 && <p className="ml-5 mt-0.5 text-[12px] text-mute">{L.slice(0, 40).join(', ')}{L.length > 40 ? ' …' : ''}</p>}</details>)}
    <p className="text-[11.5px] text-mute">Share the auction link with captains: {location.origin + location.pathname}#/auction-center/{a.id}</p>
  </div>;
}

// live: the player now on auction — recent form, so an admin can commentate
function FormPanel({ s, M }: { s: AState; M: Model | null }) {
  const lot = s.lot; const p = M && lot?.player_key ? M.players.get(lot.player_key) : null;
  if (!lot || !p) return lot ? <div className="card card-pad text-[13px] text-sub">{lot.name} has no LCL scorecards yet{lot.note ? ` · ${lot.note}` : ''}.</div> : null;
  const last = [...(p as any).matches].slice(-10).reverse();
  const r = last.reduce((n: number, x: any) => n + x.bat.reduce((a: number, b: any) => a + (b.e.r || 0), 0), 0), w = last.reduce((n: number, x: any) => n + x.bowl.reduce((a: number, b: any) => a + (b.e.w || 0), 0), 0);
  return <div className="card card-pad space-y-2"><div className="flex items-center justify-between"><b>Commentary notes: {lot.name}</b><span className="text-[12px] text-sub">last {last.length}: {r} runs · {w} wickets</span></div>
    <div className="flex flex-wrap gap-1.5">{last.map((x: any, i: number) => { const bt = x.bat[0]?.e, bw = x.bowl.reduce((a: number, b: any) => a + (b.e.w || 0), 0);
      return <span key={i} className={`rounded-lg px-2 py-1 text-[12px] ${x.potm ? 'bg-gold/15' : 'bg-card2'}`} title={`${x.m.date?.slice(0, 10)} · ${x.m.title || ''}`}>{bt ? `${bt.r}${bt.out ? '' : '*'}(${bt.b})` : '–'}{bw ? ` · ${bw}w` : ''}{x.potm ? ' ★' : ''}</span>; })}</div>
    <p className="text-[11.5px] text-mute">Latest first. ★ = Player of the Match. Only admins see this.</p></div>;
}

// the live controls
export default function AuctionAdmin({ id, s, take, reload, lots }: { id: number; s: AState; take: (s: AState) => void; reload: () => void; lots: ALot[] | null }) {
  const nav = useNavigate(); const { M } = useData();
  const [busy, setBusy] = useState(''), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null), [edit, setEdit] = useState(false);
  const [ann, setAnn] = useState(s.auction.announcement || ''), [pick, setPick] = useState(''), [reo, setReo] = useState(''), [gTeam, setGTeam] = useState('');
  const a = s.auction, lot = s.lot?.status === 'live' ? s.lot : null;
  const act = async (k: string, p: any = {}, ask?: string) => { if (ask && !confirm(ask)) return; setBusy(k); setMsg(null);
    try { const r = await auctionApi.act(id, k, p); if (r?.deleted) { nav('/auction-center'); return; } setMsg({ t: 'Done ✓' }); auctionApi.state(id).then(take).catch(() => { }); } catch (e: any) { setMsg({ t: nice(e.message), bad: true }); } setBusy(''); };
  const B = ({ k, children, p, ask, cls = 'btn-ghost', dis }: any) => <button className={`${cls} btn-sm`} disabled={!!busy || dis} onClick={() => act(k, p, ask)}>{busy === k && <Loader2 size={13} className="animate-spin" />}{children}</button>;
  const caps = s.teams.flatMap(t => t.captains.map(c => ({ ...c, team: t })));
  const pending = (lots || []).filter(l => l.status === 'pending' || l.status === 'skipped'), done = (lots || []).filter(l => l.status === 'sold' || l.status === 'unsold' || l.status === 'skipped');
  if (edit || a.status === 'draft') return <div className="space-y-3">
    {a.status !== 'draft' && <button className="btn-ghost btn-sm" onClick={() => setEdit(false)}>← Back to controls</button>}
    <AuctionEditor id={id} onSaved={() => { setEdit(false); reload(); }} />
    {a.status === 'draft' && <Readiness s={s} lots={lots} M={M} />}
    {a.status === 'draft' && <div className="card card-pad space-y-2"><div className="font-semibold">When the setup is ready</div>
      <p className="text-[13px] text-sub">Open the waiting room: members see the auction, captains can join, and{a.mode === 'real' ? ' every member is notified (and reminded 10 minutes before the start).' : ' captains are notified.'}</p>
      <div className="flex flex-wrap gap-2"><B k="open_waiting" cls="btn-gold" ask="Open the waiting room?">Open the waiting room</B><B k="delete" cls="btn-ghost text-red" ask="Delete this auction?">Delete</B></div></div>}
    {msg && <p className={`text-[13px] ${msg.bad ? 'text-red' : 'text-pitch'}`}>{msg.t}</p>}
  </div>;
  return <div className="space-y-3">
    <div className="card card-pad space-y-2">
      <div className="flex items-center justify-between"><b>Captains</b><span className="text-[12.5px] text-pitch">{caps.filter(c => c.online).length} of {caps.length} connected · {s.watching} watching</span></div>
      <div className="grid gap-1.5 sm:grid-cols-2">{caps.map(c => <div key={c.user_id} className="flex items-center gap-2 rounded-lg bg-card2 px-2.5 py-1.5 text-[13px]"><span className={`h-2.5 w-2.5 rounded-full ${c.online ? 'bg-pitch' : 'bg-red/70'}`} />
        <TeamBadge t={c.team as any} size={20} /><span className="min-w-0 flex-1 truncate">{c.name}</span><button className="text-[12px] text-red" disabled={!!busy} onClick={() => act('revoke', { user_id: c.user_id }, `Remove ${c.name}'s bidding access?`)}>Remove</button></div>)}</div>
      <div className="grid gap-2 sm:grid-cols-[140px_1fr]"><select className="select h-10" value={gTeam} onChange={e => setGTeam(e.target.value)}><option value="">Team…</option>{s.teams.map(t => <option key={t.id} value={t.id}>{t.code}</option>)}</select>
        <MemberPick placeholder="Give bidding access to a member" onPick={m => gTeam ? act('grant', { user_id: m.user_id, team_id: +gTeam }) : setMsg({ t: 'Choose the team first.', bad: true })} /></div>
    </div>

    {a.status === 'waiting' && <Readiness s={s} lots={lots} M={M} />}
    {a.status === 'live' && <FormPanel s={s} M={M} />}
    {(a.status === 'waiting') && <div className="card card-pad space-y-2"><b>Before the start</b>
      <p className="text-[13px] text-sub">Captains and members are in the waiting room. Press Start when everyone is ready — the first player opens at once.</p>
      <div className="flex flex-wrap gap-2"><B k="start" cls="btn-gold" ask="Start the auction now?">▶ Start the auction</B><button className="btn-ghost btn-sm" onClick={() => setEdit(true)}>Edit the setup</button>
        {a.mode === 'mock' && <B k="delete" cls="btn-ghost text-red" ask="Delete this practice auction?">Delete</B>}</div></div>}

    {a.status === 'live' && <div className="card card-pad space-y-3"><b>Live controls</b>
      <div className="flex flex-wrap gap-2">{a.paused ? <B k="resume" cls="btn-gold">▶ Resume</B> : <button className="btn-gold btn-sm" disabled={!!busy} onClick={() => { const r = prompt('Pause the auction — reason shown to everyone (optional):', ''); if (r !== null) act('pause', { reason: r }); }}>⏸ Emergency pause</button>}
        <B k="sold_now" dis={!lot?.team_id} ask={lot?.team_id ? `Sell ${lot.name} now to the highest bid (${money(lot.price, a.unit)})?` : ''}>Mark SOLD now</B>
        <button className="btn-ghost btn-sm" disabled={!!busy || !lot} onClick={() => { const r = prompt(`Mark ${lot?.name} UNSOLD? Any bids are cancelled. Reason:`, ''); if (r !== null) act('unsold_now', { reason: r }); }}>Mark UNSOLD</button>
        <B k="skip" dis={!lot || !!lot.team_id} ask={`Skip ${lot?.name}? They go back to the list.`}>Skip player</B></div>
      <div className="flex flex-wrap gap-2"><select className="select h-10 min-w-0 flex-1" value={pick} onChange={e => setPick(e.target.value)}><option value="">Next in order</option>{pending.map(l => <option key={l.id} value={l.id}>{l.name} · {money(l.base_price, '')}{l.status === 'skipped' ? ' (skipped)' : ''}</option>)}</select>
        <B k="next" p={{ lot_id: pick || null }} cls="btn-gold" dis={!!lot?.team_id}>Open this player</B></div>
      {lot && s.bids.filter(b => !b.cancelled).length > 0 && <div><div className="mb-1 text-[12px] text-mute">Bids on {lot.name} — cancel an invalid bid (a reason is recorded):</div>
        <div className="space-y-1">{s.bids.filter(b => !b.cancelled).slice(0, 6).map(b => <div key={b.id} className="flex items-center gap-2 rounded-lg bg-card2 px-2.5 py-1 text-[13px]"><span className="flex-1">{s.teams.find(t => t.id === b.team_id)?.name} · {money(b.amount, '')}</span>
          <button className="text-[12px] text-red" onClick={() => { const r = prompt('Why is this bid invalid?', ''); if (r) act('cancel_bid', { bid_id: b.id, reason: r }); }}>Cancel bid</button></div>)}</div></div>}
      {lot && s.leaves.length > 0 && <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]"><span className="text-mute">Left this player:</span>{s.leaves.map(tid => { const t = s.teams.find(x => x.id === tid); return <button key={tid} className="rounded-full border border-line px-2.5 py-0.5 hover:border-gold" onClick={() => { const r = prompt(`Let ${t?.name} bid again on ${lot.name}? Reason:`, ''); if (r) act('readd_team', { team_id: tid, reason: r }); }}>{t?.code} — allow back</button>; })}</div>}
      {s.lot?.status === 'rtm' && <div className="rounded-xl border border-blue/50 bg-blue/10 p-2.5 text-[13px]"><b className="text-blue">Right to Match</b> — {s.teams.find(t => t.code === s.lot!.prev_team)?.name} is deciding on {s.lot.name} ({money(s.lot.price, a.unit)}). If their captain is missing, decide for them:
        <div className="mt-1.5 flex gap-2"><B k="rtm" p={{ use: true }} cls="btn-gold" ask="Use the Right to Match for the former team?">Use RTM</B><B k="rtm" p={{ use: false }} ask="Pass — sell to the winning bid?">Pass</B></div></div>}
      {a.mode === 'mock' && lot && <div><div className="mb-1 text-[12px] text-gold">Practice only: bid for a team (to test, or for a missing captain)</div>
        <div className="flex flex-wrap gap-1.5">{s.teams.map(t => <button key={t.id} disabled={!!busy || lot.team_id === t.id || s.leaves.includes(t.id)} className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-[12.5px] hover:border-gold disabled:opacity-40" onClick={() => act('bid_for', { team_id: t.id, client_id: clientId() })}><TeamBadge t={t as any} size={18} />{t.code}</button>)}</div></div>}
    </div>}

    {a.status !== 'completed' && <div className="card card-pad space-y-2"><b>Announcement to captains and viewers</b>
      <div className="flex gap-2"><input className="input h-10 flex-1" value={ann} maxLength={200} onChange={e => setAnn(e.target.value)} placeholder="e.g. 5-minute break after this player" /><B k="announce" p={{ text: ann }} cls="btn-gold">Show</B><button className="btn-ghost btn-sm" onClick={() => { setAnn(''); act('announce', { text: '' }); }}>Clear</button></div></div>}

    {<div className="card card-pad space-y-2"><b>Corrections</b>
      <div className="flex flex-wrap gap-2"><select className="select h-10 min-w-0 flex-1" value={reo} onChange={e => setReo(e.target.value)}><option value="">Reopen a finished player…</option>{done.map(l => <option key={l.id} value={l.id}>{l.name} · {l.status}{l.price ? ' ' + money(l.price, '') : ''}</option>)}</select>
        <button className="btn-ghost btn-sm" disabled={!reo || !!busy} onClick={() => { const r = prompt('Reopen this player? A sale is undone and the money goes back to the team. Reason:', ''); if (r) act('reopen', { lot_id: +reo, reason: r, open_now: a.status === 'live' }); }}>Reopen</button></div>
      {a.status === 'live' && <div className="flex flex-wrap gap-2"><button className="btn-ghost btn-sm" disabled={!!busy || (!s.counts.unsold && !pending.some(l => l.status === 'skipped'))} onClick={() => {
          const bp = prompt('Faster round for unsold and skipped players.\nNew starting price for all of them (leave empty to keep their prices):', ''); if (bp === null) return;
          const cd = prompt('Countdown after each bid in this round (seconds):', String(Math.max(5, Math.round(a.countdown_secs / 2)))); if (cd === null) return;
          act('round2', { base_price: bp.trim() === '' ? null : +bp, countdown_secs: cd.trim() === '' ? null : +cd }); }}>Faster round for unsold players</button>
        <B k="finish" cls="btn-ghost text-gold" ask="Finish the auction? Results become final (corrections are still possible).">🏁 Finish the auction</B></div>}
      {a.status === 'completed' && <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => { const r = prompt('Reopen the completed auction (to continue selling)? Reason:', ''); if (r) act('reopen_auction', { reason: r }); }}>Reopen the auction</button>}
      {a.status === 'completed' && a.mode === 'real' && <div className="rounded-xl bg-card2 p-2.5 text-[13px]"><b>Official squads</b><p className="text-[12px] text-sub">Make these results the squads in Management → Squads. The squads there now for these teams are saved and can be restored.</p>
        <div className="mt-1.5 flex flex-wrap gap-2"><B k="publish_squads" cls="btn-gold" ask={`Replace the squads of ${s.teams.map(t => t.code).join(', ')} with the auction results?`}>Publish squads</B><B k="restore_squads" ask="Put back the squads from before the first publish?">Restore old squads</B></div></div>}
      {a.mode === 'mock' && <B k="reset" cls="btn-ghost text-red" ask="Reset the practice auction? All its bids and results are deleted.">Reset practice auction</B>}
      <p className="text-[12px] text-mute">Every correction is saved in History with your name and the reason.</p></div>}
    {msg && <p className={`text-center text-[13px] ${msg.bad ? 'text-red' : 'text-pitch'}`}>{msg.t}</p>}
  </div>;
}
