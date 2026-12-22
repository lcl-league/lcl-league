import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { sb } from './lib/supabase';
import { BOOT_RECOVERY, BOOT_TOKENS } from './lib/auth';

// A sign-in or reset link puts tokens in the address; let Supabase read them before the router uses the address
(async () => {
  if (BOOT_TOKENS) { await sb.auth.getSession(); history.replaceState(null, '', location.pathname + (BOOT_RECOVERY ? '#/reset' : '#/')); }
  ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
})();
