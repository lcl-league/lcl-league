import { useEffect, useState } from 'react';
import { sb } from './supabase';

// Quiet hours, fans' Player of the Match, jobs health, backup and mini-leagues (supabase/dec24.sql).
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const ok = <T,>(r: { data: T; error: any }) => { if (r.error) throw new Error(r.error.message); return r.data; };
const missing = (e: any) => /function|schema cache|does not exist|relation/i.test(String(e?.message || e));
const tget = (k: string, d: any) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const tset = (k: string, v: any) => localStorage.setItem(k, JSON.stringify(v));
const call = async <T,>(fn: string, args?: any): Promise<T | undefined> => { const { data, error } = await sb.rpc(fn, args); if (error) { if (missing(error)) return undefined; throw new Error(error.message); } return data as T; };

export type Quiet = { quiet: boolean; q_from: string; q_to: string; tz: string; cap: number | null };
export const quiet = {
  get: (): Promise<Quiet | undefined> => TEST ? Promise.resolve(tget('t.quiet', { quiet: false, q_from: '23:00', q_to: '07:00', tz: 'Asia/Kolkata', cap: null })) : call<Quiet>('my_quiet'),
  async set(q: Quiet) { if (TEST) { tset('t.quiet', q); return; } ok(await sb.rpc('set_quiet', { p_quiet: q.quiet, p_from: q.q_from, p_to: q.q_to, p_tz: q.tz, p_cap: q.cap })); },
};

// fans' Player of the Match
export type Vote = { match_id: string; player: string; votes: number; mine: boolean };
let votesCache: Record<string, Promise<Vote[]>> = {};
export const potm = {
  list(ids: string[]): Promise<Vote[]> { const k = ids.slice().sort().join('|'); if (!k) return Promise.resolve([]);
    if (TEST) return Promise.resolve(tget('t.votes', []).filter((v: Vote) => ids.includes(v.match_id)));
    return votesCache[k] ||= call<Vote[]>('fan_potm', { p_ids: ids }).then(x => x || []).catch(() => []); },
  async vote(match: string, player: string) { votesCache = {};
    if (TEST) { const L: Vote[] = tget('t.votes', []).filter((v: Vote) => !(v.match_id === match && v.mine)); L.push({ match_id: match, player, votes: 1, mine: true }); tset('t.votes', L); return; }
    ok(await sb.rpc('fan_potm_vote', { p_match: match, p_player: player })); },
};
export function useVotes(ids: string[]) { const k = ids.join('|'); const [V, setV] = useState<Vote[]>([]), [n, setN] = useState(0);
  useEffect(() => { let dead = false; potm.list(ids).then(x => !dead && setV(x)); return () => { dead = true; }; }, [k, n]); return { V, reload: () => setN(x => x + 1) }; }

// admins
export const jobs = () => TEST ? Promise.resolve({ jobs: [{ name: 'lcl-notify', schedule: '*/5 * * * *', active: true, last: { start: new Date(Date.now() - 3e5).toISOString(), status: 'succeeded' }, failed24: 0 }, { name: 'lcl-auto-settle', schedule: '*/10 * * * *', active: true, last: { start: new Date(Date.now() - 50 * 6e4).toISOString(), status: 'succeeded' }, failed24: 0 }], settle: { at: new Date().toISOString(), note: 'ok · 0 contest(s) settled' }, pending_push: 0 }) : call<any>('admin_jobs');
export const backup = () => TEST ? Promise.resolve({ made_at: new Date().toISOString(), profiles: [] }) : call<any>('admin_backup');

// mini-leagues
export type League = { id: number; code: string; name: string; mine: boolean; members: { who: string; name: string }[] };
export const leagues = {
  mine: (): Promise<League[] | undefined> => TEST ? Promise.resolve(tget('t.leagues', [])) : call<League[]>('my_leagues'),
  async create(name: string): Promise<string> { if (TEST) { const code = Math.random().toString(36).slice(2, 8).toUpperCase(); tset('t.leagues', [...tget('t.leagues', []), { id: Date.now(), code, name, mine: true, members: [{ who: 't', name: 'You' }, { who: 'u2', name: 'Fasal' }] }]); return code; } return ok(await sb.rpc('league_create', { p_name: name })) as any; },
  async join(code: string): Promise<string> { if (TEST) return 'Test league'; return ok(await sb.rpc('league_join', { p_code: code })) as any; },
  async leave(id: number) { if (TEST) { tset('t.leagues', tget('t.leagues', []).filter((l: League) => l.id !== id)); return; } ok(await sb.rpc('league_leave', { p_id: id })); },
};
