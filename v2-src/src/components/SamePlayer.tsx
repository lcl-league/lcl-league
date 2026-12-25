import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, X } from 'lucide-react';
import { LCL, useData } from '../lib/data';
import { sb } from '../lib/supabase';
import { dfmt } from '../lib/format';
import { useMyPlayer } from './MyPlayer';
import { Avatar, Section, TeamBadge } from './ui';

// "Is this also you?" — a linked player confirms which possible duplicate names are him (supabase/dec24c.sql).
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const missing = (e: any) => /function|schema cache|does not exist/i.test(String(e?.message || e));
async function rpc<T>(fn: string, args?: any): Promise<T | undefined> { const { data, error } = await sb.rpc(fn, args); if (error) { if (missing(error)) return undefined; throw new Error(error.message); } return data as T; }
const testKey = 'lcl.test.same';
const api = {
  mine: (): Promise<{ other_key: string; answer: string; status: string }[] | undefined> => TEST ? Promise.resolve(JSON.parse(localStorage.getItem(testKey) || '[]')) : rpc('same_player_mine'),
  answer: async (k: string, n: string, a: 'same' | 'different') => { if (TEST) { const L = JSON.parse(localStorage.getItem(testKey) || '[]').filter((x: any) => x.other_key !== k); localStorage.setItem(testKey, JSON.stringify([...L, { other_key: k, answer: a, status: 'pending' }])); return 'saved'; } return rpc<string>('same_player_answer', { p_other_key: k, p_other_name: n, p_answer: a }); },
  queue: (): Promise<any[] | undefined> => TEST ? Promise.resolve([]) : rpc('admin_same_queue'),
  decide: (id: number, ok: boolean) => rpc('admin_same_decide', { p_id: id, p_approve: ok }),
  direct: (keep: any, other: any, a: 'same' | 'different') => TEST ? Promise.resolve(undefined) : rpc('admin_same_direct', { p_keep_key: keep.key, p_keep_name: keep.name, p_other_key: other.key, p_other_name: other.name, p_answer: a }),
};

// every possible duplicate pair from the data check
export function useDupPairs() {
  const { M, s09 } = useData();
  return useMemo(() => {
    if (!M) return [];
    const out = ((LCL.dataChecks(M).pdfOnly || []) as any[]).filter(x => x.guess).map(x => [x.p, x.guess] as [any, any]);
    // the season file lists one squad player under several scorecard names (e.g. "john", "johns"): those are candidates too
    const notSame = new Set([...(M.cfg?.notSame || []), ...(M.cfg?.notSameAdmin || [])]), seen = new Set(out.map(([a, b]) => [a.key, b.key].sort().join('|')));
    (s09?.teams || []).forEach((t: any) => (t.players || []).forEach((sp: any) => {
      const ps = [...new Set((sp.keys || []).map((k: string) => M.players.get(M.canonKey(k))).filter(Boolean))] as any[];
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const k = [ps[i].key, ps[j].key].sort().join('|'); if (!seen.has(k) && !notSame.has(k)) { seen.add(k); out.push([ps[i], ps[j]]); } }
    }));
    return out;
  }, [M, s09]);
}
function summary(p: any) {
  const ms = p.matches.filter((x: any) => !x.m.lite), teams = new Map<string, any>();
  ms.forEach((x: any) => { if (x.team) teams.set(x.team.name, x.team); });
  const d = ms.map((x: any) => String(x.m.date).slice(0, 10)).sort();
  const runs = ms.reduce((a: number, x: any) => a + x.bat.reduce((b: number, { e }: any) => b + (e.r || 0), 0), 0), wk = ms.reduce((a: number, x: any) => a + x.bowl.reduce((b: number, { e }: any) => b + (e.w || 0), 0), 0);
  return { n: ms.length, teams: [...teams.values()], first: d[0], last: d[d.length - 1], runs, wk };
}
export function PlayerMini({ p, label }: { p: any; label?: string }) {
  const S = summary(p);
  return <div className="min-w-0 flex-1 rounded-xl bg-card2/60 p-3">
    {label && <div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-mute">{label}</div>}
    <div className="flex items-center gap-2"><Avatar p={p} size={34} /><Link to={`/players/${p.slug}`} className="min-w-0 truncate font-semibold hover:text-gold">{p.name}</Link></div>
    <div className="mt-1.5 flex flex-wrap items-center gap-1">{S.teams.slice(0, 5).map((t: any) => <TeamBadge key={t.name} t={t} size={18} />)}</div>
    <div className="mt-1 text-[12px] text-sub">{S.n} match{S.n === 1 ? '' : 'es'} · {S.runs} runs · {S.wk} wkts</div>
    <div className="text-[11.5px] text-mute">{S.first ? `${dfmt(S.first)} – ${dfmt(S.last)}` : 'no scorecards'}</div>
  </div>;
}

// member: shown on Profile when his own player has possible duplicates
export function SamePlayerCard() {
  const { p } = useMyPlayer(); const pairs = useDupPairs();
  const [mine, setMine] = useState<any[] | undefined | null>(null), [busy, setBusy] = useState(''), [msg, setMsg] = useState('');
  const load = () => api.mine().then(setMine).catch(() => setMine(undefined));
  useEffect(() => { if (p) load(); }, [p?.key]);
  if (!p || mine === null || mine === undefined) return null;
  const others = pairs.filter(([a, b]) => a === p || b === p).map(([a, b]) => a === p ? b : a);
  if (!others.length) return null;
  const ans = (o: any) => mine.find(x => x.other_key === o.key);
  const go = async (o: any, a: 'same' | 'different') => { setBusy(o.key + a); setMsg(''); try { await api.answer(o.key, o.name, a); await load(); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  const open = others.filter(o => !ans(o)).length;
  return <Section title="Is this also you?" eyebrow={open ? `${open} to check` : 'All answered'}>
    <div className="card card-pad space-y-3">
      <p className="text-[13px] text-sub">The scorecards have {others.length === 1 ? 'a name' : 'names'} very close to yours. If it's you under another spelling, say so and an admin will merge it into your profile — your runs, wickets and rankings then count together. If it's someone else, say that too.</p>
      {others.map(o => { const a = ans(o); return <div key={o.key} className="rounded-2xl border border-line p-3">
        <div className="flex flex-col gap-2 sm:flex-row"><PlayerMini p={p} label="You" /><PlayerMini p={o} label="Is this you too?" /></div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {a ? <span className={`text-[12.5px] font-semibold ${a.status === 'approved' ? 'text-pitch' : a.status === 'rejected' ? 'text-red' : 'text-gold'}`}>
            You said: {a.answer === 'same' ? 'same player' : 'different player'} · {a.status === 'pending' ? 'waiting for an admin' : a.status === 'approved' ? (a.answer === 'same' ? 'approved — merged within a few minutes' : 'approved') : 'not approved'}</span> : null}
          {(!a || a.status !== 'approved') && <span className="ml-auto flex gap-2">
            <button className="btn-gold btn-sm" disabled={!!busy} onClick={() => go(o, 'same')}>{busy === o.key + 'same' ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Yes, that's me</button>
            <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => go(o, 'different')}>{busy === o.key + 'different' ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />} No, different person</button></span>}
        </div></div>; })}
      {msg && <p className="text-[12.5px] text-red">{msg}</p>}
    </div>
  </Section>;
}

// admin: go through the possible duplicates one by one and decide directly
function DupReview({ pairs, decided }: { pairs: [any, any][]; decided: any[] }) {
  const [open, setOpen] = useState(false), [skip, setSkip] = useState<string[]>([]), [done, setDone] = useState<string[]>([]), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const key = (a: any, b: any) => [a.key, b.key].sort().join('|');
  const gone = new Set([...done, ...decided.filter(x => x.status === 'approved').map(x => [x.my_key, x.other_key].sort().join('|'))]);
  const left = pairs.filter(([a, b]) => !gone.has(key(a, b)) && !skip.includes(key(a, b)));
  const [a, b] = left[0] || [];
  const go = async (keep: any, other: any, ans: 'same' | 'different') => { setBusy(true); setErr(''); try { const r = await api.direct(keep, other, ans); if (r === undefined && !TEST) throw new Error('Run 21 dec25d.sql in Supabase first.'); setDone(d => [...d, key(keep, other)]); } catch (e: any) { setErr(e.message); } setBusy(false); };
  if (!open) return <button className="btn-ghost w-full" onClick={() => setOpen(true)}>🔎 Review the {left.length} possible duplicates yourself</button>;
  return <div className="rounded-2xl border border-gold/50 p-3">
    <div className="flex items-center justify-between"><b className="text-[13.5px]">🔎 Possible duplicates — {left.length} left</b><button className="text-[12px] text-mute" onClick={() => setOpen(false)}>Close</button></div>
    {!a ? <p className="mt-2 text-[12.5px] text-pitch">All done 🎉 Merges show on the website after the next automatic update (a few minutes).</p> : <>
      <p className="mt-1 text-[12px] text-mute">Same player? The name you keep stays; the other one's matches join it. Only say "same" when you know — a merge joins their stats.</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row"><PlayerMini p={a} label="Name A" /><PlayerMini p={b} label="Name B" /></div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button className="btn-gold btn-sm" disabled={busy} onClick={() => go(a, b, 'same')}>Same — keep “{a.name}”</button>
        <button className="btn-gold btn-sm" disabled={busy} onClick={() => go(b, a, 'same')}>Same — keep “{b.name}”</button>
        <button className="btn-ghost btn-sm" disabled={busy} onClick={() => go(a, b, 'different')}>✖ Different players</button>
        <button className="btn-ghost btn-sm" disabled={busy} onClick={() => setSkip(s => [...s, key(a, b)])}>Not sure — skip</button>
      </div></>}
    {err && <p className="mt-1 text-[12.5px] text-red">{err}</p>}
  </div>;
}

// admin: approve or reject the answers
export function AdminSamePlayers() {
  const { M } = useData(); const pairs = useDupPairs();
  const [Q, setQ] = useState<any[] | undefined | null>(null), [busy, setBusy] = useState(0), [msg, setMsg] = useState('');
  const load = () => api.queue().then(setQ).catch(e => { setMsg(e.message); setQ([]); });
  useEffect(() => { load(); }, []);
  if (!M || Q === null) return null;
  const P = (k: string) => M.players.get(k);
  const pend = (Q || []).filter(x => x.status === 'pending'), done = (Q || []).filter(x => x.status !== 'pending').slice(0, 8);
  const decide = async (x: any, ok: boolean) => { setBusy(x.id); setMsg(''); try { await api.decide(x.id, ok); await load(); } catch (e: any) { setMsg(e.message); } finally { setBusy(0); } };
  return <Section title="👥 Same player?" eyebrow={Q === undefined ? 'Run supabase/dec24c.sql first' : `${pend.length} waiting · ${pairs.length} possible duplicates in the data`}>
    <div className="card card-pad space-y-3">
      <p className="text-[12.5px] text-sub">Linked players answer "Is this also you?" for names close to theirs (on their Profile). Approve "same" and the website merges the two names within a few minutes (the next automatic update). Approve "different" and the pair stops showing in the data check. Only approve when you know — a merge joins the two players' stats.</p>
      {pend.map(x => { const a = P(x.my_key), b = P(x.other_key); return <div key={x.id} className="rounded-2xl border border-line p-3">
        <div className="text-[12.5px]"><b>{x.member}</b> (linked to {x.my_name}) says <b className={x.answer === 'same' ? 'text-gold' : ''}>{x.answer === 'same' ? `"${x.other_name}" is the same player` : `"${x.other_name}" is a different player`}</b> · {dfmt(String(x.created_at).slice(0, 10))}</div>
        {x.other_linked > 0 && <p className="mt-1 text-[12px] text-red">Another member is linked to "{x.other_name}", so they can't be the same player.</p>}
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">{a ? <PlayerMini p={a} label="Linked player" /> : <div className="flex-1 text-[12px] text-mute">{x.my_name} (already merged or renamed)</div>}{b ? <PlayerMini p={b} label="Other name" /> : <div className="flex-1 text-[12px] text-mute">{x.other_name} (already merged)</div>}</div>
        <div className="mt-2 flex gap-2"><button className="btn-gold btn-sm" disabled={!!busy} onClick={() => decide(x, true)}>{busy === x.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Approve</button>
          <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => decide(x, false)}><X size={14} /> Reject</button></div>
      </div>; })}
      {!pend.length && <p className="text-[12.5px] text-mute">No answers waiting.</p>}
      {done.length > 0 && <details><summary className="cursor-pointer text-[12.5px] text-sub">Recent decisions</summary><ul className="mt-1 space-y-0.5 text-[12px] text-mute">{done.map(x => <li key={x.id}>{x.status === 'approved' ? '✅' : '✖️'} {x.my_name} / {x.other_name}: {x.answer} · {dfmt(String(x.decided_at || x.created_at).slice(0, 10))}</li>)}</ul></details>}
      {pairs.length > 0 && <DupReview pairs={pairs} decided={Q || []} />}
      {msg && <p className="text-[12.5px] text-red">{msg}</p>}
    </div>
  </Section>;
}
