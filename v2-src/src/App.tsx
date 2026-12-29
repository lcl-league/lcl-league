import { lazyR } from './lib/lazy';
import ErrorBoundary from './components/ErrorBoundary';
import { Suspense, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { DataProvider, useData } from './lib/data';
import Shell from './layout/Shell';
import Login from './pages/Login';
import Home from './pages/Home';
import Matches, { MatchDetail } from './pages/Matches';
const Players = lazyR(() => import('./pages/Players'));
const PlayerProfile = lazyR(() => import('./pages/Players').then(m => ({ default: m.PlayerProfile })));
const Teams = lazyR(() => import('./pages/Teams'));
const TeamProfile = lazyR(() => import('./pages/Teams').then(m => ({ default: m.TeamProfile })));
const Tournaments = lazyR(() => import('./pages/Tournaments'));
const TournamentPage = lazyR(() => import('./pages/Tournaments').then(m => ({ default: m.TournamentPage })));
const Rankings = lazyR(() => import('./pages/Rankings'));
const Stats = lazyR(() => import('./pages/Rankings').then(m => ({ default: m.Stats })));
const Records = lazyR(() => import('./pages/Rankings').then(m => ({ default: m.Records })));
const Admin = lazyR(() => import('./pages/Account').then(m => ({ default: m.Admin })));
const Notifications = lazyR(() => import('./pages/Account').then(m => ({ default: m.Notifications })));
const Profile = lazyR(() => import('./pages/Account').then(m => ({ default: m.Profile })));
const Rules = lazyR(() => import('./pages/Account').then(m => ({ default: m.Rules })));
const SearchPage = lazyR(() => import('./pages/Account').then(m => ({ default: m.SearchPage })));
const Settings = lazyR(() => import('./pages/Account').then(m => ({ default: m.Settings })));
const News = lazyR(() => import('./pages/News'));
const Awards = lazyR(() => import('./pages/Awards'));
const Wrapped = lazyR(() => import('./pages/Wrapped'));
const MatchRoom = lazyR(() => import('./pages/MatchRoom'));
const Week = lazyR(() => import('./pages/Week'));
const Play = lazyR(() => import('./pages/Play'));
const Fantasy = lazyR(() => import('./pages/Fantasy'));
const Top4 = lazyR(() => import('./pages/Top4'));
const Family = lazyR(() => import('./pages/Family'));
const Quiz = lazyR(() => import('./pages/Quiz'));
const Milestones = lazyR(() => import('./pages/Milestones'));
const Legacy = lazyR(() => import('./pages/Legacy'));
const IntlYears = lazyR(() => import('./pages/IntlYears'));
const Trade = lazyR(() => import('./pages/Trade'));
const Periods = lazyR(() => import('./pages/Periods'));
const Feedback = lazyR(() => import('./pages/Feedback'));
const Manage = lazyR(() => import('./pages/Manage'));
import Today from './pages/Today';
const Finale = lazyR(() => import('./pages/Finale'));
const Compare = lazyR(() => import('./pages/Compare'));
const Grounds = lazyR(() => import('./pages/Grounds'));
const Calendar = lazyR(() => import('./pages/Calendar'));
const HallOfFame = lazyR(() => import('./components/Legacy'));
const Spend = lazyR(() => import('./pages/Spend'));
const MyTeam = lazyR(() => import('./pages/MyTeam'));
const Leagues = lazyR(() => import('./pages/Leagues'));
const Streaks = lazyR(() => import('./components/Insights').then(m => ({ default: m.StreaksPage })));
const ArenaPage = lazyR(() => import('./pages/Arena'));
const ArenaChallengePage = lazyR(() => import('./pages/Arena').then(m => ({ default: m.ArenaChallenge })));
const Ducks = lazyR(() => import('./components/Insights').then(m => ({ default: m.DucksPage })));
const Trophies = lazyR(() => import('./components/Insights').then(m => ({ default: m.TrophiesPage })));
const WhatsNew = lazyR(() => import('./pages/Guide').then(m => ({ default: m.WhatsNew })));
const Celebrations = lazyR(() => import('./pages/Celebrations'));
const AdminGuide = lazyR(() => import('./pages/Guide').then(m => ({ default: m.AdminGuide })));
const Cabinet = lazyR(() => import('./pages/Cabinet'));
const SeasonGuide = lazyR(() => import('./pages/SeasonGuide'));
const Captains = lazyR(() => import('./pages/Week24').then(m => ({ default: m.Captains })));
const Umpires = lazyR(() => import('./pages/Week24').then(m => ({ default: m.Umpires })));
const MilestoneWatch = lazyR(() => import('./pages/Week24').then(m => ({ default: m.MilestoneWatch })));
const PlayoffPicks = lazyR(() => import('./pages/Week24').then(m => ({ default: m.PlayoffPicks })));
const RankingsHow = lazyR(() => import('./components/Insights').then(m => ({ default: m.RankingsHow })));
const GroundPage = lazyR(() => import('./pages/Grounds').then(m => ({ default: m.GroundPage })));
const Values = lazyR(() => import('./pages/Values'));
const AuctionCenter = lazyR(() => import('./pages/AuctionCenter'));
const AuctionNew = lazyR(() => import('./pages/AuctionCenter').then(m => ({ default: m.AuctionNew })));
const AuctionRoom = lazyR(() => import('./pages/AuctionRoom'));
const AuctionTraining = lazyR(() => import('./pages/AuctionTraining'));
import { LOGO, Empty, Loading } from './components/ui';
import { BlackDayScreen, blackDayPassed } from './components/BlackDay';
import { blackDayToday } from './lib/memorial';
const Studio = lazyR(() => import('./studio/Studio'));   // loaded only when someone opens the studio

function Splash({ text = 'Loading the league…' }: { text?: string }) {
  return <div className="grid min-h-[100dvh] place-items-center bg-[#071426] text-white"><div className="flex flex-col items-center gap-4"><img src={LOGO} alt="" className="h-20 w-20 animate-pulse rounded-2xl ring-2 ring-gold/50" /><div className="text-[13px] text-white/60">{text}</div></div></div>;
}
function DataError() { const { error } = useData(); return error ? <div className="fixed inset-x-3 bottom-20 z-50 rounded-xl border border-red/40 bg-red/15 p-3 text-[13px] text-ink backdrop-blur lg:bottom-4">Couldn’t load the cricket data ({error}). Check your connection and reload.</div> : null; }

function Gate() {
  const { ready, session, recovery, isAdmin } = useAuth();
  const loc = useLocation();
  if (blackDayToday() && !(isAdmin && blackDayPassed())) return <BlackDayScreen admin={isAdmin} />;   // 22 August: the whole site is on hold
  if (!ready) return <Splash text="Checking your sign-in…" />;
  if (!session || recovery) return <Login key={recovery ? 'reset' : 'login'} />;
  if (loc.pathname === '/reset') return <Navigate to="/" replace />;
  return (
    <DataProvider>
      <DataError />
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="live" element={<Navigate to="/matches?view=pending" replace />} />
          <Route path="matches" element={<Matches />} />
          <Route path="matches/:id" element={<MatchDetail />} />
          <Route path="players" element={<Players />} />
          <Route path="players/:slug" element={<PlayerProfile />} />
          <Route path="teams" element={<Teams />} />
          <Route path="teams/:id" element={<TeamProfile />} />
          <Route path="tournaments" element={<Tournaments />} />
          <Route path="tournaments/:key" element={<TournamentPage />} />
          <Route path="rankings" element={<Rankings />} />
          <Route path="stats" element={<Stats />} />
          <Route path="records" element={<Records />} />
          <Route path="news" element={<News />} />
          <Route path="rules" element={<Rules />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="admin" element={<Admin />} />
          <Route path="awards" element={<Awards />} />
          <Route path="wrapped" element={<Wrapped />} />
          <Route path="match-room" element={<MatchRoom />} />
          <Route path="match-room/:id" element={<MatchRoom />} />
          <Route path="week" element={<Week />} />
          <Route path="play" element={<Play />} />
          <Route path="fantasy" element={<Fantasy />} />
          <Route path="top4" element={<Top4 />} />
          <Route path="family" element={<Family />} />
          <Route path="quiz" element={<Quiz />} />
          <Route path="milestones" element={<AdminOnly><Milestones /></AdminOnly>} />
          <Route path="trade" element={<Trade />} />
          <Route path="legacy" element={<Legacy />} />
          <Route path="international-years" element={<IntlYears />} />
          <Route path="periods" element={<AdminOnly><Periods /></AdminOnly>} />
          <Route path="feedback" element={<Feedback />} />
          <Route path="manage" element={<Manage />} />
          <Route path="today" element={<Today />} />
          <Route path="finale" element={<Finale />} />
          <Route path="values" element={<Values />} />
          <Route path="auction" element={<Values />} />
          <Route path="auction-center" element={<AuctionCenter />} />
          <Route path="auction-center/new" element={<AuctionNew />} />
          <Route path="auction-center/training" element={<AuctionTraining />} />
          <Route path="auction-center/:id" element={<AuctionRoom />} />
          <Route path="compare" element={<Compare />} />
          <Route path="grounds" element={<Grounds />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="hall-of-fame" element={<HallOfFame />} />
          <Route path="spend" element={<Spend />} />
          <Route path="my-team" element={<MyTeam />} />
          <Route path="leagues" element={<Leagues />} />
          <Route path="streaks" element={<Streaks />} />
          <Route path="ducks" element={<Ducks />} />
          <Route path="arena" element={<ArenaPage />} />
          <Route path="arena/c/:id" element={<ArenaChallengePage />} />
          <Route path="trophies" element={<Trophies />} />
          <Route path="rankings/how" element={<RankingsHow />} />
          <Route path="captains" element={<Captains />} />
          <Route path="season-guide" element={<SeasonGuide />} />
          <Route path="trophy-cabinets" element={<Cabinet />} />
          <Route path="whats-new" element={<WhatsNew />} />
          <Route path="admin-guide" element={<AdminGuide />} />
          <Route path="celebrations" element={<Celebrations />} />
          <Route path="umpires" element={<Umpires />} />
          <Route path="milestone-watch" element={<MilestoneWatch />} />
          <Route path="playoff-picks" element={<PlayoffPicks />} />
          <Route path="grounds/:slug" element={<GroundPage />} />
          <Route path="studio" element={<AdminOnly><Suspense fallback={<Loading />}><Studio /></Suspense></AdminOnly>} />
          <Route path="studio/:id" element={<AdminOnly><Suspense fallback={<Loading />}><Studio /></Suspense></AdminOnly>} />
          <Route path="*" element={<Empty title="Page not found" icon="🧭">Use the menu to find your way.</Empty>} />
        </Route>
      </Routes>
    </DataProvider>
  );
}

// Creative Studio and other admin-only pages
function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin, ready } = useAuth();
  if (!ready) return <Loading />;
  return isAdmin ? <>{children}</> : <Empty title="Administrators only" icon="🔒">This page is for LCL administrators.</Empty>;
}

export default function App() {
  return <ErrorBoundary full><HashRouter><AuthProvider><Gate /></AuthProvider></HashRouter></ErrorBoundary>;
}
