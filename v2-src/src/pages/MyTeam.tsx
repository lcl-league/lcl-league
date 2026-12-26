import { MatchPreview } from '../components/Insights';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { LCL, resultText, useData, type Model } from '../lib/data';
import { toursByDate } from '../lib/hooks';
import { team as api, type Room } from '../lib/more';
import { Avatar, Empty, Loading, PageHead, PlayerLink, Section, TeamBadge } from '../components/ui';

// My Team: next match availability, squad, form and a scouting report on the opponent.
// Linked players see their own team; admins can open any team.
const N = (s: any) => String(s || '').toUpperCase().replace(/GAINTS/g, 'GIANTS').trim();
const low = (s: any) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ST: Record<string, [string, string]> = { yes: ['✅', 'Available'], no: ['❌', 'Not available'], maybe: ['🤔', 'Maybe'] };

function teamObj(M: Model, raw: string) { return [...M.teams.values()].find((t: any) => N(t.raw || t.name) === N(raw) || N(t.name) === N(raw)) || null; }

export default function MyTeam() {
  const { M, s09 } = useData(); const { isAdmin, session } = useAuth(); const [sp, setSp] = useSearchParams();
  const pick = isAdmin ? sp.get('team') || '' : '';
  const [R, setR] = useState<Room | null | undefined>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [note, setNote] = useState('');
  const load = () => api.room(pick || undefined).then(setR).catch(e => { setErr(e.message); setR({ team: null }); });
  useEffect(() => { setR(null); load(); }, [pick]);
  const season = useMemo(() => M ? toursByDate(M).find((x: any) => /lcl|legendary/i.test(x.name) && x.tier === 1 && x.category === 'Domestic') || null : null, [M]);
  const T = M && R?.team ? teamObj(M, R.team) : null;
  const next = R?.matches?.find(m => Date.parse(m.start) > Date.now()) || null;
  const oppRaw = next ? (N(next.a) === N(R!.team) ? next.b : next.a) : null, O = M && oppRaw ? teamObj(M, oppRaw) : null;
  const stats = (t: any) => { if (!M || !t) return null; const ms = M.matches.filter((m: any) => m._teams.includes(t)); const sea = season ? ms.filter((m: any) => m._tour === season) : [];
    const agg = season ? LCL.aggregate(M, { tour: season.key, team: t.code }) : [];
    return { last: ms.slice(-5).reverse(), w: sea.filter((m: any) => m._winner === t).length, l: sea.filter((m: any) => m._winner && m._winner !== t).length,
      runs: agg.filter((r: any) => r.bat.r > 0).sort((a: any, b: any) => b.bat.r - a.bat.r).slice(0, 3), wk: agg.filter((r: any) => r.bowl.w > 0).sort((a: any, b: any) => b.bowl.w - a.bowl.w).slice(0, 3) }; };
  const S = useMemo(() => stats(T), [M, T, season]), OS = useMemo(() => stats(O), [M, O, season]);
  const h2h = useMemo(() => M && T && O ? M.matches.filter((m: any) => m._teams.includes(T) && m._teams.includes(O)) : [], [M, T, O]);

  if (!M || R === null) return <Loading />;
  if (R === undefined) return <Empty title="My Team is not set up yet" icon="🛡️">An admin needs to run the latest database update first.</Empty>;
  const adminPick = isAdmin && <select className="select h-10 max-w-xs" value={pick} onChange={e => setSp(e.target.value ? { team: e.target.value } : {})} aria-label="Team"><option value="">{R.team ? 'My team' : 'Choose a team…'}</option>{(s09?.teams || []).map((t: any) => <option key={t.name} value={t.name}>{teamObj(M, t.name)?.name || t.name}</option>)}</select>;
  if (!R.team) return <div className="space-y-4">{adminPick}<Empty title="Link your player profile to see your team" icon="🛡️">Once an admin approves your link, this page shows your next match, who is available, your team's form and a report on the opponent. <Link to="/profile" className="text-gold">Link my profile</Link>{err && <span className="block text-red">{err}</span>}</Empty></div>;

  const members = R.members || [], avail = (R.avail || []).filter(a => next && a.match === next.id);
  const statusOf = (name: string) => { const mem = members.find(m => low(m.player) === low(name) || low(m.key) === low(name)); if (!mem) return { mem: null, a: null };
    return { mem, a: avail.find(a => a.id === mem.id) || null }; };
  const squad = R.squad || []; const extra = members.filter(m => !squad.some(s => low(s.name) === low(m.player) || low(s.name) === low(m.key)));
  const rows = [...squad.map(s => ({ name: s.name, captain: s.captain, ...statusOf(s.name) })), ...extra.map(m => ({ name: m.player, captain: false, mem: m, a: avail.find(a => a.id === m.id) || null }))];
  const count = (k: string) => rows.filter(r => r.a?.status === k).length, noReply = rows.filter(r => r.mem && !r.a).length;
  const mine = next && session ? avail.find(a => a.id === session.user.id) : null;
  const captain = squad.find(s => s.captain)?.name;
  const say = async (st: string) => { if (!next) return; setBusy(st); setErr(''); try { await api.avail(next.id, st, note); await load(); } catch (e: any) { setErr(e.message); } setBusy(''); };
  const pl = (name: string) => M.players.get(String(name).toLowerCase()) || [...M.players.values()].find((p: any) => low(p.name) === low(name)) || null;

  return <div className="space-y-5">
    {adminPick}
    <PageHead eyebrow={R.me ? `My Team · ${R.me.player}` : 'Team room'} title={<span className="flex items-center gap-3">{T && <TeamBadge t={T} size={52} />}{T?.name || R.team}</span> as any} sub={`${captain ? `Captain: ${captain} · ` : ''}${S ? `This season: ${S.w} won, ${S.l} lost` : ''}`} />

    <Section title="Next match" eyebrow={next ? new Date(next.start).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''}>
      {!next ? <div className="card card-pad text-[13px] text-mute">No match scheduled yet.</div> : <div className="card card-pad space-y-3">
        <div className="flex items-center gap-3">{T && <TeamBadge t={T} size={40} />}<span className="score text-[18px] text-mute">VS</span>{O && <TeamBadge t={O} size={40} />}<b className="min-w-0 flex-1 truncate text-[15px]">{O?.name || oppRaw}</b></div>
        <MatchPreview a={next.a} b={next.b} compact />
        {R.me && <div className="rounded-xl bg-card2 p-3">
          <div className="text-[13px] font-semibold">Can you play? {mine && <span className="text-gold">You said: {ST[mine.status][0]} {ST[mine.status][1]}</span>}</div>
          <div className="mt-2 grid grid-cols-3 gap-2">{(['yes', 'maybe', 'no'] as const).map(k => <button key={k} disabled={!!busy} onClick={() => say(k)} className={`chip !h-11 !justify-center ${mine?.status === k ? '!border-gold !bg-gold/15 !text-gold' : ''}`}>{busy === k ? <Loader2 size={14} className="animate-spin" /> : ST[k][0]} {ST[k][1]}</button>)}</div>
          <input className="input mt-2" placeholder="Note for your captain (optional)" maxLength={100} value={note} onChange={e => setNote(e.target.value)} />
        </div>}
        {err && <div className="text-[12.5px] text-red">{err}</div>}
        <div className="flex flex-wrap gap-2 text-[12.5px]"><span className="chip !h-8">✅ {count('yes')}</span><span className="chip !h-8">🤔 {count('maybe')}</span><span className="chip !h-8">❌ {count('no')}</span><span className="chip !h-8">— {noReply} no reply</span></div>
        <div className="divide-y divide-line/60">{rows.map((r, i) => { const p = pl(r.name); return <div key={i} className="flex items-center gap-2.5 py-2">
          <Avatar p={p || undefined} name={r.name} size={32} /><span className="min-w-0 flex-1"><b className="block truncate text-[13.5px]">{r.name}{r.captain ? ' (C)' : ''}</b>{r.a?.note && <span className="block truncate text-[11.5px] text-mute">“{r.a.note}”</span>}</span>
          <span className="text-[12px] text-sub">{r.a ? `${ST[r.a.status][0]} ${ST[r.a.status][1]}` : r.mem ? '— No reply' : 'Not on LCL yet'}</span></div>; })}</div>
        <p className="text-[11px] text-mute">Only players who have linked their profile can answer. Everyone in the team sees this list.</p>
      </div>}
    </Section>

    {S && <Section title="Our form" eyebrow={season?.name}>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="card p-3"><b className="text-[13px]">Last 5 results</b>{S.last.map((m: any) => <Link key={m.id} to={`/matches/${encodeURIComponent(m.id)}`} className="flex min-h-[40px] items-center gap-2 text-[13px] hover:text-gold"><span className={`grid h-6 w-6 place-items-center rounded-md text-[11px] font-bold ${m._winner === T ? 'bg-pitch/20 text-pitch' : m._winner ? 'bg-red/20 text-red' : 'bg-card2 text-mute'}`}>{m._winner === T ? 'W' : m._winner ? 'L' : '–'}</span><span className="truncate">{resultText(m)}</span></Link>)}</div>
        <div className="card p-3"><b className="text-[13px]">Top performers this season</b>{S.runs.map((r: any) => <div key={'r' + r.p.key} className="mt-1.5 flex justify-between text-[13px]"><PlayerLink p={r.p} /><span className="text-sub">{r.bat.r} runs</span></div>)}{S.wk.map((r: any) => <div key={'w' + r.p.key} className="mt-1.5 flex justify-between text-[13px]"><PlayerLink p={r.p} /><span className="text-sub">{r.bowl.w} wickets</span></div>)}</div>
      </div>
    </Section>}

    {O && OS && <Section title={`Scouting: ${O.name}`} eyebrow="Their form and dangermen">
      <div className="grid gap-3 md:grid-cols-3">
        <div className="card p-3"><b className="text-[13px]">Their last 5</b><div className="mt-2 flex gap-1">{OS.last.map((m: any) => <span key={m.id} className={`grid h-7 w-7 place-items-center rounded-md text-[12px] font-bold ${m._winner === O ? 'bg-pitch/20 text-pitch' : m._winner ? 'bg-red/20 text-red' : 'bg-card2 text-mute'}`}>{m._winner === O ? 'W' : m._winner ? 'L' : '–'}</span>)}</div><div className="mt-2 text-[12px] text-mute">This season: {OS.w} won, {OS.l} lost</div></div>
        <div className="card p-3"><b className="text-[13px]">Their dangermen</b>{OS.runs.map((r: any) => <div key={'r' + r.p.key} className="mt-1.5 flex justify-between text-[13px]"><PlayerLink p={r.p} /><span className="text-sub">{r.bat.r} runs</span></div>)}{OS.wk.map((r: any) => <div key={'w' + r.p.key} className="mt-1.5 flex justify-between text-[13px]"><PlayerLink p={r.p} /><span className="text-sub">{r.bowl.w} wkts</span></div>)}</div>
        <div className="card p-3"><b className="text-[13px]">Head to head</b><div className="mt-1 text-[13px]">{T?.name}: <b>{h2h.filter((m: any) => m._winner === T).length}</b> · {O.name}: <b>{h2h.filter((m: any) => m._winner === O).length}</b> <span className="text-mute">({h2h.length} met)</span></div>{h2h.slice(-3).reverse().map((m: any) => <Link key={m.id} to={`/matches/${encodeURIComponent(m.id)}`} className="block truncate py-2 text-[12.5px] text-sub hover:text-gold">{resultText(m)}</Link>)}</div>
      </div>
    </Section>}
  </div>;
}
