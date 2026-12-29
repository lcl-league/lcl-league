import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../lib/auth';
import { sb } from '../lib/supabase';
import { PlayerLinkCard, useMyLink } from './PlayerLink';
import { LOGO } from './ui';

// After sign-in: "Are you an LCL player?" (asked once — supabase/player_gate.sql).
// Players must link their player profile before using the website (a request waiting for admin approval is enough);
// fans go straight in. Admins and team owners are never asked.
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
export default function PlayerGate() {
  const { session, profile, isAdmin, refresh, signOut } = useAuth();
  const { link, ready } = useMyLink();
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [local, setLocal] = useState<boolean | null>(() => { if (!TEST) return null; const v = localStorage.getItem('t.lclplayer'); return v == null ? null : v === '1'; });
  if (!session || !profile || isAdmin || profile.role === 'team_owner') return null;
  const ans: boolean | null | undefined = TEST && !new URLSearchParams(location.search).has('gate') ? false : TEST ? local : (profile as any).lcl_player;
  if (ans === undefined || ans === false) return null;                              // not set up on the server yet, or a fan
  if (ans === true && (!ready || link === undefined || (link && link.status !== 'rejected'))) return null;   // linked / waiting for approval
  const answer = async (yes: boolean) => {
    setBusy(true); setErr('');
    try {
      if (TEST) { localStorage.setItem('t.lclplayer', yes ? '1' : '0'); setLocal(yes); }
      else { const r = await sb.rpc('set_lcl_player', { p_yes: yes }); if (r.error) throw r.error; await refresh(); }
    } catch (e: any) { setErr(e.message || 'Something went wrong — please try again.'); } finally { setBusy(false); }
  };
  return createPortal(<div className="pt-safe fixed inset-0 z-[96] overflow-y-auto bg-bg" role="dialog" aria-modal="true" aria-labelledby="pg-title">
    <div className="mx-auto max-w-lg space-y-4 px-4 py-8">
      <div className="text-center"><img src={LOGO} alt="" className="mx-auto h-20 w-20 rounded-2xl" />
        <h1 id="pg-title" className="mt-3 font-disp text-[30px] font-bold uppercase leading-tight">{ans == null ? 'Are you an LCL player?' : 'Link your player profile'}</h1>
        <p className="mt-1 text-[14px] text-sub">{ans == null ? 'Have you played in an LCL match (league or international)?' : 'LCL players need to link their account to their player profile to use the website. Type your name below and tap “This is me”.'}</p></div>
      {err && <p className="rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-[13px]">{err}</p>}
      {ans == null ? <div className="space-y-3">
        <button disabled={busy} onClick={() => answer(true)} className="btn-gold w-full !h-14 text-[16px]">🏏 Yes, I’m an LCL player</button>
        <button disabled={busy} onClick={() => answer(false)} className="btn-ghost w-full !h-14 text-[16px]">🙌 No, I’m a fan / supporter</button>
        <p className="text-center text-[12px] text-mute">You answer this once. If you choose wrong, ask an LCL admin to change it.</p>
      </div> : <>
        <PlayerLinkCard />
        <p className="text-center text-[12.5px] text-mute">After you tap “This is me” you can use the website straight away — an admin confirms it later. Can’t find your name? Message an LCL admin.</p>
      </>}
      <button onClick={() => signOut()} className="mx-auto block text-[12.5px] text-mute underline">Sign out</button>
    </div>
  </div>, document.body);
}
