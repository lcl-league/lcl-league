import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { api, sb, type Profile } from './supabase';

type Auth = {
  ready: boolean; session: Session | null; profile: Profile | null; isAdmin: boolean; photo: string | null; recovery: boolean;
  refresh: () => Promise<void>; signOut: () => Promise<void>; clearRecovery: () => void;
};
const AuthCtx = createContext<Auth>(null as unknown as Auth);
export const useAuth = () => useContext(AuthCtx);

// The address may carry a sign-in or password-reset link from Supabase; remember it before the router reads the address
export const BOOT_RECOVERY = /type=recovery/.test(location.hash) || (() => { try { return Date.now() - +(localStorage.getItem('lcl.recoverAt') || 0) < 36e5 && /access_token/.test(location.hash); } catch { return false; } })();
export const BOOT_TOKENS = /access_token=|error_description=/.test(location.hash);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(BOOT_RECOVERY);

  const load = useCallback(async (s: Session | null) => {
    setSession(s);
    if (!s) { setProfile(null); setPhoto(null); return; }
    try {
      const p = await api.profile(); setProfile(p); setPhoto(await api.photoUrl(p?.photo_path));
      // admins are never blocked by maintenance (same flag the games page sets)
      if (p?.role === 'admin') { try { localStorage.setItem('lcl-admin', '1'); } catch { /* */ } window.dispatchEvent(new Event('lcl-admin')); }
    } catch { /* profile is optional for browsing */ }
  }, []);

  useEffect(() => {
    // local screenshot builds only (VITE_TEST_AUTH=1); never set for the published site
    if (import.meta.env.VITE_TEST_AUTH === '1') { const q = new URLSearchParams(location.search); if (q.get('out') !== '1') { const fan = q.get('fan') === '1'; setSession({ user: { id: 't', email: fan ? 'm971501234567@members.lcl-league.netlify.app' : 'test@example.com' } } as any); setProfile({ id: 't', full_name: fan ? 'Vipin' : 'Fahad Hameed', mobile: fan ? '+971 50 123 4567' : '+971500000000', role: fan ? 'user' : 'admin', team: null, photo_path: null, head_admin: !fan } as any); } setReady(true); return; }
    let alive = true;
    api.session().then(async (s) => { if (!alive) return; await load(s); setReady(true); });   // (never waits for ever: see lib/supabase.ts)
    const { data: sub } = sb.auth.onAuthStateChange((ev, s) => {
      if (ev === 'PASSWORD_RECOVERY') setRecovery(true);
      if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT' || ev === 'USER_UPDATED') setTimeout(() => load(s), 0);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [load]);

  const value: Auth = {
    ready, session, profile, photo, recovery,
    isAdmin: profile?.role === 'admin',
    refresh: async () => load(await api.session()),
    signOut: async () => { await api.logout(); await load(null); },
    clearRecovery: () => { setRecovery(false); try { localStorage.setItem('lcl.recoverAt', '0'); } catch { /* */ } }
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
