import { useTr } from '../lib/lang';
import { CHEVRON, SHAPES, STARS, codeSize, crestShape, emblemFor, inkOn } from '../lib/crest';
import { Link } from 'react-router-dom';
import { R } from '../lib/root';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronRight, ArrowUpDown } from 'lucide-react';
import { brandOf, photoOf, useData, type Player, type Team } from '../lib/data';
import { initials } from '../lib/format';

export const LOGO = R + 'data/brand/lcl-icon.png';

export function Section({ title, eyebrow, action, children, className = '' }: { title: ReactNode; eyebrow?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  const t = useTr();
  return (
    <section className={`space-y-3 ${className}`}>
      <div className="flex items-end justify-between gap-3">
        <div>{eyebrow && <div className="eyebrow mb-0.5">{t(eyebrow)}</div>}<h2 className="sec-title">{t(title)}</h2></div>
        {action}
      </div>
      {children}
    </section>
  );
}
export const More = ({ to, children = 'See all' }: { to: string; children?: ReactNode }) => (
  <Link to={to} className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-gold hover:underline whitespace-nowrap">{children}<ChevronRight size={15} /></Link>
);

export function PageHead({ eyebrow, title, sub, children }: { eyebrow?: string; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  const t = useTr();
  return (
    <div className="relative overflow-hidden rounded-3xl hero-navy p-5 sm:p-8 shadow-glass">
      <Pitchlines />
      <div className="relative">
        {eyebrow && <div className="eyebrow mb-1">{t(eyebrow)}</div>}
        <h1 className="font-disp text-[30px] sm:text-[46px] leading-[1] font-extrabold uppercase tracking-wide">{t(title)}</h1>
        {sub && <p className="mt-2 max-w-2xl text-[14px] sm:text-[15px] text-white/75">{sub}</p>}
        {children && <div className="mt-4">{children}</div>}
      </div>
    </div>
  );
}
// faint pitch markings used behind navy headers
export const Pitchlines = () => (
  <svg className="pointer-events-none absolute -right-16 -top-10 h-[140%] opacity-[.13]" viewBox="0 0 400 400" fill="none" aria-hidden="true">
    <ellipse cx="200" cy="200" rx="190" ry="190" stroke="white" strokeWidth="2" />
    <ellipse cx="200" cy="200" rx="110" ry="110" stroke="white" strokeWidth="1.5" strokeDasharray="6 8" />
    <rect x="188" y="120" width="24" height="160" stroke="white" strokeWidth="2" />
    <line x1="178" y1="140" x2="222" y2="140" stroke="white" strokeWidth="2" /><line x1="178" y1="260" x2="222" y2="260" stroke="white" strokeWidth="2" />
  </svg>
);

export function Empty({ title, children, icon = '🏏' }: { title: string; children?: ReactNode; icon?: string }) {
  return (
    <div className="card card-pad text-center py-10">
      <div className="text-3xl mb-2" aria-hidden="true">{icon}</div>
      <div className="font-semibold text-ink">{title}</div>
      {children && <p className="mt-1 text-[13.5px] text-mute max-w-md mx-auto">{children}</p>}
    </div>
  );
}

export function Seg<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, ReactNode][]; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([k, l]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

export function TeamBadge({ t, size = 36, className = '' }: { t: Team; size?: number; className?: string }) {
  const { M } = useData();
  const id = useId().replace(/:/g, '');
  const b = brandOf(M, t);
  const code = t?.tbd ? 'TBD' : (t?.code || '?');
  const shape = crestShape(code, t?.name || '');
  const em = t?.tbd ? null : emblemFor(code), ink = inkOn(b.c1), col: Record<string, string> = { c1: b.c1, c2: b.c2, ink, none: 'none' };
  const cls = className.split(/\s+/).filter(c => !/^!?(ring|rounded)/.test(c)).join(' ');   // crests have their own outline
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,.35)] ${cls}`} aria-hidden="true">
      <defs><linearGradient id={'g' + id} x1="10%" y1="0%" x2="90%" y2="100%"><stop offset="0" stopColor={b.c1} /><stop offset="1" stopColor={b.c3} /></linearGradient><clipPath id={'c' + id}><path d={SHAPES[shape]} /></clipPath></defs>
      <path d={SHAPES[shape]} fill={`url(#g${id})`} />
      <path d="M0 0 H100 L0 62 Z" fill="rgba(255,255,255,.10)" clipPath={`url(#c${id})`} />
      <path d={SHAPES[shape]} fill="none" stroke={b.c2} strokeWidth="5" />
      <path d={SHAPES[shape]} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.6" transform="translate(50 50) scale(.84) translate(-50 -50)" />
      {em ? <>
        <g clipPath={`url(#c${id})`} transform={size >= 28 ? undefined : 'translate(50 50) scale(1.22) translate(-50 -42)'}>{em.map((x, i) => x.t
          ? <text key={i} x={x.x} y={x.y} textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif" fontWeight="800" fontSize={x.size} fill={col[x.fill]}>{x.t}</text>
          : <path key={i} d={x.d} fill={col[x.fill]} stroke={x.stroke ? col[x.stroke] : undefined} strokeWidth={x.sw} strokeLinejoin="round" fillRule={x.evenodd ? 'evenodd' : undefined} />)}</g>
        {size >= 28 && <text x="50" y="83" textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif" fontWeight="800" fontSize={code.length > 2 ? 19 : 21} letterSpacing=".5" fill={ink}>{code}</text>}
      </> : <>
        {size >= 28 && <path d={STARS} fill={b.c2} />}
        {size >= 28 && <path d={CHEVRON} fill={b.c2} />}
        <text x="50" y={size >= 28 ? 63 : 61} textAnchor="middle" fontFamily="'Barlow Condensed', 'Arial Narrow', sans-serif" fontWeight="800" fontSize={size >= 28 ? codeSize(code) : codeSize(code) + 6} fill={ink}>{code}</text>
      </>}
    </svg>
  );
}
export function TeamLink({ t, short = false, className = '' }: { t: Team; short?: boolean; className?: string }) {
  if (!t) return <span>–</span>;
  if (t.tbd) return <span className={className}>{t.name}</span>;
  return <Link to={`/teams/${t.id}`} className={`link ${className}`}>{short ? t.code : t.name}</Link>;
}

export function Avatar({ p, size = 40, name, src, className = '' }: { p?: Player; size?: number; name?: string; src?: string | null; className?: string }) {
  const { M } = useData();
  const [bad, setBad] = useState(false);
  const url = src !== undefined ? src : (p && M ? photoOf(M, p) : null);
  const nm = name || p?.name || '?';
  if (url && !bad) return <img src={url} alt="" loading="lazy" onError={() => setBad(true)} className={`shrink-0 rounded-full object-cover ring-2 ring-gold/30 bg-card2 ${className}`} style={{ width: size, height: size }} />;
  return <span className={`shrink-0 inline-grid place-items-center rounded-full bg-gradient-to-br from-blue/40 to-deep text-white font-bold ring-2 ring-white/10 ${className}`} style={{ width: size, height: size, fontSize: size * .36 }} aria-hidden="true">{initials(nm)}</span>;
}
export function PlayerLink({ p, name, className = '' }: { p?: Player | null; name?: string; className?: string }) {
  if (!p) return <span className={className}>{name || '–'}</span>;
  return <Link to={`/players/${p.slug}`} className={`link font-medium ${className}`}>{p.name}</Link>;
}

export function Stat({ label, value, sub, accent = false }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-3.5 ${accent ? 'border-gold/40 bg-gold/10' : 'border-line bg-card2/60'}`}>
      <div className="text-[11px] font-bold uppercase tracking-wider text-mute">{label}</div>
      <div className={`score text-[28px] leading-tight ${accent ? 'text-gold' : 'text-ink'}`}>{value}</div>
      {sub && <div className="text-[12px] text-mute">{sub}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) { return <div className={`skeleton ${className}`} />; }

export type Col<R> = { k: string; h: ReactNode; l?: boolean; f: (r: R, i: number) => ReactNode; v?: (r: R) => number | string; hideSm?: boolean };
// sortable table; tap a column heading to sort
export function DataTable<R>({ cols, rows, initial, rank = false, limit = 50, empty = 'Nothing to show yet.', rowKey }: { cols: Col<R>[]; rows: R[]; initial?: string; rank?: boolean; limit?: number; empty?: string; rowKey?: (r: R, i: number) => string }) {
  const [sort, setSort] = useState<{ k: string; d: 1 | -1 } | null>(initial ? { k: initial, d: -1 } : null);
  const [n, setN] = useState(limit);
  // a table reused for another board (e.g. Runs → Wickets) keeps its state: fall back to that board's own sort
  const live = sort && cols.some(x => x.k === sort.k && x.v) ? sort : initial ? { k: initial, d: -1 as const } : null;
  const sorted = useMemo(() => {
    const sort = live; if (!sort) return rows;
    const c = cols.find(x => x.k === sort.k); if (!c || !c.v) return rows;
    return [...rows].sort((a, b) => { const x = c.v!(a), y = c.v!(b); const nx = x == null || x === '' || (typeof x === 'number' && !isFinite(x)), ny = y == null || y === '' || (typeof y === 'number' && !isFinite(y)); if (nx && ny) return 0; if (nx) return 1; if (ny) return -1; return (x > y ? 1 : x < y ? -1 : 0) * sort.d; });
  }, [rows, live?.k, live?.d, cols]);
  if (!rows.length) return <Empty title={empty} />;
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto no-scrollbar">
        <table className="tbl">
          <thead><tr>
            {rank && <th className="l w-10">#</th>}
            {cols.map(c => <th key={c.k} className={`${c.l ? 'l' : ''} ${c.hideSm ? 'hidden sm:table-cell' : ''}`}>
              {c.v ? <button type="button" className={`-my-2 inline-flex min-h-[36px] items-center gap-1 py-2 uppercase ${live?.k === c.k ? 'text-gold' : ''}`} onClick={() => setSort({ k: c.k, d: live && live.k === c.k ? (live.d === 1 ? -1 : 1) : -1 })}>{c.h}<ArrowUpDown size={11} className="opacity-60" /></button> : c.h}
            </th>)}
          </tr></thead>
          <tbody>
            {sorted.slice(0, n).map((r, i) => <tr key={rowKey ? rowKey(r, i) : i}>
              {rank && <td className="l text-mute font-semibold">{i + 1}</td>}
              {cols.map(c => <td key={c.k} className={`${c.l ? 'l' : ''} ${c.hideSm ? 'hidden sm:table-cell' : ''}`}>{c.f(r, i)}</td>)}
            </tr>)}
          </tbody>
        </table>
      </div>
      {sorted.length > n && <div className="border-t border-line p-2 text-center"><button className="btn-ghost btn-sm" onClick={() => setN(x => x + limit)}>Show more ({sorted.length - n} left)</button></div>}
    </div>
  );
}

export function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-40 rounded-3xl" />
      <div className="grid gap-3 sm:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
      <Skeleton className="h-64" />
    </div>
  );
}

export function Pill({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'live' | 'gold' | 'win' | 'loss' | 'blue' }) {
  const t = { default: 'bg-card2 text-sub border-line', live: 'bg-red/15 text-red border-red/30', gold: 'bg-gold/15 text-gold border-gold/30', win: 'bg-pitch/15 text-pitch border-pitch/30', loss: 'bg-red/10 text-red border-red/25', blue: 'bg-blue/15 text-blue border-blue/30' }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${t}`}>{children}</span>;
}
export const LiveDot = () => <span className="inline-block h-2 w-2 rounded-full bg-red animate-pulseDot" aria-hidden="true" />;

export function FormStrip({ form }: { form: string[] }) {
  return <span className="inline-flex gap-1">{form.slice(-5).map((r, i) => <span key={i} className={`grid h-5 w-5 place-items-center rounded text-[10px] font-bold ${r === 'W' ? 'bg-pitch/20 text-pitch' : r === 'L' ? 'bg-red/15 text-red' : 'bg-card2 text-mute'}`}>{r}</span>)}</span>;
}
