import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { R } from '../lib/root';

// "Milestones in this match" — from data/milestones.json (rebuilt on every scorecard import)
let cache: Promise<any[]> | null = null;
const load = () => cache ||= fetch(R + 'data/milestones.json?t=' + Math.floor(Date.now() / 6e5)).then(r => r.ok ? r.json() : { achieved: [] }).then(d => d.achieved || []).catch(() => []);
export default function MatchMilestones({ mid }: { mid: string }) {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { load().then(a => setRows(a.filter((x: any) => x.mid === mid && x.stat !== 'd'))); }, [mid]);
  if (!rows?.length) return null;
  return <div className="card card-pad">
    <div className="eyebrow">🎉 Milestones in this match</div>
    <ul className="mt-2 space-y-2">{rows.slice(0, 12).map((x: any) => <li key={x.id} className="flex items-baseline gap-2 text-[13.5px]">
      <span className="text-gold">★</span><span><Link to={x.href || `/players/${x.s}`} className="font-semibold hover:text-gold">{x.n}</Link> reached <b>{Number(x.v).toLocaleString('en-IN')} {x.st || x.label}</b>{x.w ? ` ${x.w}` : ''}{x.first ? ' — the first to get there' : ''}</span></li>)}</ul>
    {rows.length > 12 && <Link to="/milestones?tab=done" className="mt-2 inline-block text-[12px] font-semibold text-gold">See all {rows.length} →</Link>}
  </div>;
}
