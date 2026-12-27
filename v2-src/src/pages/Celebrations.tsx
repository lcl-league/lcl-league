import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { sb } from '../lib/supabase';
import { Avatar, Empty, Loading, PageHead, PlayerLink } from '../components/ui';

type Row = { kind: 'bday' | 'anniv'; name: string; md: string; on_date: string; days: number; years: number | null; player_key: string | null };
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const DEMO: Row[] = [{ kind: 'bday', name: 'Sreeraj', md: '12-27', on_date: '2026-12-27', days: 0, years: 31, player_key: 'sreeraj' }, { kind: 'anniv', name: 'Mohammed Jaseel', md: '01-06', on_date: '2027-01-06', days: 10, years: null, player_key: null }];

// Admins only: the next birthdays and wedding anniversaries, so wishes and posters can be prepared in time
export default function Celebrations() {
  const { isAdmin, ready } = useAuth(); const { M } = useData();
  const [rows, setRows] = useState<Row[] | null>(null), [err, setErr] = useState(''), [span, setSpan] = useState(30), [kind, setKind] = useState<'all' | 'bday' | 'anniv'>('all');
  useEffect(() => { if (!isAdmin) return; if (TEST) { setRows(DEMO); return; }
    sb.rpc('admin_celebrations_upcoming', { p_days: 366 }).then(r => { if (r.error) setErr(/function|schema/i.test(r.error.message) ? 'Run 37 admin birthdays.sql in Supabase first.' : r.error.message); else setRows(r.data as Row[]); }); }, [isAdmin]);
  const find = useMemo(() => { const by = new Map<string, any>(); (M?.players || []).forEach((p: any) => { by.set(p.key, p); by.set(p.name.toLowerCase(), p); }); return (r: Row) => (r.player_key && by.get(r.player_key)) || by.get(r.name.toLowerCase()) || null; }, [M]);
  if (!ready) return <Loading />;
  if (!isAdmin) return <Empty title="Administrators only" icon="🔒">This page is only for LCL administrators.</Empty>;
  if (err) return <Empty title="Not ready yet" icon="🛠">{err}</Empty>;
  if (!rows) return <Loading />;
  const L = rows.filter(r => r.days <= span && (kind === 'all' || r.kind === kind));
  const groups: [string, Row[]][] = [['🎉 Today', L.filter(r => r.days === 0)], ['Tomorrow', L.filter(r => r.days === 1)], ['This week', L.filter(r => r.days >= 2 && r.days <= 7)], ['Later', L.filter(r => r.days > 7)]];
  const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  return <div className="space-y-5">
    <PageHead eyebrow="Administrators only · private" title="Birthdays & anniversaries" sub="The next birthdays and wedding anniversaries on the league's wish list. Members only ever see today's names in the wishes — never dates or ages." />
    <div className="flex flex-wrap gap-2">
      <div className="seg">{([7, 30, 60, 366] as const).map(n => <button key={n} aria-pressed={span === n} onClick={() => setSpan(n)}>{n === 366 ? 'Whole year' : `${n} days`}</button>)}</div>
      <div className="seg">{([['all', 'All'], ['bday', '🎂 Birthdays'], ['anniv', '💍 Anniversaries']] as const).map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div>
    </div>
    <p className="text-[13px] text-sub">{(() => { const b = L.filter(r => r.kind === 'bday').length, a = L.filter(r => r.kind === 'anniv').length; return `${b} ${b === 1 ? 'birthday' : 'birthdays'} and ${a} ${a === 1 ? 'anniversary' : 'anniversaries'}`; })()} in the {span === 366 ? 'next 12 months' : `next ${span} days`} · {rows.length} on the list in total.</p>
    {!L.length && <Empty title="Nothing in this period" icon="📅" />}
    {groups.filter(([, g]) => g.length).map(([t, g]) => <section key={t} className="space-y-2">
      <h2 className="text-[13px] font-bold uppercase tracking-wider text-gold">{t}</h2>
      <div className="card divide-y divide-line/70">{g.map(r => { const p = find(r); return <div key={r.kind + r.name + r.md} className={`flex items-center gap-3 px-3 py-2.5 ${r.days === 0 ? 'bg-gold/10' : ''}`}>
        <Avatar p={p || undefined} name={r.name} size={44} />
        <span className="min-w-0 flex-1"><b className="block truncate text-[15px]">{p ? <PlayerLink p={p} /> : r.name}</b>
          <span className="text-[12.5px] text-sub">{r.kind === 'bday' ? '🎂 Birthday' : '💍 Wedding anniversary'}{r.years ? (r.kind === 'bday' ? ` · turns ${r.years}` : ` · ${r.years} years`) : ''}{p?.team ? ` · ${p.team.code || p.team.name}` : ''}</span></span>
        <span className="shrink-0 text-right"><b className="block text-[13.5px]">{fmt(r.on_date)}</b><span className={`text-[12px] ${r.days <= 1 ? 'font-bold text-gold' : 'text-mute'}`}>{r.days === 0 ? 'today' : r.days === 1 ? 'tomorrow' : `in ${r.days} days`}</span></span>
      </div>; })}</div>
    </section>)}
    <p className="text-[12px] text-mute">Dates come from the wish list and from details members sent with their player profile (approved by an admin). Ages and years show only when the year is known. Please don't share this page.</p>
  </div>;
}
