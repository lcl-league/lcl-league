import { PushNudge } from '../components/MemberNudges';
import { AdminPending } from '../components/AdminPending';
import { pagePath, trackPage } from '../lib/usage';
import { reloadIfNewer } from '../lib/update';
import { whatsNewUnseen } from '../pages/Guide';
import { RankAlertRunner } from '../components/Week';
import { tr, useLangSetting } from '../lib/lang';
import ErrorBoundary from '../components/ErrorBoundary';
import GoldChip from '../components/GoldChip';
import NotifBell from '../components/NotifBell';
import Welcome from '../components/Welcome';
import Campaigns from '../components/Campaigns';
import { QuizRatePopup } from '../components/QuizRate';
import { LiveBar, LiveGate } from '../components/LiveMode';
import { MaintGate } from '../components/Maintenance';
import { useArenaCan } from '../lib/arena';
import LinkNudge from '../components/LinkNudge';
import PlayerGate from '../components/PlayerGate';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { R } from '../lib/root';
import FirstLoad from '../components/FirstLoad';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Repeat, Sparkles, Crown, ChevronDown, Egg, Flame, ShoppingBag, UsersRound, Landmark, CalendarRange, MapPin, Brain, Gavel, HeartHandshake, Home, Radio, CalendarDays, Trophy, Shield, Users, BarChart3, Medal, BookOpen, Newspaper, Search, Bell, UserRound, Settings, Menu, X, Sun, Moon, ScrollText, LayoutDashboard, LogOut, Activity, Wand2, Award, Swords, CalendarCheck, Target, Star, ListOrdered, MessageSquareHeart, Coins, Cake } from 'lucide-react';
import { LOGO, Avatar, Loading } from '../components/ui';
import { useMyPlayer } from '../components/MyPlayer';
import { InstallButton } from '../components/Install';
import { useAuth } from '../lib/auth';
import { api } from '../lib/supabase';
import { photoOf, useData } from '../lib/data';

export const NAV: [string, string, any][] = [
  ['/', 'Home', Home], ['/matches', 'Matches', CalendarDays], ['/calendar', 'Calendar', CalendarRange], ['/umpires', 'Umpire duties', Gavel], ['/tournaments', 'Tournaments', Trophy],
  ['/teams', 'Teams', Shield], ['/players', 'Players', Users], ['/rankings', 'Rankings', Medal], ['/international-years', 'International year by year', CalendarRange], ['/stats', 'Statistics', BarChart3],
  ['/records', 'Records', Activity], ['/grounds', 'Grounds', MapPin], ['/hall-of-fame', 'Hall of Fame', Landmark], ['/news', 'News', Newspaper], ['/week', 'Weekly Roundup', CalendarCheck], ['/season-guide', 'Season guide', BookOpen], ['/finale', 'Season Finale', Trophy], ['/awards', 'Awards Race', Award], ['/compare', 'Head to Head', Swords], ['/auction-center', 'Auction Center', Gavel], ['/auction', 'Auction recap', Gavel], ['/rules', 'Rule Book', ScrollText], ['/family', 'Family Corner', HeartHandshake], ['/studio', 'Creative Studio', Wand2]
];
const GAMES: [string, string, any][] = [['/today', 'Match Day', CalendarCheck], ['/my-team', 'My Team', UsersRound], ['/fantasy?tab=gold', 'Gold & Rewards', Coins], ['/spend', 'Gold shop', ShoppingBag], ['/fantasy', 'Match Fantasy', Star], ['/play', 'Predictions', Target], ['/play?tab=board', 'Leaderboard', Trophy], ['/leagues', 'Mini-leagues', Users], ['/top4', 'Top 4 Pick', ListOrdered], ['/playoff-picks', 'Playoff picks', Trophy], ['/quiz', 'Quiz', Brain]];
const ACCOUNT: [string, string, any][] = [['/search', 'Search', Search], ['/notifications', 'Notifications', Bell], ['/profile', 'Profile', UserRound], ['/settings', 'Settings', Settings]];
// side menu: grouped so it stays short; the group of the page you are on opens by itself
const GROUPS: [string, [string, string, any][]][] = [
  ['Match day', [['/today', 'Match Day', CalendarCheck], ['/matches', 'Matches', CalendarDays], ['/calendar', 'Calendar', CalendarRange], ['/umpires', 'Umpire duties', Gavel], ['/tournaments', 'Tournaments', Trophy], ['/finale', 'Season Finale', Trophy], ['/week', 'Weekly Roundup', CalendarCheck], ['/news', 'News', Newspaper]]],
  ['Teams & players', [['/my-team', 'My Team', UsersRound], ['/teams', 'Teams', Shield], ['/players', 'Players', Users], ['/compare', 'Head to Head', Swords], ['/captains', 'Captains', Crown]]],
  ['Stats & history', [['/legacy', 'Legacy Hub', Crown], ['/rankings', 'Rankings', Medal], ['/stats', 'Statistics', BarChart3], ['/records', 'Records', Activity], ['/milestone-watch', 'Milestone watch', Target], ['/streaks', 'Streaks', Flame], ['/awards', 'Awards Race', Award], ['/hall-of-fame', 'Hall of Fame', Landmark], ['/trophy-cabinets', 'Trophy cabinets', Trophy], ['/trophies', 'Series trophies', Trophy]]],
  ['Games & Gold', [['/play', 'Predictions', Target], ['/fantasy', 'Match Fantasy', Star], ['/top4', 'Top 4 Pick', ListOrdered], ['/playoff-picks', 'Playoff picks', Trophy], ['/quiz', 'Quiz', Brain], ['/leagues', 'Mini-leagues', UsersRound], ['/play?tab=board', 'Leaderboard', Trophy], ['/fantasy?tab=gold', 'Gold & Rewards', Coins], ['/spend', 'Gold shop', ShoppingBag]]],
  ['Auction', [['/auction-center', 'Auction Center', Gavel], ['/auction', 'Auction recap', Gavel]]],
  ['More', [['/whats-new', "What's new", Sparkles], ['/grounds', 'Grounds', MapPin], ['/ducks', 'Duck club', Egg], ['/family', 'Family Corner', HeartHandshake], ['/rules', 'Rule Book', ScrollText]]],
];
const BOTTOM: [string, string, any][] = [['/', 'Home', Home], ['/matches', 'Matches', CalendarDays], ['/rankings', 'Rankings', Medal], ['/stats', 'Stats', BarChart3], ['/profile', 'Profile', UserRound]];

export function useTheme(): [boolean, () => void] {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => { const d = !dark; setDark(d); document.documentElement.classList.toggle('dark', d); try { localStorage.setItem('lcl2.theme', d ? 'dark' : 'light'); } catch { /* */ } document.querySelector('meta[name=theme-color]')?.setAttribute('content', d ? '#071426' : '#f1f4fa'); };
  return [dark, toggle];
}

export function useUnread() {
  const { session } = useAuth();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!session) return;
    let dead = false; const run = () => api.notifUnread().then(x => { if (!dead) setN(x); });
    run(); const i = setInterval(run, 60e3); const f = () => run(); window.addEventListener('lcl:notifs', f);
    return () => { dead = true; clearInterval(i); window.removeEventListener('lcl:notifs', f); };
  }, [session]);
  return n;
}

function SideLink({ to, label, Icon, onClick, dot }: { to: string; label: string; Icon: any; onClick?: () => void; dot?: boolean }) {
  const lang = useLangSetting();
  return (
    <NavLink to={to} end={to === '/'} onClick={onClick} className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 h-10 text-[14px] font-medium transition ${isActive ? 'bg-gold/15 text-gold' : 'text-sub hover:bg-card2 hover:text-ink'}`}>
      <Icon size={18} className="shrink-0" />{tr(label, lang)}{dot && <span className="ml-auto h-2 w-2 rounded-full bg-gold" aria-label="new" />}
    </NavLink>
  );
}

export default function Shell() {
  const { profile, photo: own, isAdmin, signOut } = useAuth();
  const arenaCan = useArenaCan();
  const { M, fixtures } = useData();
  const { p: me } = useMyPlayer();
  const photo = own || (me && M ? photoOf(M, me) : null);   // linked players show their player photo
  const [dark, toggle] = useTheme();
  const [menu, setMenu] = useState(false);
  const unread = useUnread();
  const lang = useLangSetting();
  const loc = useLocation(), nav = useNavigate();
  useEffect(() => { reloadIfNewer(); if (profile) trackPage(pagePath(loc.pathname, loc.search)); }, [loc.pathname, loc.search, !!profile]);
  useEffect(() => { setMenu(false); window.scrollTo({ top: 0 }); }, [loc.pathname]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !/input|textarea|select/i.test((e.target as HTMLElement).tagName))) { e.preventDefault(); nav('/search'); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [nav]);

  const [wn, setWn] = useState(whatsNewUnseen);
  useEffect(() => { const f = () => setWn(whatsNewUnseen()); window.addEventListener('lcl:whatsnew', f); return () => window.removeEventListener('lcl:whatsnew', f); }, []);
  const here = loc.pathname + loc.search;
  const isOn = (to: string) => to === '/' ? loc.pathname === '/' : to.includes('?') ? here === to : loc.pathname === to || loc.pathname.startsWith(to + '/');
  const navList = (close?: () => void): ReactNode => (
    <>
      <SideLink to="/" label="Home" Icon={Home} onClick={close} />
      {arenaCan && <SideLink to="/arena" label="Challenge Arena" Icon={Flame} onClick={close} />}
      {GROUPS.map(([g, items]) => <details key={g} open={items.some(([to]) => isOn(to)) || undefined} className="group/nav">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl px-3 pb-1 pt-3 text-[11.5px] font-bold uppercase tracking-[.16em] text-mute hover:text-ink [&::-webkit-details-marker]:hidden">{tr(g)}<ChevronDown size={14} className="transition group-open/nav:rotate-180" /></summary>
        {items.map(([to, l, I]) => <SideLink key={to} to={to} label={l} Icon={I} onClick={close} dot={to === '/whats-new' && wn} />)}
      </details>)}
      <div className="px-3 pb-1 pt-4 text-[11.5px] font-bold uppercase tracking-[.16em] text-mute">{tr('You')}</div>
      {ACCOUNT.map(([to, l, I]) => <SideLink key={to} to={to} label={l} Icon={I} onClick={close} />)}
      <SideLink to="/feedback" label="Feedback" Icon={MessageSquareHeart} onClick={close} />
      <InstallButton className="flex w-full items-center gap-3 rounded-xl px-3 h-10 text-[14px] font-medium text-gold hover:bg-card2" />
      {isAdmin && <SideLink to="/admin" label="Admin" Icon={LayoutDashboard} onClick={close} />}
      {isAdmin && <SideLink to="/admin-guide" label="Admin guide" Icon={BookOpen} onClick={close} />}
      {isAdmin && <SideLink to="/celebrations" label="Birthdays & anniversaries" Icon={Cake} onClick={close} />}
      {isAdmin && <SideLink to="/match-room" label="Match Room (testing)" Icon={Gavel} onClick={close} />}
      {isAdmin && <SideLink to="/manage" label="Management" Icon={Settings} onClick={close} />}
      {isAdmin && <SideLink to="/studio" label="Creative Studio" Icon={Wand2} onClick={close} />}
      {isAdmin && <SideLink to="/milestones" label="Milestones" Icon={Medal} onClick={close} />}
      {isAdmin && <SideLink to="/trade" label="Trade window" Icon={Repeat} onClick={close} />}
      {isAdmin && <SideLink to="/periods" label="Monthly & yearly stats" Icon={CalendarCheck} onClick={close} />}
      {!isAdmin && profile?.role === 'team_owner' && <SideLink to="/manage" label="Team management" Icon={Shield} onClick={close} />}
    </>
  );

  return (
    <div className="min-h-[100dvh]">
      <Welcome />
      <Campaigns />
      <QuizRatePopup />
      <AdminPending />
      <PushNudge />
      <LinkNudge />
      <PlayerGate />
      {/* top bar */}
      <header className="pt-safe sticky top-0 z-40 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-2 px-3 sm:px-5">
          <button className="grid h-10 w-10 place-items-center rounded-xl text-sub hover:bg-card2 lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Menu size={21} /></button>
          <Link to="/" className="flex items-center gap-2.5 mr-auto">
            <span className="relative shrink-0"><img src={LOGO} alt="" className="h-9 w-9 rounded-xl ring-1 ring-gold/40" />
              {Date.now() < Date.parse('2027-01-01T23:59:59+04:00') && <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border border-white bg-[#bef24a] px-1 text-[9px] font-black leading-[13px] text-[#061230]" title="Happy New Year 2027">2027</span>}</span>
            <span className="leading-none"><span className="hidden font-disp text-[22px] font-extrabold tracking-wide min-[400px]:block">LCL</span><span className="hidden text-[10px] font-semibold uppercase tracking-[.2em] text-mute sm:block">Legendary Cricket League</span></span>
          </Link>
          <Link to="/search" className="hidden md:flex h-10 w-72 items-center gap-2 rounded-xl border border-line bg-card2 px-3 text-[13px] text-mute hover:border-gold/50"><Search size={16} />Search players, teams, matches…<kbd className="ml-auto rounded border border-line px-1.5 text-[10px]">/</kbd></Link>
          <Link to="/search" className="grid h-10 w-10 place-items-center rounded-xl text-sub hover:bg-card2 md:hidden" aria-label="Search"><Search size={20} /></Link>
          
          <span id="hdr-admin" className="contents" />
          <GoldChip />
          <button onClick={toggle} className="hidden h-10 w-10 place-items-center rounded-xl text-sub hover:bg-card2 sm:grid" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
          <NotifBell unread={unread} />
          <Link to="/profile" className="ml-1 hidden sm:block" aria-label="Your profile"><Avatar src={photo} name={profile?.full_name || 'You'} size={36} /></Link>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1440px]">
        {/* desktop sidebar */}
        <aside className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-line/70 px-3 py-4 lg:block no-scrollbar">
          <nav className="space-y-0.5" aria-label="Main">{navList()}</nav>
          <button onClick={signOut} className="mt-4 flex w-full items-center gap-3 rounded-xl px-3 h-10 text-[14px] font-medium text-mute hover:bg-card2 hover:text-red"><LogOut size={18} />Sign out</button>
        </aside>
        <main className="min-w-0 flex-1 px-3 pb-28 pt-4 sm:px-5 lg:pb-10">
          <LiveBar /><div key={loc.pathname} className="page-enter mx-auto max-w-[1160px]"><FirstLoad /><ErrorBoundary><Suspense fallback={<Loading />}><MaintGate><LiveGate><Outlet /></LiveGate></MaintGate></Suspense><RankAlertRunner /></ErrorBoundary></div>
        </main>
      </div>

      {/* mobile drawer */}
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMenu(false)} />
          <div className="absolute inset-y-0 left-0 w-[84%] max-w-[320px] overflow-y-auto bg-bg p-3 pt-[calc(var(--sat)+0.75rem)] shadow-glass page-enter">
            <div className="mb-2 flex items-center justify-between px-1">
              <div className="flex items-center gap-2.5"><Avatar src={photo} name={profile?.full_name || 'You'} size={40} /><div className="leading-tight"><div className="font-semibold">{profile?.full_name || 'LCL fan'}</div><div className="text-[12px] text-mute">{isAdmin ? ((profile as any)?.head_admin ? 'Head admin' : 'Administrator') : 'Member'}{me ? ` · ${me.name}` : ''}</div></div></div>
              <button className="grid h-10 w-10 place-items-center rounded-xl text-sub hover:bg-card2" onClick={() => setMenu(false)} aria-label="Close menu"><X size={20} /></button>
            </div>
            <nav className="space-y-0.5">{navList(() => setMenu(false))}</nav>
            <button onClick={signOut} className="mt-3 flex w-full items-center gap-3 rounded-xl px-3 h-10 text-[14px] font-medium text-red hover:bg-card2"><LogOut size={18} />Sign out</button>
          </div>
        </div>
      )}

      {/* mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-bg/90 backdrop-blur-xl lg:hidden pb-safe" aria-label="Quick">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {BOTTOM.map(([to, l, I]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${isActive ? 'text-gold' : 'text-mute'}`}>
              {({ isActive }) => <>
                {isActive && <span className="absolute top-0 h-[3px] w-10 rounded-b-full bg-gold" />}
                <span className="relative"><I size={21} /></span>{tr(l, lang)}
              </>}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
