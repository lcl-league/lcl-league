import { useEffect, useMemo, useState } from 'react';
import { sb } from '../lib/supabase';
import { useData } from '../lib/data';
import { Section } from './ui';

// S09 fan awards: linked members vote once per award (supabase/dec25e.sql); results show when voting closes
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const AW: [string, string, string][] = [['batter', '🏏 Best Batter', 'The batter who entertained you most'], ['bowler', '🎯 Best Bowler', 'The bowler batters feared'], ['allrounder', '⚡ Best All-rounder', 'Bat and ball'],
  ['captain', '🧢 Best Captain', 'Led the team best'], ['emerging', '🌱 Emerging Player', 'First LCL match in 2026'], ['favourite', '❤️ Fans’ Favourite', 'Your favourite LCL player this season']];
type St = { closes: string; open: boolean; voters: number; mine: Record<string, { key: string; name: string }>; results: Record<string, { key: string; name: string; votes: number }[]> | null };
const nice = (s: string) => String(s || '').replace(/\b\w/g, c => c.toUpperCase());

export function FanAwards() {
  const { s09, M } = useData(); const [st, setSt] = useState<St | null | undefined>(undefined), [err, setErr] = useState(''), [busy, setBusy] = useState('');
  const load = () => { if (TEST) { setSt({ closes: '2027-01-08T12:30:00Z', open: true, voters: 12, mine: JSON.parse(localStorage.getItem('lcl.test.fan') || '{}'), results: null }); return; }
    sb.rpc('fan_awards').then(r => setSt(r.error ? null : r.data as any)); };
  useEffect(load, []);
  const squads = useMemo(() => (s09?.teams || []).map((t: any) => ({ team: t.name, players: (t.players || []).map((p: any) => ({ key: String(p.id), name: p.name, captain: !!p.captain })) })), [s09]);
  const isNew = (k: string) => { const p = M?.players.get(M.canonKey(k)); const d = p?.matches?.map((x: any) => String(x.m.date)).sort()[0]; return !!d && d >= '2026-01-01'; };
  if (st === undefined || !s09) return null;
  if (st === null) return null;
  const vote = async (aw: string, key: string) => { const p = squads.flatMap((s: any) => s.players).find((x: any) => x.key === key); if (!p) return; setBusy(aw); setErr('');
    try { if (TEST) { const m = { ...st.mine, [aw]: { key, name: p.name } }; localStorage.setItem('lcl.test.fan', JSON.stringify(m)); } else { const r = await sb.rpc('fan_award_vote', { p_award: aw, p_key: key, p_name: p.name }); if (r.error) throw new Error(r.error.message); } load(); }
    catch (e: any) { setErr(e.message); } setBusy(''); };
  const closes = new Date(st.closes).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
  return <Section title="🗳️ S09 Fan Awards" eyebrow={st.open ? `Voting open till ${closes} IST · ${st.voters} voted` : 'Voting closed — the fans have spoken'}>
    <div className="card card-pad space-y-3">
      <p className="text-[12.5px] text-sub">One vote per award for every linked LCL member. You can change your vote until voting closes{st.results ? '' : '; results are shown at the end of the season'}.</p>
      <div className="grid gap-2 sm:grid-cols-2">{AW.map(([k, l, d]) => { const opts = squads.map((s: any) => ({ ...s, players: s.players.filter((p: any) => k === 'captain' ? p.captain : k === 'emerging' ? isNew(p.key) : true) })).filter((s: any) => s.players.length);
        const res = st.results?.[k];
        return <div key={k} className="rounded-xl bg-card2 p-3"><b className="block text-[14px]">{l}</b><span className="text-[11.5px] text-mute">{d}</span>
          {st.open && <select className="select mt-2" disabled={busy === k} value={st.mine[k]?.key || ''} onChange={e => vote(k, e.target.value)}><option value="">{st.mine[k] ? 'Change your vote…' : 'Pick a player…'}</option>
            {opts.map((s: any) => <optgroup key={s.team} label={nice(s.team.toLowerCase())}>{s.players.map((p: any) => <option key={p.key} value={p.key}>{p.name}</option>)}</optgroup>)}</select>}
          {st.mine[k] && <div className="mt-1 text-[12px] text-gold">✓ Your vote: {st.mine[k].name}</div>}
          {res && <ol className="mt-2 space-y-0.5 text-[12.5px]">{res.map((r, i) => <li key={r.key} className={i === 0 ? 'font-bold text-gold' : 'text-sub'}>{i === 0 ? '🏆' : `${i + 1}.`} {r.name} · {r.votes} vote{r.votes === 1 ? '' : 's'}</li>)}</ol>}
        </div>; })}</div>
      {st.results && st.open && <p className="text-[11.5px] text-mute">Admins see the live count; members see results when voting closes.</p>}
      {err && <p className="text-[12.5px] text-red">{err}</p>}
    </div>
  </Section>;
}
