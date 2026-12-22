import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { R } from './root';
import { api } from './supabase';
import { LCL } from '../engine/lcl.js';
import { BRAND_PRESETS } from '../engine/presets.js';

// All cricket data comes from the existing LCL data files, read-only. Nothing here writes to them.
export const DATA = R + 'data/';
export type Model = any; export type Match = any; export type Team = any; export type Player = any; export type Tour = any;

export type Fixture = {
  id: string; date: string; time: string; tournament: string; title: string; a: string; b: string; format?: string; venue?: string; umpire?: string;
  A: Team; B: Team; T: Tour | null; start: Date | null; status: 'upcoming' | 'live' | 'awaiting' | 'done'; result: Match | null;
};

type Ctx = { M: Model | null; s09: any; error: string | null; fixtures: Fixture[]; updated: string | null; celebrations: any[] };
const DataCtx = createContext<Ctx>({ M: null, s09: null, error: null, fixtures: [], updated: null, celebrations: [] });
export const useData = () => useContext(DataCtx);
export const useModel = () => useContext(DataCtx).M as Model;

const getJSON = async (f: string) => { const r = await fetch(DATA + f + '?v=' + Math.floor(Date.now() / 6e4), { cache: 'no-cache' }); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };

// fixture start: the league lists times in India time (IST, UTC+5:30)
export function fixtureStart(f: { date: string; time?: string }): Date | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(f.date || '')) return null;
  const t = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(f.time || ''); let h = 20, mi = 0;
  if (t) { h = +t[1] % 12 + (/pm/i.test(t[3] || 'pm') ? 12 : 0); mi = +(t[2] || 0); }
  return new Date(`${f.date}T${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:00+05:30`);
}

function buildFixtures(M: Model, raw: any[]): Fixture[] {
  const known = new Set(M.matches.flatMap((m: Match) => m.teams));
  const ti = (r: string) => known.has(r) ? LCL.teamInfo(r, M.cfg) : { raw: r, name: r, code: 'TBD', tbd: true };
  const tours = [...M.tours.values()];
  return (raw || []).map(f => {
    const A = ti(f.a), B = ti(f.b);
    const T = tours.find((t: Tour) => t.matches.some((m: Match) => m.tournament === f.tournament)) || (() => { try { return M.tours.get(LCL.tourInfo(f.tournament || '', M.cfg).key) || null; } catch { return null; } })();
    const start = fixtureStart(f);
    const result = (!A.tbd && !B.tbd && /^\d{4}/.test(f.date)) ? M.matches.find((m: Match) => Math.abs(+new Date(m.date.slice(0, 10)) - +new Date(f.date)) <= 864e5 && m._teams.some((t: Team) => t.name === A.name) && m._teams.some((t: Team) => t.name === B.name)) || null : null;
    const now = Date.now();
    // finished more than 4 days ago with no scorecard: treated as past (not "awaiting")
    const status: Fixture['status'] = result ? 'done' : !start || now < +start ? 'upcoming' : now - +start < 2.5 * 36e5 ? 'live' : now - +start < 4 * 864e5 ? 'awaiting' : 'done';
    return { ...f, A, B, T, start, status, result };
  }).sort((x, y) => (x.date + (x.time || '')).localeCompare(y.date + (y.time || '')));
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Ctx>({ M: null, s09: null, error: null, fixtures: [], updated: null, celebrations: [] });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let dead = false;
    (async () => {
      // 1) show the copy saved on this phone at once (if any); 2) when the fresh download arrives, swap it in if it changed
      const w = window as any;
      const net: Promise<string> = w.__lclNet || fetch(DATA + 'league.json?v=' + Math.floor(Date.now() / 6e4), { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('league.json ' + r.status); return r.text(); });
      const extras = Promise.all([getJSON('s09.json').catch(() => null), getJSON('celebrations.json').catch(() => [])]);
      let shown = '';
      const show = async (text: string) => {
        const league = JSON.parse(text); const M = LCL.build(league); const [s09, cel] = await extras;
        if (!dead) { shown = text; setState({ M, s09, error: null, fixtures: buildFixtures(M, league.fixtures), updated: league.updated, celebrations: cel || [] }); }
      };
      try { const saved: string | null = await (w.__lclCache || Promise.resolve(null)); if (saved && !dead) await show(saved); } catch { /* bad saved copy: wait for the download */ }
      try {
        const text = await net;
        if (text !== shown) await show(text);
        try { const c = await caches.open('lcl-data-1'); await c.put(w.__lclKey || new URL(DATA + 'league.json', location.href).href, new Response(text, { headers: { 'content-type': 'application/json' } })); } catch { /* no cache storage */ }
      } catch (e: any) { if (!dead && !shown) setState(s => ({ ...s, error: e.message || 'Could not load the cricket data.' })); }
    })();
    return () => { dead = true; };
  }, []);
  // fan-sent photos and details that an admin has published (Supabase) — laid over the player list
  useEffect(() => {
    if (!state.M) return;
    const M = state.M; let dead = false;
    const run = async () => {
      try {
        const rows = await api.publicPlayers(); if (dead || !rows.length) return;
        const urls = await api.playerPhotoUrls(rows.map(r => r.photo_path).filter(Boolean) as string[]);
        rows.forEach(r => {
          const c = M.cfg.players[r.player_key] || (M.cfg.players[r.player_key] = {});
          const pr = c.profile || (c.profile = {});
          Object.entries(r.info || {}).forEach(([k, v]) => { if (v === '' || v == null) delete pr[k]; else pr[k] = v; });
          if (r.photo_path && urls[r.photo_path]) { c.photo = urls[r.photo_path]; pr.photo = urls[r.photo_path]; }
        });
        if (!dead) setState(s => ({ ...s }));
      } catch { /* published profiles are optional */ }
    };
    run(); window.addEventListener('lcl:pub', run);
    return () => { dead = true; window.removeEventListener('lcl:pub', run); };
  }, [state.M]);
  // re-check fixture status (upcoming → in progress) every minute
  useEffect(() => { const i = setInterval(() => setTick(t => t + 1), 60e3); return () => clearInterval(i); }, []);
  const value = useMemo(() => state.M ? { ...state, fixtures: buildFixtures(state.M, state.M.data.fixtures) } : state, [state, tick]);
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

// ---------- helpers on the model ----------
export { LCL };
export const P = (M: Model, name: string, date?: string) => name ? M.players.get(M.canonKey(name, date)) : null;
export const photoOf = (M: Model, p: Player): string | null => {
  const c = p && M.cfg.players[p.key];
  const ph = c && (c.photo || (c.profile && c.profile.photo));
  return ph ? (/^(https?:|data:)/.test(ph) ? ph : R + ph) : null;
};
export const profileOf = (M: Model, p: Player) => (p && M.cfg.players[p.key] && M.cfg.players[p.key].profile) || null;

const brandKey = (t: Team) => String((t && t.name) || '').toLowerCase().replace(/\s+lcl$/, '').replace(/\s+/g, ' ').trim();
export function brandOf(M: Model | null, t: Team): { c1: string; c2: string; c3: string } {
  if (!t || t.tbd) return { c1: '#334155', c2: '#94a3b8', c3: '#0f172a' };
  const cfg = (M && M.cfg.teams && M.cfg.teams[t.raw]) || {}, pre = (BRAND_PRESETS as any)[brandKey(t)];
  let h = 0; for (const ch of String(t.name || t.code || '')) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return { c1: cfg.color || (pre ? pre[0] : `hsl(${h},62%,38%)`), c2: cfg.color2 || (pre ? pre[1] : `hsl(${(h + 40) % 360},80%,60%)`), c3: cfg.color3 || (pre ? pre[2] : '#0b1f16') };
}

export function teamScore(m: Match, t: Team) {
  const inns = m.innings.filter((i: any) => i._team === t);
  if (!inns.length) return 'Yet to bat';
  return inns.map((i: any) => `${i.total}${i.wkts < 10 ? '/' + i.wkts : ''}`).join(' & ');
}
export function oversOf(m: Match, t: Team) {
  return m.innings.filter((i: any) => i._team === t).map((i: any) => m.format === '100 Ball' ? i.balls + ' b' : i.overs + ' ov').join(' & ');
}
export function resultText(m: Match) {
  const r = m.result || {};
  if (r.type === 'runs' || r.type === 'wickets') return `${m._winner ? m._winner.name : r.winner} won by ${r.innings ? 'an innings and ' : ''}${r.margin} ${r.type === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : (r.margin === 1 ? 'wicket' : 'wickets')}`;
  if (r.type === 'other' && m._winner) return `${m._winner.name} won${r.superOver ? ' (Super Over)' : ''}`;
  if (r.type === 'draw') return 'Match drawn';
  if (r.type === 'tie') return 'Match tied';
  if (r.type === 'nr') return 'No result';
  return m.resultText || 'Result not recorded';
}
export const isLeague = (m: Match) => m._cat === 'Domestic';
// fielding from dismissal text: "c X b Y", "st X b Y", "run out (X)"
export function fieldingOf(M: Model, p: Player) {
  let c = 0, st = 0, ro = 0;
  const me = p.key;
  p.matches.forEach((x: any) => {
    x.m.innings.forEach((inn: any) => {
      if (inn._opp !== x.team) return;   // only innings where his team was fielding
      (inn.batting || []).forEach((e: any) => {
        const d = String(e.dis || '');
        let mm: RegExpExecArray | null;
        if ((mm = /^c\s*&\s*b\s+(.+)$/i.exec(d))) { if (M.canonKey(mm[1], x.m.date) === me) c++; }
        else if ((mm = /^c\s+(.+?)\s+b\s+.+$/i.exec(d))) { if (M.canonKey(mm[1], x.m.date) === me) c++; }
        else if ((mm = /^st\s+(.+?)\s+b\s+.+$/i.exec(d))) { if (M.canonKey(mm[1], x.m.date) === me) st++; }
        else if ((mm = /^run out\s*\((.+?)\)/i.exec(d))) { mm[1].split('/').forEach(n => { if (M.canonKey(n.trim(), x.m.date) === me) ro++; }); }
      });
    });
  });
  return { c, st, ro };
}
