import { sb } from './supabase';
import { R } from './root';

// LCL Legacy Hub. Statistics: data/legacy.json (tools/legacy_json.mjs, rebuilt on every scorecard import).
// Announcements, approval and settings: supabase/legacy_hub.sql (56). Members only ever receive published posts,
// and a History to Watch post never carries the player's identity.
export type LScope = { id: string; label: string };
export type LRow = { k: string; n: string; s: string; team?: string; v: number; date: string; mid: string; rank: number };
export type LSpeed = { stat: string; t: number; title: string; unit: string; rows: LRow[]; achievers: number };
export type LHolder = { k?: string; n?: string; s?: string; team?: string; value: string; date?: string; mid?: string; tour?: string };
export type LRecord = { scope: string; scopeLabel: string; group: string; title: string; holders: LHolder[] };
export type LHist = { date: string; kind: string; scope?: string; title: string; text: string; k?: string; mid?: string; prev?: string };
export type LEvent = { key: string; kind: 'milestone' | 'fastest' | 'record' | 'first' | 'champion'; date: string; k?: string; n?: string; s?: string; team?: string; mid?: string; scope?: string; title: string;
  stat?: string; t?: number; v?: number; unit?: string; text0?: string; speed?: { pos: number; of: number; fastest: number; fastestBy: string; v: number; before: number } | null };
export type LWatch = { k: string; n: string; s: string; team: string; scope: string; scopeLabel: string; stat: string; cur: number; next: number; need: number; hook: string | null; inn: number | null; achievers: number };
export type LPlayer = { st: Record<string, number>; complete: boolean; fastest?: { scope: string; title: string; rank: number; v: number; unit: string }[]; records?: string[]; titles?: string[]; pot?: string[]; ms?: { stat: string; t: number; label: string; date: string }[] };
export type LegacyData = { updated: string; lastDate: string; scopes: LScope[]; incomplete: Record<string, number>; speed: Record<string, Record<string, LSpeed>>; records: LRecord[]; history: LHist[]; events: LEvent[]; players: Record<string, LPlayer>; watch: LWatch[];
  drafts?: { key: string; kind: string; title: string; body: string; player_key: string | null; card: any }[]; watchDrafts?: { key: string; stat: string; need: number; title: string; body: string; player_key: string; card: any }[] };

export type LPost = { id: number; key: string | null; kind: string; title: string; body: string; card: any; player_key?: string | null; status: 'draft' | 'approved' | 'published' | 'archived'; featured: boolean; created_at?: string; updated_at?: string; published_at: string | null };
export type Badge = { id: string; icon: string; name: string; stat: string; t: number; on?: boolean };
export type LSettings = { watch?: { r: number; w: number; s6: number; m: number }; badges?: Badge[] };
export type LAudit = { post: number | null; action: string; at: string; by: string };

export const DEFAULT_BADGES: Badge[] = [
  { id: 'r1000', icon: '🏏', name: '1,000 Run Club', stat: 'r', t: 1000 }, { id: 'r2500', icon: '🔥', name: '2,500 Run Club', stat: 'r', t: 2500 }, { id: 'r5000', icon: '👑', name: '5,000 Run Legend', stat: 'r', t: 5000 },
  { id: 'w100', icon: '🎯', name: '100 Wicket Club', stat: 'w', t: 100 }, { id: 'w250', icon: '🌪️', name: '250 Wicket Legend', stat: 'w', t: 250 },
  { id: 's6100', icon: '💥', name: 'Six Machine (100 sixes)', stat: 's6', t: 100 }, { id: 'f100', icon: '💯', name: 'Century Maker', stat: 'f100', t: 1 }, { id: 'w5', icon: '🖐️', name: 'Five-for Club', stat: 'w5', t: 1 },
  { id: 'm100', icon: '🧢', name: '100 Matches', stat: 'm', t: 100 }, { id: 'm250', icon: '🏟️', name: '250 Matches', stat: 'm', t: 250 }, { id: 'potm10', icon: '🏅', name: 'Match Winner (10 POTM)', stat: 'potm', t: 10 },
  { id: 'champ', icon: '🏆', name: 'Champion', stat: 'titles', t: 1 }, { id: 'speed', icon: '⚡', name: 'Fastest Ever', stat: 'fastest1', t: 1 }, { id: 'rec', icon: '📜', name: 'Record Holder', stat: 'records', t: 1 },
];
export const DEFAULT_WATCH = { r: 25, w: 3, s6: 5, m: 2 };
export const badgesOf = (p: LPlayer | undefined, defs: Badge[]) => !p ? [] : defs.filter(b => b.on !== false && (
  b.stat === 'titles' ? (p.titles?.length || 0) >= b.t : b.stat === 'records' ? (p.records?.length || 0) >= b.t : b.stat === 'fastest1' ? (p.fastest || []).filter(f => f.rank === 1).length >= b.t : (p.st[b.stat] || 0) >= b.t));

let cache: Promise<LegacyData> | null = null;
export const loadLegacy = () => cache ||= fetch(R + 'data/legacy.json?t=' + Math.floor(Date.now() / 6e5), { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(new Error('missing')));

// ---- server (TEST builds keep everything in localStorage so the whole flow can be tried offline) ----
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const tget = (): { posts: LPost[]; settings: LSettings; audit: LAudit[] } => { try { return JSON.parse(localStorage.getItem('t.legacy') || '') } catch { return { posts: [], settings: { watch: DEFAULT_WATCH }, audit: [] }; } };
const tput = (x: any) => localStorage.setItem('t.legacy', JSON.stringify(x));
const nice = (m: string) => /function .* does not exist|schema cache|relation .* does not exist/i.test(m) ? 'The Legacy Hub is not set up yet — run “56 legacy hub.sql” in Supabase.' : m.replace(/^.*?:\s*/, '');
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw new Error(nice(error.message)); return data as T; }

export const legacyApi = {
  async pub(): Promise<{ posts: LPost[]; settings: LSettings }> {
    if (TEST) { const d = tget(); return { posts: d.posts.filter(p => p.status === 'published').map(p => p.kind === 'watch' ? { ...p, player_key: null, card: { ...p.card, k: undefined, n: undefined, team: undefined } } : p).sort((a, b) => String(b.published_at).localeCompare(String(a.published_at))), settings: { badges: d.settings.badges } }; }
    return rpc<any>('legacy_public').catch(() => ({ posts: [], settings: {} }));
  },
  async admin(): Promise<{ posts: LPost[]; settings: LSettings; audit: LAudit[] }> {
    if (TEST) { const d = tget(); return { ...d, posts: [...d.posts].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))) }; }
    return rpc('admin_legacy_list');
  },
  async save(p: Partial<LPost>): Promise<number> {
    if (TEST) {
      const d = tget(); const now = new Date().toISOString(); const st = p.status || 'draft';
      if (!p.id) { if (p.key && d.posts.some(x => x.key === p.key)) throw new Error('There is already a post for this achievement — open it from the list instead.'); if (st === 'published') throw new Error('Approve the announcement first, then publish it.');
        const id = Math.max(0, ...d.posts.map(x => x.id)) + 1; d.posts.push({ id, key: p.key || null, kind: p.kind || 'breaking', title: p.title || '', body: p.body || '', card: p.card || {}, player_key: p.player_key || null, status: st, featured: false, created_at: now, updated_at: now, published_at: null });
        d.audit.unshift({ post: id, action: 'created as ' + st, at: now, by: 'You' }); tput(d); return id; }
      const o = d.posts.find(x => x.id === p.id)!; if (st === 'published' && !['approved', 'published'].includes(o.status)) throw new Error('Approve the announcement first, then publish it.');
      if (p.featured) d.posts.forEach(x => x.featured = false);
      d.audit.unshift({ post: o.id, action: st !== o.status ? o.status + ' → ' + st : 'edited', at: now, by: 'You' });
      Object.assign(o, { ...p, status: st, updated_at: now, published_at: st === 'published' && o.status !== 'published' ? now : o.published_at }); tput(d); return o.id;
    }
    return rpc<number>('admin_legacy_save', { p });
  },
  // one tap: approve and publish (the server records both steps)
  async approvePublish(id: number) {
    if (TEST) { const d = tget(); const o = d.posts.find(x => x.id === id); if (o?.status === 'draft') await legacyApi.save({ id, status: 'approved' }); await legacyApi.save({ id, status: 'published' }); return; }
    await rpc('admin_legacy_approve_publish', { p_id: id });
  },
  async settings(s: LSettings) { if (TEST) { const d = tget(); d.settings = { ...d.settings, ...s }; d.audit.unshift({ post: null, action: 'settings changed', at: new Date().toISOString(), by: 'You' }); tput(d); return; } await rpc('admin_legacy_settings', { p: s }); },
};

// ---- WhatsApp text (WhatsApp formatting: *bold*, _italic_) ----
const ord = (n: number) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
const fmt = (n: number) => Number(n).toLocaleString('en-IN');
const LAB: Record<string, string> = { r: 'runs', w: 'wickets', s6: 'sixes', m: 'matches', f4: 'fours', f50: 'fifties', f100: 'centuries', w5: 'five-wicket hauls' };
const ONE: Record<string, string> = { r: 'run', w: 'wicket', s6: 'six', m: 'match' };
export const TAGS = '\n\n#LCL #LegendaryCricketLeague #LCLLegacy';
export function eventText(e: LEvent): { title: string; body: string } {
  if (e.kind === 'record' || e.kind === 'first' || e.kind === 'champion') return { title: e.title, body: `${e.kind === 'champion' ? '🏆 *CHAMPIONS*' : '🚨 *BREAKING NEWS*'}\n\n${e.text0 || e.title}${TAGS}` };
  const sp = e.speed, unit = e.unit || 'innings';
  let lines = `*${e.n}*${e.team ? ` (${e.team})` : ''} ${e.title.replace(e.n + ' ', '').replace(/^: /, 'brings up the ')}!`;
  if (sp) lines += sp.pos === 1 ? `\n\n⚡ The *FASTEST EVER* — only ${e.v} ${unit}${sp.of > 1 ? `. Next best: ${sp.fastestBy === e.n ? '—' : sp.fastestBy}` : ''}.` : `\n\n📊 Got there in ${e.v} ${unit} — the *${ord(sp.pos)} fastest* of ${sp.of} players to reach it (record: ${sp.fastestBy}, ${sp.fastest} ${unit}).`;
  else if (e.v && e.unit && e.unit !== 'matches') lines += `\n\n📊 ${e.v} ${unit}.`;
  return { title: e.title, body: `${e.kind === 'fastest' ? '⚡ *BREAKING NEWS* ⚡' : '🏏 *LCL MILESTONE*'}\n\n${lines}\n\nCongratulations from the whole LCL family! 👏${TAGS}` };
}
// History to Watch teaser: NEVER names the player, team or anything that points to one person
export function watchText(w: LWatch, extra = ''): { title: string; body: string } {
  const what = `${fmt(w.next)} ${LAB[w.stat] || w.stat}${w.scope === 'career' ? ' in LCL cricket' : ' in the LCL league'}`;
  const hook = w.hook === 'first' ? `could become the *FIRST EVER* to reach ${what}` : w.hook === 'fastest' ? `could become the *FASTEST EVER* to reach ${what}` : w.hook?.startsWith('top') ? `could join the ${ord(+w.hook.slice(3))} fastest ever to reach ${what}` : `is closing in on ${what}`;
  const need = `${w.need} ${w.need === 1 ? ONE[w.stat] || w.stat : LAB[w.stat] || w.stat}`;
  return { title: `Someone is ${need} away from history`, body: `🚨 *HISTORY TO WATCH* 🚨\n\nOne LCL player ${hook}.\n\nHe needs just *${need}* more. 👀\n\nWho do you think it is? Drop your guess below! ⬇️${extra ? '\n\n' + extra : ''}${TAGS}` };
}
export const waShare = (text: string) => 'https://wa.me/?text=' + encodeURIComponent(text);
