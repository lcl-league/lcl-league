import { LCL, brandOf, photoOf, type Model } from '../lib/data';
import { type Layer, uid, W, H } from './model';
import { mix, type Look } from './proc';
const lumOf = (hex: string) => { const n = parseInt(String(hex).replace('#', ''), 16); if (isNaN(n)) return .3; const f = (v: number) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(n >> 16) + .7152 * f((n >> 8) & 255) + .0722 * f(n & 255); };
import { tfmt } from '../lib/format';

// ---------- design styles: background look + composition + accent ----------
export type Layout = 'broadcast' | 'stacked' | 'movie' | 'clean';
export type Style = { id: string; name: string; look: Look; layout: Layout; accent: string; accent2: string; vs: string; fireBlueOrange?: boolean; split?: 'diag' | 'vertical' | 'none' };
export const STYLES: Style[] = [
  { id: 'broadcast', name: 'Broadcast', look: 'smoke', layout: 'broadcast', accent: '#ffd23f', accent2: '#ff9a1f', vs: '#ffcf4a' },
  { id: 'fire', name: 'Blue Fire vs Orange Fire', look: 'fire', layout: 'broadcast', accent: '#ffd23f', accent2: '#ff6a00', vs: '#ffb020', fireBlueOrange: true },
  { id: 'lightning', name: 'Electric Lightning', look: 'lightning', layout: 'broadcast', accent: '#bfe6ff', accent2: '#5ab4ff', vs: '#9fd8ff' },
  { id: 'golden', name: 'Golden Championship', look: 'gold', layout: 'stacked', accent: '#ffe08a', accent2: '#c8961e', vs: '#ffd46b' },
  { id: 'blackgold', name: 'Black & Gold Premium', look: 'blackgold', layout: 'stacked', accent: '#f5c842', accent2: '#a87b12', vs: '#f5c842' },
  { id: 'stadium', name: 'Dark Cricket Stadium', look: 'stadium', layout: 'broadcast', accent: '#ffffff', accent2: '#c9d4e8', vs: '#ffd23f' },
  { id: 'redfire', name: 'Red Fire Battle', look: 'redfire', layout: 'broadcast', accent: '#ffd23f', accent2: '#ff3d00', vs: '#ff8a00' },
  { id: 'royal', name: 'Royal Blue Arena', look: 'royal', layout: 'stacked', accent: '#9fc4ff', accent2: '#3d7bff', vs: '#cfe0ff' },
  { id: 'neon', name: 'Neon Sports', look: 'neon', layout: 'broadcast', accent: '#ff4fd8', accent2: '#2be0ff', vs: '#ff4fd8' },
  { id: 'future', name: 'Futuristic Cricket', look: 'future', layout: 'stacked', accent: '#2be0ff', accent2: '#7cf7c9', vs: '#2be0ff' },
  { id: 'movie', name: 'Movie Poster', look: 'movie', layout: 'movie', accent: '#f2e3c6', accent2: '#c9a46a', vs: '#f2e3c6' },
  { id: 'trophy', name: 'Trophy Celebration', look: 'trophy', layout: 'stacked', accent: '#ffe08a', accent2: '#f5a623', vs: '#ffd46b' },
  { id: 'night', name: 'Championship Night', look: 'night', layout: 'broadcast', accent: '#e8eeff', accent2: '#8fa8ff', vs: '#ffd23f' },
  { id: 'spot', name: 'Stadium Spotlight', look: 'spot', layout: 'stacked', accent: '#ffffff', accent2: '#ffd23f', vs: '#ffffff' },
  { id: 'minimal', name: 'Minimal Professional', look: 'minimal', layout: 'clean', accent: '#ffffff', accent2: '#cbd5e1', vs: '#ffffff' }
];
export const styleOf = (id: string) => STYLES.find(s => s.id === id) || STYLES[0];

export type Category = 'matchday' | 'result' | 'potm' | 'table' | 'leaders' | 'birthday' | 'week' | 'champions' | 'milestone';
export const CATEGORIES: { id: Category; name: string; group: string; needs: 'fixture' | 'match' | 'tour' | 'player' }[] = [
  { id: 'matchday', name: 'Match Day (Team vs Team)', group: 'Match posters', needs: 'fixture' },
  { id: 'result', name: 'Match Result', group: 'Match posters', needs: 'match' },
  { id: 'potm', name: 'Player of the Match', group: 'Player posters', needs: 'match' },
  { id: 'leaders', name: 'Season Leaders (Orange & Purple Cap)', group: 'Player posters', needs: 'tour' },
  { id: 'birthday', name: 'Birthday Wish', group: 'Player posters', needs: 'player' },
  { id: 'table', name: 'Points Table', group: 'Tournament posters', needs: 'tour' },
  { id: 'week', name: 'Weekly Roundup (Player & Team of the Week)', group: 'Tournament posters', needs: 'tour' },
  { id: 'champions', name: 'Champions (after the final)', group: 'Tournament posters', needs: 'tour' }
];

export type Meta = {
  cat: Category; style: string; seed: number;
  tour?: string; fixture?: string; match?: string;
  a?: string; b?: string;            // team names (raw, as in the data)
  pa?: string; pb?: string;          // player keys
  pp?: string;                       // player of the match key
  photoA?: string; photoB?: string; photoP?: string;   // uploaded photo overrides
  matchNo?: string; time?: string; venue?: string; umpire?: string; season?: string; date?: string;
  mode?: 'cut' | 'fade' | 'orig';
  ms?: { v: number; what: string; sub?: string; first?: boolean; team?: string; watch?: boolean; head?: string; anon?: boolean };   // head: BREAKING NEWS / HISTORY TO WATCH…; anon: no photo, name or crest (History to Watch)   // milestone posters: 500 · RUNS IN LCL
};

// crest image source: the website's own team crest, drawn at full size
export const crestSrc = (M: Model, t: any) => { const b = brandOf(M, t); return `crest:${t.code}|${b.c1}|${b.c2}|${b.c3}|${t.name}`; };

// ---------- data helpers ----------
export function s09Squad(s09: any, M: Model, team: any): { key: string; name: string; photo: string | null; captain?: boolean }[] {
  const t = (s09?.teams || []).find((x: any) => String(x.name).toUpperCase() === String(team.raw || team.name).toUpperCase());
  if (t) return t.players.map((p: any) => ({ key: M.canonKey(p.keys?.[0] || p.name), name: p.name, photo: p.photo || null, captain: !!p.captain }));
  return [...M.players.values()].filter((p: any) => p.dom === team).map((p: any) => ({ key: p.key, name: p.name, photo: photoOf(M, p) }));
}
export function playerPhoto(M: Model, s09: any, key?: string): string | null {
  if (!key) return null;
  const p = M.players.get(key); if (p) { const u = photoOf(M, p); if (u) return u; }
  for (const t of s09?.teams || []) for (const x of t.players) if (M.canonKey(x.keys?.[0] || x.name) === key && x.photo) return x.photo;
  return null;
}
export const playerName = (M: Model, key?: string) => key ? (M.players.get(key)?.name || key) : '';
// match number in the tournament: matches already played before it + its place among the ones still to come
export function matchNumber(M: Model, fixtures: any[], f: any): string {
  if (!f?.T) return '';
  const ist = (d: Date) => new Date(+d + 5.5 * 36e5).toISOString().slice(0, 16);   // match times are India time
  const at = f.start ? ist(f.start) : f.date;
  const played = f.T.matches.filter((m: any) => String(m.date || '').slice(0, 16) < at).length;
  const ahead = fixtures.filter((x: any) => x.T === f.T && x.status !== 'done' && !x.result && x.start && f.start && +x.start < +f.start).length;
  return String(played + ahead + 1);
}
export function matchNumberOf(M: Model, m: any): string {
  const t = m._tour; if (!t) return ''; const i = t.matches.indexOf(m); return i >= 0 ? String(i + 1) : '';
}

// ---------- the poster builder ----------
const T = (o: Partial<Layer>): Layer => ({ id: uid(), name: o.name || 'Text', kind: 'text', x: 0, y: 0, w: 400, h: 80, font: 'Barlow Condensed', weight: '800', align: 'center', fill: '#fff', ...o });
const I = (o: Partial<Layer>): Layer => ({ id: uid(), name: o.name || 'Image', kind: 'image', x: 0, y: 0, w: 200, h: 200, ...o });
const P = (o: Partial<Layer>): Layer => ({ id: uid(), name: o.name || 'Art', kind: 'proc', x: 0, y: 0, w: 200, h: 200, ...o });
const Rc = (o: Partial<Layer>): Layer => ({ id: uid(), name: o.name || 'Shape', kind: 'rect', x: 0, y: 0, w: 200, h: 80, ...o });
export const ICON = {
  clock: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z M12 6v6l4 2',
  pin: 'M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z M12 7.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z',
  star: 'M12 2l3 6.5 7 .8-5.2 4.7 1.5 7L12 17.5 5.7 21l1.5-7L2 9.3l7-.8z'
};

export function buildPoster(M: Model, s09: any, fixtures: any[], meta: Meta): Layer[] {
  if (meta.cat === 'table' || meta.cat === 'leaders' || meta.cat === 'birthday' || meta.cat === 'milestone' || meta.cat === 'week' || meta.cat === 'champions') return buildExtra(M, s09, meta);
  const st = styleOf(meta.style), L: Layer[] = [], seed = meta.seed || 7;
  const fx = meta.fixture ? fixtures.find((f: any) => f.id === meta.fixture) : null;
  const m = meta.match ? M.byId.get(meta.match) : null;
  const A = fx ? fx.A : m ? m._teams[0] : null, B = fx ? fx.B : m ? m._teams[1] : null;
  if (!A || !B) return L;
  const ba = brandOf(M, A), bb = brandOf(M, B);
  const fire = false;
  // very dark team colours (navy, black) would read as grey: lift them towards the team's second colour
  const lift = (b: any) => lumOf(b.c1) < .03 ? mix(b.c1, b.c2, .45) : b.c1;
  const ca = fire ? '#1f6dff' : lift(ba), cb = fire ? '#ff6a00' : lift(bb);
  const lay = st.layout, gold: [string, string] = [st.accent, st.accent2];
  const season = meta.season ?? ((fx?.T || m?._tour)?.name.match(/season\s*(\d+)/i)?.[1]?.padStart(2, '0') ? `SEASON ${(fx?.T || m?._tour).name.match(/season\s*(\d+)/i)[1].padStart(2, '0')}` : ((fx?.T || m?._tour)?.name || '').toUpperCase());
  const mode = meta.mode || 'cut';
  const nameA = (A.name || '').toUpperCase(), nameB = (B.name || '').toUpperCase();
  const two = (s: string) => { const w = s.split(' '); if (w.length < 2) return s; const k = Math.ceil(w.length / 2); return w.slice(0, k).join(' ') + '\n' + w.slice(k).join(' '); };

  // background
  L.push(P({ name: 'Background', proc: 'bg', x: 0, y: 0, w: W, h: H, locked: true, role: 'bg', p: { look: st.look, a: ca, b: cb, seed, split: st.split } }));

  // players
  const isPotm = meta.cat === 'potm';
  if (!isPotm) {
    const pa = meta.photoA || playerPhoto(M, s09, meta.pa), pb = meta.photoB || playerPhoto(M, s09, meta.pb);
    const py = lay === 'stacked' ? 420 : lay === 'movie' ? 60 : 200, ph = lay === 'stacked' ? 620 : lay === 'movie' ? 940 : 720;
    const pw = lay === 'clean' ? 430 : 560;
    if (pa) L.push(I({ name: 'Player A', src: pa, mode, x: lay === 'clean' ? 80 : -30, y: lay === 'clean' ? 330 : py, w: pw, h: lay === 'clean' ? 480 : ph, glow: lay === 'clean' ? null : ca, glowBlur: 28, fadeBottom: lay === 'clean' ? 0 : .16, role: 'player-a' }));
    if (pb) L.push(I({ name: 'Player B', src: pb, mode, x: lay === 'clean' ? W - 80 - pw : W - pw + 30, y: lay === 'clean' ? 330 : py, w: pw, h: lay === 'clean' ? 480 : ph, glow: lay === 'clean' ? null : cb, glowBlur: 28, fadeBottom: lay === 'clean' ? 0 : .16, role: 'player-b' }));
  } else {
    const pp = meta.photoP || playerPhoto(M, s09, meta.pp);
    if (pp) L.push(I({ name: 'Player', src: pp, mode, x: W / 2 - 450, y: 150, w: 900, h: 820, glow: st.accent, glowBlur: 40, fadeBottom: .14, role: 'player-p' }));
  }

  // branding block (top)
  const top = lay === 'movie' ? 1010 : 30;
  if (lay !== 'movie') {
    L.push(I({ name: 'LCL logo', src: 'data/brand/lcl-icon.png', mode: 'round', x: W / 2 - 95, y: top, w: 190, h: 190, fit: 'contain', role: 'logo', glow: 'rgba(255,200,80,.55)', glowBlur: 30 }));
    L.push(P({ name: 'Swoosh', proc: 'swoosh', x: W / 2 - 230, y: top + 268, w: 460, h: 40, p: { color: st.accent }, role: 'swoosh' }));
    L.push(T({ name: 'Season', text: season, x: W / 2 - 300, y: top + 192, w: 600, size: 92, skew: -0.18, grad: gold, stroke: '#1a1203', strokeW: 3, glow: 'rgba(0,0,0,.7)', glowBlur: 18, role: 'season', spacing: 1 }));
  }

  // team banners with crests and names
  const by = meta.cat === 'result' ? (lay === 'movie' ? 760 : 786) : lay === 'stacked' ? 960 : lay === 'movie' ? 860 : 880;
  if (!isPotm) {
    if (lay === 'clean') {
      L.push(Rc({ name: 'Team A card', x: 80, y: 820, w: 430, h: 110, radius: 18, fill: 'rgba(255,255,255,.08)', stroke: 'rgba(255,255,255,.2)', strokeW: 2 }));
      L.push(Rc({ name: 'Team B card', x: W - 510, y: 820, w: 430, h: 110, radius: 18, fill: 'rgba(255,255,255,.08)', stroke: 'rgba(255,255,255,.2)', strokeW: 2 }));
      L.push(I({ name: 'Crest A', src: crestSrc(M, A), x: 95, y: 830, w: 90, h: 90, fit: 'contain', role: 'crest-a' }));
      L.push(I({ name: 'Crest B', src: crestSrc(M, B), x: W - 495, y: 830, w: 90, h: 90, fit: 'contain', role: 'crest-b' }));
      L.push(T({ name: 'Team A name', text: two(nameA), x: 195, y: 835, w: 300, size: 40, align: 'left', lineH: 1, role: 'team-a' }));
      L.push(T({ name: 'Team B name', text: two(nameB), x: W - 310, y: 835, w: 220, size: 40, align: 'left', lineH: 1, role: 'team-b' }));
    } else {
      L.push(P({ name: 'Team A banner', proc: 'brush', x: -20, y: by, w: 560, h: 200, p: { color: ca, seed: seed + 1 }, role: 'brush-a' }));
      L.push(P({ name: 'Team B banner', proc: 'brush', x: W - 540, y: by, w: 560, h: 200, p: { color: cb, seed: seed + 2, flip: true }, role: 'brush-b' }));
      L.push(I({ name: 'Crest A', src: crestSrc(M, A), x: 30, y: by + 30, w: 140, h: 140, fit: 'contain', role: 'crest-a', glow: 'rgba(0,0,0,.6)', glowBlur: 14 }));
      L.push(I({ name: 'Crest B', src: crestSrc(M, B), x: W - 170, y: by + 30, w: 140, h: 140, fit: 'contain', role: 'crest-b', glow: 'rgba(0,0,0,.6)', glowBlur: 14 }));
      L.push(T({ name: 'Team A name', text: two(nameA), x: 170, y: by + 45, w: 300, size: 56, skew: -0.12, lineH: .98, stroke: 'rgba(0,0,0,.35)', strokeW: 2, glow: 'rgba(0,0,0,.6)', glowBlur: 10, role: 'team-a' }));
      L.push(T({ name: 'Team B name', text: two(nameB), x: W - 470, y: by + 45, w: 300, size: 56, skew: -0.12, lineH: .98, stroke: 'rgba(0,0,0,.35)', strokeW: 2, glow: 'rgba(0,0,0,.6)', glowBlur: 10, role: 'team-b' }));
    }
  }

  // centre: VS (match day), scores (result) or the award (player of the match)
  const vsY = lay === 'clean' ? 520 : lay === 'stacked' ? 650 : lay === 'movie' ? 640 : 800;
  if (meta.cat === 'matchday') {
    if (lay !== 'clean') L.push(P({ name: 'VS burst', proc: 'burst', x: W / 2 - 170, y: vsY - 40, w: 340, h: 340, p: { seed: seed + 3, color: st.vs }, role: 'burst' }));
    L.push(T({ name: 'VS', text: 'VS', x: W / 2 - 170, y: vsY + 40, w: 340, size: lay === 'clean' ? 150 : 200, skew: -0.16, grad: lay === 'clean' ? ['#ffffff', '#cbd5e1'] : [st.accent, st.accent2], stroke: '#3a2400', strokeW: lay === 'clean' ? 0 : 4, glow: lay === 'clean' ? null : st.vs, glowBlur: 40, role: 'vs' }));
  }
  if (meta.cat === 'result' && m) {
    const sc = (t: any) => m.innings.filter((i: any) => i._team === t).map((i: any) => `${i.total}/${i.wkts}`).join(' & ') || '–';
    const ov = (t: any) => m.innings.filter((i: any) => i._team === t).map((i: any) => `(${i.overs})`).join(' ');
    L.push(T({ name: 'Score A', text: `${sc(A)} ${ov(A)}`, x: 20, y: by + 196, w: 500, size: 74, skew: -0.1, grad: gold, stroke: '#1a1203', strokeW: 3, glow: 'rgba(0,0,0,.85)', glowBlur: 14, role: 'score-a' }));
    L.push(T({ name: 'Score B', text: `${sc(B)} ${ov(B)}`, x: W - 520, y: by + 196, w: 500, size: 74, skew: -0.1, grad: gold, stroke: '#1a1203', strokeW: 3, glow: 'rgba(0,0,0,.85)', glowBlur: 14, role: 'score-b' }));
    if (m._winner) { const wl = m._winner === A; L.push(Rc({ name: 'Winner tag bg', x: (wl ? 170 : W - 470) + 80, y: by - 12, w: 140, h: 44, radius: 8, fill: st.accent, role: 'winner-bg' })); L.push(T({ name: 'Winner tag', text: 'WINNER', x: wl ? 170 : W - 470, y: by - 4, w: 300, size: 34, spacing: 4, fill: '#14110a', role: 'winner' })); }
  }
  if (isPotm && m) {
    const pl = M.players.get(meta.pp || '');
    const lines: string[] = [];
    m.innings.forEach((i: any) => i.batting.forEach((e: any) => { if (pl && M.canonKey(e.name, m.date) === pl.key && !e.placeholder) lines.push(`${e.r}${e.out ? '' : '*'} (${e.b})`); }));
    m.innings.forEach((i: any) => i.bowling.forEach((e: any) => { if (pl && M.canonKey(e.name, m.date) === pl.key) lines.push(`${e.w}/${e.r} (${e.o} ov)`); }));
    const team = m._teams.find((t: any) => m.innings.some((i: any) => i._team === t && i.batting.some((e: any) => pl && M.canonKey(e.name, m.date) === pl.key))) || m._teams.find((t: any) => m.innings.some((i: any) => i._opp === t && i.bowling.some((e: any) => pl && M.canonKey(e.name, m.date) === pl.key)));
    const tb = team ? brandOf(M, team) : ba;
    L[0].p = { ...L[0].p, a: tb.c1, b: tb.c3 };
    L.push(P({ name: 'Name banner', proc: 'brush', x: 90, y: 930, w: 900, h: 190, p: { color: tb.c1, seed: seed + 5 }, role: 'brush-a' }));
    if (team) L.push(I({ name: 'Team crest', src: crestSrc(M, team), x: 110, y: 950, w: 150, h: 150, fit: 'contain', role: 'crest-a' }));
    L.push(T({ name: 'Award', text: 'PLAYER OF THE MATCH', x: 90, y: 850, w: 900, size: 70, skew: -0.14, grad: gold, stroke: '#1a1203', strokeW: 3, glow: 'rgba(0,0,0,.8)', glowBlur: 16, role: 'award' }));
    L.push(T({ name: 'Player name', text: (pl?.name || meta.pp || '').toUpperCase(), x: 260, y: 965, w: 700, size: 96, skew: -0.12, align: 'left', glow: 'rgba(0,0,0,.6)', glowBlur: 10, role: 'pname' }));
    if (lines.length) L.push(T({ name: 'Figures', text: lines.join('  ·  '), x: 260, y: 1062, w: 700, size: 44, weight: '700', align: 'left', fill: st.accent, role: 'figures' }));
  }

  // match number plate, umpire plate, info bar
  const plateY = lay === 'movie' ? 40 : meta.cat === 'result' ? 1066 : 1068;
  const no = meta.matchNo || '';
  if (meta.cat !== 'potm') {
    const pw2 = meta.cat === 'result' ? 600 : 460;
    L.push(P({ name: 'Match plate', proc: 'gold', x: W / 2 - pw2 / 2, y: plateY, w: pw2, h: 96, p: { seed: seed + 4 }, role: 'plate' }));
    L.push(T({ name: 'Match number', text: meta.cat === 'result' ? (no ? `MATCH ${no} RESULT` : 'MATCH RESULT') : (no ? `MATCH ${no}` : 'MATCH DAY'), x: W / 2 - pw2 / 2, y: plateY + 14, w: pw2, size: 66, skew: -0.08, fill: '#14110a', role: 'match-no' }));
  }
  const barY = 1238;
  if (meta.cat === 'matchday' && lay !== 'movie') {
    if (meta.umpire) {
      L.push(Rc({ name: 'Umpire plate', x: W / 2 - 230, y: 1168, w: 460, h: 62, radius: 10, grad: ['#1b1f2a', '#07090f'], stroke: st.accent, strokeW: 2, role: 'ump-plate' }));
      L.push(T({ name: 'Umpire', text: `UMPIRE :  ${meta.umpire}`, x: W / 2 - 230, y: 1178, w: 460, size: 44, role: 'umpire' }));
    }
  }
  if (meta.cat === 'result' && m) {
    L.push(Rc({ name: 'Result plate', x: W / 2 - 330, y: 1168, w: 660, h: 62, radius: 10, grad: ['#1b1f2a', '#07090f'], stroke: st.accent, strokeW: 2, role: 'ump-plate' }));
    const r = m.result || {}, w = m._winner;
    const txt = w && r.margin ? `${w.code} WON BY ${r.margin} ${r.type === 'runs' ? (r.margin === 1 ? 'RUN' : 'RUNS') : (r.margin === 1 ? 'WICKET' : 'WICKETS')}` : String(m.resultText || '').toUpperCase();
    L.push(T({ name: 'Result', text: txt, x: W / 2 - 330, y: 1178, w: 660, size: 44, fill: st.accent, role: 'result' }));
  }
  if (lay !== 'movie' || meta.cat !== 'potm') {
    const y = lay === 'movie' ? 1260 : barY;
    L.push(Rc({ name: 'Info bar', x: 30, y, w: W - 60, h: 92, radius: 16, grad: ['#151a26', '#05070c'], stroke: st.accent, strokeW: 2.5, role: 'bar' }));
    const left = meta.cat === 'matchday' ? `MATCH : ${meta.time || ''}` : (meta.date || '');
    const right = `VENUE : ${meta.venue || ''}`;
    L.push({ id: uid(), name: 'Clock icon', kind: 'path', d: meta.cat === 'matchday' ? ICON.clock : ICON.star, x: 62, y: y + 22, w: 48, h: 48, stroke: '#ffffff', strokeW: 2.2, role: 'icon-time' });
    L.push(T({ name: 'Time', text: left, x: 120, y: y + 22, w: 400, size: 50, align: 'left', skew: -0.06, fill: '#ffffff', role: 'time' }));
    L.push(Rc({ name: 'Divider', x: W / 2 + 10, y: y + 18, w: 3, h: 56, fill: st.accent, role: 'divider' }));
    L.push({ id: uid(), name: 'Pin icon', kind: 'path', d: ICON.pin, x: W / 2 + 40, y: y + 22, w: 48, h: 48, stroke: '#ffffff', strokeW: 2.2, role: 'icon-venue' });
    L.push(T({ name: 'Venue', text: right, x: W / 2 + 96, y: y + 22, w: 430, size: 50, align: 'left', skew: -0.06, fill: '#ffffff', role: 'venue' }));
  }
  if (lay === 'movie') {
    L.push(I({ name: 'LCL logo', src: 'data/brand/lcl-icon.png', mode: 'round', x: W / 2 - 80, y: 1030, w: 160, h: 160, fit: 'contain', role: 'logo' }));
    L.push(T({ name: 'Season', text: season, x: W / 2 - 300, y: 1185, w: 600, size: 64, spacing: 8, fill: st.accent, role: 'season' }));
  }
  return L;
}

// sponsor logos (data URLs) in a small white plate in the top-right corner of a poster
export function sponsorLayers(logos: string[]): Layer[] {
  if (!logos.length) return [];
  const n = Math.min(3, logos.length), lw = n === 1 ? 170 : 130, gap = 12, w = Math.max(230, n * lw + (n - 1) * gap + 28), h = 104, x = W - 24 - w, y = 24, lx = x + (w - (n * lw + (n - 1) * gap)) / 2;
  const L: Layer[] = [Rc({ name: 'Sponsor plate', x, y, w, h, radius: 14, fill: 'rgba(255,255,255,.92)', role: 'sponsor-plate' }),
    T({ name: 'Supported by', text: 'SUPPORTED BY', x, y: y + 8, w, size: 17, spacing: 2, fill: '#5b6474', role: 'sponsor-label' })];
  logos.slice(0, n).forEach((src, i) => L.push(I({ name: 'Sponsor logo', src, x: lx + i * (lw + gap), y: y + 32, w: lw, h: 62, fit: 'contain', mode: 'orig', role: 'sponsor' })));
  return L;
}

// ---------- points table, season leaders, birthday ----------
function header(L: Layer[], st: Style, season: string, title: string, top = 28) {
  L.push(I({ name: 'LCL logo', src: 'data/brand/lcl-icon.png', mode: 'round', x: 40, y: top, w: 150, h: 150, fit: 'contain', role: 'logo', glow: 'rgba(255,200,80,.5)', glowBlur: 24 }));
  L.push(T({ name: 'Season', text: season, x: 205, y: top + 22, w: 820, size: 54, align: 'left', skew: -0.14, grad: [st.accent, st.accent2], stroke: '#1a1203', strokeW: 2, role: 'season' }));
  L.push(T({ name: 'Title', text: title, x: 205, y: top + 78, w: 840, size: 92, align: 'left', skew: -0.14, fill: '#ffffff', glow: 'rgba(0,0,0,.7)', glowBlur: 16, role: 'title' }));
}
function buildExtra(M: Model, s09: any, meta: Meta): Layer[] {
  const st = styleOf(meta.style), L: Layer[] = [], seed = meta.seed || 7;
  const tour: any = meta.tour ? M.tours.get(meta.tour) : null;
  const sn = tour?.name.match(/season\s*(\d+)/i)?.[1];
  const season = meta.season ?? (sn ? `LCL SEASON ${sn.padStart(2, '0')}` : (tour?.name || 'LCL').toUpperCase());
  const bg = (a: string, b: string) => L.push(P({ name: 'Background', proc: 'bg', x: 0, y: 0, w: W, h: H, locked: true, role: 'bg', p: { look: st.look, a, b, seed, split: st.split } }));
  if (meta.cat === 'table' && tour) {
    const rows: any[] = (LCL.pointsTable(M, tour) as any[]).slice(0, 10);
    bg('#1c3f9e', '#7a1fa2'); header(L, st, season, 'POINTS TABLE');
    const y0 = 230, rh = Math.min(92, Math.floor(880 / Math.max(rows.length, 1)));
    L.push(Rc({ name: 'Table panel', x: 40, y: y0, w: W - 80, h: 70 + rows.length * rh + 20, radius: 26, fill: 'rgba(5,10,25,.72)', stroke: 'rgba(255,255,255,.14)', strokeW: 2, role: 'panel' }));
    const cols: [string, number, number][] = [['P', 640, 70], ['W', 720, 70], ['L', 800, 70], ['NRR', 860, 110], ['PTS', 960, 80]];
    L.push(T({ name: 'Head team', text: 'TEAM', x: 170, y: y0 + 22, w: 300, size: 30, align: 'left', fill: 'rgba(255,255,255,.6)', role: 'th' }));
    cols.forEach(([t, x, w]) => L.push(T({ name: 'Head ' + t, text: t, x, y: y0 + 22, w, size: 30, fill: 'rgba(255,255,255,.6)', role: 'th-' + t })));
    rows.forEach((r, i) => {
      const y = y0 + 70 + i * rh, q = i < 4, b = brandOf(M, r.t);
      if (q) L.push(Rc({ name: `Row ${i + 1} highlight`, x: 52, y: y + 4, w: W - 104, h: rh - 8, radius: 16, fill: 'rgba(245,200,66,.12)', stroke: 'rgba(245,200,66,.45)', strokeW: 1.5, role: 'hl' + i }));
      L.push(T({ name: `Rank ${i + 1}`, text: String(i + 1), x: 62, y: y + rh / 2 - 22, w: 50, size: 44, fill: q ? st.accent : 'rgba(255,255,255,.7)', role: 'rk' + i }));
      L.push(I({ name: `${r.t.code} crest`, src: crestSrc(M, r.t), x: 112, y: y + (rh - Math.min(rh - 14, 70)) / 2, w: Math.min(rh - 14, 70), h: Math.min(rh - 14, 70), fit: 'contain', role: 'cr' + i }));
      L.push(T({ name: `${r.t.code} name`, text: r.t.name.toUpperCase(), x: 196, y: y + rh / 2 - (r.t.name.length > 22 ? 17 : 21), w: 440, size: r.t.name.length > 22 ? 32 : 40, align: 'left', fill: '#ffffff', role: 'tn' + i }));
      const v = [r.p, r.w, r.l, (r.nrr >= 0 ? '+' : '') + Number(r.nrr || 0).toFixed(2), r.pts];
      cols.forEach(([t, x, w], k) => L.push(T({ name: `${r.t.code} ${t}`, text: String(v[k]), x, y: y + rh / 2 - (k === 4 ? 24 : 20), w, size: k === 4 ? 48 : 38, weight: k === 4 ? '800' : '700', fill: k === 4 ? st.accent : '#ffffff', role: `c${k}-${i}` })));
      void b;
    });
    const played = tour.matches.length;
    L.push(Rc({ name: 'Info bar', x: 40, y: 1240, w: W - 80, h: 80, radius: 16, grad: ['#151a26', '#05070c'], stroke: st.accent, strokeW: 2, role: 'bar' }));
    L.push(T({ name: 'Info', text: `AFTER ${played} MATCHES  ·  TOP 4 QUALIFY`, x: 40, y: 1258, w: W - 80, size: 44, fill: '#ffffff', spacing: 1, role: 'info' }));
    return L;
  }
  if (meta.cat === 'leaders' && tour) {
    const agg: any[] = LCL.aggregate(M, { tour: tour.key });
    const runs = agg.filter(r => r.bat.r > 0).sort((a, b) => b.bat.r - a.bat.r || (b.bat.sr || 0) - (a.bat.sr || 0));
    const wk = agg.filter(r => r.bowl.w > 0).sort((a, b) => b.bowl.w - a.bowl.w || (a.bowl.econ || 99) - (b.bowl.econ || 99));
    const teamOf = (p: any) => { let t: any = null; p.matches.forEach((x: any) => { if (x.m._tour === tour && x.team) t = x.team; }); return t; };
    bg('#ff7a00', '#7b2cbf'); header(L, st, season, 'SEASON LEADERS');
    const card = (r: any, x: number, lab: string, val: string, unit: string, col: string, side: 'a' | 'b', list: any[], lv: (r: any) => string) => {
      if (!r) return;
      const ph = playerPhoto(M, s09, r.p.key), t = teamOf(r.p);
      L.push(Rc({ name: lab + ' panel', x, y: 230, w: 480, h: 1000, radius: 30, fill: 'rgba(5,10,25,.55)', stroke: col, strokeW: 3, role: 'pan-' + side }));
      L.push(T({ name: lab, text: lab, x, y: 256, w: 480, size: 62, skew: -0.12, fill: col, glow: 'rgba(0,0,0,.6)', glowBlur: 10, role: 'lab-' + side }));
      if (ph) L.push(I({ name: r.p.name, src: ph, mode: meta.mode || 'cut', x: x + 20, y: 330, w: 440, h: 470, glow: col, glowBlur: 26, fadeBottom: .18, role: 'player-' + side }));
      if (t) L.push(I({ name: 'Crest', src: crestSrc(M, t), x: x + 360, y: 340, w: 100, h: 100, fit: 'contain', role: 'crest-' + side }));
      L.push(T({ name: 'Name', text: r.p.name.toUpperCase(), x, y: 790, w: 480, size: 60, skew: -0.1, fill: '#ffffff', role: 'name-' + side }));
      L.push(T({ name: 'Value', text: val, x, y: 856, w: 480, size: 130, skew: -0.08, grad: [st.accent, st.accent2], stroke: '#1a1203', strokeW: 3, role: 'val-' + side }));
      L.push(T({ name: 'Unit', text: unit, x, y: 984, w: 480, size: 34, weight: '700', fill: 'rgba(255,255,255,.8)', role: 'unit-' + side }));
      list.slice(1, 3).forEach((o, k) => L.push(T({ name: 'Chaser ' + (k + 2), text: `${k + 2}. ${o.p.name}  ${lv(o)}`, x: x + 30, y: 1060 + k * 62, w: 420, size: 38, weight: '700', align: 'left', fill: 'rgba(255,255,255,.85)', role: `ch-${side}${k}` })));
    };
    card(runs[0], 40, 'ORANGE CAP', String(runs[0]?.bat.r ?? ''), `RUNS · SR ${runs[0]?.bat.sr ? runs[0].bat.sr.toFixed(0) : '–'}`, '#ff9a1f', 'a', runs, (o: any) => `${o.bat.r}`);
    card(wk[0], W - 520, 'PURPLE CAP', String(wk[0]?.bowl.w ?? ''), `WICKETS · BEST ${wk[0]?.bowl.bw}/${wk[0]?.bowl.br}`, '#b46cff', 'b', wk, (o: any) => `${o.bowl.w}`);
    L.push(T({ name: 'Footer', text: `AFTER ${tour.matches.length} MATCHES`, x: 40, y: 1262, w: W - 80, size: 40, spacing: 3, fill: 'rgba(255,255,255,.75)', role: 'foot' }));
    return L;
  }
  if (meta.cat === 'week') {
    const fw: any = LCL.featuredWeek(M); if (!fw) return L;
    const Wk: any = LCL.weekAwards(M, fw.from), o = Wk.player; if (!o) return L;
    const dd = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).toUpperCase();
    bg('#0f6b4a', '#1c3f9e'); header(L, st, `${dd(fw.from)} – ${dd(fw.to)}`, 'WEEK IN REVIEW');
    const ph = playerPhoto(M, s09, o.p.key);
    L.push(Rc({ name: 'POTW panel', x: 40, y: 230, w: W - 80, h: 470, radius: 30, fill: 'rgba(5,10,25,.55)', stroke: st.accent, strokeW: 3, role: 'pan-a' }));
    if (ph) L.push(I({ name: o.p.name, src: ph, mode: meta.mode || 'cut', x: 50, y: 240, w: 450, h: 455, glow: st.accent, glowBlur: 26, fadeBottom: .15, role: 'player-a' }));
    L.push(T({ name: 'POTW label', text: 'PLAYER OF THE WEEK', x: 500, y: 270, w: 520, size: 46, align: 'left', skew: -0.12, grad: [st.accent, st.accent2], role: 'lab-a' }));
    L.push(T({ name: 'POTW name', text: o.p.name.toUpperCase(), x: 500, y: 330, w: 520, size: 78, align: 'left', skew: -0.12, fill: '#ffffff', glow: 'rgba(0,0,0,.6)', glowBlur: 10, role: 'name-a' }));
    if (o.team) L.push(I({ name: 'Crest', src: crestSrc(M, o.team), x: 500, y: 430, w: 90, h: 90, fit: 'contain', role: 'crest-a' }));
    const line = [o.b || o.r ? `${o.r} RUNS` : '', o.balls ? `${o.w}/${o.rc}` : ''].filter(Boolean).join('  ·  ');
    L.push(T({ name: 'POTW stats', text: line, x: 605, y: 448, w: 420, size: 50, align: 'left', skew: -0.08, fill: '#ffffff', role: 'stat-a' }));
    L.push(T({ name: 'POTW sub', text: `${o.m} MATCH${o.m > 1 ? 'ES' : ''}${o.potm ? ` · POTM ×${o.potm}` : ''}`, x: 500, y: 540, w: 520, size: 34, weight: '700', align: 'left', fill: 'rgba(255,255,255,.75)', role: 'sub-a' }));
    const xi: any[] = Wk.xi || [];
    if (xi.length) {
      L.push(T({ name: 'XI title', text: 'TEAM OF THE WEEK', x: 40, y: 726, w: W - 80, size: 56, skew: -0.12, grad: [st.accent, st.accent2], stroke: '#1a1203', strokeW: 2, role: 'xit' }));
      L.push(Rc({ name: 'XI panel', x: 40, y: 800, w: W - 80, h: 430, radius: 26, fill: 'rgba(5,10,25,.7)', stroke: 'rgba(255,255,255,.14)', strokeW: 2, role: 'xip' }));
      xi.slice(0, 11).forEach((x, k) => { const c = k < 6 ? 0 : 1, r = k < 6 ? k : k - 6;
        L.push(T({ name: 'XI ' + (k + 1), text: `${k + 1}. ${x.p.name}${x.captain ? ' (C)' : ''}`, x: 70 + c * 500, y: 826 + r * 66, w: 470, size: 38, weight: '700', align: 'left', fill: x.captain ? st.accent : '#ffffff', role: 'xi' + k }));
      });
    }
    L.push(T({ name: 'Footer', text: `${Wk.matches.length} MATCHES THIS WEEK`, x: 40, y: 1262, w: W - 80, size: 40, spacing: 3, fill: 'rgba(255,255,255,.75)', role: 'foot' }));
    return L;
  }
  if (meta.cat === 'champions' && tour) {
    const pt: any[] = LCL.pointsTable(M, tour), champ = tour._champ || pt[0]?.t; if (!champ) return L;
    const fin = tour.matches.filter((m: any) => m._final).pop();
    const b = brandOf(M, champ);
    L.push(P({ name: 'Background', proc: 'bg', x: 0, y: 0, w: W, h: H, locked: true, role: 'bg', p: { look: 'trophy', a: b.c1, b: b.c3 || '#0b1f16', seed } }));
    L.push(I({ name: 'LCL logo', src: 'data/brand/lcl-icon.png', mode: 'round', x: W / 2 - 75, y: 30, w: 150, h: 150, fit: 'contain', role: 'logo', glow: 'rgba(255,200,80,.6)', glowBlur: 26 }));
    L.push(T({ name: 'Season', text: season, x: 40, y: 190, w: W - 80, size: 56, skew: -0.1, grad: [st.accent, st.accent2], stroke: '#1a1203', strokeW: 2, role: 'season' }));
    L.push(T({ name: 'Title', text: 'CHAMPIONS', x: 40, y: 250, w: W - 80, size: 170, skew: -0.12, grad: ['#fff3c4', '#f5c842'], stroke: '#1a1203', strokeW: 4, glow: 'rgba(255,190,40,.75)', glowBlur: 40, role: 'title' }));
    // the champion side's top three players by MVP points this season
    const mvp = new Map<any, number>(); M.players.forEach((p: any) => p.matches.forEach((x: any) => { if (x.m._tour === tour && x.team === champ) mvp.set(p, (mvp.get(p) || 0) + LCL.mvpPoints(x)); }));
    const top = [...mvp.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p).filter(p => playerPhoto(M, s09, p.key)).slice(0, 3);
    const slots = [[W / 2 - 230, 470, 460, 560], [40, 560, 380, 470], [W - 420, 560, 380, 470]];
    [1, 2, 0].forEach(i => { const p = top[i]; if (!p) return; const [x, y, w, h] = slots[i]; L.push(I({ name: p.name, src: playerPhoto(M, s09, p.key)!, mode: meta.mode || 'cut', x, y, w, h, glow: st.accent, glowBlur: 28, fadeBottom: .2, role: 'player-' + i })); });
    L.push(I({ name: 'Crest', src: crestSrc(M, champ), x: W / 2 - 110, y: 960, w: 220, h: 220, fit: 'contain', role: 'crest-a', glow: 'rgba(255,210,80,.7)', glowBlur: 30 }));
    L.push(P({ name: 'Name banner', proc: 'brush', x: 60, y: 1150, w: W - 120, h: 140, p: { color: b.c1, seed: seed + 3 }, role: 'brush-a' }));
    L.push(T({ name: 'Team', text: champ.name.toUpperCase(), x: 60, y: 1168, w: W - 120, size: champ.name.length > 20 ? 64 : 84, skew: -0.1, fill: '#ffffff', glow: 'rgba(0,0,0,.6)', glowBlur: 10, role: 'team' }));
    L.push(T({ name: 'Result', text: fin ? String(fin.resultText || '').toUpperCase() || 'WINNERS OF THE FINAL' : 'PREVIEW · FINAL ON 12 JAN', x: 40, y: 1295, w: W - 80, size: 34, weight: '700', spacing: 1, fill: 'rgba(255,255,255,.85)', role: 'res' }));
    return L;
  }
  if (meta.cat === 'milestone' && meta.ms) {
    const anon = !!meta.ms.anon;
    const p: any = meta.pp && !anon ? M.players.get(meta.pp) : null; const ph = anon ? null : meta.photoP || playerPhoto(M, s09, meta.pp);
    let t: any = null;
    if (meta.ms.team && !anon) t = [...M.teams.values()].find((x: any) => String(x.name).toUpperCase().replace('GAINTS', 'GIANTS') === meta.ms!.team!.toUpperCase().replace('GAINTS', 'GIANTS')) || null;
    if (!t && p) p.matches.forEach((x: any) => { if (x.team) t = x.team; });
    const b = t ? brandOf(M, t) : { c1: '#f5b942', c3: '#7a1fa2' } as any;
    L.push(P({ name: 'Background', proc: 'bg', x: 0, y: 0, w: W, h: H, locked: true, role: 'bg', p: { look: st.look === 'minimal' ? 'minimal' : 'trophy', a: b.c1, b: b.c3 || '#7a1fa2', seed } }));
    L.push(I({ name: 'LCL logo', src: 'data/brand/lcl-icon.png', mode: 'round', x: 40, y: 34, w: 130, h: 130, fit: 'contain', role: 'logo', glow: 'rgba(255,200,80,.5)', glowBlur: 24 }));
    L.push(T({ name: 'Heading', text: meta.ms.head ? meta.ms.head : meta.ms.watch ? 'MILESTONE WATCH' : meta.ms.first ? 'FIRST TO GET THERE' : 'MILESTONE', x: 190, y: 70, w: W - 230, size: 64, skew: -0.1, align: 'left', fill: '#ffffff', glow: 'rgba(0,0,0,.6)', glowBlur: 12, role: 'h1' }));
    if (ph) L.push(I({ name: 'Player', src: ph, mode: meta.mode || 'cut', x: W / 2 - 60, y: 190, w: 560, h: 820, glow: st.accent, glowBlur: 36, fadeBottom: .18, role: 'player-p' }));
    L.push(T({ name: 'Number', text: meta.ms.v.toLocaleString('en-IN'), x: 40, y: 300, w: 560, size: String(meta.ms.v).length > 3 ? 220 : 270, skew: -0.12, align: 'left', grad: [st.accent, st.accent2], stroke: '#1a1203', strokeW: 5, glow: 'rgba(255,180,40,.6)', glowBlur: 30, role: 'ms-num' }));
    L.push(T({ name: 'What', text: meta.ms.what.toUpperCase(), x: 50, y: 590, w: 520, size: meta.ms.what.length > 22 ? 46 : 60, weight: '800', skew: -0.08, align: 'left', fill: '#ffffff', lineH: 1.05, glow: 'rgba(0,0,0,.7)', glowBlur: 12, role: 'ms-what' }));
    L.push(P({ name: 'Name banner', proc: 'brush', x: 60, y: 1030, w: W - 120, h: 170, p: { color: b.c1, seed: seed + 5 }, role: 'brush-a' }));
    if (t) L.push(I({ name: 'Team crest', src: crestSrc(M, t), x: 80, y: 1045, w: 140, h: 140, fit: 'contain', role: 'crest-a' }));
    if (anon) L.push(T({ name: 'Mystery', text: '?', x: W / 2 - 60, y: 260, w: 560, size: 640, weight: '900', fill: 'rgba(255,255,255,.12)', role: 'mystery' }));
    const nm = anon ? 'WHO WILL IT BE?' : (p?.name || '').toUpperCase();
    L.push(T({ name: 'Player name', text: nm, x: t ? 240 : 100, y: 1070, w: t ? 760 : 880, size: nm.length > 14 ? 74 : 92, skew: -0.12, align: 'left', glow: 'rgba(0,0,0,.6)', glowBlur: 10, role: 'pname' }));
    L.push(T({ name: 'Details', text: meta.ms.sub || 'Congratulations from the whole LCL family', x: 60, y: 1225, w: W - 120, size: 38, weight: '700', fill: '#ffffff', lineH: 1.2, role: 'msg' }));
    return L;
  }
  if (meta.cat === 'birthday') {
    const p: any = meta.pp ? M.players.get(meta.pp) : null; const ph = meta.photoP || playerPhoto(M, s09, meta.pp);
    let t: any = null; if (p) p.matches.forEach((x: any) => { if (x.team) t = x.team; });
    const b = t ? brandOf(M, t) : { c1: '#f5b942', c3: '#7a1fa2' } as any;
    L.push(P({ name: 'Background', proc: 'bg', x: 0, y: 0, w: W, h: H, locked: true, role: 'bg', p: { look: st.look === 'minimal' ? 'minimal' : 'trophy', a: b.c1, b: b.c3 || '#7a1fa2', seed } }));
    L.push(I({ name: 'LCL logo', src: 'data/brand/lcl-icon.png', mode: 'round', x: W / 2 - 80, y: 34, w: 160, h: 160, fit: 'contain', role: 'logo', glow: 'rgba(255,200,80,.5)', glowBlur: 24 }));
    L.push(T({ name: 'Happy', text: 'HAPPY', x: 40, y: 200, w: W - 80, size: 110, skew: -0.12, fill: '#ffffff', glow: 'rgba(0,0,0,.6)', glowBlur: 14, role: 'h1' }));
    L.push(T({ name: 'Birthday', text: 'BIRTHDAY', x: 40, y: 300, w: W - 80, size: 170, skew: -0.12, grad: [st.accent, st.accent2], stroke: '#1a1203', strokeW: 4, glow: 'rgba(255,180,40,.6)', glowBlur: 30, role: 'h2' }));
    if (ph) L.push(I({ name: 'Player', src: ph, mode: meta.mode || 'cut', x: W / 2 - 380, y: 470, w: 760, h: 640, glow: st.accent, glowBlur: 36, fadeBottom: .16, role: 'player-p' }));
    L.push(P({ name: 'Name banner', proc: 'brush', x: 90, y: 1040, w: 900, h: 170, p: { color: b.c1, seed: seed + 5 }, role: 'brush-a' }));
    if (t) L.push(I({ name: 'Team crest', src: crestSrc(M, t), x: 110, y: 1055, w: 140, h: 140, fit: 'contain', role: 'crest-a' }));
    L.push(T({ name: 'Player name', text: (p?.name || '').toUpperCase(), x: 250, y: 1080, w: 720, size: 92, skew: -0.12, align: 'left', glow: 'rgba(0,0,0,.6)', glowBlur: 10, role: 'pname' }));
    L.push(T({ name: 'Message', text: 'Wishing you a fantastic year ahead — from the whole LCL family', x: 60, y: 1235, w: W - 120, size: 38, weight: '700', fill: '#ffffff', lineH: 1.2, role: 'msg' }));
    return L;
  }
  return L;
}

// keep what the user changed when regenerating with a new style: text they edited, photos they replaced
export function carryEdits(oldL: Layer[], newL: Layer[]): Layer[] {
  const byRole = new Map(oldL.filter(l => l.role).map(l => [l.role!, l]));
  return newL.map(l => {
    const o = l.role ? byRole.get(l.role) : null; if (!o) return l;
    if (l.role === 'bg' && o.kind === 'image') return o;   // an AI background stays when the style changes
    if (l.kind === 'text' && o.text !== undefined && (o as any)._edited) return { ...l, text: o.text, _edited: true } as any;
    if (l.kind === 'image' && (o as any)._edited) return { ...l, src: o.src, mode: o.mode, crop: o.crop, _edited: true } as any;
    return l;
  }).concat(oldL.filter(l => !l.role));   // layers the user added by hand stay too
}
export const fmtTime = (f: any) => f?.start ? tfmt(f.start) : (f?.time || '');
export { LCL };
