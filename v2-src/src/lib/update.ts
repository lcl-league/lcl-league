// Newer website published while this page was open (an installed app can stay open for days):
// reload at the next quiet moment — when the member switches page or comes back to the app.
declare const __BUILD__: string;
let newer = false;
async function check() {
  if (newer || import.meta.env.DEV) return;
  try { const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; const j = await r.json(); if (j && j.v && String(j.v) !== String(__BUILD__)) newer = true; } catch { /* offline */ }
}
export function startUpdateCheck() {
  check(); setInterval(check, 5 * 60e3);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (newer) location.reload(); else check(); } });
}
// called on every page change: reload into the new version instead of showing the old one
export function reloadIfNewer() { if (newer) { newer = false; location.reload(); } }
