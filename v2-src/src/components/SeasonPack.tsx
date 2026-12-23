import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Share2 } from 'lucide-react';
import { useData, resultText } from '../lib/data';
import { n0 } from '../lib/format';
import { sharePng } from '../lib/quizposter';
import { seasonNumbers } from '../lib/more3';
import { awardsListPoster, championsPoster, numbersPoster } from '../lib/rankposter';
import { Section, TeamBadge } from './ui';

const UNIT: Record<string, string> = { 'Player of the Tournament': 'pts', 'Orange Cap': 'runs', 'Purple Cap': 'wkts', 'Most Sixes': 'sixes', 'Best Strike Rate': 'SR', 'Best Economy': 'econ' };
type Num = ReturnType<typeof seasonNumbers>;
const tilesOf = (N: Num): [string, string, string?][] => [
  [n0(N.matches), 'Matches'], [n0(N.runs), 'Runs'], [n0(N.wkts), 'Wickets'],
  [n0(N.s6), 'Sixes'], [n0(N.f4), 'Fours'], [N.rr.toFixed(2), 'Runs an over'],
  [String(N.hund), 'Hundreds'], [String(N.fifty), 'Fifties'], [String(N.five), '5-wicket hauls'],
  ...(N.hs ? [[`${N.hs.r}${N.hs.out ? '' : '*'}`, 'Top score', `${N.hs.p?.name || N.hs.name} (${N.hs.b} balls)`] as [string, string, string]] : []),
  ...(N.bb ? [[`${N.bb.w}-${N.bb.r}`, 'Best bowling', N.bb.p?.name || N.bb.name] as [string, string, string]] : []),
  ...(N.hiT ? [[`${N.hiT.total}/${N.hiT.wkts}`, 'Top team total', N.hiT.team?.name || ''] as [string, string, string]] : []),
];

// "Season in numbers": totals for one tournament, with a share poster
export function SeasonNumbers({ tour, soFar }: { tour: any; soFar?: boolean }) {
  const { M } = useData(); const N = useMemo(() => M ? seasonNumbers(M, tour) : null, [M, tour]); const [busy, setBusy] = useState(false);
  if (!N || !N.matches) return null;
  const T = tilesOf(N);
  const share = async () => { setBusy(true); try { await sharePng(await numbersPoster({ title: tour.name, tiles: T }), 'lcl-season-in-numbers.png', `${tour.name} in numbers`); } finally { setBusy(false); } };
  return <Section title="Season in numbers" eyebrow={soFar ? `${tour.name} so far · from ${N.matches} scorecards` : tour.name}
    action={<button className="btn-ghost btn-sm" onClick={share} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />} Share</button>}>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{T.map(([v, l, s]) => <div key={l} className="card p-3 text-center">
      <div className="score text-[28px] text-gold">{v}</div><div className="text-[11.5px] font-bold uppercase tracking-wider text-sub">{l}</div>
      {s && <div className="mt-0.5 truncate text-[11.5px] text-mute">{l === 'Top score' && N.hs?.p ? <Link to={`/players/${N.hs.p.slug}`} className="hover:text-gold">{s}</Link> : l === 'Best bowling' && N.bb?.p ? <Link to={`/players/${N.bb.p.slug}`} className="hover:text-gold">{s}</Link> : s}</div>}
    </div>)}</div>
  </Section>;
}

// the champions' share posters: champions, season awards, Team of the Tournament is on the Rankings poster style
export function FinalePosters({ title, champ, fin, runner, potf, awards }: { title: string; champ: any; fin: any; runner: any; potf: any; awards: [string, string, any][] }) {
  const [busy, setBusy] = useState('');
  const run = async (k: string, f: () => Promise<Blob>, name: string, text: string) => { setBusy(k); try { await sharePng(await f(), name, text); } finally { setBusy(''); } };
  const crest = () => { const svg = document.querySelector('#champ-crest svg'); if (!svg) return null; const s = new XMLSerializer().serializeToString(svg); return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); };
  const btn = (k: string, label: string, f: () => void) => <button key={k} className="btn-ghost btn-sm" disabled={!!busy} onClick={f}>{busy === k ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />} {label}</button>;
  return <div className="card card-pad"><b className="text-[13px]">📸 Share posters</b><p className="mb-2 text-[12px] text-mute">Picture posters for WhatsApp and Instagram (1080 × 1350).</p>
    <div className="flex flex-wrap gap-2">
      {btn('c', 'Champions', () => run('c', () => championsPoster({ title, team: champ.name, result: fin ? resultText(fin) : undefined, runner: runner?.name, crest: crest(), potf: potf?.name }), 'lcl-champions.png', `🏆 ${champ.name} — ${title}`))}
      {btn('a', 'Season awards', () => run('a', () => awardsListPoster({ title: title.replace(/\s*Champions$/i, ''), rows: awards.filter(a => a[2]).map(([, n, r]) => ({ name: r.p.name, sub: `${n}${r.team ? ' · ' + r.team.code : ''}`, value: `${r.show}${UNIT[n] ? ' ' + UNIT[n] : ''}` })) }), 'lcl-season-awards.png', `${title}: season awards`))}
    </div>
    <span id="champ-crest" className="hidden"><TeamBadge t={champ} size={380} /></span>
  </div>;
}
