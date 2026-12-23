import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { DataProvider, useData } from './lib/data';
import Shell from './layout/Shell';
import Login from './pages/Login';
import Home from './pages/Home';
import Matches, { Live, MatchDetail } from './pages/Matches';
import Players, { PlayerProfile } from './pages/Players';
import Teams, { TeamProfile } from './pages/Teams';
import Tournaments, { TournamentPage } from './pages/Tournaments';
import Rankings, { Stats, Records } from './pages/Rankings';
import { Admin, Notifications, Profile, Rules, SearchPage, Settings } from './pages/Account';
import News from './pages/News';
import Awards from './pages/Awards';
import Week from './pages/Week';
import Play from './pages/Play';
import Fantasy from './pages/Fantasy';
import Top4 from './pages/Top4';
import Feedback from './pages/Feedback';
import Manage from './pages/Manage';
import Today from './pages/Today';
import Finale from './pages/Finale';
import Compare from './pages/Compare';
import { LOGO, Empty, Loading } from './components/ui';
const Studio = lazy(() => import('./studio/Studio'));   // loaded only when someone opens the studio

function Splash({ text = 'Loading the league…' }: { text?: string }) {
  return <div className="grid min-h-[100dvh] place-items-center bg-[#071426] text-white"><div className="flex flex-col items-center gap-4"><img src={LOGO} alt="" className="h-20 w-20 animate-pulse rounded-2xl ring-2 ring-gold/50" /><div className="text-[13px] text-white/60">{text}</div></div></div>;
}
function DataError() { const { error } = useData(); return error ? <div className="fixed inset-x-3 bottom-20 z-50 rounded-xl border border-red/40 bg-red/15 p-3 text-[13px] text-ink backdrop-blur lg:bottom-4">Couldn’t load the cricket data ({error}). Check your connection and reload.</div> : null; }

function Gate() {
  const { ready, session, recovery } = useAuth();
  const loc = useLocation();
  if (!ready) return <Splash text="Checking your sign-in…" />;
  if (!session || recovery) return <Login key={recovery ? 'reset' : 'login'} />;
  if (loc.pathname === '/reset') return <Navigate to="/" replace />;
  return (
    <DataProvider>
      <DataError />
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="live" element={<Live />} />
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
          <Route path="week" element={<Week />} />
          <Route path="play" element={<Play />} />
          <Route path="fantasy" element={<Fantasy />} />
          <Route path="top4" element={<Top4 />} />
          <Route path="feedback" element={<Feedback />} />
          <Route path="manage" element={<Manage />} />
          <Route path="today" element={<Today />} />
          <Route path="finale" element={<Finale />} />
          <Route path="compare" element={<Compare />} />
          <Route path="studio" element={<Suspense fallback={<Loading />}><Studio /></Suspense>} />
          <Route path="studio/:id" element={<Suspense fallback={<Loading />}><Studio /></Suspense>} />
          <Route path="*" element={<Empty title="Page not found" icon="🧭">Use the menu to find your way.</Empty>} />
        </Route>
      </Routes>
    </DataProvider>
  );
}

export default function App() {
  return <HashRouter><AuthProvider><Gate /></AuthProvider></HashRouter>;
}
