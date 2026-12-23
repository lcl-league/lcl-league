import { lazy, type ComponentType } from 'react';

// lazy() that survives a new deploy: if a page's file has been replaced since this tab opened,
// reload once to get the new version instead of showing a blank page.
const KEY = 'lcl.chunkReload';
export function lazyR<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() => load().then(m => { try { sessionStorage.removeItem(KEY); } catch { /* */ } return m; }).catch(err => {
    let last = 0; try { last = +(sessionStorage.getItem(KEY) || 0); } catch { /* */ }
    if (Date.now() - last > 20000) { try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* */ } location.reload(); return new Promise<{ default: T }>(() => { }); }
    throw err;
  }));
}
