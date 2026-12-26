import { useEffect, useMemo, useState } from 'react';
import { quizPublic, type QuizResult } from '../lib/quiz';
import { winnersPoster, sharePng } from '../lib/quizposter';
import { Link } from 'react-router-dom';
import { Share2 } from 'lucide-react';
import { LCL, P, photoOf, useData, type Fixture, type Model } from '../lib/data';
import { currentTour } from '../lib/hooks';
import { dfmt, tfmt } from '../lib/format';
import { Empty, Loading, PageHead, Pill } from '../components/ui';

// News written automatically from the league's own data (same stories as the old site's News page),
// plus the LCL Daily bulletins.
type Story = { id: string; d: string; type: string; head: string; body: string; ctx?: string; to?: string; items?: { h: string; t: string }[]; quiz?: QuizResult };
const nm = (t: any) => t ? t.name : '?';
const sc = (m: any, t: any) => m.innings.filter((i: any) => i._team === t).map((i: any) => `${i.total}/${i.wkts}${m.format !== 'Test' ? ` (${m.format === '100 Ball' ? i.balls + ' balls' : i.overs + ' ov'})` : ''}`).join(' & ') || '–';
const htKind = (h: any) => h.len === 3 ? 'Hat-trick' : `${h.len} in ${h.len}`;

function matchStory(M: Model, m: any): Story {
  const [a, b] = m._teams, w = m._winner, l = w ? m._teams.find((t: any) => t !== w) : null, r = m.result || {};
  const head = w ? `${nm(w)} beat ${nm(l)}${r.margin ? ` by ${r.innings ? 'an innings and ' : ''}${r.margin} ${r.type === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : (r.margin === 1 ? 'wicket' : 'wickets')}` : ''}`
    : r.type === 'draw' ? `${nm(a)} and ${nm(b)} draw` : `${nm(a)} v ${nm(b)}: ${m.resultText || 'result to come'}`;
  const parts = [`${nm(a)} ${sc(m, a)}; ${nm(b)} ${sc(m, b)}.`];
  if (!m.lite) {
    const bats = m.innings.flatMap((i: any) => i.batting.filter((e: any) => !e.placeholder).map((e: any) => ({ e, t: i._team }))).sort((x: any, y: any) => y.e.r - x.e.r || x.e.b - y.e.b);
    const bowls = m.innings.flatMap((i: any) => i.bowling.map((e: any) => ({ e, t: i._opp }))).sort((x: any, y: any) => y.e.w - x.e.w || x.e.r - y.e.r);
    const tb = bats[0], bw = bowls[0];
    if (tb && tb.e.r > 0) parts.push(`${tb.e.name} top-scored with ${tb.e.r}${tb.e.out ? '' : '*'} off ${tb.e.b} balls${tb.e.s6 ? ` (${tb.e.s6} six${tb.e.s6 > 1 ? 'es' : ''})` : ''} for ${nm(tb.t)}.`);
    if (bw && bw.e.w > 0) parts.push(`${bw.e.name} took ${bw.e.w}/${bw.e.r} for ${nm(bw.t)}.`);
    LCL.hatTricks(M).filter((h: any) => h.m === m).forEach((h: any) => parts.push(`${h.p ? h.p.name : h.name} took a ${htKind(h).toLowerCase()}.`));
    if (m.potm) parts.push(`Player of the Match: ${P(M, m.potm, m.date)?.name || m.potm}.`);
  } else parts.push('Full scorecard not uploaded yet.');
  return { id: 'm:' + m.id, d: m.date.slice(0, 10), type: 'Result', head, body: parts.join(' '), ctx: `${m._tour.name}${m.title ? ' · ' + m.title : ''}`, to: `/matches/${encodeURIComponent(m.id)}` };
}

export function buildNews(M: Model, fixtures: Fixture[]): Story[] {
  const out: Story[] = [], today = new Date().toISOString().slice(0, 10), age = (d: string) => (Date.now() - +new Date(d)) / 864e5;
  // results from the last 30 days
  M.matches.filter((m: any) => m.date && age(m.date) <= 30 && m._teams.length === 2).forEach((m: any) => out.push(matchStory(M, m)));
  // hat-tricks
  LCL.hatTricks(M).filter((h: any) => age(h.m.date) <= 60).forEach((h: any) => out.push({ id: 'ht:' + h.m.id + (h.p ? h.p.key : h.name), d: h.m.date.slice(0, 10), type: 'Hat-trick',
    head: `${htKind(h)} for ${h.p ? h.p.name : h.name}`, body: `${h.p ? h.p.name : h.name} took ${htKind(h).toLowerCase()} in ${h.m._teams.map(nm).join(' v ')}: ${h.victims.join(', ')}.`, ctx: h.m._tour.name, to: `/matches/${encodeURIComponent(h.m.id)}` }));
  // career milestones reached in uploaded scorecards
  const lab: Record<string, string> = { r: 'career runs', w: 'career wickets', f4: 'career fours', s6: 'career sixes', m: 'career matches' };
  try { LCL.milestoneLog(M).filter((x: any) => age(x.date) <= 30 && lab[x.stat]).forEach((x: any) => out.push({ id: `ms:${x.p.key}:${x.stat}:${x.value}`, d: x.date, type: 'Milestone',
    head: `${x.p.name} reaches ${x.value.toLocaleString()} ${lab[x.stat]}`, body: `${x.p.name} reached ${x.value.toLocaleString()} ${lab[x.stat]} in ${x.m._teams.map(nm).join(' v ')}.`, ctx: 'Career milestone', to: `/players/${x.p.slug}` })); } catch { /* */ }
  // records set in the last 30 days, per format
  [...new Set(M.matches.filter((m: any) => !m.lite && age(m.date) <= 30).map((m: any) => m.format))].forEach((fm: any) => {
    const R = LCL.records(M, { cat: 'all', fmt: fm, tour: 'all', team: 'all' }), F = LCL.FMT_NAME(fm);
    const hs = (R.highestScore || [])[0], bf = (R.bestFigures || [])[0], ht = (R.highestTotal || [])[0];
    if (hs && age(hs.m.date) <= 30) out.push({ id: 'rec:hs:' + fm, d: hs.m.date.slice(0, 10), type: 'Record', head: `${hs.e.name} sets the ${F} record score: ${hs.e.r}${hs.e.out ? '' : '*'}`, body: `${hs.e.name} made ${hs.e.r}${hs.e.out ? '' : '*'} off ${hs.e.b} balls for ${nm(hs.inn._team)} against ${nm(hs.inn._opp)} — the highest score in LCL ${F} matches.`, ctx: 'Record', to: `/matches/${encodeURIComponent(hs.m.id)}` });
    if (bf && age(bf.m.date) <= 30) out.push({ id: 'rec:bf:' + fm, d: bf.m.date.slice(0, 10), type: 'Record', head: `${bf.e.name} takes the ${F} record figures: ${bf.e.w}/${bf.e.r}`, body: `${bf.e.name} took ${bf.e.w}/${bf.e.r} for ${nm(bf.inn._opp)} against ${nm(bf.inn._team)} — the best bowling in LCL ${F} matches.`, ctx: 'Record', to: `/matches/${encodeURIComponent(bf.m.id)}` });
    if (ht && ht.inn && age(ht.m.date) <= 30) out.push({ id: 'rec:ht:' + fm, d: ht.m.date.slice(0, 10), type: 'Record', head: `${nm(ht.inn._team)} post the highest ${F} total: ${ht.inn.total}/${ht.inn.wkts}`, body: `${nm(ht.inn._team)} made ${ht.inn.total}/${ht.inn.wkts} against ${nm(ht.inn._opp)} — the highest team total in LCL ${F} matches.`, ctx: 'Record', to: `/matches/${encodeURIComponent(ht.m.id)}` });
  });
  // today's matches
  const todays = fixtures.filter(f => f.date === today && f.status !== 'done');
  if (todays.length) out.push({ id: 'today:' + today, d: today, type: 'Today', head: `Today: ${todays.map(f => `${f.A.name} v ${f.B.name}`).join(' and ')}`,
    body: todays.map(f => `${f.A.name} v ${f.B.name}${f.start ? ` at ${tfmt(f.start)}` : ''}${f.title ? ` (${f.title})` : ''}${f.umpire ? `, umpire duty ${f.umpire}` : ''}.`).join(' '), ctx: todays[0].T?.name, to: '/matches?view=upcoming' });
  // awards race in the current tournament
  const t = currentTour(M, fixtures);
  if (t) { const a = LCL.aggregate(M, { tour: t.key }); const run = [...a].sort((x: any, y: any) => y.bat.r - x.bat.r)[0], wk = [...a].sort((x: any, y: any) => y.bowl.w - x.bowl.w || x.bowl.r - y.bowl.r)[0];
    const last = t.matches[t.matches.length - 1];
    if (run && wk && last && age(last.date) <= 14) out.push({ id: 'aw:' + t.key, d: last.date.slice(0, 10), type: 'Awards race', head: `${t.name}: ${run.p.name} leads the run charts, ${wk.p.name} the wickets`,
      body: `Most runs: ${run.p.name} ${run.bat.r} in ${run.bat.inn} innings. Most wickets: ${wk.p.name} ${wk.bowl.w} (best ${wk.bowl.bw}/${wk.bowl.br}).`, ctx: t.name, to: `/tournaments/${t.key}` }); }
  // Player of the Week, the Monday after the week ends
  try { const fw = LCL.featuredWeek(M); if (fw) { const W = LCL.weekAwards(M, fw.from), pd = new Date(Date.parse(fw.to) + 864e5).toISOString().slice(0, 10);
    if (W.player && age(pd) <= 14) { const o = W.player; const line = [o.b || o.r ? `${o.r} runs${o.b ? ` off ${o.b} balls` : ''}` : '', o.balls ? `${o.w} wkt${o.w === 1 ? '' : 's'} for ${o.rc}` : ''].filter(Boolean).join(', ') + ` in ${o.m} match${o.m > 1 ? 'es' : ''}${o.potm ? ` · Player of the Match ×${o.potm}` : ''}`;
      out.push({ id: 'wk:' + fw.from, d: pd > today ? today : pd, type: 'Player of the Week', head: `Player of the Week: ${o.p.name}`, body: `${o.p.name}${o.team ? ` (${o.team.name})` : ''}: ${line}.`, ctx: `Week of ${dfmt(fw.from)}`, to: `/week?w=${fw.from}` }); } } } catch { /* */ }
  // on this day
  const md = today.slice(5), y = +today.slice(0, 4);
  M.matches.filter((m: any) => m.date && m.date.slice(5, 10) === md && +m.date.slice(0, 4) < y && m._winner).slice(-2).forEach((m: any) => { const s = matchStory(M, m), n = y - +m.date.slice(0, 4); out.push({ ...s, id: 'otd:' + m.id, d: today, type: 'On this day', head: `${n} year${n > 1 ? 's' : ''} ago: ${s.head}` }); });
  // LCL Daily bulletins
  (M.data.news || []).forEach((n: any) => out.push({ id: 'b:' + n.id, d: n.d, type: 'LCL Daily', head: n.title, body: n.lead, items: n.items || [], ctx: 'Daily bulletin' }));
  const order: Record<string, number> = { 'LCL Daily': 0, Today: 1, Result: 2, 'Awards race': 3, 'Player of the Week': 4, Record: 4, 'Hat-trick': 4, Milestone: 5, 'On this day': 7 };
  const day = (n: Story) => n.type === 'On this day' ? new Date(Date.parse(n.d) - 3 * 864e5).toISOString().slice(0, 10) : n.d;
  return out.sort((a, b) => day(b).localeCompare(day(a)) || (order[a.type] ?? 9) - (order[b.type] ?? 9));
}

// Quiz Night results (from Supabase) as News stories
function quizStories(rs: QuizResult[]): Story[] {
  return rs.filter(r => r.top.length).map(r => { const w = r.top[0], m = ['🥇', '🥈', '🥉'];
    return { id: 'quiz:' + r.id, d: r.at.slice(0, 10), type: 'Quiz Night', head: `${w.name} wins ${r.title} 🧠`,
      body: `${r.players} members played ${r.questions} questions live. ${r.top.slice(0, 3).map((t, i) => `${m[i]} ${t.name}${t.player && t.player !== t.name ? ` (${t.player})` : ''} — ${t.points}`).join(', ')}.`,
      ctx: 'LCL Quiz Night', to: '/quiz', items: r.top.slice(3, 10).map((t, i) => ({ h: `${i + 4}. ${t.name}`, t: `${t.points} points` })), quiz: r } as Story; });
}

const TONE: Record<string, 'gold' | 'win' | 'blue' | 'live' | 'default'> = { 'Quiz Night': 'gold', Result: 'win', Today: 'live', Record: 'gold', 'Hat-trick': 'gold', Milestone: 'blue', 'Player of the Week': 'gold', 'Awards race': 'blue', 'LCL Daily': 'gold' };

export default function News() {
  const { M, fixtures } = useData();
  const [f, setF] = useState('all'), [n, setN] = useState(20);
  const [qr, setQr] = useState<QuizResult[]>([]);
  useEffect(() => { quizPublic.results().then(setQr).catch(() => { }); }, []);
  const all = useMemo(() => M ? [...buildNews(M, fixtures), ...quizStories(qr)].sort((a, b) => b.d.localeCompare(a.d)) : [], [M, fixtures, qr]);
  if (!M) return <Loading />;
  const types = [...new Set(all.map(x => x.type))];
  const shown = all.filter(x => f === 'all' || x.type === f);
  const share = (s: Story) => { const url = location.origin + location.pathname + '#' + (s.to || '/news'); const txt = `🏏 *${s.head}*\n${s.body}\n${url}`; window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); };
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Latest" title="News" sub="Results, records, milestones and awards races — written automatically from match scorecards, plus the LCL Daily bulletin. Tap Share to send a story to WhatsApp." />
      <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:flex-wrap sm:px-0">{['all', ...types].map(t => <button key={t} onClick={() => { setF(t); setN(20); }} className={`chip !h-9 !px-3.5 !text-[12.5px] ${f === t ? '!bg-gold !text-[#1a1203] !border-gold' : ''}`}>{t === 'all' ? `All (${all.length})` : t}</button>)}</div>
      {shown.length ? <div className="space-y-3">{shown.slice(0, n).map(s => (
        <article key={s.id} className="card card-pad">
          <div className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2"><Pill tone={TONE[s.type] || 'default'}>{s.type}</Pill><span className="truncate text-[11.5px] text-mute">{dfmt(s.d)}{s.ctx ? ` · ${s.ctx}` : ''}</span></span>
            {s.quiz && <button onClick={async () => { const r = s.quiz!; const ph = (k: string | null) => { const p = k && M.players.get(k); return p ? photoOf(M, p) : null; };
              const b = await winnersPoster({ title: r.title, date: new Date(r.at).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), top: r.top.slice(0, 3).map(t => ({ name: t.name, points: t.points, photo: ph(t.key) })) });
              await sharePng(b, 'lcl-quiz-winners.png', s.head); }} className="chip !h-8 shrink-0 !text-[12px]">🖼️ Poster</button>}
            <button onClick={() => share(s)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-mute hover:bg-card2 hover:text-pitch" aria-label="Share on WhatsApp"><Share2 size={16} /></button></div>
          {s.to ? <Link to={s.to} className="mt-1.5 block font-disp text-[21px] font-bold leading-tight hover:text-gold">{s.head}</Link> : <h2 className="mt-1.5 font-disp text-[21px] font-bold leading-tight">{s.head}</h2>}
          <p className="mt-1 text-[14px] text-sub">{s.body}</p>
          {s.items && s.items.length > 0 && <ul className="mt-3 grid gap-2 sm:grid-cols-2">{s.items.map((x, i) => <li key={i} className="rounded-xl bg-card2 p-3 text-[13.5px]"><b>{x.h}</b><div className="text-sub">{x.t}</div></li>)}</ul>}
        </article>))}</div> : <Empty title="No news in this section yet" icon="📰" />}
      {shown.length > n && <div className="text-center"><button className="btn-ghost" onClick={() => setN(n + 20)}>Show more</button></div>}
    </div>
  );
}
