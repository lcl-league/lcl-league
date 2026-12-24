import React from 'react';
import ReactDOM from 'react-dom/client';
import { startUpdateCheck } from './lib/update';
import './index.css';
import App from './App';
import { sb } from './lib/supabase';
import { BOOT_RECOVERY, BOOT_TOKENS } from './lib/auth';

// Links from the old website (#p-name, #team-gt, #t-key, #m-id, #matches …) open the same page here
(() => {
  const h = decodeURIComponent((location.hash || '').slice(1));
  if (!h || h.startsWith('/') || /access_token=|error_description=/.test(h)) return;
  let r = '/';
  if (/^p-/.test(h)) r = '/players/' + h.slice(2); else if (/^team-/.test(h)) r = '/teams/' + h.slice(5);
  else if (/^t-/.test(h)) r = '/tournaments/' + h.slice(2); else if (/^m-/.test(h)) r = '/matches/' + encodeURIComponent(h.slice(2));
  else { const m: Record<string, string> = { matches: 'matches', live: 'matches', tournaments: 'tournaments', teams: 'teams', players: 'players', rankings: 'rankings', stats: 'stats', records: 'records', news: 'news', rules: 'rules', milestones: 'records' }; if (m[h]) r = '/' + m[h]; }
  history.replaceState(null, '', location.pathname + location.search + '#' + r);
})();
// A sign-in or reset link puts tokens in the address; let Supabase read them before the router uses the address
(async () => {
  if (BOOT_TOKENS) { await sb.auth.getSession(); history.replaceState(null, '', location.pathname + (BOOT_RECOVERY ? '#/reset' : '#/')); }
  startUpdateCheck();
  ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
})();
