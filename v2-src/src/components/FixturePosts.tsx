import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Share2 } from 'lucide-react';
import { useData } from '../lib/data';
import { mp } from '../lib/portal';
import { s09Squad, matchNumber } from '../studio/templates';
import { umpireTeam } from '../lib/more3';

// Admins: the morning fixture post for the WhatsApp group, made from the website's own fixtures.
// Admins pick the umpire team and its umpires for each match; the picks are saved for every admin.
const SITE = 'https://lcl-league.github.io/lcl-league/';
const istDay = (d: Date) => new Date(+d + 5.5 * 36e5).toISOString().slice(0, 10);
const tIn = (d: Date, tz: string) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz });
const dLong = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
const get = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } };

type Pick = { team: string | null; umps: { key: string; name: string }[] };

export default function FixturePosts() {
  const { M, s09, fixtures } = useData();
  const [days, setDays] = useState(2), [live, setLive] = useState(() => get('lcl.post.live', '')), [uae, setUae] = useState(() => get('lcl.post.uae', '1') === '1');
  const [picks, setPicks] = useState<Record<string, Pick>>({}), [msg, setMsg] = useState('');
  const list = useMemo(() => {
    const from = istDay(new Date()), to = istDay(new Date(Date.now() + (days - 1) * 864e5));
    return fixtures.filter(f => f.start && f.status === 'upcoming' && istDay(f.start) >= from && istDay(f.start) <= to).sort((a, b) => +a.start! - +b.start!);
  }, [fixtures, days]);
  useEffect(() => { if (list.length) mp.umps(list.map(f => f.id)).then(r => setPicks(r || {})).catch(() => { }); }, [list.map(f => f.id).join()]);
  const teams = (s09?.teams || []) as any[];
  if (!M) return null;

  const s9 = (n?: string | null) => n ? teams.find(t => String(t.name).toUpperCase() === String(n).toUpperCase()) : undefined;
  const code = (t: any) => s9(t.raw || t.name)?.code || t.code;
  const cap = (t: any) => { const sq = s09Squad(s09, M, t); return sq.find(p => p.captain)?.name || teams.find(x => String(x.name).toUpperCase() === String(t.raw || t.name).toUpperCase())?.captain || ''; };
  const pickOf = (f: any): Pick => picks[f.id] || { team: s9(umpireTeam(M, f.umpire)?.name)?.name || null, umps: [] };
  const save = async (f: any, p: Pick) => { setPicks(o => ({ ...o, [f.id]: p })); setMsg(''); try { await mp.umpsSet(f.id, p.team || '', p.umps); } catch (e: any) { setMsg(e.message); } };
  const text = (f: any) => {
    const p = pickOf(f), ut0 = s9(p.team), no = matchNumber(M, fixtures, f), ut = ut0?.code || p.team || '';
    return [`🏏 *LCL SEASON 09*`, `${no ? `*Match No: ${no}*` : '*Match*'}${f.title ? ` · ${f.title}` : ''}`, ``,
      `*${String(f.A.name).toUpperCase()}* 🆚 *${String(f.B.name).toUpperCase()}*`, ``,
      `🧢 Captains: ${cap(f.A) || '—'} · ${cap(f.B) || '—'}`,
      `🧑‍⚖️ Umpires${ut ? ` (${ut})` : ''}: ${p.umps.length ? p.umps.map(u => u.name).join(' · ') : 'to be announced'}`,
      `⏰ ${dLong(f.start)} · *${tIn(f.start, 'Asia/Kolkata')} IST*${uae ? ` (${tIn(f.start, 'Asia/Dubai')} UAE)` : ''}`,
      ...(live ? [``, `📺 Live on: ${live}`] : []),
      ``, `🎯 Fantasy & prediction: ${SITE}#/fantasy`].join('\n');
  };
  const all = list.map(text).join('\n\n— — —\n\n');
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); setMsg('Copied ✓ — paste it in the WhatsApp group.'); } catch { setMsg('Could not copy — select the text and copy it.'); } };

  return <div className="space-y-4">
    <Link to="/match-room" className="text-[12.5px] text-gold">‹ Match Room</Link>
    <div><div className="eyebrow">Admins only</div><h1 className="font-disp text-[30px] font-extrabold uppercase">📣 Fixture posts</h1>
      <p className="text-[13.5px] text-sub">The morning post for the WhatsApp group, made from the website's fixtures. Pick the umpires, then copy. Your umpire picks are saved for every admin.</p></div>
    <div className="card card-pad grid gap-3 sm:grid-cols-3">
      <label className="text-[12px] text-sub sm:col-span-2">"Live on" link (the group the match is played in — kept on this phone only)
        <input className="input mt-1" value={live} placeholder="https://chat.whatsapp.com/…" onChange={e => { setLive(e.target.value.trim()); put('lcl.post.live', e.target.value.trim()); }} /></label>
      <div className="space-y-2 text-[12px] text-sub"><label className="flex items-center gap-2"><input type="checkbox" checked={uae} onChange={e => { setUae(e.target.checked); put('lcl.post.uae', e.target.checked ? '1' : '0'); }} /> Show the UAE time too</label>
        <label className="block">Matches<select className="select mt-1 w-full" value={days} onChange={e => setDays(+e.target.value)}><option value={1}>Today</option><option value={2}>Today & tomorrow</option><option value={7}>Next 7 days</option></select></label></div>
    </div>
    {msg && <p className="text-[13px] text-gold">{msg}</p>}
    {!list.length && <p className="card p-4 text-[13.5px] text-mute">No upcoming matches in this period.</p>}
    {list.length > 1 && <button className="btn-gold w-full" onClick={() => copy(all)}><Copy size={15} /> Copy all {list.length} posts</button>}
    {list.map(f => { const p = pickOf(f), sq = p.team ? s09Squad(s09, M, { name: p.team }) : [], t = text(f);
      const on = (k: string) => p.umps.some(u => u.key === k);
      return <div key={f.id} className="card overflow-hidden">
        <div className="grid gap-3 p-4 md:grid-cols-2">
          <div className="space-y-2">
            <b className="block text-[15px]">{code(f.A)} v {code(f.B)} · {tIn(f.start!, 'Asia/Kolkata')} IST</b>
            <label className="block text-[12px] text-sub">Umpire team<select className="select mt-1 w-full" value={p.team || ''} onChange={e => save(f, { team: e.target.value || null, umps: [] })}>
              <option value="">Pick…</option>{teams.filter(t => t !== s9(f.A.raw || f.A.name) && t !== s9(f.B.raw || f.B.name)).map(t => <option key={t.name} value={t.name}>{t.code} — {t.name}</option>)}</select></label>
            {p.team && <div><span className="text-[12px] text-sub">Umpires (tap up to 2)</span>
              <div className="mt-1 flex flex-wrap gap-1.5">{sq.map(u => <button key={u.key} onClick={() => save(f, { team: p.team, umps: on(u.key) ? p.umps.filter(z => z.key !== u.key) : [...p.umps, { key: u.key, name: u.name }].slice(-2) })}
                className={`rounded-full px-3 py-1 text-[12.5px] ${on(u.key) ? 'bg-gold font-bold text-deep' : 'bg-card2 text-sub'}`}>{on(u.key) ? '✓ ' : ''}{u.name}</button>)}</div></div>}
          </div>
          <div><pre className="whitespace-pre-wrap rounded-xl bg-card2/60 p-3 font-sans text-[12.5px] leading-relaxed">{t}</pre>
            <div className="mt-2 grid grid-cols-2 gap-2"><button className="btn-gold btn-sm" onClick={() => copy(t)}><Copy size={14} /> Copy</button>
              <a className="btn-ghost btn-sm" href={`https://wa.me/?text=${encodeURIComponent(t)}`} target="_blank" rel="noreferrer"><Share2 size={14} /> WhatsApp</a></div></div>
        </div></div>; })}
    <p className="text-[11.5px] text-mute">Tip: WhatsApp tags (@name) can't be pasted — after pasting, type @ and pick the captains and umpires if you want them to get the tag.</p>
  </div>;
}
