import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { LCL, useData, type Model } from '../lib/data';
import { R } from '../lib/root';
import { dfmt, plural } from '../lib/format';
import { Empty, Loading, PageHead, Section, Stat, TeamBadge } from '../components/ui';
import { MatchCard } from '../components/cards';
import { RecordGrid } from './Tournaments';

// Grounds: every stadium named on the scorecards. Different spellings of one ground are joined using data/grounds.json.
type GDef = { grounds: Record<string, string[]>; ignore: string[] };
export const groundKey = (v?: string) => (String(v || '').split(/\s[-–]\s?|-\s|:|,/)[0] || '').replace(/[^A-Za-z ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const slug = (s: string) => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const tc = (s: string) => s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

let defP: Promise<GDef> | null = null;
const loadDef = () => defP ||= fetch(R + 'data/grounds.json?v=' + Math.floor(Date.now() / 36e5)).then(r => r.json()).catch(() => ({ grounds: {}, ignore: [] }));

// tags every match with its ground name (m._ground) and returns the grounds, busiest first
function useGrounds() {
  const { M } = useData(); const [def, setDef] = useState<GDef | null>(null);
  useEffect(() => { loadDef().then(setDef); }, []);
  return useMemo(() => {
    if (!M || !def) return null;
    const alias = new Map<string, string>(); Object.entries(def.grounds || {}).forEach(([name, ks]) => ks.forEach(k => alias.set(k, name)));
    const skip = new Set(def.ignore || []), by = new Map<string, any[]>();
    M.matches.forEach((m: any) => { const k = groundKey(m.venue); const name = !k || skip.has(k) ? null : alias.get(k) || tc(k); m._ground = name; if (name) { if (!by.has(name)) by.set(name, []); by.get(name)!.push(m); } });
    const list = [...by.entries()].map(([name, ms]) => ({ name, slug: slug(name), ms, last: ms[ms.length - 1] })).sort((a, b) => b.ms.length - a.ms.length || a.name.localeCompare(b.name));
    const none = M.matches.filter((m: any) => !m._ground).length;
    return { list, none };
  }, [M, def]);
}

export default function Grounds() {
  const G = useGrounds(); const { M } = useData(); const [q, setQ] = useState('');
  if (!M || !G) return <Loading />;
  const shown = G.list.filter(g => !q.trim() || g.name.toLowerCase().includes(q.trim().toLowerCase()));
  return <div className="space-y-5">
    <PageHead eyebrow="Statistics" title="Grounds" sub={`${G.list.length} grounds named on LCL scorecards. ${G.none ? `${plural(G.none, 'older match', 'older matches')} have no ground recorded.` : ''}`} />
    <input className="input max-w-sm" placeholder="Search grounds…" value={q} onChange={e => setQ(e.target.value)} />
    {shown.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{shown.map(g => <Link key={g.slug} to={`/grounds/${g.slug}`} className="card flex items-center gap-3 p-3 hover:border-gold/50">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold"><MapPin size={20} /></span>
      <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{g.name}</b><span className="block truncate text-[11.5px] text-mute">{plural(g.ms.length, 'match', 'matches')} · last {dfmt(g.last.date)}</span></span>
    </Link>)}</div> : <Empty title="No ground matches that search" icon="🏟️" />}
  </div>;
}

export function GroundPage() {
  const { slug: s = '' } = useParams(); const G = useGrounds(); const { M } = useData();
  const g = G?.list.find(x => x.slug === s);
  const rec = useMemo(() => M && g ? LCL.records(M as Model, { ground: g.name }) : null, [M, g]);
  if (!M || !G) return <Loading />;
  if (!g || !rec) return <Empty title="Ground not found" icon="🏟️"><Link to="/grounds" className="text-gold">All grounds</Link></Empty>;
  const runs = g.ms.reduce((a: number, m: any) => a + m.innings.reduce((b: number, i: any) => b + (i.total || 0), 0), 0), inns = g.ms.reduce((a: number, m: any) => a + m.innings.length, 0);
  const batFirst = g.ms.filter((m: any) => m._winner && m.innings[0] && m._winner === m.innings[0]._team).length, decided = g.ms.filter((m: any) => m._winner).length;
  return <div className="space-y-5">
    <PageHead eyebrow={<Link to="/grounds" className="hover:text-gold">Grounds</Link> as any} title={g.name} sub={`${plural(g.ms.length, 'match', 'matches')} from ${dfmt(g.ms[0].date)} to ${dfmt(g.last.date)}`} />
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Stat label="Matches" value={g.ms.length} />
      <Stat label="Average innings" value={inns ? Math.round(runs / inns) : '–'} sub="runs" />
      <Stat label="Won batting first" value={decided ? `${batFirst}` : '–'} sub={decided ? `of ${decided} results` : ''} />
      <Stat label="Won chasing" value={decided ? `${decided - batFirst}` : '–'} sub={decided ? `of ${decided} results` : ''} />
    </div>
    {rec.mostWins?.length > 0 && <Section title="Most wins here"><div className="card divide-y divide-line/70">{rec.mostWins.map((x: any) => <Link key={x.t.code} to={`/teams/${x.t.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-card2"><TeamBadge t={x.t} size={30} /><span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{x.t.name}</span><span className="text-[13px] text-sub">{x.w} won of {x.p}</span></Link>)}</div></Section>}
    <Section title="Ground records"><RecordGrid rec={rec} /></Section>
    <Section title="Latest matches here"><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{g.ms.slice(-6).reverse().map((m: any) => <MatchCard key={m.id} m={m} />)}</div></Section>
  </div>;
}

// the ground name for one match (used on the match page)
export function GroundLink({ m }: { m: any }) {
  const G = useGrounds(); if (!G || !m._ground) return <>{m.venue || '–'}</>;
  return <Link to={`/grounds/${slug(m._ground)}`} className="text-gold hover:underline">{m._ground}</Link>;
}
