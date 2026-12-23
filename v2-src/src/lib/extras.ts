import { useEffect, useState } from 'react';
import { sb } from './supabase';

// Sponsors, match photos, season locks and next-season info (supabase/dec23_extras.sql).
// Images live in the private "lcl-media" bucket: only signed-in members can see them.
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const B = 'lcl-media';
const ok = <T,>(r: { data: T; error: any }) => { if (r.error) throw new Error(r.error.message); return r.data; };
const missing = (e: any) => /function|schema cache|does not exist|relation/i.test(String(e?.message || e));
const tget = (k: string, d: any) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const tset = (k: string, v: any) => localStorage.setItem(k, JSON.stringify(v));

export type Sponsor = { id: number; name: string; logo_path: string | null; link: string | null; spots: string[]; active?: boolean; starts_on?: string | null; ends_on?: string | null; sort?: number };
export type Photo = { id: number; path: string; caption: string | null; created_at: string };
export type Lock = { tour_key: string; name: string; raws: string[]; matches: number; locked_at: string };
export type SiteInfo = { next_season_on: string | null; next_season_note: string | null };
export const SPOTS: [string, string][] = [['posters', 'Match posters'], ['auction', 'Auction TV screen'], ['quiz', 'Quiz Night'], ['home', 'Home page']];

// ---------- images ----------
const urlCache = new Map<string, { u: string; t: number }>();
export async function mediaUrls(paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}, need: string[] = [];
  for (const p of paths) { if (!p) continue; if (TEST || /^data:/.test(p)) { out[p] = tget('t.media', {})[p] || p; continue; } const c = urlCache.get(p); if (c && Date.now() - c.t < 50 * 6e4) out[p] = c.u; else need.push(p); }
  if (need.length) { const { data } = await sb.storage.from(B).createSignedUrls(need, 3600); (data || []).forEach((x: any) => { if (x.signedUrl && x.path) { out[x.path] = x.signedUrl; urlCache.set(x.path, { u: x.signedUrl, t: Date.now() }); } }); }
  return out;
}
export function useMediaUrls(paths: (string | null | undefined)[]) {
  const key = paths.filter(Boolean).join('|'); const [u, setU] = useState<Record<string, string>>({});
  useEffect(() => { let dead = false; if (!key) { setU({}); return; } mediaUrls(key.split('|')).then(x => !dead && setU(x)).catch(() => { }); return () => { dead = true; }; }, [key]);
  return u;
}
// shrink a picture in the browser before upload (keeps PNG transparency for logos)
async function shrink(file: File, max: number, png: boolean): Promise<Blob> {
  const img = await createImageBitmap(file); const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return await new Promise<Blob>((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not read this picture.')), png ? 'image/png' : 'image/jpeg', .86));
}
const rid = () => Date.now() + '-' + Math.random().toString(36).slice(2, 8);
async function upload(folder: 'sponsors' | 'matches', file: File): Promise<string> {
  if (!/^image\//.test(file.type)) throw new Error('Please choose a picture (JPG or PNG).');
  const png = folder === 'sponsors' && /png|webp/.test(file.type);
  const blob = await shrink(file, folder === 'sponsors' ? 600 : 1600, png);
  const path = `${folder}/${rid()}.${png ? 'png' : 'jpg'}`;
  if (TEST) { const d: string = await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(blob); }); tset('t.media', { ...tget('t.media', {}), [path]: d }); return path; }
  ok(await sb.storage.from(B).upload(path, blob, { contentType: png ? 'image/png' : 'image/jpeg', upsert: false }));
  return path;
}
const removeFile = (p?: string | null) => { if (p && !TEST) sb.storage.from(B).remove([p]).catch(() => { }); };

// ---------- sponsors ----------
let active: Promise<Sponsor[]> | null = null;
export const sponsors = {
  active(): Promise<Sponsor[]> {
    if (TEST) return Promise.resolve(tget('t.sponsors', []).filter((s: Sponsor) => s.active !== false));
    return active ||= (async () => { const { data, error } = await sb.rpc('sponsors_active'); if (error) { active = null; return []; } return (data as Sponsor[]) || []; })();
  },
  async all(): Promise<Sponsor[] | undefined> { if (TEST) return tget('t.sponsors', []); const { data, error } = await sb.rpc('admin_sponsors'); if (error) { if (missing(error)) return undefined; throw new Error(error.message); } return data as Sponsor[]; },
  logo: (f: File) => upload('sponsors', f),
  async save(s: Partial<Sponsor>) { active = null; if (TEST) { const L: Sponsor[] = tget('t.sponsors', []); const id = s.id || Date.now(); tset('t.sponsors', [...L.filter(x => x.id !== id), { ...s, id } as Sponsor]); return id; } return ok(await sb.rpc('admin_sponsor_save', { p: s })) as number; },
  async remove(id: number) { active = null; if (TEST) { tset('t.sponsors', tget('t.sponsors', []).filter((x: Sponsor) => x.id !== id)); return; } removeFile(ok(await sb.rpc('admin_sponsor_delete', { p_id: id })) as any); },
};
export function useSponsors(spot: string) {
  const [L, setL] = useState<Sponsor[]>([]);
  useEffect(() => { let dead = false; sponsors.active().then(x => !dead && setL(x.filter(s => s.spots?.includes(spot) && s.logo_path))).catch(() => { }); return () => { dead = true; }; }, [spot]);
  return L;
}
// logos as data URLs for canvas posters (signed links expire; saved posters must keep working)
export async function sponsorLogosData(spot: string): Promise<string[]> {
  const L = (await sponsors.active()).filter(s => s.spots?.includes(spot) && s.logo_path); if (!L.length) return [];
  const U = await mediaUrls(L.map(s => s.logo_path!)); const out: string[] = [];
  for (const s of L) { const u = U[s.logo_path!]; if (!u) continue; if (/^data:/.test(u)) { out.push(u); continue; }
    try { const b = await (await fetch(u)).blob(); out.push(await new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(b); })); } catch { /* skip */ } }
  return out;
}

// ---------- match photos ----------
let counts: Promise<Record<string, number>> | null = null;
export const photos = {
  async list(match: string): Promise<Photo[] | undefined> { if (TEST) return tget('t.ph.' + match, []); const { data, error } = await sb.rpc('match_photos', { p_match: match }); if (error) { if (missing(error)) return undefined; throw new Error(error.message); } return data as Photo[]; },
  counts(): Promise<Record<string, number>> {
    if (TEST) { const o: Record<string, number> = {}; Object.keys(localStorage).filter(k => k.startsWith('t.ph.')).forEach(k => { o[k.slice(5)] = tget(k, []).length; }); return Promise.resolve(o); }
    return counts ||= (async () => { const { data } = await sb.rpc('match_photo_counts'); const o: Record<string, number> = {}; (data as any[] || []).forEach(r => { o[r.match_id] = r.n; }); return o; })();
  },
  async add(match: string, file: File, caption: string) {
    counts = null; const path = await upload('matches', file);
    if (TEST) { const L = tget('t.ph.' + match, []); tset('t.ph.' + match, [...L, { id: Date.now(), path, caption: caption || null, created_at: new Date().toISOString() }]); return; }
    try { ok(await sb.rpc('admin_match_photo_add', { p_match: match, p_path: path, p_caption: caption || null })); } catch (e) { removeFile(path); throw e; }
  },
  async remove(match: string, id: number) { counts = null; if (TEST) { tset('t.ph.' + match, tget('t.ph.' + match, []).filter((x: Photo) => x.id !== id)); return; } removeFile(ok(await sb.rpc('admin_match_photo_remove', { p_id: id })) as any); },
};

// ---------- season locks ----------
export const locks = {
  async list(): Promise<Lock[]> { if (TEST) return tget('t.locks', []); const { data, error } = await sb.rpc('season_locks'); return error ? [] : (data as Lock[]) || []; },
  async lock(key: string, name: string, raws: string[], n: number) { if (TEST) { tset('t.locks', [...tget('t.locks', []), { tour_key: key, name, raws, matches: n, locked_at: new Date().toISOString() }]); return; } ok(await sb.rpc('admin_season_lock', { p_key: key, p_name: name, p_raws: raws, p_matches: n })); },
  async unlock(key: string) { if (TEST) { tset('t.locks', tget('t.locks', []).filter((x: Lock) => x.tour_key !== key)); return; } ok(await sb.rpc('admin_season_unlock', { p_key: key })); },
};
export function useLocks() { const [L, setL] = useState<Lock[] | null>(null); const load = () => locks.list().then(setL).catch(() => setL([])); useEffect(() => { load(); }, []); return { L, load }; }

// ---------- next season ----------
export const site = {
  async get(): Promise<SiteInfo | null> { if (TEST) return tget('t.site', { next_season_on: null, next_season_note: null }); const { data, error } = await sb.rpc('site_info'); return error ? null : (data as SiteInfo) || null; },
  async set(d: string | null, note: string) { if (TEST) { tset('t.site', { next_season_on: d, next_season_note: note || null }); return; } ok(await sb.rpc('admin_site_info_set', { p_date: d, p_note: note })); },
};
