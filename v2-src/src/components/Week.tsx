import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Share2 } from 'lucide-react';
import { LCL, useData } from '../lib/data';
import { useAuth } from '../lib/auth';
import { dfmt } from '../lib/format';
import { sharePng } from '../lib/quizposter';
import { rankingsPoster, xiPoster } from '../lib/rankposter';
import { dismissals, kindsText, latestTeamOfWeek, milestoneWatch, moveTexts, rankAlerts, rankPublishedNow, weekMoves, type Near } from '../lib/more3';
import { Avatar, PlayerLink, Section, TeamBadge } from './ui';

const fig = (o: any) => [o.r || o.b ? `${o.r} (${o.b})` : '', o.w || o.balls ? `${o.w}-${o.rc}` : ''].filter(Boolean).join(' · ');

// ---------- Team of the Week ----------
export function TeamOfWeek({ compact }: { compact?: boolean }) {
  const { M } = useData(); const W = useMemo(() => LCL.rankWeek(), []);
  const T = useMemo(() => M ? latestTeamOfWeek(M, W) : null, [M, W]);
  const [busy, setBusy] = useState(false);
  if (!T) return null;
  const share = async () => { setBusy(true); try {
    const b = await xiPoster({ from: dfmt(T.from), to: dfmt(T.to), rows: T.xi.map(o => ({ name: o.p.name + (o.captain ? ' (c)' : ''), sub: `${o.team?.code || ''} · ${o.role}`, value: fig(o) || '–' })) });
    await sharePng(b, 'lcl-team-of-the-week.png', `LCL Team of the Week (${dfmt(T.from)} – ${dfmt(T.to)})`);
  } finally { setBusy(false); } };
  return <Section title="Team of the Week" eyebrow={`${dfmt(T.from)} – ${dfmt(T.to)} · ${T.games} match${T.games === 1 ? '' : 'es'}`}
    action={<button className="btn-ghost btn-sm" onClick={share} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />} Share</button>}>
    <div className={`grid gap-2 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
      {T.xi.map(o => <Link key={o.p.key} to={`/players/${o.p.slug}`} className="card flex items-center gap-2.5 p-2.5 hover:border-gold/50">
        <Avatar p={o.p} size={38} />
        <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{o.p.name}{o.captain && <span className="ml-1 rounded bg-gold px-1 text-[10px] font-extrabold text-[#1a1203]">C</span>}</span>
          <span className="flex items-center gap-1 text-[11.5px] text-mute">{o.team && <TeamBadge t={o.team} size={14} />}{o.team?.code} · {o.role}</span></span>
        <span className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{o.r || o.b ? <span className="block">{o.r} <span className="text-mute">({o.b})</span></span> : null}{o.w || o.balls ? <span className="block text-gold">{o.w}-{o.rc}</span> : null}</span>
      </Link>)}
    </div>
    <p className="mt-2 text-[11.5px] text-mute">LCL matches in the ranking week (Sunday–Saturday). 5 batters, 4 bowlers and the 2 best remaining, by runs (with boundary bonus) and wickets (with dot balls). All-rounder = 40+ runs and 4+ wickets in the week. C = best performer.</p>
  </Section>;
}

// ---------- share the top 10 of a ranking table ----------
export function ShareTop10({ table, rows, move }: { table: string; rows: any[]; move: (r: any) => number | null }) {
  const [busy, setBusy] = useState(false); const W = LCL.rankWeek();
  if (rows.length < 3) return null;
  return <button className="btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); try {
    const b = await rankingsPoster({ table, asOf: dfmt(W.asOf), rows: rows.slice(0, 10).map(r => ({ name: r.p.name, sub: r.team?.code, value: String(r.rating), d: move(r) })) });
    await sharePng(b, 'lcl-rankings.png', `LCL rankings: ${table} (to ${dfmt(W.asOf)})`);
  } finally { setBusy(false); } }}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />} Share top 10</button>;
}

// ---------- weekly "you moved" alerts: the first admin online after Tuesday 10 PM sends them (once a week) ----------
export function RankAlertRunner() {
  const { M } = useData(); const { isAdmin } = useAuth();
  useEffect(() => {
    if (!M || !isAdmin) return; const W = LCL.rankWeek(); if (!rankPublishedNow(W)) return;
    const k = 'lcl.rankalerts.' + W.asOf; try { if (localStorage.getItem(k)) return; } catch { /* */ }
    const t = setTimeout(async () => { try {
      const done = await rankAlerts.done(W.asOf); if (done !== false) { try { localStorage.setItem(k, '1'); } catch { /* */ } return; }
      const rows = moveTexts(weekMoves(M, W.asOf, W.prev)); await rankAlerts.send(W.asOf, rows); try { localStorage.setItem(k, '1'); } catch { /* */ }
    } catch (e) { console.warn('rank alerts', e); } }, 12000);
    return () => clearTimeout(t);
  }, [M, isAdmin]);
  return null;
}
export function RankAlertsAdmin() {
  const { M } = useData(); const W = LCL.rankWeek(); const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  return <div className="card card-pad space-y-2">
    <b>📈 Weekly ranking alerts</b>
    <p className="text-[12.5px] text-sub">Every Tuesday after 10 PM (India time) the website tells each linked player how many places he moved in the new tables. It is sent automatically the first time an admin opens the website; each week goes out once.</p>
    <button className="btn-ghost btn-sm" disabled={busy || !M} onClick={async () => { setBusy(true); setMsg(''); try {
      if (!rankPublishedNow(W)) { setMsg(`This week's table is published ${dfmt(W.published)} at 10 PM.`); return; }
      const n = await rankAlerts.send(W.asOf, moveTexts(weekMoves(M, W.asOf, W.prev)));
      setMsg(n === undefined ? 'Run supabase/dec24b.sql first.' : n === -1 ? `Already sent for the week to ${dfmt(W.asOf)}.` : `Sent to ${n} player${n === 1 ? '' : 's'}.`);
    } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } }}>{busy && <Loader2 size={14} className="animate-spin" />} Send this week's alerts now</button>
    {msg && <p className="text-[12.5px] text-gold">{msg}</p>}
  </div>;
}

// ---------- milestone watch ----------
export function MilestoneList({ rows, limit = 30, empty = 'Nobody is close to a career milestone right now.' }: { rows: Near[]; limit?: number; empty?: string }) {
  if (!rows.length) return <p className="text-[13px] text-mute">{empty}</p>;
  return <div className="card divide-y divide-line/70">{rows.slice(0, limit).map(n => <Link key={n.p.key + n.what} to={`/players/${n.p.slug}`} className="flex items-center gap-2.5 p-2.5 hover:bg-card2">
    <Avatar p={n.p} size={34} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{n.p.name}</span>
      <span className="text-[12px] text-mute">{n.have.toLocaleString()} {n.what} now</span></span>
    <span className="text-right"><b className="block text-gold">{n.need.toLocaleString()} to go</b><span className="text-[11.5px] text-mute">for {n.target.toLocaleString()}</span></span>
    <span className="hidden h-1.5 w-20 rounded-full bg-card2 sm:block"><span className="block h-1.5 rounded-full bg-gold" style={{ width: `${Math.min(100, n.have / n.target * 100)}%` }} /></span>
  </Link>)}</div>;
}
export function useMilestones() { const { M } = useData(); return useMemo(() => M ? milestoneWatch(M) : [], [M]); }

// ---------- who got whom out: on a player's page ----------
export function DismissalCard({ p }: { p: any }) {
  const { M } = useData(); const D = useMemo(() => M ? dismissals(M) : [], [M]);
  const outTo = D.filter(d => d.bat === p).sort((a, b) => b.n - a.n).slice(0, 5), got = D.filter(d => d.bowl === p).sort((a, b) => b.n - a.n).slice(0, 5);
  if (!outTo.length && !got.length) return null;
  const L = ({ t, rows, who }: { t: string; rows: any[]; who: 'bat' | 'bowl' }) => rows.length ? <div className="card p-3">
    <b className="text-[13px]">{t}</b>
    {rows.map(d => <div key={d[who].key} className="mt-1.5 flex items-center gap-2 text-[13px]"><Avatar p={d[who]} size={26} /><span className="min-w-0 flex-1 truncate"><PlayerLink p={d[who]} /></span>
      <span className="text-[11.5px] text-mute" title={kindsText(d.kinds)}>{kindsText(d.kinds)}</span><b className="w-8 text-right text-gold">{d.n}×</b></div>)}
  </div> : null;
  return <Section title="Who got whom out" eyebrow="From the scorecards: bowled, caught, lbw, stumped (run outs not counted)">
    <div className="grid gap-3 md:grid-cols-2"><L t="Got out most often to" rows={outTo} who="bowl" /><L t="Dismissed most often" rows={got} who="bat" /></div>
  </Section>;
}
