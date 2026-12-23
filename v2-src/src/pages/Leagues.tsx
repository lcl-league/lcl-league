import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, Share2 } from 'lucide-react';
import { useData } from '../lib/data';
import { loadGames, seasonTotals, type Games } from '../lib/games';
import { leagues, type League } from '../lib/more2';
import { Empty, Loading, PageHead, Section } from '../components/ui';

// Private mini-leagues: friends compare their season prediction and fantasy points. Join with a 6-letter code.
const r1 = (n: number) => Math.round(n * 10) / 10;
export default function Leagues() {
  const { s09 } = useData(); const [sp, setSp] = useSearchParams();
  const [L, setL] = useState<League[] | null | undefined>(null), [G, setG] = useState<Games | null>(null), [sel, setSel] = useState<number | null>(null);
  const [name, setName] = useState(''), [code, setCode] = useState(sp.get('join') || ''), [busy, setBusy] = useState(''), [msg, setMsg] = useState(''), [tab, setTab] = useState<'pred' | 'fan'>('pred');
  const load = () => leagues.mine().then(x => { setL(x); if (x && x.length && !x.some(l => l.id === sel)) setSel(x[0].id); }).catch(e => { setMsg(e.message); setL([]); });
  useEffect(() => { load(); }, []);
  useEffect(() => { if (s09) loadGames(s09).then(setG).catch(() => { }); }, [s09]);
  const T = useMemo(() => G ? seasonTotals(G.ix, G.gp, G.gf) : null, [G]);
  const run = async (k: string, f: () => Promise<any>) => { setBusy(k); setMsg(''); try { const r = await f(); if (typeof r === 'string') setMsg(r); await load(); } catch (e: any) { setMsg(e.message); } setBusy(''); };
  if (L === undefined) return <Empty title="Mini-leagues are not set up yet" icon="🏆">An admin needs to run the latest database update first.</Empty>;
  if (L === null) return <Loading />;
  const lg = L.find(l => l.id === sel) || null;
  const rows = lg && T ? (() => { const who = new Set(lg.members.map(m => m.who)); const src = tab === 'pred' ? T.pred : T.fan; const have = src.filter(r => who.has(r.who));
    const none = lg.members.filter(m => !have.some(r => r.who === m.who)).map(m => ({ who: m.who, name: m.name, me: false, pts: 0, n: 0, best: 0 }));
    return [...have.map(r => ({ ...r, name: lg.members.find(m => m.who === r.who)?.name || r.name })), ...none]; })() : [];
  const share = (l: League) => { const url = `${location.origin}${location.pathname}#/leagues?join=${l.code}`; const txt = `🏆 Join my LCL mini-league "${l.name}" — code ${l.code}\n${url}`; window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); };
  return <div className="space-y-5">
    <PageHead eyebrow="Games" title="Mini-leagues" sub="Make a private league for your friends, family or office. It ranks just its members on the season's prediction and fantasy points." />
    {msg && <div className="card card-pad text-[13.5px]">{msg}</div>}
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="card card-pad space-y-2"><b className="text-[14px]">Join with a code</b><div className="flex gap-2"><input className="input min-w-0 flex-1 uppercase" maxLength={6} placeholder="ABC123" value={code} onChange={e => setCode(e.target.value.toUpperCase())} /><button className="btn-gold" disabled={code.trim().length !== 6 || !!busy} onClick={() => run('join', async () => { const n = await leagues.join(code); setSp({}); setCode(''); return `You joined ${n}!`; })}>{busy === 'join' ? <Loader2 size={15} className="animate-spin" /> : 'Join'}</button></div></div>
      <div className="card card-pad space-y-2"><b className="text-[14px]">Create a mini-league</b><div className="flex gap-2"><input className="input min-w-0 flex-1" maxLength={40} placeholder="e.g. Office Legends" value={name} onChange={e => setName(e.target.value)} /><button className="btn-gold" disabled={name.trim().length < 2 || !!busy} onClick={() => run('new', async () => { const c = await leagues.create(name.trim()); setName(''); return `Created! Share the code ${c} with your friends.`; })}>{busy === 'new' ? <Loader2 size={15} className="animate-spin" /> : 'Create'}</button></div></div>
    </div>
    {!L.length ? <Empty title="You're not in a mini-league yet" icon="🏆">Create one and share the code on WhatsApp, or join with a friend's code.</Empty> : <>
      <div className="flex flex-wrap gap-2">{L.map(l => <button key={l.id} onClick={() => setSel(l.id)} className={`chip !h-10 ${sel === l.id ? '!border-gold !bg-gold/15 !text-gold' : ''}`}>{l.name} · {l.members.length}</button>)}</div>
      {lg && <Section title={lg.name} eyebrow={`Code ${lg.code} · ${lg.members.length} member${lg.members.length === 1 ? '' : 's'}`} action={<div className="flex gap-2"><button className="btn-gold btn-sm" onClick={() => share(lg)}><Share2 size={14} />Invite</button><button className="btn-ghost btn-sm" onClick={() => { if (confirm(`Leave ${lg.name}?`)) run('leave', () => leagues.leave(lg.id)); }}>Leave</button></div>}>
        <div className="seg mb-2 w-full"><button aria-pressed={tab === 'pred'} onClick={() => setTab('pred')}>🎯 Predictions</button><button aria-pressed={tab === 'fan'} onClick={() => setTab('fan')}>⭐ Fantasy</button></div>
        {!T ? <Loading /> : <div className="card divide-y divide-line/60">{rows.map((r, i) => <div key={r.who} className={`flex items-center gap-3 px-3 py-2.5 ${r.me ? 'bg-gold/10' : ''}`}>
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[12px] font-bold ${i < 3 && r.n ? 'bg-gold text-[#14100a]' : 'bg-card2 text-sub'}`}>{i + 1}</span>
          <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{r.name}{r.me && <span className="ml-1.5 rounded bg-gold/20 px-1.5 text-[11px] text-gold">YOU</span>}</b><span className="text-[12px] text-mute">{r.n} match{r.n === 1 ? '' : 'es'} scored</span></span>
          <span className="score text-[22px] text-gold">{r1(r.pts)}</span></div>)}</div>}
        <p className="mt-1 text-[11.5px] text-mute">Season points, same as the main leaderboard. Points arrive when each scorecard is on the website.</p>
      </Section>}
    </>}
  </div>;
}
