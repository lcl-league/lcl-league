import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useData, type Model } from '../lib/data';
import { Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';
import { tcase, top4, type T4Settings } from '../lib/games';

// Top 4 pick: choose the four teams that finish in the league top 4, in order.
function teamOf(M: Model, name: string) { const n = name.toUpperCase().replace(/GAINTS/, 'GIANTS'); return [...M.teams.values()].find((t: any) => t.name.toUpperCase().replace(/GAINTS/, 'GIANTS') === n) || null; }
export default function Top4() {
  const { M } = useData();
  const [st, setSt] = useState<T4Settings | null>(null), [picks, setPicks] = useState(['', '', '', '']), [saved, setSaved] = useState<string[] | null>(null);
  const [board, setBoard] = useState<any[]>([]), [tally, setTally] = useState<any[]>([]), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [n, setN] = useState(0);
  useEffect(() => { top4.settings().then(async s => { setSt(s); if (!s.season) return; const [m, b, t] = await Promise.all([top4.mine(s.season).catch(() => null), top4.board(s.season).catch(() => []), top4.tally(s.season).catch(() => [])]); if (m) { setPicks([...m.picks]); setSaved([...m.picks]); } setBoard(b); setTally(t); }).catch(() => setSt({ open: false })); }, [n]);
  if (!M || !st) return <Loading />;
  if (!st.season || !(st.teams || []).length) return <div className="space-y-5"><PageHead eyebrow="Games" title="Top 4 Pick" /><Empty title="Coming soon">Pick the four teams that will finish in the top 4.</Empty></div>;
  const lockT = Date.parse(st.lock_at || ''), locked = !st.open || !(Date.now() < lockT), res = st.result || [];
  const full = picks.every(Boolean) && new Set(picks).size === 4, dirty = JSON.stringify(picks) !== JSON.stringify(saved);
  const lockTxt = isFinite(lockT) ? new Date(lockT).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  const members = tally[0]?.members || board.length || 0;
  const save = async () => { setBusy(true); setMsg(''); try { await top4.save(st.season!, picks); setMsg('Your top 4 is saved ✓'); setN(x => x + 1); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  return <div className="space-y-5">
    <PageHead eyebrow={`Games · ${st.season}`} title="Top 4 Pick" sub={res.length ? `Final top 4: ${res.map(tcase).join(', ')}` : locked ? 'Picks are locked. Scores appear when the league stage ends.' : `Pick the four teams that finish in the top 4, in order. Picks lock ${lockTxt}.`} />
    <div className="grid gap-5 lg:grid-cols-2">
      <Section title={locked ? 'Your top 4' : saved ? 'Your top 4 (change it until the lock)' : 'Make your pick'}>
        <div className="card card-pad space-y-2.5">{picks.map((v, i) => { const T = v ? teamOf(M, v) : null;
          return <label key={i} className="flex items-center gap-3"><span className="score w-10 text-[20px] text-gold">{['1st', '2nd', '3rd', '4th'][i]}</span>{T ? <TeamBadge t={T} size={30} /> : <span className="h-[30px] w-[30px] rounded-full border border-dashed border-line" />}
            <select className="select h-11 min-w-0 flex-1" disabled={locked} value={v} onChange={e => { const p = [...picks]; p[i] = e.target.value; setPicks(p); }}><option value="">Choose a team</option>{(st.teams || []).map(t => <option key={t} value={t} disabled={v !== t && picks.includes(t)}>{tcase(t)}</option>)}</select>
            {res.length > 0 && v && (res[i] === v ? <Check size={18} className="text-pitch" /> : res.includes(v) ? <Check size={18} className="text-gold" /> : null)}</label>; })}
          {!locked && <button className="btn-gold w-full" disabled={!full || !dirty || busy} onClick={save}>{busy ? 'Saving…' : saved ? (dirty ? 'Update my pick' : 'Saved ✓') : 'Lock in my top 4'}</button>}
          {msg && <p className="text-center text-[13px] text-gold">{msg}</p>}
          <p className="text-[11.5px] text-mute">Scoring: 3 points for each team that finishes in the top 4, +2 more if it’s in the exact position (max 20). Ties go to whoever picked first.</p>
        </div></Section>
      <Section title={locked ? 'Leaderboard' : `Most-picked teams · ${members} member${members === 1 ? '' : 's'}`}>
        {locked ? <div className="card divide-y divide-line/60">{board.length ? board.map((r, i) => <div key={i} className={`px-3 py-2.5 ${r.is_me ? 'bg-gold/10' : ''}`}><div className="flex items-center gap-2"><span className="w-6 text-center font-bold text-sub">{i + 1}</span><b className="min-w-0 flex-1 truncate text-[14px]">{r.name}{r.is_me && <span className="ml-1.5 rounded bg-gold/20 px-1.5 text-[10.5px] text-gold">YOU</span>}</b>{res.length > 0 && <span className="text-[12px] text-mute">{r.correct}/4 · {r.exact} exact · <b className="text-gold">{r.score}</b></span>}</div>
          <div className="mt-0.5 pl-8 text-[11.5px] text-mute">{(r.picks || []).map((x: string, k: number) => `${k + 1}. ${tcase(x)}`).join(' · ')}</div></div>) : <p className="p-3 text-[13px] text-mute">No picks yet.</p>}</div>
          : <div className="card card-pad space-y-2">{tally.length ? tally.map(r => { const p = Math.round(r.n / Math.max(1, r.members) * 100); return <div key={r.team} className="text-[13px]"><div className="flex justify-between"><span>{tcase(r.team)}</span><b>{p}%</b></div><div className="h-1.5 overflow-hidden rounded bg-card2"><i className="block h-full bg-gold" style={{ width: p + '%' }} /></div></div>; }) : <p className="text-[13px] text-mute">No picks yet — be the first.</p>}
            {board.length > 0 && <p className="pt-1 text-[11.5px] text-mute">Everyone’s picks are revealed when picks lock.</p>}</div>}
      </Section>
    </div>
  </div>;
}
