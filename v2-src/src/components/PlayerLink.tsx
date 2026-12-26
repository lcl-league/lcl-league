import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, CheckCircle2, Clock, Loader2, Search, Link2, X } from 'lucide-react';
import { api, type AdminLink, type PlayerLink } from '../lib/supabase';
import { LCL, useData, type Model, type Player } from '../lib/data';
import { dfmt, titleCase } from '../lib/format';
import { Avatar, Section } from './ui';

// the team a player plays for this season: his S09 squad, else his latest league team
export function teamFor(M: Model, s09: any, p: Player): string | null {
  for (const t of (s09?.teams || [])) for (const x of (t.players || [])) if ((x.keys || []).some((k: string) => M.canonKey(k) === p.key) || M.canonKey(x.name) === p.key) return t.name;
  return p.dom?.raw || null;
}

export function useMyLink() {
  const [link, setLink] = useState<PlayerLink | null | undefined>(null);
  const [ready, setReady] = useState(false);
  const load = () => api.myLink().then(l => { setLink(l); setReady(true); }).catch(() => { setLink(undefined); setReady(true); });
  useEffect(() => { load(); const f = () => load(); window.addEventListener('lcl:link', f); return () => window.removeEventListener('lcl:link', f); }, []);
  return { link, ready, reload: load };
}
const changed = () => window.dispatchEvent(new Event('lcl:link'));

// the player's international team (e.g. India), from the scorecards / profile form
export const intlFor = (p?: Player | null): string | null => (p as any)?.intl?.name || null;
const teamLine = (lcl: string | null | undefined, intl: string | null | undefined) => [lcl ? `LCL: ${titleCase(lcl)}` : 'No LCL team yet', intl ? `International: ${intl}` : null].filter(Boolean).join(' · ');

export async function requestLink(M: Model, s09: any, p: Player) {
  await api.linkRequest(p.key, p.name, teamFor(M, s09, p)); await api.linkSetIntl(intlFor(p)).catch(() => { }); changed();
}

// Profile page card: pick your player, see the status
export function PlayerLinkCard() {
  const { M, s09 } = useData();
  const { link, ready } = useMyLink();
  const [q, setQ] = useState(''), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [taken, setTaken] = useState<Set<string>>(new Set());
  useEffect(() => { api.linkTaken().then(t => setTaken(new Set(t))).catch(() => { }); }, [link]);
  const lp = link && M ? M.players.get(link.player_key) : null;
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase(); if (!M || s.length < 2) return [];
    return [...M.players.values()].filter((p: any) => p.matches.length && (p.name.toLowerCase().includes(s) || String(M.cfg.players[p.key]?.profile?.full || '').toLowerCase().includes(s)))
      .sort((a: any, b: any) => (b.last?.m.date || '').localeCompare(a.last?.m.date || '')).slice(0, 8);
  }, [M, q]);
  if (!ready) return null;
  if (link === undefined) return null;   // not installed on the server yet
  const run = async (k: string, fn: () => Promise<void>) => { setBusy(k); setErr(''); try { await fn(); } catch (e: any) { setErr(e.message); } finally { setBusy(''); } };

  return (
    <Section title="Your player profile" eyebrow="Match-day alerts">
      <div className="card card-pad space-y-4">
        <p className="text-[13.5px] text-sub flex gap-2"><BellRing size={18} className="shrink-0 text-gold" />Link your account to your player. Once an LCL admin approves it, you get an alert at 8:00 AM India time on each match day and another 15 minutes before your match starts.</p>
        {err && <p className="rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-[13px]">{err}</p>}
        {link && link.status !== 'rejected' ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-card2/60 p-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3"><Avatar p={lp} name={link.player_name} size={52} />
            <div className="min-w-0 flex-1">
              {lp ? <Link to={`/players/${lp.slug}`} className="link font-semibold">{link.player_name}</Link> : <b>{link.player_name}</b>}
              <div className="text-[12.5px] text-mute">{teamLine(link.team, link.intl_team || intlFor(lp))} · requested {dfmt(link.requested_at)}</div>
              <div className="mt-1">{link.status === 'approved'
                ? <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-pitch"><CheckCircle2 size={14} />Linked — match alerts are on</span>
                : <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-gold"><Clock size={14} />Waiting for admin approval</span>}</div>
            </div></div>
            <button className="btn-ghost btn-sm self-start sm:self-auto" disabled={!!busy} onClick={() => { if (confirm(link.status === 'approved' ? 'Unlink your player profile? Match alerts will stop.' : 'Cancel your request?')) run('x', async () => { await api.linkCancel(); changed(); }); }}>{busy === 'x' ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}{link.status === 'approved' ? 'Unlink' : 'Cancel request'}</button>
          </div>
        ) : (
          <div className="space-y-3">
            {link?.status === 'rejected' && <p className="rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-[13px]">Your request for <b>{link.player_name}</b> was not approved{link.note ? `: ${link.note}` : ''}. You can send a new one.</p>}
            <label className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-mute" /><input className="input pl-9" placeholder="Type your player name" value={q} onChange={e => setQ(e.target.value)} /></label>
            {hits.length > 0 && <div className="divide-y divide-line/70 rounded-2xl border border-line">{hits.map((p: any) => {
              const t = teamFor(M, s09, p), isTaken = taken.has(p.key);
              return <div key={p.key} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar p={p} size={40} /><div className="min-w-0 flex-1"><div className="truncate font-semibold">{p.name}</div><div className="text-[12px] leading-snug text-mute">{teamLine(t, intlFor(p))} · {(M && LCL.careerNow(M, p)?.m) ?? p.matches.length} matches</div></div>
                {isTaken ? <span className="text-[12px] text-mute">Already linked</span>
                  : <button className="btn-gold btn-sm" disabled={!!busy} onClick={() => run(p.key, () => requestLink(M, s09, p))}>{busy === p.key ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}This is me</button>}
              </div>;
            })}</div>}
            {q.trim().length >= 2 && !hits.length && <p className="text-[13px] text-mute">No player with that name. Try the name shown on the scorecard.</p>}
          </div>
        )}
      </div>
    </Section>
  );
}

// Player page button
export function ThisIsMe({ p }: { p: Player }) {
  const { M, s09 } = useData();
  const { link, ready } = useMyLink();
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  if (!ready || link === undefined || !M) return null;
  if (link && link.player_key === p.key && link.status !== 'rejected') return <span className="chip !bg-white/10 !border-white/20 !text-white">{link.status === 'approved' ? <><CheckCircle2 size={13} className="text-pitch" />Your profile</> : <><Clock size={13} className="text-gold" />Link waiting for approval</>}</span>;
  if (link && link.status !== 'rejected') return null;
  return <span className="inline-flex flex-col items-start gap-1">
    <button className="btn btn-sm border border-white/25 bg-white/10 text-white hover:bg-white/20" disabled={busy} onClick={async () => { if (!confirm(`Link your account to ${p.name}? An admin will check and approve it.`)) return; setBusy(true); setMsg(''); try { await requestLink(M, s09, p); setMsg('Request sent — an admin will approve it.'); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } }}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}This is me</button>
    {msg && <span className="text-[12px] text-white/75">{msg}</span>}
  </span>;
}

// Admin dashboard section
// --- admin cross-check: does the account really belong to this player? ---
const norm = (x: string) => x.toLowerCase().replace(/\b(lcl|mr|dr)\b/g, ' ').replace(/[^a-z\u0d00-\u0d7f ]/g, ' ').split(/\s+/).filter(w => w.length > 1);
function nameScore(a: string, b: string) { const A = norm(a), B = norm(b); if (!A.length || !B.length) return 0; const hit = A.filter(w => B.some(v => v === w || (w.length > 3 && v.length > 3 && (v.startsWith(w) || w.startsWith(v))))).length; return hit / Math.min(A.length, B.length); }
function Check({ r, all }: { r: AdminLink; all: AdminLink[] }) {
  const { M, s09 } = useData();
  if (!M) return null;
  const p: any = M.players.get(r.player_key), prof: any = p ? M.cfg.players[p.key]?.profile || {} : {};
  const names = [r.player_name, p?.name, prof.full, prof.short].filter(Boolean) as string[];
  const score = Math.max(0, ...names.map(n => nameScore(r.full_name || '', n)));
  const team = p ? teamFor(M, s09, p) : null;
  const teamOk = !r.team || !team || team.toUpperCase() === r.team.toUpperCase();
  const other = all.filter(x => x.player_key === r.player_key && x.user_id !== r.user_id);
  const last = p?.last?.m?.date;
  // other players whose names look like this account's name (in case they picked the wrong one)
  const alt = (M.players && r.full_name) ? ([...M.players.values()] as any[]).filter(x => x.key !== r.player_key && x.matches.length && Math.max(nameScore(r.full_name!, x.name), nameScore(r.full_name!, M.cfg.players[x.key]?.profile?.full || '')) >= 0.5).slice(0, 4) : [];
  const digits = (r.mobile || '').replace(/\D/g, '');
  const ok = (good: boolean, warn: string, fine: string) => <li className={`flex gap-2 ${good ? 'text-pitch' : 'text-gold'}`}><span>{good ? '✓' : '⚠️'}</span><span className={good ? 'text-sub' : 'text-ink'}>{good ? fine : warn}</span></li>;
  return <div className="w-full rounded-xl bg-card2/70 p-3 text-[12.5px]">
    <div className="grid gap-3 sm:grid-cols-2">
      <div><div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-mute">Account (who asked)</div>
        <div className="text-[14px] font-semibold">{r.full_name || '—'}</div>
        <div className="text-sub">{r.mobile || 'no mobile'}{r.team ? ` · LCL team ${titleCase(r.team)}` : ''}{(r as any).intl_team ? ` · ${(r as any).intl_team}` : ''}</div>
        <div className="text-mute">Asked {dfmt(r.requested_at)}</div>
        {digits && <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener" className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#25d366]/15 px-2.5 py-1 font-semibold text-[#25d366]">💬 Ask on WhatsApp</a>}
      </div>
      <div><div className="mb-1 text-[10.5px] font-bold uppercase tracking-wider text-mute">Player profile (what they picked)</div>
        {p ? <div className="flex gap-2.5"><Avatar p={p} size={52} /><div className="min-w-0">
          <Link to={`/players/${p.slug}`} className="link text-[14px] font-semibold">{p.name}</Link>
          {prof.full && <div className="text-sub">Full name: {titleCase(prof.full)}</div>}
          <div className="text-sub">LCL: {team ? titleCase(team) : '—'} · International: {intlFor(p) || prof.natTeam || '—'}{prof.district ? ` · ${prof.district}` : ''}</div>
          <div className="text-mute">{(M && LCL.careerNow(M, p)?.m) ?? p.matches.length} matches{last ? ` · last played ${dfmt(last)}` : ''}</div>
        </div></div> : <div className="text-gold">Player not found in the stats ({r.player_name}).</div>}
      </div>
    </div>
    <ul className="mt-3 space-y-1">
      {ok(score >= 0.5, `Names look different: “${r.full_name}” vs “${names[0]}”${prof.full ? ` / “${titleCase(prof.full)}”` : ''} — please confirm with them`, 'Account name matches the player name')}
      {ok(teamOk, `Team differs: they said ${titleCase(r.team || '')}, the player is in ${titleCase(team || '')}`, 'Team matches')}
      {ok(!other.length, `Also requested by ${other.map(o => o.full_name || 'another account').join(', ')} — only one can be right`, 'No other account has asked for this player')}
    </ul>
    {alt.length > 0 && score < 0.5 && <div className="mt-2 text-sub">Maybe they meant: {alt.map((x, i) => <span key={x.key}>{i > 0 && ', '}<Link to={`/players/${x.slug}`} className="link">{x.name}</Link></span>)}</div>}
  </div>;
}

export function AdminLinks() {
  const { M } = useData();
  const [rows, setRows] = useState<AdminLink[] | undefined | null>(null), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [all, setAll] = useState(false);
  const load = () => api.adminLinks().then(setRows).catch(e => { setErr(e.message); setRows([]); });
  useEffect(() => { load(); }, []);
  // every link also keeps the player's international team: fill in any that are missing (older links)
  const [filled, setFilled] = useState(false);
  useEffect(() => { if (!M || !rows || filled) return; setFilled(true);
    const miss = rows.filter(r => !(r as any).intl_team && intlFor(M.players.get(r.player_key)) && 'intl_team' in r);
    if (miss.length) Promise.all(miss.map(r => api.adminLinkSetIntl(r.user_id, intlFor(M.players.get(r.player_key))!))).then(load).catch(() => { }); }, [M, rows, filled]);
  if (rows === null) return <Section title="Player link requests"><div className="card card-pad"><Loader2 className="animate-spin" /></div></Section>;
  if (rows === undefined) return <Section title="Player link requests"><div className="card card-pad text-[13.5px]">Run <b>supabase/player_links.sql</b> in Supabase to turn on player profile links.</div></Section>;
  const act = async (k: string, fn: () => Promise<void>) => { setBusy(k); setErr(''); try { await fn(); await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(''); } };
  const pend = rows.filter(r => r.status === 'pending'), ok = rows.filter(r => r.status === 'approved');
  const row = (r: AdminLink, pending: boolean) => {
    const p = M?.players.get(r.player_key);
    return <div key={r.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
      <Check r={r} all={rows} />
      <Avatar p={p} name={r.player_name} size={40} />
      <div className="min-w-0 flex-1"><div className="truncate text-[14px]"><b>{r.full_name || 'Fan'}</b> <span className="text-mute">→</span> {p ? <Link to={`/players/${p.slug}`} className="link font-semibold">{r.player_name}</Link> : <b>{r.player_name}</b>}</div>
        <div className="truncate text-[12px] text-mute">{r.mobile || ''} · {teamLine(r.team, (r as any).intl_team || intlFor(p))} · {dfmt(r.requested_at)}</div></div>
      {pending ? <span className="flex gap-2">
        <button className="btn-gold btn-sm" disabled={!!busy} onClick={() => { if (confirm(`Approve: ${r.full_name || 'this account'} is the player ${r.player_name}?\n\nPlease check the details above first (name, team, WhatsApp).`)) act('a' + r.user_id, () => api.adminLinkDecide(r.user_id, true)); }}>{busy === 'a' + r.user_id ? <Loader2 size={14} className="animate-spin" /> : null}Approve</button>
        <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => { const n = prompt('Reason (optional — the fan sees it):'); if (n !== null) act('r' + r.user_id, () => api.adminLinkDecide(r.user_id, false, n)); }}>Reject</button>
      </span> : <button className="btn-ghost btn-sm" disabled={!!busy} onClick={() => { if (confirm(`Remove the link between ${r.full_name} and ${r.player_name}?`)) act('d' + r.user_id, () => api.adminLinkRemove(r.user_id)); }}>Remove</button>}
    </div>;
  };
  return (
    <Section title="Player link requests" eyebrow={pend.length ? `${pend.length} waiting` : 'All caught up'}>
      {err && <p className="rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-[13px]">{err}</p>}
      <div className="card divide-y divide-line/70">{pend.length ? pend.map(r => row(r, true)) : <div className="p-4 text-[13px] text-mute">No requests waiting. Fans link from their Profile page or a player page (“This is me”).</div>}</div>
      {ok.length > 0 && <div><button className="text-[13px] font-semibold text-gold" onClick={() => setAll(!all)}>{all ? 'Hide' : 'Show'} {ok.length} linked account{ok.length === 1 ? '' : 's'}</button>{all && <div className="card mt-2 divide-y divide-line/70">{ok.map(r => row(r, false))}</div>}</div>}
    </Section>
  );
}
