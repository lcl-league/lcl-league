import { ProfileBoost } from '../components/MemberNudges';
import { NotLinked, UsageReport } from '../components/Growth';
import { ScorecardHealth } from '../components/Health';
import { AdminArena } from '../components/ArenaParts';
import { SeasonPrep } from '../components/SeasonPrep';
import { AdminSamePlayers, SamePlayerCard } from '../components/SamePlayer';
import { setLang, useLangSetting } from '../lib/lang';
import { QuietCard } from '../components/Extras24';
import { bannerStyle, frameStyle, nameStyle, useMine } from '../lib/looks';
import { AdminSponsors } from '../components/Sponsors';
import { NextSeason, SeasonLocks, BackupCard } from '../components/AdminExtras';
import { lazyR } from '../lib/lazy';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { R } from '../lib/root';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search as SearchIcon, Bell, Check, Trash2, Camera, Loader2, LogOut, Moon, Sun, Shield, Trophy, Users, CalendarDays, BarChart3, ExternalLink } from 'lucide-react';
import { LCL, photoOf, useData } from '../lib/data';
import { useAuth } from '../lib/auth';
import { api, okEmail, realEmail, pwCheck, type Notif } from '../lib/supabase';
import { mg } from '../lib/manage';
import { ago, dfmt } from '../lib/format';
import { Avatar, Empty, Loading, PageHead, Section, Seg, TeamBadge } from '../components/ui';
import { useTheme } from '../layout/Shell';
import { AdminLinks, PlayerLinkCard } from '../components/PlayerLink';
import { AdminEdits, MyPlayerCard, useMyPlayer } from '../components/MyPlayer';
import { AdminActivity, AdminTeam } from '../components/AdminTeam';
import { MissingPhotos } from '../components/MissingPhotos';
const AdminGames = lazyR(() => import('../components/AdminGames'));
const AdminQuiz = lazyR(() => import('../components/AdminQuiz'));
import PushCard from '../components/PushCard';
import QuickResultAdmin from '../components/QuickResultAdmin';
import SharedScorecard from '../components/SharedScorecard';
const AdminOps = lazyR(() => import('../components/Extras24').then(m => ({ default: m.AdminOps })));
const RankAlertsAdmin = lazyR(() => import('../components/Week').then(m => ({ default: m.RankAlertsAdmin })));
const GoldReport = lazyR(() => import('../components/GoldReport'));
const DataChecks = lazyR(() => import('../components/Legacy').then(m => ({ default: m.DataChecks })));
const TodayPosters = lazyR(() => import('../studio/TodayPosters'));   // poster engine loads only for admins

// ---------------- global search ----------------
export function SearchPage() {
  const { M } = useData();
  const [q, setQ] = useState('');
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { inp.current?.focus(); }, []);
  const R = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!M || s.length < 2) return null;
    const has = (x?: string) => !!x && x.toLowerCase().includes(s);
    const players = [...M.players.values()].filter((p: any) => has(p.name) || Object.keys(p.variants).some(has) || has(M.cfg.players[p.key]?.profile?.full)).sort((a: any, b: any) => b.matches.length - a.matches.length).slice(0, 12);
    const teams = [...M.teams.values()].filter((t: any) => has(t.name) || has(t.code)).slice(0, 8);
    const tours = [...M.tours.values()].filter((t: any) => has(t.name) || has(t.competition)).slice(0, 8);
    const matches = M.matches.filter((m: any) => m._teams.some((t: any) => has(t.name) || t.code.toLowerCase() === s) || has(m._tour.name) || has(m.potm)).slice(-10).reverse();
    const pages: [string, string][] = ([['Most runs', '/stats'], ['Most wickets', '/stats'], ['Highest scores', '/stats'], ['Best bowling figures', '/stats'], ['Most sixes', '/stats'], ['Records', '/records'], ['Hat-tricks', '/records'], ['Rankings', '/rankings'], ['Team rankings', '/rankings'], ['Points table', '/tournaments'], ['Rule book', '/rules'], ['News', '/news']] as [string, string][]).filter(([l]) => has(l));
    return { players, teams, tours, matches, pages };
  }, [M, q]);
  if (!M) return <Loading />;
  const none = R && !R.players.length && !R.teams.length && !R.tours.length && !R.matches.length && !R.pages.length;
  return (
    <div className="space-y-5">
      <div className="relative"><SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-mute" size={20} /><input ref={inp} className="input h-14 pl-12 text-[17px] rounded-2xl" placeholder="Search players, teams, matches, tournaments, stats…" value={q} onChange={e => setQ(e.target.value)} aria-label="Search" /></div>
      {!R && <div className="card card-pad"><div className="text-[13px] text-mute">Try a player name, a team like <b>CSK</b>, a tournament like <b>SENA Cup</b>, or a stat like <b>most sixes</b>.</div>
        <div className="mt-3 flex flex-wrap gap-2">{['Fasal', 'Gujarat Titans', 'World Cup', 'most runs', 'hat-tricks'].map(x => <button key={x} className="chip !h-8" onClick={() => setQ(x)}>{x}</button>)}</div></div>}
      {none && <Empty title={`Nothing found for “${q}”`} icon="🔎">Check the spelling, or try a shorter part of the name.</Empty>}
      {R && R.pages.length > 0 && <Section title="Statistics & records"><div className="flex flex-wrap gap-2">{R.pages.map(([l, to]) => <Link key={l} to={to} className="chip !h-9 !px-3.5"><BarChart3 size={14} />{l}</Link>)}</div></Section>}
      {R && R.players.length > 0 && <Section title="Players"><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{R.players.map((p: any) => <Link key={p.key} to={`/players/${p.slug}`} className="card flex items-center gap-3 p-3 hover:border-gold/50"><Avatar p={p} size={42} /><div className="min-w-0"><div className="truncate font-semibold">{p.name}</div><div className="truncate text-[12px] text-mute">{(p.dom || p.intl)?.name || 'Player'} · {(M && LCL.careerNow(M, p)?.m) ?? p.matches.length} matches</div></div></Link>)}</div></Section>}
      {R && R.teams.length > 0 && <Section title="Teams"><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{R.teams.map((t: any) => <Link key={t.code} to={`/teams/${t.id}`} className="card flex items-center gap-3 p-3 hover:border-gold/50"><TeamBadge t={t} size={38} /><div className="min-w-0"><div className="truncate font-semibold">{t.name}</div><div className="text-[12px] text-mute">{t.matches.length} matches</div></div></Link>)}</div></Section>}
      {R && R.tours.length > 0 && <Section title="Tournaments"><div className="grid gap-2 sm:grid-cols-2">{R.tours.map((t: any) => <Link key={t.key} to={`/tournaments/${t.key}`} className="card flex items-center gap-3 p-3 hover:border-gold/50"><Trophy size={20} className="text-gold" /><div className="min-w-0"><div className="truncate font-semibold">{t.name}</div><div className="text-[12px] text-mute">{t.matches.length} matches{t._champ ? ` · won by ${t._champ.name}` : ''}</div></div></Link>)}</div></Section>}
      {R && R.matches.length > 0 && <Section title="Matches"><div className="card divide-y divide-line/70">{R.matches.map((m: any) => <Link key={m.id} to={`/matches/${encodeURIComponent(m.id)}`} className="flex items-center gap-3 px-4 py-3 hover:bg-card2"><CalendarDays size={18} className="text-mute" /><div className="min-w-0 flex-1"><div className="truncate text-[14px] font-semibold">{m._teams.map((t: any) => t.name).join(' v ')}</div><div className="truncate text-[12px] text-mute">{m._tour.name} · {dfmt(m.date)}</div></div></Link>)}</div></Section>}
    </div>
  );
}

// ---------------- notifications ----------------
const CAT: Record<string, string> = { match: '🏏', fantasy: '⭐', prediction: '🎯', gold: '🪙', birthday: '🎂', festival: '🎉', leaderboard: '🏆', tournament: '🏟️', website: '📣' };
export function Notifications() {
  const [list, setList] = useState<Notif[] | null>(null);
  const [f, setF] = useState<'all' | 'unread' | 'match' | 'tournament' | 'other'>('all');
  const nav = useNavigate();
  const load = () => api.notifs(150).then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const mark = async (ids: number[] | null, a: 'read' | 'delete') => { await api.notifMark(ids, a); await load(); window.dispatchEvent(new Event('lcl:notifs')); };
  const shown = (list || []).filter(n => f === 'all' || (f === 'unread' ? !n.read : f === 'other' ? !['match', 'tournament'].includes(n.category) : n.category === f));
  const unread = (list || []).filter(n => !n.read).length;
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Notification centre" title="Notifications" sub={unread ? `${unread} unread` : 'You’re all caught up.'}>
        <div className="flex flex-wrap gap-2"><Seg label="Filter" value={f} onChange={setF} options={[['all', 'All'], ['unread', `Unread${unread ? ` (${unread})` : ''}`], ['match', 'Matches'], ['tournament', 'Tournaments'], ['other', 'General']]} />{unread > 0 && <button className="btn btn-sm border border-white/20 bg-white/10 text-white" onClick={() => mark(null, 'read')}><Check size={15} />Mark all read</button>}</div>
      </PageHead>
      {!list ? <Loading /> : shown.length ? <div className="card divide-y divide-line/70">{shown.map(n => (
        <div key={n.id} className={`flex gap-3 px-4 py-3.5 ${n.read ? '' : 'bg-gold/[.06]'}`}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-card2 text-[20px]" aria-hidden="true">{CAT[n.category] || '🔔'}</span>
          <button className="min-w-0 flex-1 text-left" onClick={async () => { if (!n.read) await mark([n.id], 'read'); if (n.url) { if (/^https?:/.test(n.url) && !n.url.includes('lcl-league.github.io')) window.open(n.url, '_blank'); else if (n.url.includes('account.html')) nav(oldToNew(n.url)); else if (n.url.includes('#/')) nav(n.url.split('#')[1]); else nav('/'); } }}>
            <div className="flex items-center gap-2"><span className={`truncate text-[14px] ${n.read ? 'font-medium' : 'font-bold'}`}>{n.title}</span>{!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-gold" />}</div>
            <p className="mt-0.5 line-clamp-2 text-[13px] text-sub">{n.body}</p><div className="mt-1 text-[11.5px] text-mute">{ago(n.created_at)}</div>
          </button>
          <button className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-mute hover:bg-card2 hover:text-red" aria-label="Delete notification" onClick={() => mark([n.id], 'delete')}><Trash2 size={16} /></button>
        </div>))}</div> : <Empty title="No notifications here" icon="🔔">Match results, tournament news and league announcements arrive here.</Empty>}
    </div>
  );
}

// ---------------- profile ----------------
async function shrink(file: File, size = 400): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That file is not an image.')); i.src = url; });
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!;
    const s = Math.max(size / img.width, size / img.height); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.drawImage(img, (size - img.width * s) / 2, (size - img.height * s) / 2, img.width * s, img.height * s);
    return await new Promise<Blob>(r => c.toBlob(b => r(b!), 'image/jpeg', .85));
  } finally { URL.revokeObjectURL(url); }
}
// email for password resets: members who signed up with only a mobile number can add one here
function EmailField({ current }: { current: string }) {
  const { refresh } = useAuth();
  const [v, setV] = useState(current), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  useEffect(() => { setV(current); }, [current]);
  const dirty = v.trim().toLowerCase() !== (current || '').toLowerCase();
  const save = async () => { setBusy(true); setMsg(null); try { if (!okEmail(v.trim())) throw new Error('That email doesn’t look right.'); await api.setEmail(v.trim().toLowerCase()); await refresh(); setMsg({ t: 'Email saved ✓ You can now reset your password yourself with “Forgot password”.' }); } catch (e: any) { setMsg({ t: e.message, bad: true }); } finally { setBusy(false); } };
  return <div className="space-y-1.5">
    <label className="block"><span className="label">Email <span className="font-normal text-mute">(for password resets)</span></span>
      <span className="flex gap-2"><input className="input" type="email" autoComplete="email" placeholder="you@email.com" value={v} onChange={e => setV(e.target.value)} />
        {dirty && <button className="btn-gold btn-sm shrink-0" disabled={busy || !v.trim()} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : 'Save'}</button>}</span></label>
    {!current && !msg && <p className="text-[12px] text-gold">Add your email so you can reset your password yourself if you ever forget it.</p>}
    {msg && <p className={`text-[12.5px] ${msg.bad ? 'text-red' : 'text-pitch'}`}>{msg.t}</p>}
  </div>;
}

export function Profile() {
  const pgo = new URLSearchParams(useLocation().search).get('go');
  useEffect(() => { if (!pgo) return; const t = setTimeout(() => document.getElementById('p-' + pgo)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 900); return () => clearTimeout(t); }, [pgo]);
  const { profile, session, photo: own, refresh, signOut, isAdmin } = useAuth();
  const { p: me } = useMyPlayer(); const { M } = useData(); const looks = useMine(); const lm = (k?: string | null) => k ? looks?.catalog.find(c => c.item === k) : undefined;
  const photo = own || (me && M ? photoOf(M, me) : null);
  const [name, setName] = useState(profile?.full_name || '');
  const [busy, setBusy] = useState(''), [msg, setMsg] = useState(''), [wallet, setWallet] = useState<any>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { setName(profile?.full_name || ''); }, [profile]);
  useEffect(() => { api.wallet().then(setWallet).catch(() => { }); }, []);
  const email = realEmail(session?.user.email);
  const save = async () => { setBusy('name'); setMsg(''); try { await api.updateProfile({ full_name: name.trim() }); await refresh(); setMsg('Saved.'); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  const upload = async (f?: File) => { if (!f) return; setBusy('photo'); setMsg(''); try { await api.uploadPhoto(await shrink(f)); await refresh(); setMsg('Photo updated.'); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-3xl hero-navy p-6 sm:p-8 shadow-glass" style={bannerStyle(lm(looks?.worn?.banner)?.meta)}>
        <div className="relative flex flex-col items-center gap-5 sm:flex-row">
          <div className="relative"><span className="inline-block rounded-full" style={frameStyle(lm(looks?.worn?.frame)?.meta)}><Avatar src={photo} name={profile?.full_name || 'You'} size={112} className={looks?.worn?.frame ? '' : 'ring-4 ring-gold/50'} /></span>
            <button className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full bg-gold text-[#1a1203] shadow-glow" onClick={() => file.current?.click()} aria-label="Change photo">{busy === 'photo' ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}</button>
            <input id="p-photo" ref={file} type="file" accept="image/*" hidden onChange={e => upload(e.target.files?.[0])} /></div>
          <div className="text-center sm:text-left"><div className="eyebrow">{isAdmin ? ((profile as any)?.head_admin ? 'Head admin' : 'Administrator') : profile?.role === 'owner' ? 'Team owner' : 'Member'}</div><h1 className="font-disp text-[40px] font-extrabold uppercase leading-none"><span style={nameStyle(lm(looks?.worn?.color)?.meta)}>{profile?.full_name || 'LCL fan'}</span>{lm(looks?.worn?.badge)?.meta?.emoji ? ' ' + lm(looks?.worn?.badge)?.meta.emoji : ''}</h1>{looks?.worn?.title && <span className="mt-1 inline-block rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-gold">{lm(looks.worn.title)?.name}</span>}<div className="mt-1 text-white/65 text-[14px]">{profile?.mobile || ''}{email ? ` · ${email}` : ''}</div></div>
          {wallet && <a href={'#/fantasy?tab=gold'} className="sm:ml-auto rounded-2xl bg-white/10 px-5 py-3 text-center hover:bg-white/15"><div className="score text-[30px] text-gold">🪙 {Number(wallet.coins).toFixed(2)}</div><div className="text-[11px] uppercase tracking-wider text-white/60">Gold coins</div></a>}
        </div>
      </section>
      {msg && <div className="card card-pad text-[13.5px]">{msg}</div>}
      <ProfileBoost />
      <MyPlayerCard />
      <SamePlayerCard />
      <div id="p-link" className="scroll-mt-24"><PlayerLinkCard /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Edit profile"><div className="card card-pad space-y-4">
          <label className="block"><span className="label">Full name</span><input className="input" value={name} onChange={e => setName(e.target.value)} maxLength={80} /></label>
          <label className="block"><span className="label">Username / mobile</span><input className="input opacity-70" value={profile?.mobile || ''} disabled /></label>
          <EmailField current={email} />
          <button className="btn-gold" disabled={busy === 'name' || name.trim().length < 2} onClick={save}>{busy === 'name' && <Loader2 size={16} className="animate-spin" />}Save changes</button>
        </div></Section>
        <Section title="Your LCL games"><div className="card divide-y divide-line/70">
          <Link to="/play" className="flex items-center gap-3 px-4 py-3.5 hover:bg-card2"><span className="text-[20px]">🎯</span><span className="flex-1 font-medium">Predictions</span><span className="text-gold">›</span></Link>
          <Link to="/play?tab=board" className="flex items-center gap-3 px-4 py-3.5 hover:bg-card2"><span className="text-[20px]">🏆</span><span className="flex-1 font-medium">Leaderboard</span><span className="text-gold">›</span></Link>
          <Link to="/fantasy" className="flex items-center gap-3 px-4 py-3.5 hover:bg-card2"><span className="text-[20px]">⭐</span><span className="flex-1 font-medium">Fantasy</span><span className="text-gold">›</span></Link>
          <Link to="/fantasy?tab=gold" className="flex items-center gap-3 px-4 py-3.5 hover:bg-card2"><span className="text-[20px]">🪙</span><span className="flex-1 font-medium">Gold coins</span><span className="text-gold">›</span></Link>
          <Link to="/fantasy?tab=gold" className="flex items-center gap-3 px-4 py-3.5 hover:bg-card2"><span className="text-[20px]">🎁</span><span className="flex-1 font-medium">Rewards & prize pools</span><span className="text-gold">›</span></Link>
        </div><p className="text-[12px] text-mute">These open on the LCL games page with the same sign-in.</p></Section>
      </div>
      <div className="flex flex-wrap gap-2"><Link to="/settings" className="btn-ghost">Account settings</Link><button className="btn-ghost text-red" onClick={signOut}><LogOut size={16} />Sign out</button></div>
    </div>
  );
}

// ---------------- settings ----------------
const PREFS: [string, string][] = [['match', 'Match updates & results'], ['tournament', 'Tournament announcements'], ['leaderboard', 'Leaderboards & player milestones'], ['prediction', 'Predictions'], ['fantasy', 'Fantasy'], ['gold', 'Gold coin reminders'], ['birthday', 'Birthdays & anniversaries'], ['festival', 'Festival greetings'], ['website', 'General website news'], ['push', 'Phone push notifications']];
export function Settings() {
  const [dark, toggle] = useTheme(); const lang = useLangSetting();
  const { signOut } = useAuth();
  const [prefs, setPrefs] = useState<Record<string, boolean> | null>(null);
  const [cur, setCur] = useState(''), [nw, setNw] = useState(''), [pmsg, setPmsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { api.notifPrefs().then(p => setPrefs(p || {})).catch(() => setPrefs({})); }, []);
  const flip = async (k: string) => { const v = !(prefs?.[k] ?? true); setPrefs(p => ({ ...p, [k]: v })); try { const r: any = await api.setNotifPrefs({ [k]: v }); if (r) setPrefs(r); } catch { setPrefs(p => ({ ...p, [k]: !v })); } };
  const changePw = async () => { setPmsg(''); const c = pwCheck(nw); if (!c.ok) { setPmsg(c.bad || 'New password needs 8+ characters with uppercase, lowercase, a number and a symbol.'); return; } setBusy(true); try { await api.changePassword(cur, nw); setPmsg('Password changed.'); setCur(''); setNw(''); } catch (e: any) { setPmsg(e.message); } finally { setBusy(false); } };
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Account" title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Language"><div className="card card-pad flex flex-wrap items-center justify-between gap-3"><div className="min-w-[180px] flex-1"><b className="block text-[14px]">Website language</b><span className="text-[12px] text-mute">Menus and headings. Names, numbers and scorecards stay in English.</span></div><div className="seg shrink-0"><button aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button><button aria-pressed={lang === 'ml'} onClick={() => setLang('ml')}>മലയാളം</button></div></div></Section>
        <Section title="Appearance"><div className="card card-pad flex items-center justify-between"><div className="flex items-center gap-3">{dark ? <Moon size={20} className="text-gold" /> : <Sun size={20} className="text-gold" />}<div><div className="font-semibold">{dark ? 'Dark mode' : 'Light mode'}</div><div className="text-[12.5px] text-mute">Saved on this device</div></div></div><button onClick={toggle} role="switch" aria-checked={dark} aria-label="Dark mode" className={`relative h-7 w-12 rounded-full transition ${dark ? 'bg-gold' : 'bg-line'}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${dark ? 'left-6' : 'left-1'}`} /></button></div></Section>
        <Section title="Password"><div className="card card-pad space-y-3">
          <input className="input" type="password" placeholder="Current password" autoComplete="current-password" value={cur} onChange={e => setCur(e.target.value)} />
          <input className="input" type="password" placeholder="New password" autoComplete="new-password" value={nw} onChange={e => setNw(e.target.value)} />
          {pmsg && <p className="text-[13px] text-sub">{pmsg}</p>}
          <button className="btn-gold" disabled={busy || !cur || !nw} onClick={changePw}>{busy && <Loader2 size={16} className="animate-spin" />}Change password</button>
        </div></Section>
        <Section title="Phone notifications" className="lg:col-span-2"><div id="p-push" className="scroll-mt-24"><PushCard /></div><div className="mt-3"><QuietCard /></div></Section>
        <Section title="Notification preferences" className="lg:col-span-2"><div className="card divide-y divide-line/70">{!prefs ? <div className="p-4"><Loader2 className="animate-spin" /></div> : PREFS.map(([k, l]) => { const on = prefs[k] ?? true; return <label key={k} className="flex cursor-pointer items-center justify-between px-4 py-3.5"><span className="flex items-center gap-3"><Bell size={17} className="text-mute" />{l}</span><button type="button" onClick={() => flip(k)} role="switch" aria-checked={on} aria-label={l} className={`relative h-7 w-12 rounded-full transition ${on ? 'bg-pitch' : 'bg-line'}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${on ? 'left-6' : 'left-1'}`} /></button></label>; })}</div>
          </Section>
      </div>
      <button className="btn-ghost text-red" onClick={signOut}><LogOut size={16} />Sign out</button>
    </div>
  );
}

// ---------------- rule book ----------------
export function Rules() {
  const [book, setBook] = useState<any>(null), [q, setQ] = useState(''), [open, setOpen] = useState(0);
  const [lang, setLang] = useState<'en' | 'ml'>(() => { try { return localStorage.getItem('lcl.rulesLang') === 'ml' ? 'ml' : 'en'; } catch { return 'en'; } });
  useEffect(() => { fetch(R + 'data/rules.json', { cache: 'no-cache' }).then(r => r.json()).then(setBook).catch(() => setBook({ parts: [] })); }, []);
  // every rule (each <h2> heading and what follows it) becomes its own searchable section
  const sections = useMemo(() => {
    if (!book) return [];
    const strip = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    return (book.parts || []).flatMap((p: any, pi: number) => p.html.split(/(?=<h2[\s>])/).filter((h: string) => h.trim()).map((h: string, k: number) => {
      const t = /<h2[^>]*>([\s\S]*?)<\/h2>/.exec(h); return { pi, k, part: p.title, title: t ? strip(t[1]) : p.title, html: h, text: strip(h).toLowerCase() }; }));
  }, [book]);
  if (!book) return <Loading />;
  const ml = lang === 'ml', s = q.trim().toLowerCase(), words = s.split(/\s+/).filter(Boolean);
  const hits = s ? sections.filter((x: any) => words.every(w => x.text.includes(w))) : [];
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const mark = (h: string) => !words.length ? h : h.split(/(<[^>]+>)/).map(seg => seg.startsWith('<') ? seg : seg.replace(new RegExp(`(${words.map(esc).join('|')})`, 'gi'), '<mark class="rounded bg-gold/40 px-0.5 text-ink">$1</mark>')).join('');
  const setL = (v: 'en' | 'ml') => { setLang(v); try { localStorage.setItem('lcl.rulesLang', v); } catch { /* */ } };
  const cls = `rules ${ml ? 'only-ml' : ''}`;
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Official" title="LCL Rule Book" sub={ml ? `എല്ലാ LCL മത്സരങ്ങൾക്കുമുള്ള നിയമങ്ങളും ചട്ടങ്ങളും · പതിപ്പ് ${book.version} · ${book.effective} മുതൽ.` : `Rules and regulations for all LCL competitions · version ${book.version} · effective ${book.effective}.`}>
        <div className="flex flex-wrap gap-2"><input type="search" className="input h-10 max-w-xs !bg-white/10 !border-white/20 !text-white placeholder:!text-white/50" placeholder={ml ? 'നിയമങ്ങളിൽ തിരയുക (ഉദാ. free hit)' : 'Search the rules (e.g. free hit)'} value={q} onChange={e => setQ(e.target.value)} />
          <Seg label="Language" value={lang} onChange={v => setL(v as 'en' | 'ml')} options={[['en', 'English'], ['ml', 'മലയാളം']]} /></div>
      </PageHead>
      {s ? <div className="space-y-3">
        <p className="text-[13px] text-sub">{hits.length ? (ml ? `“${q.trim()}” — ${hits.length} നിയമങ്ങൾ കണ്ടെത്തി` : `${hits.length} rule${hits.length === 1 ? '' : 's'} found for “${q.trim()}”`) : ''}</p>
        {hits.map((x: any) => <div key={`${x.pi}-${x.k}`} className="card overflow-hidden"><div className="border-b border-line bg-card2/50 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-mute">{x.part}</div>
          <div className={`${cls} px-5 pb-4 pt-1`} dangerouslySetInnerHTML={{ __html: mark(x.html) }} /></div>)}
        {!hits.length && <Empty title={ml ? 'ഈ തിരയലിന് നിയമങ്ങളൊന്നും കണ്ടെത്തിയില്ല' : 'No rule matches that search'}>{ml ? 'മറ്റൊരു വാക്ക് ശ്രമിക്കുക.' : 'Try another word, e.g. “timeout”, “no ball” or “substitution”.'}</Empty>}
      </div> : <div className="space-y-3">{(book.parts || []).map((p: any, i: number) => <details key={i} open={open === i} onToggle={e => { if ((e.target as HTMLDetailsElement).open) setOpen(i); }} className="card group overflow-hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-disp text-[20px] font-bold uppercase tracking-wide hover:text-gold">{p.title}<span className="text-mute transition group-open:rotate-90">›</span></summary>
        <div className={`${cls} border-t border-line px-5 pb-5 pt-3`} dangerouslySetInnerHTML={{ __html: p.html }} />
      </details>)}</div>}
    </div>
  );
}

// links written for the old games page open the matching new page
export function oldToNew(url: string) { const t = (/[?&]tab=(\w+)/.exec(url) || [])[1] || '', j = (/join=([A-Z0-9]+)/i.exec(url) || [])[1];
  if (j) return '/fantasy?join=' + j.toUpperCase();
  return ({ predict: '/play', board: '/play?tab=board', fantasy: '/fantasy', rewards: '/fantasy?tab=gold', top4: '/top4', alerts: '/settings', profile: '/profile', security: '/settings', scorecards: '/admin', notify: '/manage?tab=alerts', users: '/manage?tab=members', matches: '/manage?tab=matches', approvals: '/manage?tab=squads', team: '/manage?tab=squads', votes: '/manage?tab=votes', stats: '/manage?tab=stats', log: '/manage?tab=log' } as Record<string, string>)[t] || '/'; }

// ---------------- admin ----------------
// members without an email who pressed "Forgot password": make a temporary password and send it on WhatsApp
function PasswordHelp() {
  const [rows, setRows] = useState<any[]>([]), [tmp, setTmp] = useState<Record<string, string>>({}), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const load = () => api.pwHelp().then(setRows).catch(() => { });
  useEffect(() => { load(); }, []);
  if (!rows.length) return null;
  const make = async (r: any) => { if (!confirm(`Make a temporary password for ${r.name}?`)) return; setBusy(r.user_id); setErr(''); try { const x = await mg.adminUser({ action: 'reset_password', user_id: r.user_id, mode: 'temp' }); if (x?.temp_password) setTmp(t => ({ ...t, [r.user_id]: x.temp_password })); } catch (e: any) { setErr(e.message); } finally { setBusy(''); } };
  const wa = (r: any, pw: string) => `https://wa.me/${String(r.mobile || '').replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${r.name}, your LCL temporary password is: ${pw}\n\nSign in at https://lcl-league.github.io/lcl-league/ with your mobile number and this password, then change it in Settings. Please also add your email on the Profile page so you can reset it yourself next time.`)}`;
  return <Section title="Password help" eyebrow={`${rows.length} waiting`}>
    {err && <p className="rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-[13px]">{err}</p>}
    <div className="card divide-y divide-line/70">{rows.map(r => <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span className="text-[22px]">🔑</span>
      <div className="min-w-0 flex-1 basis-[60%]"><div className="font-semibold">{r.name || 'Member'}</div><div className="text-[12px] text-mute">{r.mobile} · asked {ago(r.created_at)} · no email on the account</div>
        {tmp[r.user_id] && <div className="mt-1 text-[13px]">Temporary password: <b className="select-all text-gold">{tmp[r.user_id]}</b></div>}</div>
      {tmp[r.user_id] ? <span className="flex w-full gap-2 sm:w-auto"><a className="btn-gold btn-sm flex-1 sm:flex-none" href={wa(r, tmp[r.user_id])} target="_blank" rel="noopener">💬 Send on WhatsApp</a><button className="btn-ghost btn-sm" onClick={async () => { await api.pwHelpDone(r.user_id); load(); }}>Done</button></span>
        : <span className="flex w-full gap-2 sm:w-auto"><button className="btn-gold btn-sm flex-1 sm:flex-none" disabled={!!busy} onClick={() => make(r)}>{busy === r.user_id ? <Loader2 size={14} className="animate-spin" /> : null}Make temporary password</button><button className="btn-ghost btn-sm" onClick={async () => { await api.pwHelpDone(r.user_id); load(); }}>Dismiss</button></span>}
    </div>)}</div>
  </Section>;
}

// every ranking table's #1 batter, bowler and all-rounder this week; NEW when it changed since last week (for posters)
function RankTopsCard() {
  const { M } = useData();
  const [d, setD] = useState<any>(null), [open, setOpen] = useState(false);
  useEffect(() => { fetch(R + 'data/rankings_top.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(setD).catch(() => { }); }, []);
  if (!d || !M) return null;
  const W = LCL.rankWeek(), cur = d.weeks?.[W.asOf], prev = d.weeks?.[W.prev] || {};
  if (!cur) return null;
  const ids = Object.keys(cur), fresh = ids.filter(k => prev[k] && prev[k].k !== cur[k].k);
  const tables = [...new Set(ids.map(k => k.split(':').slice(0, 2).join(':')))];
  return <Section title="🏆 Ranking #1s" eyebrow={`Rankings of ${dfmt(W.published)} · admins only`} action={<button className="btn-ghost btn-sm" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show all'}</button>}>
    <div className="card card-pad space-y-3">
      <p className="text-[13px] text-sub">{fresh.length ? <><b className="text-gold">{fresh.length} new #1{fresh.length > 1 ? 's' : ''} this week</b> — update the posters. </> : 'No new #1 this week. '}Admins get a pop-up and a notification whenever a #1 changes (rankings update every Tuesday 10 PM India time).</p>
      {(open ? tables : tables.filter(t => fresh.some(k => k.startsWith(t + ':')))).map(t => <div key={t}>
        <div className="mb-1.5 text-[11.5px] font-bold uppercase tracking-wider text-mute">{cur[ids.find(k => k.startsWith(t + ':'))!].table}</div>
        <div className="grid gap-2 sm:grid-cols-3">{['bat', 'bowl', 'ar'].map(k => { const x = cur[`${t}:${k}`]; if (!x) return null; const p = M.players.get(x.k), was = prev[`${t}:${k}`], isNew = was && was.k !== x.k;
          return <Link key={k} to={`/players/${x.s}`} className={`flex items-center gap-2.5 rounded-xl p-2.5 ${isNew ? 'bg-gold/15 ring-1 ring-gold/50' : 'bg-card2'}`}>
            {p ? <Avatar p={p} size={38} /> : null}
            <span className="min-w-0 flex-1"><span className="block text-[11px] uppercase text-mute">#1 {x.kind}{isNew && <b className="ml-1 text-gold">NEW</b>}</span><b className="block truncate text-[14px]">{x.n}</b>
              <span className="block truncate text-[11.5px] text-sub">{x.rating} rating{isNew ? ` · was ${was.n}` : ''}</span></span></Link>; })}</div>
      </div>)}
      <div className="flex flex-wrap gap-2"><Link to="/rankings" className="btn-ghost btn-sm">Open Rankings</Link><Link to="/studio" className="btn-ghost btn-sm">Make a poster in Creative Studio</Link></div>
    </div>
  </Section>;
}

function MilestonesCard() {
  const [d, setD] = useState<{ achieved: any[]; upcoming: any[]; last?: string } | null>(null);
  useEffect(() => { fetch(R + 'data/milestones.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(setD).catch(() => { }); }, []);
  if (!d) return null;
  const recent = d.achieved.filter(x => d.last && x.d >= d.last), top = d.upcoming.slice(0, 3);
  return <Link to="/milestones" className="card card-pad flex flex-wrap items-center gap-3 hover:border-gold/50">
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold/15 text-[22px]">🏅</span>
    <div className="min-w-0 flex-1"><div className="font-semibold">Milestones <span className="text-[12px] font-normal text-mute">· admins only</span></div>
      <div className="text-[13px] text-sub">{recent.length ? `${recent.length} reached in the last match day · ` : ''}{d.upcoming.length} players close{top.length ? `: ${top.map(x => `${x.n} (${x.need} ${x.need === 1 ? ({ runs: 'run', wickets: 'wicket', fours: 'four', sixes: 'six', matches: 'match' } as any)[x.st || x.label] || x.label : x.label})`).join(', ')}` : ''}</div></div>
    <span className="text-[13px] font-semibold text-gold">Open ›</span>
  </Link>;
}

const ATABS: [string, string][] = [['today', '🏏 Match day'], ['people', '👥 Members & data'], ['games', '🎯 Games & Gold'], ['season', '⚙️ Season & tools']];
const GO_TAB: Record<string, string> = { shared: 'today', quick: 'today', posters: 'today', quiz: 'today', milestones: 'today', ranktops: 'today', links: 'people', photos: 'people', notlinked: 'people', same: 'people', health: 'people', checks: 'people', games: 'games', feedback: 'games', arena: 'games', gold: 'games', rankalerts: 'games', sponsors: 'games' };
export function Admin() {
  const { isAdmin, profile } = useAuth();
  const { M, fixtures, updated } = useData();
  const [act, setAct] = useState<any>(null), [queue, setQueue] = useState<any[] | null>(null), [ov, setOv] = useState<any>(null);
  const [nt, setNt] = useState({ title: '', body: '', category: 'website', url: '' }), [nmsg, setNmsg] = useState(''), [sending, setSending] = useState(false);
  useEffect(() => { if (!isAdmin) return; api.activity().then(setAct).catch(() => { }); api.scQueue().then(setQueue).catch(() => setQueue([])); api.notifyOverview().then(setOv).catch(() => { }); }, [isAdmin]);
  const go = new URLSearchParams(useLocation().search).get('go');
  const [atab, setAtab] = useState<string>('today');
  useEffect(() => { if (go) setAtab(GO_TAB[go] || (document.getElementById('a-' + go)?.closest('[data-atab]') as HTMLElement | null)?.dataset.atab || 'today'); }, [go]);
  useEffect(() => { if (!go || !M) return; const t = setTimeout(() => document.getElementById('a-' + go)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 600); return () => clearTimeout(t); }, [go, M]);
  if (!isAdmin) return <Empty title="Administrators only" icon="🔒">This section is for LCL administrators.</Empty>;
  if (!M) return <Loading />;
  const awaiting = fixtures.filter(f => f.status === 'awaiting');
  const send = async () => { setSending(true); setNmsg(''); try { await api.notifySend(nt); setNmsg('Sent to everyone.'); setNt({ title: '', body: '', category: 'website', url: '' }); } catch (e: any) { setNmsg(e.message); } finally { setSending(false); } };
  const tools: [string, string, string, any][] = [
    ['Members', 'Accounts, roles, block, password reset', 'members', Users], ['Prediction matches', 'Open/close, times, results, sync', 'matches', CalendarDays],
    ['Squads & approvals', 'Team lists and player approvals', 'squads', Shield], ['Fan votes', 'Who fans back in each match', 'votes', Trophy],
    ['Notifications & maintenance', 'Send, schedule, track; plan maintenance', 'alerts', Bell], ['Statistics', 'Sign-ups, activity, countries', 'stats', BarChart3], ['Admin log', 'Account actions by admins', 'log', Trophy]
  ];
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Administrators only" title="Admin dashboard" sub={`Data last updated ${updated ? ago(updated) : '–'}. Cricket data is read-only here; changes go through the existing admin tools and the scorecard import.`} />
      <Link to="/admin-guide" className="card flex items-center gap-3 border-gold/40 p-3.5 hover:bg-card2"><span className="text-[24px]">📘</span><span className="min-w-0 flex-1"><b className="block">Admin guide</b><span className="text-[12.5px] text-mute">What to do on match night, every Tuesday, at season end and on auction day, with a link to each tool.</span></span><span className="text-gold">›</span></Link>
      <Link to="/match-room" className="card flex items-center gap-3 border-gold/40 p-3.5 hover:bg-card2"><span className="text-[24px]">🏏</span><span className="min-w-0 flex-1"><b className="block">Match Room <span className="ml-1 rounded-full bg-gold/20 px-2 py-0.5 text-[10.5px] text-gold">testing · admins only</span></b><span className="text-[12.5px] text-mute">Play LCL 8-over matches on the website: create a test match, toss, Playing VI, digits and umpire tools.</span></span><span className="text-gold">›</span></Link>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Matches', M.matches.length], ['Players', M.players.size], ['Teams', M.teams.size], ['Tournaments', M.tours.size]].map(([l, v]) => <div key={l as string} className="card card-pad"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">{l}</div><div className="score text-[34px]">{Number(v).toLocaleString()}</div></div>)}
        {act && <><div className="card card-pad"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">Online now</div><div className="score text-[34px] text-pitch">{act.online_now}</div></div><div className="card card-pad"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">Sign-ins today</div><div className="score text-[34px]">{act.logins_today}</div></div></>}
        <div className="card card-pad"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">Scorecards awaited</div><div className={`score text-[34px] ${awaiting.length ? 'text-gold' : ''}`}>{awaiting.length}</div></div>
        {ov?.totals && <div className="card card-pad"><div className="text-[11px] font-bold uppercase tracking-wider text-mute">Alerts pushed</div><div className="score text-[34px]">{ov.totals.pushed}</div></div>}
      </div>
      <div className="seg sticky top-[calc(68px+var(--sat))] z-30 w-full !flex overflow-x-auto no-scrollbar">{ATABS.map(([k, l]) => <button key={k} aria-pressed={atab === k} className="!flex-1 whitespace-nowrap" onClick={() => setAtab(k)}>{l}</button>)}</div>
      <div className={atab === 'today' ? 'space-y-5' : 'hidden'}>
      <div id="a-shared" className="scroll-mt-24">
        <SharedScorecard />
      </div>
      <div id="a-quick" className="scroll-mt-24">
        <QuickResultAdmin awaiting={awaiting} />
      </div>
      <div id="a-posters" className="scroll-mt-24">
        <Suspense fallback={null}><TodayPosters compact /></Suspense>
      </div>
      <PasswordHelp />
      <div id="a-milestones" className="scroll-mt-24">
        <MilestonesCard />
      </div>
      <div id="a-ranktops" className="scroll-mt-24">
        <RankTopsCard />
      </div>
      <div id="a-quiz" className="scroll-mt-24"><Suspense fallback={null}><AdminQuiz /></Suspense></div>
      </div>
      <div className={atab === 'people' ? 'space-y-5' : 'hidden'}>
      <div id="a-links" className="scroll-mt-24">
        <AdminLinks />
      </div>
      <AdminEdits />
      <div id="a-photos" className="scroll-mt-24">
        <MissingPhotos />
      </div>
      <AdminTeam />
      <AdminActivity />
      <div id="a-notlinked" className="scroll-mt-24"><NotLinked /></div>
      <div id="a-same" className="scroll-mt-24"><AdminSamePlayers /></div>
      <div id="a-health" className="scroll-mt-24"><ScorecardHealth /></div>
      <div id="a-checks" className="scroll-mt-24">
        <Suspense fallback={null}><DataChecks /></Suspense>
      </div>
      </div>
      <div className={atab === 'games' ? 'space-y-5' : 'hidden'}>
      <div id="a-games" className="scroll-mt-24">
        <Suspense fallback={null}><AdminGames /></Suspense>
      </div>
      <div id="a-sponsors" className="scroll-mt-24">
        <AdminSponsors />
      </div>
      <div id="a-arena" className="scroll-mt-24"><AdminArena /></div>
      <div id="a-gold" className="scroll-mt-24">
        <Suspense fallback={null}><GoldReport /></Suspense>
      </div>
      <div id="a-rankalerts" className="scroll-mt-24">
        <Suspense fallback={null}><RankAlertsAdmin /></Suspense>
      </div>
      </div>
      <div className={atab === 'season' ? 'space-y-5' : 'hidden'}>
      <div id="a-locks" className="scroll-mt-24">
        <SeasonLocks head={!!(profile as any)?.head_admin} />
      </div>
      <div id="a-backup" className="scroll-mt-24"><BackupCard /></div>
      <div id="a-next" className="scroll-mt-24">
        <NextSeason />
      </div>
      <div id="a-usage" className="scroll-mt-24"><UsageReport /></div>
      <div id="a-season" className="scroll-mt-24"><SeasonPrep /></div>
      <div id="a-ops" className="scroll-mt-24">
        <Suspense fallback={null}><AdminOps /></Suspense>
      </div>
      <div id="a-tools" className="scroll-mt-24" />
      <Section title="Management tools"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{tools.map(([l, d, t, I]) => <Link key={t} to={`/manage?tab=${t}`} className="card card-pad flex items-start gap-3 hover:border-gold/50"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold"><I size={20} /></span><span className="flex-1"><span className="flex items-center gap-1.5 font-semibold">{l}</span><span className="block text-[12.5px] text-mute">{d}</span></span></Link>)}</div></Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <div id="a-notify" className="scroll-mt-24"><Section title="Send a notification"><div className="card card-pad space-y-3">
          <input className="input" placeholder="Title" maxLength={80} value={nt.title} onChange={e => setNt({ ...nt, title: e.target.value })} />
          <textarea className="input h-24 py-3" placeholder="Message" maxLength={300} value={nt.body} onChange={e => setNt({ ...nt, body: e.target.value })} />
          <div className="flex gap-2"><select className="select flex-1" value={nt.category} onChange={e => setNt({ ...nt, category: e.target.value })}>{['website', 'match', 'tournament', 'leaderboard', 'festival'].map(c => <option key={c} value={c}>{c}</option>)}</select><input className="input h-10 flex-[2]" placeholder="Link (optional)" value={nt.url} onChange={e => setNt({ ...nt, url: e.target.value })} /></div>
          {nmsg && <p className="text-[13px] text-sub">{nmsg}</p>}
          <button className="btn-gold" disabled={sending || nt.title.trim().length < 2 || nt.body.trim().length < 2} onClick={() => { if (confirm(`Send “${nt.title}” to every member now?`)) send(); }}>{sending && <Loader2 size={16} className="animate-spin" />}Send to everyone</button>
        </div></Section></div>
      </div>
      </div>
    </div>
  );
}
export { LCL };
