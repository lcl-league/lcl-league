// My Creations: editable poster projects saved in the browser (IndexedDB) on this device.
import type { Project } from './model';

const DB = 'lcl-studio', ST = 'projects';
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => { const t = db.transaction(ST, mode); const q = fn(t.objectStore(ST)); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
export const store = {
  list: async (): Promise<Project[]> => ((await tx('readonly', s => s.getAll())) as Project[]).sort((a, b) => b.updated - a.updated),
  get: (id: string) => tx('readonly', s => s.get(id)) as Promise<Project | undefined>,
  put: (p: Project) => tx('readwrite', s => s.put({ ...p, updated: Date.now() })),
  del: (id: string) => tx('readwrite', s => s.delete(id))
};
// favourite design styles
const FAV = 'lcl.studio.fav';
export const favs = {
  get: (): string[] => { try { return JSON.parse(localStorage.getItem(FAV) || '[]'); } catch { return []; } },
  toggle(id: string) { const f = favs.get(); const n = f.includes(id) ? f.filter(x => x !== id) : [...f, id]; try { localStorage.setItem(FAV, JSON.stringify(n)); } catch { /* */ } return n; }
};
// last-used free-text fields (venue)
export const lastUsed = {
  get: (k: string, d = '') => { try { return localStorage.getItem('lcl.studio.' + k) ?? d; } catch { return d; } },
  set: (k: string, v: string) => { try { localStorage.setItem('lcl.studio.' + k, v); } catch { /* */ } }
};
