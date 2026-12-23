// Admin and team-owner tools (moved from the old games page): members, prediction matches, squads, votes,
// notifications, maintenance, activity log, and phone (push) notifications for every fan.
import { sb, friendly, SB_URL } from './supabase';

const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const ok = (r: any): any => { const { data, error } = r; if (error) throw new Error(friendly(error.message)); return data; };
const tget = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const tset = (k: string, v: any) => localStorage.setItem(k, JSON.stringify(v));

export type Member = { id: string; full_name: string; mobile: string | null; email: string | null; role: string; team: string | null; blocked: boolean; created_at: string; last_seen?: string | null };
export type PMatchRow = { match_id: string; title: string | null; team_a: string; team_b: string; starts_at: string; open: boolean; result: string | null; playing?: number | null };
export type SquadRow = { id: number; team: string; player_name: string; role: string | null; jersey: number | null; is_captain: boolean; status: 'approved' | 'pending' | 'rejected' };

const now = Date.now(), d = (h: number) => new Date(now - h * 36e5).toISOString();
const T_USERS: Member[] = [{ id: 't', full_name: 'Fahad Hameed', mobile: '+971500000000', email: 'test@example.com', role: 'admin', team: null, blocked: false, created_at: d(800), last_seen: d(1) }, { id: 'u1', full_name: 'Vipin', mobile: '+971501234567', email: null, role: 'user', team: null, blocked: false, created_at: d(30), last_seen: d(3) }, { id: 'u2', full_name: 'Sabir', mobile: '+919876543210', email: 's@x.com', role: 'team_owner', team: 'DELHI CAPITALS', blocked: false, created_at: d(200), last_seen: d(40) }, { id: 'u3', full_name: 'Rafi', mobile: '+971559876543', email: null, role: 'user', team: null, blocked: true, created_at: d(5), last_seen: null }];

export const mg = {
  // members
  async users(): Promise<Member[]> { if (TEST) return T_USERS; return ok(await sb.from('profiles').select('*').order('created_at', { ascending: false }).limit(2000)) || []; },
  async adminUser(body: any): Promise<any> {
    if (TEST) return body.action === 'reset_password' && body.mode === 'temp' ? { temp_password: 'Lcl-7k3d-92QX' } : {};
    const { data, error } = await sb.functions.invoke('admin-users', { body });
    if (error) { let m = error.message; try { const j = await (error as any).context.json(); m = j.error || m; } catch { /* */ } throw new Error(friendly(m)); }
    if (data && data.error) throw new Error(data.error); return data;
  },
  async log(): Promise<any[]> { if (TEST) return [{ admin_id: 't', action: 'set_role', target_id: 'u2', at: d(2), detail: { to: 'team_owner', team: 'DELHI CAPITALS' } }]; return ok(await sb.from('admin_log').select('*').order('at', { ascending: false }).limit(150)) || []; },
  // prediction matches
  async matches(): Promise<PMatchRow[]> { if (TEST) return tget('t.pm') || [{ match_id: 's9-a', title: 'LCL S09 · Cross Group Match', team_a: 'PUNJAB KINGS', team_b: 'GUJARAT TITANS', starts_at: new Date(now + 8 * 36e5).toISOString(), open: true, result: null }, { match_id: 's9-b', title: 'LCL S09 · Match', team_a: 'RAJASTHAN ROYALS', team_b: 'LUCKNOW SUPER GAINTS', starts_at: d(30), open: false, result: 'LUCKNOW SUPER GAINTS' }]; return ok(await sb.from('prediction_matches').select('*').order('starts_at', { ascending: false }).limit(300)) || []; },
  async saveMatches(rows: Partial<PMatchRow>[]) { if (TEST) { const all = await mg.matches(); rows.forEach(r => { const i = all.findIndex(x => x.match_id === r.match_id); if (i >= 0) all[i] = { ...all[i], ...r } as any; else all.push(r as any); }); tset('t.pm', all); return; } ok(await sb.from('prediction_matches').upsert(rows)); },
  async deleteMatch(id: string) { if (TEST) { tset('t.pm', (await mg.matches()).filter(x => x.match_id !== id)); return; } ok(await sb.from('prediction_matches').delete().eq('match_id', id)); },
  // add new S09 fixtures from the website (and update changed times); runs when an admin opens the site
  async syncFixtures(feed: any): Promise<number> {
    if (!feed?.fixtures) return 0;
    const have = Object.fromEntries((await mg.matches()).map(m => [m.match_id, m])), rows: any[] = [];
    feed.fixtures.filter((f: any) => f.teams_known && f.start && Date.parse(f.start) > Date.now()).forEach((f: any) => {
      const fm = String(f.format || f.type || ''), pl = +f.playing || (/T10/i.test(fm) ? 10 : /T20|ODI|Test/i.test(fm) ? 11 : 6);
      const row = { match_id: f.id, title: 'LCL S09 · ' + f.title, team_a: f.a, team_b: f.b, starts_at: new Date(f.start).toISOString(), ...(pl > 6 ? { playing: pl } : {}) }, h = have[f.id];
      if (!h) rows.push({ ...row, open: true, result: null });
      else if (Date.parse(h.starts_at) !== Date.parse(row.starts_at) || h.team_a !== row.team_a || h.team_b !== row.team_b || h.title !== row.title) rows.push({ ...h, ...row });
    });
    if (rows.length) await mg.saveMatches(rows);
    return rows.length;
  },
  async tally(): Promise<Record<string, Record<string, number>>> { const T: any = {}; if (TEST) return { 's9-a': { 'PUNJAB KINGS': 7, 'GUJARAT TITANS': 5 } }; (ok(await sb.rpc('prediction_tally')) || []).forEach((r: any) => { (T[r.match_id] = T[r.match_id] || {})[r.pick] = +r.votes; }); return T; },
  // squads (team owners add players; admins approve)
  async squad(team?: string): Promise<SquadRow[]> { if (TEST) return (tget('t.sq') || [{ id: 1, team: 'DELHI CAPITALS', player_name: 'Sabir', role: 'Batter', jersey: 7, is_captain: true, status: 'approved' }, { id: 2, team: 'DELHI CAPITALS', player_name: 'New Player', role: 'Bowler', jersey: null, is_captain: false, status: 'pending' }]).filter((r: SquadRow) => !team || r.team === team); let q = sb.from('team_players').select('*').order('player_name'); if (team) q = q.eq('team', team); return ok(await q) || []; },
  async addPlayer(r: Partial<SquadRow>) { if (TEST) { const a = await mg.squad(); a.push({ ...r, id: Date.now(), status: r.status || 'pending' } as any); tset('t.sq', a); return; } ok(await sb.from('team_players').insert(r)); },
  async updatePlayer(id: number, p: Partial<SquadRow>) { if (TEST) { tset('t.sq', (await mg.squad()).map(x => x.id === id ? { ...x, ...p } : x)); return; } ok(await sb.from('team_players').update(p).eq('id', id)); },
  async removePlayer(id: number) { if (TEST) { tset('t.sq', (await mg.squad()).filter(x => x.id !== id)); return; } ok(await sb.from('team_players').delete().eq('id', id)); },
  // notifications
  async notifyOverview(): Promise<any> { if (TEST) return { totals: { created: 120 }, deliveries: { ok: 300, failed: 4 }, fans: [{ id: 'u1', name: 'Vipin', devices: 1, platforms: 'android', push_on: true, last_ok: d(2) }], scheduled: [], batches: [{ title: '🏏 Match day!', at: d(5), recipients: 40, pushed: 22, opened: 15, failed: 1 }], recent_auto: [{ category: 'match', title: '⏰ Your match starts in 15 minutes', n: 6, at: d(1) }], maintenance: {} }; return ok(await sb.rpc('admin_notify_overview')) || {}; },
  async templates(): Promise<{ id: string; title: string; body: string; category: string; url: string | null }[]> { if (TEST) return [{ id: 'md', title: '🏏 MATCH STARTING SOON!', body: 'Today’s LCL match starts soon — make your fantasy team now!', category: 'match', url: 'index.html#/fantasy' }]; const { data } = await sb.from('notification_templates').select('*').order('sort'); return (data as any) || []; },
  async notifySend(x: { title: string; body: string; category: string; audience: string; users: string[]; url: string; priority: string; at: string | null; popup: boolean }): Promise<{ scheduled?: boolean; sent?: number }> {
    if (TEST) return x.at ? { scheduled: true } : { sent: 12 };
    return ok(await sb.rpc('admin_notify_send', { p_title: x.title, p_body: x.body, p_category: x.category, p_audience: x.audience, p_users: x.audience === 'selected' ? x.users : null, p_url: x.url, p_priority: x.priority, p_send_at: x.at, p_popup: !!x.popup })) || {};
  },
  async notifyCancel(id: number) { if (TEST) return; ok(await sb.rpc('admin_notify_cancel', { p_id: id })); },
  async pushFlush(): Promise<{ sent: number; failed: number } | null> { if (TEST) return null; try { const r = await fetch(SB_URL + '/functions/v1/lcl-push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); return r.ok ? await r.json() : null; } catch { return null; } },
  async maintSet(a: string, b: string, m: string, s: string) { if (TEST) return; ok(await sb.rpc('admin_maintenance', { p_start: a, p_end: b, p_message: m, p_services: s })); },
  async maintCancel() { if (TEST) return; ok(await sb.rpc('admin_maintenance_cancel')); }
};

export const NCAT: Record<string, [string, string]> = { match: ['🏏', 'Matches'], fantasy: ['🏆', 'Fantasy'], prediction: ['🎯', 'Predictions'], gold: ['🪙', 'Gold mining'], birthday: ['🎂', 'Birthday rewards'], festival: ['🎄', 'Festival rewards'], leaderboard: ['📊', 'Leaderboard'], tournament: ['📢', 'Announcements'], website: ['🌐', 'Website updates'] };
export const NAUD: [string, string][] = [['all', 'All registered fans'], ['selected', 'Selected fans'], ['fantasy', 'Fantasy participants (30 days)'], ['prediction', 'Prediction participants (30 days)'], ['contest', 'Contest participants (30 days)'], ['reward', 'Fans eligible for current rewards'], ['push', 'Fans who enabled phone notifications']];
export const NPAGES: [string, string][] = [['index.html', '🏠 Home'], ['index.html#/fantasy', '⭐ Fantasy'], ['index.html#/fantasy?tab=gold', '🪙 Gold & rewards'], ['index.html#/play', '🎯 Predictions'], ['index.html#/play?tab=board', '📊 Leaderboard'], ['index.html#/top4', '🏅 Top 4 pick'], ['index.html#/matches', '🏏 Matches'], ['index.html#/feedback', '💬 Feedback'], ['index.html#/notifications', '🔔 Notifications']];

// ---------------- phone notifications (web push) ----------------
const u8 = (b: string) => { const p = '='.repeat((4 - b.length % 4) % 4), s = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };
export const PUSH = {
  ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  standalone: () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true,
  supported: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname)),
  perm: () => ('Notification' in window ? Notification.permission : 'unsupported')
};
function devName() {
  const u = navigator.userAgent, br = /Edg\//.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser';
  const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (PUSH.ios && !/iPhone/.test(u)) ? 'iPad' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android phone' : 'Android tablet') : /Windows/.test(u) ? 'Windows PC' : /Mac OS X/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux PC' : 'Device';
  return os + ' · ' + (PUSH.standalone() ? 'LCL app' : br);
}
const devPlat = () => PUSH.ios ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'desktop';
let PK: string | null = null;
async function pushKey() { if (PK) return PK; let { data } = await sb.rpc('push_public_key'); if (!data) { await mg.pushFlush(); ({ data } = await sb.rpc('push_public_key')); } return (PK = (data as any) || null); }
async function pushSub(create: boolean) {
  const reg = (await navigator.serviceWorker.getRegistration('./')) || (await navigator.serviceWorker.register('sw.js', { scope: './' }));
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && create) { const key = await pushKey(); if (!key) throw new Error('Notifications are being set up — please try again in a few minutes.'); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(key) }); }
  return sub;
}
async function pushSave(sub: PushSubscription) { const j: any = sub.toJSON(); ok(await sb.rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_device: devName(), p_platform: devPlat() })); localStorage.setItem('lcl.pushEp', j.endpoint); }
export const push = {
  // call straight from the tap: the permission request must be the first thing that happens
  async enable(): Promise<string> {
    if (!PUSH.supported()) throw new Error(PUSH.ios && !PUSH.standalone() ? 'On iPhone, first add LCL to your Home Screen (Share → Add to Home Screen), open it from there, then turn on notifications.' : 'This browser can’t show notifications.');
    const p = await Notification.requestPermission();
    if (p !== 'granted') throw new Error(p === 'denied' ? 'Notifications are blocked for this site. Allow them in your browser or phone settings, then try again.' : 'Notifications were not allowed.');
    await pushSave((await pushSub(true))!);
    await sb.rpc('set_notif_prefs', { p: { push: true } });
    return '🔔 Notifications are on for this device!';
  },
  async off() { const sub = PUSH.supported() ? await pushSub(false).catch(() => null) : null; if (sub) { await sb.rpc('push_unsubscribe', { p_endpoint: sub.endpoint }); await sub.unsubscribe().catch(() => { }); } localStorage.setItem('lcl.pushEp', ''); },
  async here(): Promise<boolean> { if (!PUSH.supported() || PUSH.perm() !== 'granted') return false; const s = await pushSub(false).catch(() => null); return !!s && s.endpoint === localStorage.getItem('lcl.pushEp'); },
  // every visit: keep this device linked to whoever is signed in (only where the fan turned it on)
  async sync() { if (TEST || !PUSH.supported() || PUSH.perm() !== 'granted' || !localStorage.getItem('lcl.pushEp')) return; try { const sub = await pushSub(true); if (sub) await pushSave(sub); } catch { /* */ } },
  // link this phone to the signed-in account first, then queue the test and deliver it at once
  async test(): Promise<string> {
    const sub = await pushSub(true); if (!sub) throw new Error('Turn on notifications first.');
    await pushSave(sub);
    const id = ok(await sb.rpc('push_test'));
    if (!id) return 'A test was sent less than a minute ago — please wait a moment and try again.';
    const r = await mg.pushFlush();
    return r && r.sent ? 'Test sent to your phone 📲 — it should arrive in a few seconds.' : 'Test queued — it should arrive within a minute.';
  }
};
