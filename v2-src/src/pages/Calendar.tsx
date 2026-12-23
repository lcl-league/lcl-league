import { FanVote } from '../components/Extras24';
import { useQuickResults } from '../lib/more';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clock, Gavel } from 'lucide-react';
import { resultText, teamScore, useData, type Fixture, type Model } from '../lib/data';
import { tfmt } from '../lib/format';
import { Empty, Loading, PageHead, TeamBadge } from '../components/ui';
import { dueBy } from '../components/cards';

// Match calendar: every day's matches — results for played games, times and umpire duty for upcoming ones.
type Item = { kind: 'result'; m: any } | { kind: 'fixture'; f: Fixture };
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, mo: number, d: number) => `${y}-${pad(mo + 1)}-${pad(d)}`;
const todayIst = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// umpire duty is written as a team code or name (e.g. "RCB", "AUS"): find that team when we can
const IPL: Record<string, string> = { CSK: 'CHENNAI SUPER KINGS', MI: 'MUMBAI INDIANS', RCB: 'ROYAL CHALLENGERS BANGALORE', KKR: 'KOLKATA KNIGHT RIDERS', SRH: 'SUNRISERS HYDERABAD',
  DC: 'DELHI CAPITALS', RR: 'RAJASTHAN ROYALS', PBKS: 'PUNJAB KINGS', PK: 'PUNJAB KINGS', GT: 'GUJARAT TITANS', LSG: 'LUCKNOW SUPER GIANTS' };
const norm = (x: any) => String(x || '').toUpperCase().replace(/GAINTS/g, 'GIANTS').trim();
function umpireTeam(M: Model, u?: string) {
  const s = norm(u); if (!s) return null;
  const T = [...M.teams.values()] as any[];
  return T.find(t => norm(t.code) === s || norm(t.name) === s) || (IPL[s] ? T.find(t => norm(t.name) === IPL[s]) : null) || null;
}

// .ics file: upcoming matches (and umpire duties for the chosen team) for the phone's own calendar app
function icsFile(M: Model, fx: Fixture[], team: string, teamName: string) {
  const z = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (t: string) => t.replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const now = z(new Date()), ev: string[] = [];
  fx.filter(f => f.status === 'upcoming' && f.start).forEach(f => {
    const ut = umpireTeam(M, f.umpire), duty = team !== 'all' && ut?.code === team, plays = team === 'all' || f.A.code === team || f.B.code === team;
    if (!plays && !duty) return;
    const end = new Date(+f.start! + 90 * 6e4);
    const title = (duty && !plays ? '🔨 Umpire duty: ' : '🏏 ') + `${f.A.name} v ${f.B.name}`;
    const desc = `${f.T?.name || f.tournament}${f.title ? ' · ' + f.title : ''}${f.umpire ? `\nUmpire duty: ${ut ? ut.name : f.umpire}` : ''}\nhttps://lcl-league.github.io/lcl-league/#/calendar`;
    ev.push(['BEGIN:VEVENT', `UID:${f.id}-${team}@lcl-league`, `DTSTAMP:${now}`, `DTSTART:${z(f.start!)}`, `DTEND:${z(end)}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT60M', `DESCRIPTION:${esc(title)}`, 'END:VALARM', 'END:VEVENT'].join('\r\n'));
  });
  const cal = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LCL//Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:LCL${team === 'all' ? '' : ' · ' + teamName}`, ...ev, 'END:VCALENDAR'].join('\r\n');
  return { n: ev.length, blob: new Blob([cal], { type: 'text/calendar' }) };
}
const sameTeam = (t: any, code: string) => code === 'all' || t?.code === code;

export default function Calendar() {
  const { M, fixtures } = useData();
  const [sp, setSp] = useSearchParams();
  const today = todayIst();
  const sel = sp.get('d') || today, team = sp.get('team') || 'all';
  const [y, mo] = [+sel.slice(0, 4), +sel.slice(5, 7) - 1];
  const set = (p: Record<string, string>) => setSp({ ...Object.fromEntries(sp), ...p }, { replace: true });

  const byDay = useMemo(() => {
    const o = new Map<string, Item[]>(); if (!M) return o;
    const add = (d: string, it: Item) => { if (!o.has(d)) o.set(d, []); o.get(d)!.push(it); };
    M.matches.forEach((m: any) => { if (/^\d{4}-\d\d-\d\d/.test(m.date || '')) add(m.date.slice(0, 10), { kind: 'result', m }); });
    fixtures.forEach(f => { if (!f.result && /^\d{4}-\d\d-\d\d$/.test(f.date || '')) add(f.date, { kind: 'fixture', f }); });
    o.forEach(L => L.sort((a, b) => (a.kind === 'result' ? a.m.date : (a.f.date + (a.f.start ? a.f.start.toISOString() : ''))).localeCompare(b.kind === 'result' ? b.m.date : (b.f.date + (b.f.start ? b.f.start.toISOString() : '')))));
    return o;
  }, [M, fixtures]);

  // the selected team's matches and umpire duties
  const teams = useMemo(() => M ? [...new Map(fixtures.flatMap(f => [f.A, f.B]).filter((t: any) => !t.tbd).map((t: any) => [t.code, t])).values()].sort((a: any, b: any) => a.name.localeCompare(b.name)) : [], [M, fixtures]);
  const plays = (it: Item) => team === 'all' || (it.kind === 'result' ? it.m._teams.some((t: any) => t.code === team) : sameTeam(it.f.A, team) || sameTeam(it.f.B, team));
  const umps = (it: Item) => team !== 'all' && it.kind === 'fixture' && M ? sameTeam(umpireTeam(M, it.f.umpire), team) : false;

  if (!M) return <Loading />;
  const first = new Date(Date.UTC(y, mo, 1)), days = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(), lead = (first.getUTCDay() + 6) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const move = (n: number) => { const d = new Date(Date.UTC(y, mo + n, 1)); set({ d: ymd(d.getUTCFullYear(), d.getUTCMonth(), 1) }); };
  const list = (byDay.get(sel) || []).filter(it => plays(it) || umps(it));
  const monthCount = [...byDay.entries()].filter(([d]) => d.startsWith(`${y}-${pad(mo + 1)}`)).reduce((a, [, L]) => a + L.filter(plays).length, 0);
  const nextDuty = team !== 'all' ? fixtures.find(f => !f.result && f.status === 'upcoming' && sameTeam(umpireTeam(M, f.umpire), team)) : null;

  return <div className="space-y-5">
    <PageHead eyebrow="Fixtures & results" title="Calendar" sub="Every match day at a glance — tap a day for its results, times and umpire duty. Choose your team, then “Add to my calendar” to put its matches and umpire duties in your phone’s calendar, with a reminder an hour before." />
    <div className="flex flex-wrap items-center gap-2">
      <select className="select h-10 min-w-0 flex-1 sm:max-w-xs" value={team} onChange={e => set({ team: e.target.value })} aria-label="Team">
        <option value="all">All teams</option>{teams.map((t: any) => <option key={t.code} value={t.code}>{t.name}</option>)}
      </select>
      <button className="btn-ghost btn-sm" onClick={() => set({ d: today })}>Today</button>
      <button className="btn-gold btn-sm" onClick={() => { const tn = (teams.find((t: any) => t.code === team) as any)?.name || ''; const r = icsFile(M, fixtures, team, tn); if (!r.n) { alert('No upcoming matches to add.'); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = `LCL${tn ? ' ' + tn : ''} matches.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }}>📲 Add to my calendar</button>
    </div>
    {nextDuty && <div className="card flex items-center gap-3 border-gold/50 bg-gold/10 p-3"><Gavel size={18} className="text-gold" /><span className="text-[13px]">Next umpire duty: <b>{nextDuty.A.name} v {nextDuty.B.name}</b> · {new Date(nextDuty.date + 'T12:00:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}{nextDuty.start ? ` · ${tfmt(nextDuty.start)}` : ''}</span></div>}

    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
        <button className="grid h-9 w-9 place-items-center rounded-xl hover:bg-card2" onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft size={20} /></button>
        <div className="text-center"><b className="block font-disp text-[20px] uppercase tracking-wide">{first.toLocaleDateString([], { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b><span className="text-[11.5px] text-mute">{monthCount ? `${monthCount} match${monthCount === 1 ? '' : 'es'}` : 'No matches'}</span></div>
        <button className="grid h-9 w-9 place-items-center rounded-xl hover:bg-card2" onClick={() => move(1)} aria-label="Next month"><ChevronRight size={20} /></button>
      </div>
      <div className="grid grid-cols-7 border-b border-line/60 text-center text-[10.5px] font-bold uppercase tracking-wider text-mute">{WD.map(w => <div key={w} className="py-1.5">{w}</div>)}</div>
      <div className="grid grid-cols-7">{cells.map((d, i) => {
        if (!d) return <div key={i} className="aspect-square border-b border-r border-line/40 sm:aspect-auto sm:h-20" />;
        const k = ymd(y, mo, d), L = byDay.get(k) || [], mine = L.filter(plays), duty = L.some(umps);
        const done = mine.filter(x => x.kind === 'result').length, up = mine.filter(x => x.kind === 'fixture').length;
        const isSel = k === sel, isToday = k === today;
        return <button key={i} onClick={() => set({ d: k })} aria-label={`${k}: ${mine.length} match${mine.length === 1 ? '' : 'es'}${duty ? ', umpire duty' : ''}`} aria-pressed={isSel}
          className={`relative flex aspect-square flex-col items-center justify-start gap-1 border-b border-r border-line/40 pt-1.5 text-[13px] transition sm:aspect-auto sm:h-20 ${isSel ? 'bg-gold/15' : 'hover:bg-card2'}`}>
          <span className={`grid h-7 w-7 place-items-center rounded-full ${isToday ? 'bg-gold font-bold text-[#1a1200]' : isSel ? 'font-bold text-gold' : mine.length ? 'font-semibold' : 'text-mute'}`}>{d}</span>
          <span className="flex items-center gap-0.5">{done > 0 && <span className="h-1.5 w-1.5 rounded-full bg-pitch" />}{done > 1 && <span className="h-1.5 w-1.5 rounded-full bg-pitch" />}{up > 0 && <span className="h-1.5 w-1.5 rounded-full bg-gold" />}{up > 1 && <span className="h-1.5 w-1.5 rounded-full bg-gold" />}</span>
          {duty && <Gavel size={11} className="text-gold" aria-hidden="true" />}
        </button>; })}</div>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-3 py-2 text-[11px] text-mute"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-pitch" />Result</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-gold" />Upcoming / scorecard coming</span>{team !== 'all' && <span className="flex items-center gap-1"><Gavel size={11} className="text-gold" />Umpire duty</span>}</div>
    </div>

    <section className="space-y-2">
      <h2 className="font-disp text-[20px] font-bold uppercase">{new Date(sel + 'T12:00:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
      {!list.length ? <Empty title={team === 'all' ? 'No matches on this day' : 'No matches or umpire duty for this team on this day'} icon="📅" />
        : <div className="space-y-2">{list.map((it, i) => it.kind === 'result' ? <ResultRow key={i} m={it.m} /> : <FixtureRow key={i} M={M} f={it.f} duty={umps(it)} />)}</div>}
    </section>
  </div>;
}

function ResultRow({ m }: { m: any }) {
  const [a, b] = m._teams;
  return <Link to={`/matches/${encodeURIComponent(m.id)}`} className="card block p-3 hover:border-gold/50">
    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-mute"><span className="min-w-0 truncate font-semibold uppercase tracking-wider">{m._tour?.name}{m.title ? ` · ${m.title}` : ''}</span><span className="rounded-full bg-pitch/15 px-2 py-0.5 font-bold text-pitch">Result</span></div>
    {[a, b].map((t: any) => <div key={t.code} className="flex items-center gap-2.5 py-0.5"><TeamBadge t={t} size={28} /><span className={`min-w-0 flex-1 truncate text-[14px] ${m._winner === t ? 'font-bold' : ''}`}>{t.name}</span><span className="score text-[16px]">{teamScore(m, t)}</span></div>)}
    <div className="mt-1.5 text-[12.5px] font-semibold text-gold">{resultText(m)}</div>
  </Link>;
}

function FixtureRow({ M, f, duty }: { M: Model; f: Fixture; duty: boolean }) {
  const ut = umpireTeam(M, f.umpire), started = f.status !== 'upcoming'; const { Q } = useQuickResults(); const q = started ? Q[f.id] : null;
  return <div className={`card p-3 ${duty ? 'border-gold/60' : ''}`}>
    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-mute"><span className="min-w-0 truncate font-semibold uppercase tracking-wider">{f.T?.name || f.tournament}{f.title ? ` · ${f.title}` : ''}</span><span className="rounded-full bg-gold/15 px-2 py-0.5 font-bold text-gold">{started ? 'Scorecard coming' : 'Upcoming'}</span></div>
    {[f.A, f.B].map((t: any, i) => <div key={i} className="flex items-center gap-2.5 py-0.5"><TeamBadge t={t} size={28} /><span className={`min-w-0 flex-1 truncate text-[14px] ${q?.winner && q.winner.toUpperCase().replace('GAINTS', 'GIANTS') === String(t.raw || t.name).toUpperCase().replace('GAINTS', 'GIANTS') ? 'font-bold' : ''}`}>{t.name}</span></div>)}
    {q && <div className="mt-1.5 text-[12.5px] font-semibold text-gold">🏁 {q.text}{q.potm ? ` · Player of the Match: ${q.potm}` : ''}</div>}
    {started && f.start && Date.now() - +f.start < 3 * 864e5 && <div className="mt-2"><FanVote matchId={f.id} a={f.a} b={f.b} start={f.start} /></div>}
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-2 text-[12.5px]">
      {started ? <span className="text-mute">Scorecard due by <b className="text-sub">{dueBy(f.start)}</b></span>
        : <span className="flex items-center gap-1 text-sub"><Clock size={13} />{f.start ? tfmt(f.start) : 'Time to be confirmed'}</span>}
      {f.umpire && <span className={`flex items-center gap-1.5 ${duty ? 'font-bold text-gold' : 'text-sub'}`}><Gavel size={13} />Umpire duty: {ut ? <><TeamBadge t={ut} size={18} />{ut.name}</> : f.umpire}</span>}
    </div>
  </div>;
}
