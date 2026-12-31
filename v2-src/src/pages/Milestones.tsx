import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { R } from '../lib/root';
import { useData } from '../lib/data';
import { Empty, Loading, PageHead, Seg, TeamBadge } from '../components/ui';
import { dfmt, titleCase } from '../lib/format';

// Admin only: players close to their next career milestone, and milestones reached recently.
// Data: data/milestones.json (written on every scorecard import); admins also get a notification for each new one.
type Up = { k: string; n: string; s: string; stat: string; label: string; st?: string; w?: string; lv?: string; v: number; next: number; need: number; step?: number; t: string };
type Done = { id: string; k: string; n: string; s: string; stat: string; label: string; st?: string; w?: string; lv?: string; v: number; first?: boolean; d: string; mid: string; vs: string; t: string };
const ICON: Record<string, string> = { r: '🏏', w: '🎯', f4: '4️⃣', s6: '6️⃣', m: '🧢', f50: '5️⃣0️⃣', f100: '💯', w5: '🖐️', w3: '🎳', potm: '🏅', cw: '👑', cm: '🧑‍✈️', mw: '✅', md: '🧱', dots: '⚫', d: '🦆', ht: '🎩', ti: '🏆', tw: '🛡️', tm: '🛡️' };
const ONE: Record<string, string> = { runs: 'run', wickets: 'wicket', fours: 'four', sixes: 'six', matches: 'match', fifties: 'fifty', hundreds: 'hundred', 'five-wicket hauls': 'five-wicket haul', 'Player of the Match awards': 'Player of the Match award', 'wins as captain': 'win as captain', 'three-wicket hauls': 'three-wicket haul', maidens: 'maiden', 'dot balls': 'dot ball', ducks: 'duck', 'hat-tricks': 'hat-trick', titles: 'title', 'matches won': 'match won', 'matches as captain': 'match as captain', wins: 'win' };
const LEVELS: [string, string][] = [['all', 'All levels'], ['career', '🌍 Career'], ['intl', '🌐 International'], ['dom', '🏟️ Domestic & LCL'], ['team', '🛡️ For a team'], ['fmt', '📋 Format'], ['tour', '🏆 Tournament'], ['vs', '⚔️ Against a team'], ['teamms', '🛡️ Team milestones']];
const what = (x: Up | Done) => { const st = x.v === 1 && x.st && ONE[x.st] ? ONE[x.st] : x.st; return x.lv && x.lv !== 'career' ? `${st} ${x.w}` : `career ${st || x.label}`; };
const hrefOf = (x: any) => x.href || `/players/${x.s}`;
const STATS: [string, string][] = [['all', 'All'], ['r', 'Runs'], ['w', 'Wickets'], ['s6', 'Sixes'], ['f4', 'Fours'], ['m', 'Matches'], ['f50', 'Fifties'], ['f100', 'Hundreds'], ['w3', '3-wicket hauls'], ['w5', '5-wicket hauls'], ['potm', 'Player of the Match'], ['cw', 'Captain wins'], ['cm', 'Matches as captain'], ['mw', 'Matches won'], ['md', 'Maidens'], ['dots', 'Dot balls'], ['ht', 'Hat-tricks'], ['ti', 'Titles'], ['d', 'Ducks'], ['tw', 'Team wins'], ['tm', 'Team matches']];

export default function Milestones() {
  const { M, s09 } = useData();
  const [sp, setSp] = useSearchParams(); const tab = (['done', 'up'].includes(sp.get('tab') || '') ? sp.get('tab') : 'next') as 'next' | 'up' | 'done';
  const [d, setD] = useState<{ updated?: string; achieved: Done[]; upcoming: Up[] } | null>(null), [stat, setStat] = useState('all'), [lv, setLv] = useState('all'), [err, setErr] = useState(false);
  useEffect(() => { fetch(R + 'data/milestones.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject()).then(setD).catch(() => setErr(true)); }, []);
  const teamOf = useMemo(() => (raw: string) => { if (!M || !raw) return null; const n = raw.toUpperCase().replace(/GAINTS/, 'GIANTS'); return [...M.teams.values()].find((t: any) => t.name.toUpperCase().replace(/GAINTS/, 'GIANTS') === n || t.code === raw) || null; }, [M]);
  if (err) return <Empty title="Milestones not available yet">They appear after the next scorecard import.</Empty>;
  if (!d) return <Loading />;
  const ok = (x: Up | Done) => (stat === 'all' || x.stat === stat) && (lv === 'all' || (x.lv || 'career') === lv);
  const up = d.upcoming.filter(ok), done = d.achieved.filter(ok);
  const team = (raw: string) => { const T = teamOf(raw); return T ? <TeamBadge t={T} size={18} /> : raw ? <span className="text-[11px] text-mute">{titleCase(raw)}</span> : null; };
  return <div className="space-y-5">
    <PageHead eyebrow="Admins only" title="Milestones" sub="Who is about to reach a milestone — in their career, internationally, for their country or LCL team, in a format, a tournament (all editions together), the LCL (all seasons together) or against one team — and who just did; plus team milestones (every 50 wins, every 100 matches). For posters, shout-outs and commentary. Admins get a notification for every new milestone." />
    <div className="flex flex-wrap items-center gap-2">
      <Seg label="View" value={tab} onChange={v => setSp(v === 'next' ? {} : { tab: v })} options={[['next', '📅 Next 6 matches'], ['up', `Upcoming (${d.upcoming.length})`], ['done', `Achieved (${d.achieved.length})`]]} />
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{STATS.map(([k, l]) => <button key={k} onClick={() => setStat(k)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${stat === k ? 'border-gold bg-gold text-[#14100a]' : 'border-line text-sub'}`}>{l}</button>)}</div>
      <div className="flex w-full gap-1.5 overflow-x-auto no-scrollbar">{LEVELS.map(([k, l]) => <button key={k} onClick={() => setLv(k)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${lv === k ? 'border-gold bg-gold/15 text-gold' : 'border-line text-sub'}`}>{l}</button>)}</div>
    </div>
    {tab === 'next' && <NextMatches s09={s09} up={up} team={team} />}
    {tab === 'next' ? null : tab === 'up' ? <div className="card divide-y divide-line/60">{up.map((x, i) => {
      const step = x.step || (x.stat === 'r' ? 500 : 50), frac = Math.min(1, (x.v - (x.next - step)) / step);
      return <Link key={i} to={hrefOf(x)} className="block px-4 py-3 hover:bg-card2">
        <div className="flex items-center gap-2"><span className="text-[18px]">{ICON[x.stat]}</span><b className="truncate text-[14.5px]">{x.n}</b>{team(x.t)}
          <span className="ml-auto shrink-0 rounded-full bg-gold/15 px-2.5 py-0.5 text-[12px] font-bold text-gold">needs {x.need} {x.need === 1 ? ONE[x.st || x.label] || x.st : x.st || x.label}</span></div>
        <div className="mt-2 flex items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-card2"><div className="h-full rounded-full bg-gold" style={{ width: `${Math.round(frac * 100)}%` }} /></div>
          <span className="shrink-0 text-[12px] tabular-nums text-sub">{x.v.toLocaleString()} / <b className="text-ink">{x.next.toLocaleString()}</b> {what(x)}</span></div>
      </Link>; })}{!up.length && <p className="p-4 text-[13px] text-mute">Nobody is close to a milestone right now.</p>}</div>
      : <div className="card overflow-x-auto"><table className="w-full min-w-[640px] text-left text-[13px]">
        <thead><tr className="border-b border-line text-[11px] uppercase tracking-wide text-mute"><th className="px-3 py-2.5">Date</th><th className="px-3 py-2.5">Player</th><th className="px-3 py-2.5">Team</th><th className="px-3 py-2.5">Milestone</th><th className="px-3 py-2.5">Match</th><th className="px-3 py-2.5"></th></tr></thead>
        <tbody className="divide-y divide-line/60">{done.map(x => <tr key={x.id} className="hover:bg-card2">
          <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-sub">{dfmt(x.d)}</td>
          <td className="px-3 py-2.5"><Link to={hrefOf(x)} className="font-bold hover:text-gold">{x.n}</Link></td>
          <td className="px-3 py-2.5">{team(x.t)}</td>
          <td className="px-3 py-2.5"><span className="mr-1">{ICON[x.stat]}</span><b className="text-gold">{x.v.toLocaleString()} {what(x)}</b>{x.first ? <span className="ml-1.5 whitespace-nowrap rounded-full bg-gold px-2 py-0.5 text-[10.5px] font-extrabold text-[#14100a]">🥇 FIRST THIS SEASON</span> : null}</td>
          <td className="whitespace-nowrap px-3 py-2.5">{x.mid ? <Link to={`/matches/${encodeURIComponent(x.mid)}`} className="font-semibold text-gold hover:underline">{x.vs || 'Match'} ›</Link> : x.vs}</td>
          <td className="px-3 py-2.5">{!(x as any).team && <PosterBtn x={{ k: x.k, n: x.n, v: x.v, what: what(x), sub: `${x.vs ? x.vs.replace(' v ', ' v ') + ' · ' : ''}${dfmt(x.d)}`, first: x.first, t: x.t }} />}</td>
        </tr>)}</tbody></table>{!done.length && <p className="p-4 text-[13px] text-mute">No milestones in the last 60 days.</p>}</div>}
    <p className="text-center text-[11.5px] text-mute">Steps: runs 100, 250, then every 500 · wickets 10, 25, then every 50 · fours, sixes, matches every 50 · fifties 5 · every hundred · 3-wicket hauls 10 · 5-wicket hauls 5 · Player of the Match 10 · captain: wins and matches 25 · matches won 25 · maidens 10 · dot balls 500 · ducks 10 · every hat-trick · titles 1, 3, then every 5. Maidens, dot balls, ducks, hat-tricks, titles, matches won and as captain come from scorecards, so they only show where every match has one. Upcoming = players active in the last 45 days who are close to the next step. Updated with each scorecard import{d.updated ? ` · ${dfmt(d.updated)}` : ''}.</p>
  </div>;
}

// the next 6 scheduled matches, each with both teams' players who are close to a milestone
const norm = (t: string) => (t || '').toUpperCase().replace('GAINTS', 'GIANTS').trim();
function NextMatches({ s09, up, team }: { s09: any; up: Up[]; team: (raw: string) => any }) {
  const now = Date.now();
  const fx = ((s09?.fixtures || []) as any[]).filter(f => f.start && f.teams_known !== false && Date.parse(f.start) > now - 4 * 36e5).sort((a, b) => Date.parse(a.start) - Date.parse(b.start)).slice(0, 6);
  if (!fx.length) return <Empty title="No matches scheduled">The next fixtures appear here once they are in the schedule.</Empty>;
  return <div className="space-y-4">{fx.map(f => <div key={f.id} className="card overflow-hidden">
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-card2 px-4 py-2.5"><b className="text-[14px]">{titleCase(f.a)} v {titleCase(f.b)}</b>
      <span className="ml-auto text-[12px] text-sub">{new Date(f.start).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{f.title ? ` · ${f.title}` : ''}</span></div>
    <div className="grid gap-px bg-line/60 sm:grid-cols-2">{[[f.a, f.b], [f.b, f.a]].map(([me, them]) => {
      // an LCL match only counts towards: career, domestic, LCL, this LCL season, this LCL team and against today's opponent
      // (never international, T20Is, a country, other leagues or a former team)
      const w = (x: Up) => norm(x.w || '');
      const counts = (x: Up) => x.lv === 'career' || ['IN DOMESTIC CRICKET', 'IN LCL', 'IN THE LCL'].includes(w(x))
        || (x.lv === 'team' && w(x) === 'FOR ' + norm(me)) || (x.lv === 'vs' && w(x) === 'AGAINST ' + norm(them));
      const rows = up.filter(x => norm(x.t) === norm(me) && counts(x));
      const by = new Map<string, Up[]>(); rows.forEach(x => by.set(x.k, [...(by.get(x.k) || []), x]));
      return <div key={me} className="bg-card p-3"><div className="mb-2 flex items-center gap-2 text-[12.5px] font-bold uppercase tracking-wide text-sub">{team(me)}<span>{titleCase(me)}</span><span className="ml-auto text-mute">{by.size} player{by.size === 1 ? '' : 's'}</span></div>
        {[...by.values()].map(xs => <div key={xs[0].k} className="border-t border-line/50 py-2 first:border-0">
          <Link to={hrefOf(xs[0])} className="text-[14px] font-bold hover:text-gold">{xs[0].n}</Link>
          <div className="mt-1 flex flex-wrap gap-1.5">{xs.sort((a, b) => a.need - b.need).map((x, i) => <span key={i} className="inline-flex items-center gap-1.5 rounded-lg bg-gold/10 px-2 py-1 text-[12px]"><span>{ICON[x.stat]} <b className="text-gold">{x.need}</b> more for <b>{x.next.toLocaleString()}</b> {what(x)}</span>
            {!(x as any).team && <PosterBtn small x={{ k: x.k, n: x.n, v: x.next, what: what(x), sub: `Needs ${x.need} more ${x.need === 1 ? ONE[x.st || ''] || x.st : x.st} · ${titleCase(f.a)} v ${titleCase(f.b)}, ${new Date(f.start).toLocaleDateString([], { day: 'numeric', month: 'short' })}`, watch: true, t: me }} />}</span>)}</div>
        </div>)}
        {!by.size && <p className="text-[12.5px] text-mute">No one close to a milestone.</p>}</div>;
    })}</div>
  </div>)}</div>;
}

// "Make poster": builds a milestone poster in the poster studio (saved in My Creations) and opens it for editing
type PosterIn = { k: string; n: string; v: number; what: string; sub: string; first?: boolean; watch?: boolean; head?: string; anon?: boolean; t: string };
export function PosterBtn({ x, small }: { x: PosterIn; small?: boolean }) {
  const { M, s09, fixtures } = useData(); const nav = useNavigate(); const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!M || busy) return; setBusy(true);
    try {
      const [{ buildPoster, sponsorLayers }, { renderProject, W, H }, { store, favs }, { sponsorLogosData }] = await Promise.all([import('../studio/templates'), import('../studio/model'), import('../studio/store'), import('../lib/extras')]);
      const id = ((x.anon ? 'htw-' + Date.now().toString(36) : 'ms-' + x.k) + '-' + x.v + '-' + x.what).toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 80);
      const meta: any = { cat: 'milestone', style: favs.get()[0] || 'broadcast', seed: 7, pp: x.anon ? '' : x.k, mode: 'cut', ms: { v: x.v, what: x.what, sub: x.sub, first: x.first, watch: x.watch, head: x.head, anon: x.anon, team: x.anon ? '' : x.t } };
      const p: any = { id, name: `${x.anon ? 'History to Watch' : x.n} · ${x.v.toLocaleString()} ${x.what}`, w: W, h: H, layers: [...buildPoster(M, s09, fixtures, meta), ...sponsorLayers(await sponsorLogosData('posters').catch(() => []))], meta, updated: Date.now() };
      p.thumb = await renderProject(p, .28, 'image/jpeg', .8); await store.put(p);
      nav('/studio/' + id);
    } catch { setBusy(false); alert('Could not make the poster. Please try again.'); }
  };
  return <button onClick={go} disabled={busy} className={`shrink-0 whitespace-nowrap rounded-full border border-gold/50 font-semibold text-gold hover:bg-gold/10 ${small ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'}`}>{busy ? 'Making…' : '🎨 Poster'}</button>;
}
