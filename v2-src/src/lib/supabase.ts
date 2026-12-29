import { createClient, type Session } from '@supabase/supabase-js';

// Same Supabase project and accounts as the current LCL website (config.js). The publishable key is meant to be public.
export const SB_URL = (import.meta.env.VITE_SB_URL as string) || 'https://irowyqudtcthbgjciguy.supabase.co';   // VITE_SB_URL: local test copy only
const SB_KEY = 'sb_publishable_hy_BLGeyceUp1kid2i-sJA_kuqEPirp';
export const NOMAIL = '@members.lcl-league.netlify.app';

// "Remember me": ticked = stay signed in on this device; unticked = session ends when the browser closes.
// Same storage rule and keys as the current account page, so one sign-in works on both sites.
export const REM = {
  on: () => { try { return localStorage.getItem('lcl.remember') !== '0'; } catch { return true; } },
  set(v: boolean) { try { localStorage.setItem('lcl.remember', v ? '1' : '0'); } catch { /* ignore */ } }
};
const RStore = {
  getItem(k: string) { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } },
  setItem(k: string, v: string) { try { const keep = REM.on(); (keep ? localStorage : sessionStorage).setItem(k, v); (keep ? sessionStorage : localStorage).removeItem(k); } catch { /* ignore */ } },
  removeItem(k: string) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* ignore */ } }
};

// Phones on a weak connection (or just back from the background): a request can wait for ever ("Saving…" that never ends).
// So every request gets a time limit — it either answers or fails with a clear "no connection, try again".
const timedFetch: typeof fetch = (input, init = {}) => {
  const url = String(typeof input === 'string' ? input : (input as any).url || input);
  const ms = /\/storage\/v1\//.test(url) ? 120000 : /\/functions\/v1\//.test(url) ? 60000 : 25000;
  if (init.signal) return fetch(input, init);
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  return fetch(input, { ...init, signal: c.signal }).catch(e => { throw c.signal.aborted ? new TypeError('Failed to fetch (the connection timed out)') : e; }).finally(() => clearTimeout(t));
};
export const sb = createClient(SB_URL, SB_KEY, { auth: { storage: RStore, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit'}, global: { fetch: timedFetch } });
// coming back to the app: make sure the sign-in refresh runs again (it pauses while the page is hidden)
try { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sb.auth.startAutoRefresh(); else sb.auth.stopAutoRefresh(); }); } catch { /* */ }

export function friendly(m = ''): string {
  if (/Database error saving new user/i.test(m)) return 'This mobile number is already registered. Try signing in instead.';
  if (/profiles_mobile_key|duplicate key.*mobile/i.test(m)) return 'This mobile number is already used by another account.';
  if (/Invalid login|invalid.*credentials|wrong/i.test(m)) return 'Wrong mobile number, email or password.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a few minutes and try again.';
  if (/same.*password|should be different/i.test(m)) return 'Your new password must be different from the old one.';
  if (/weak|Password should/i.test(m)) return 'That password is too weak. Use 8+ characters with upper/lower case, a number and a symbol.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'No connection. Check your internet and try again.';
  if (/Email not confirmed/i.test(m)) return 'Please open the confirmation link we emailed you first.';
  return m || 'Something went wrong. Please try again.';
}
const ok = (r: any): any => { const { data, error } = r; if (error) throw new Error(friendly(error.message)); return data; };

export const COUNTRIES: [string, string, RegExp][] = [
  ['+971', 'UAE', /^5\d{8}$/], ['+91', 'India', /^[6-9]\d{9}$/], ['+966', 'Saudi Arabia', /^5\d{8}$/],
  ['+974', 'Qatar', /^[3-7]\d{7}$/], ['+968', 'Oman', /^[79]\d{7}$/], ['+973', 'Bahrain', /^[3-9]\d{7}$/],
  ['+965', 'Kuwait', /^[4569]\d{7}$/], ['+92', 'Pakistan', /^3\d{9}$/], ['+94', 'Sri Lanka', /^7\d{8}$/],
  ['+880', 'Bangladesh', /^1\d{9}$/], ['+977', 'Nepal', /^9\d{9}$/], ['+44', 'UK', /^7\d{9}$/],
  ['+1', 'USA / Canada', /^\d{10}$/], ['+61', 'Australia', /^4\d{8}$/]
];
const E164 = /^\+[1-9]\d{7,14}$/;
export function normMobile(cc: string, raw: string): string | null {
  let d = String(raw || '').replace(/[\s\-().]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (d.startsWith('+')) return E164.test(d) ? d : null;
  if (!/^\d+$/.test(d) || !cc) return null;
  d = d.replace(/^0+/, '');
  const c = COUNTRIES.find(x => x[0] === cc);
  if (c && !c[2].test(d)) return null;
  return E164.test(cc + d) ? cc + d : null;
}
export const okEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;
export const realEmail = (e?: string | null) => (e && !String(e).toLowerCase().endsWith(NOMAIL)) ? e : '';
const noMailFor = (m: string) => 'm' + String(m).replace(/\D/g, '') + NOMAIL;

export function pwCheck(p: string, mobile = '') {
  const r = { len: p.length >= 8, up: /[A-Z]/.test(p), low: /[a-z]/.test(p), num: /\d/.test(p), sym: /[^A-Za-z0-9]/.test(p) };
  let bad = '';
  const digits = mobile.replace(/\D/g, '');
  if (/^(.)\1+$/.test(p)) bad = 'Avoid repeating one character';
  if (['password', '123456', 'qwerty', 'cricket', 'lcl'].some(c => p.toLowerCase().includes(c))) bad = 'Too easy to guess — avoid common words';
  if (digits.length > 6 && p.includes(digits.slice(-6))) bad = 'Don’t use your mobile number in the password';
  if (p.length > 72) bad = 'Maximum 72 characters';
  const score = Object.values(r).filter(Boolean).length + (p.length >= 12 ? 1 : 0) - (bad ? 2 : 0);
  return { r, bad, ok: Object.values(r).every(Boolean) && !bad, score: Math.max(0, score) };
}

const here = () => location.origin + location.pathname;

export type Profile = { id: string; full_name: string | null; mobile: string | null; role: string | null; team: string | null; photo_path: string | null; [k: string]: unknown };
export type PlayerLink = { user_id: string; player_key: string; player_name: string; team: string | null; intl_team?: string | null; status: 'pending' | 'approved' | 'rejected'; note: string | null; requested_at: string; decided_at: string | null };
export type AdminLink = PlayerLink & { full_name: string | null; mobile: string | null };
export type PlayerInfo = { full?: string; district?: string; location?: string; natTeam?: string; role?: string; bat?: string; bowl?: string; jersey?: string; fav?: string; about?: string };
export type PrivateDates = { dob?: string; anniv?: string };
export type PlayerEdit = { id: number; user_id: string; player_key: string; player_name: string; photo_path: string | null; info: PlayerInfo | null; private?: PrivateDates | null; status: 'pending' | 'approved' | 'rejected' | 'cancelled'; published: string | null; note: string | null; requested_at: string; decided_at: string | null };
export type AdminEdit = PlayerEdit & { full_name: string | null; mobile: string | null; cur_photo: string | null; cur_info: PlayerInfo | null; cur_private?: PrivateDates | null };
export type TeamAdmin = { id: string; name: string | null; mobile: string | null; head: boolean; blocked: boolean };
export type PublicPlayer = { player_key: string; photo_path: string | null; info: PlayerInfo; updated_at: string };
export type Notif = { id: number; category: string; title: string; body: string; url: string | null; priority: string; created_at: string; read: boolean };

// local screenshot builds only (VITE_TEST_AUTH=1): fake player-link answers so the screens can be filmed
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const tGet = (k: string, d: any) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const tSet = (k: string, v: any) => localStorage.setItem(k, JSON.stringify(v));
const missing = (e: any) => /function|schema cache|does not exist/i.test(e?.message || '');
const PB = 'player-photos';
const tLink = () => { try { return JSON.parse(localStorage.getItem('t.link') || 'null'); } catch { return null; } };
export const api = {
  async session(): Promise<Session | null> { const r: any = await Promise.race([sb.auth.getSession(), new Promise(res => setTimeout(() => res(null), 8000))]); return r?.data?.session ?? null; },
  async profile(): Promise<Profile | null> {
    const s = await this.session(); if (!s) return null;
    return ok(await sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle()) as Profile | null;
  },
  // sign in with an email address, or with a mobile number (the same "mobile-login" function the current site uses)
  async login(id: string, password: string, cc: string) {
    if (id.includes('@')) { ok(await sb.auth.signInWithPassword({ email: id.trim().toLowerCase(), password })); return; }
    const mobile = normMobile(cc, id);
    if (!mobile) throw new Error('Enter a valid mobile number (pick the right country) or your email address.');
    const { data, error } = await sb.functions.invoke('mobile-login', { body: { mobile, password } });
    if (error) { let m = error.message; try { const j = await (error as any).context.json(); m = j.error || m; } catch { /* ignore */ } throw new Error(friendly(m)); }
    if (data && data.error) throw new Error(friendly(data.error));
    ok(await sb.auth.setSession(data));
  },
  async register(o: { full_name: string; mobile: string; email: string; password: string }) {
    const noMail = !o.email; const email = o.email || noMailFor(o.mobile);
    const { data, error } = await sb.auth.signUp({ email, password: o.password, options: { data: { full_name: o.full_name, mobile: o.mobile }, emailRedirectTo: here() } });
    if (error) throw new Error(friendly(error.message));
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error(noMail ? 'This mobile number is already registered. Try signing in instead.' : 'This email is already registered. Sign in, or use “Forgot password”.');
    return { confirm: !data.session, noMail };
  },
  // forgot password by mobile or email: emails a reset link when the account has an email, otherwise asks the admins to help
  async forgotAny(idv: string): Promise<{ kind: 'email' | 'admin' | 'none'; to?: string }> {
    if (TEST) return /@/.test(idv) ? { kind: 'email', to: 'yo•••@gmail.com' } : { kind: 'admin' };
    try { localStorage.setItem('lcl.recoverAt', String(Date.now())); } catch { /* */ }
    const { data, error } = await sb.rpc('password_forgot', { p_id: idv, p_redirect: here() });
    if (error) { if (/function|schema cache|does not exist/i.test(error.message) && /@/.test(idv)) { await api.forgot(idv); return { kind: 'email', to: idv }; } throw new Error(friendly(error.message)); }
    return data as any;
  },
  async setEmail(email: string) { if (TEST) return; ok(await sb.rpc('set_my_email', { p_email: email })); await sb.auth.refreshSession(); },
  async pwHelp(): Promise<{ id: number; user_id: string; name: string; mobile: string; created_at: string }[]> { if (TEST) return [{ id: 1, user_id: 'u1', name: 'Vipin', mobile: '+971501234567', created_at: new Date().toISOString() }]; const r = await sb.rpc('admin_password_help'); return r.error ? [] : (r.data as any) || []; },
  async pwHelpDone(u: string) { if (TEST) return; await sb.rpc('admin_password_help_done', { p_user: u }); },
  async linkSetIntl(intl: string | null) { if (TEST) { const l = JSON.parse(localStorage.getItem('t.link') || 'null'); if (l) localStorage.setItem('t.link', JSON.stringify({ ...l, intl_team: intl })); return; } await sb.rpc('player_link_set_intl', { p_intl: intl || '' }); },
  async adminLinkSetIntl(u: string, intl: string) { if (TEST) return; await sb.rpc('admin_link_set_intl', { p_user: u, p_intl: intl }); },
  async forgot(email: string) { try { localStorage.setItem('lcl.recoverAt', String(Date.now())); } catch { /* */ } ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: here() })); },
  async setPassword(password: string) { ok(await sb.auth.updateUser({ password })); },
  async changePassword(cur: string, next: string) {
    const s = await this.session(); if (!s) throw new Error('Please sign in again.');
    // the server checks the current password (supabase/change_password.sql, 59)
    const r = await sb.rpc('change_my_password', { p_current: cur, p_new: next });
    if (!r.error) {
      if (r.data === 'wrong') throw new Error('Your current password is not correct.');
      if (r.data === 'locked') throw new Error('Too many wrong tries. Please wait 15 minutes and try again.');
      if (r.data === 'ok') return;
    } else if (!/function .* does not exist|schema cache/i.test(r.error.message)) throw new Error(friendly(r.error.message.replace(/^.*?:\s*/, '')));
    // older server without that function: check on this device
    const { error } = await sb.auth.signInWithPassword({ email: s.user.email || '', password: cur });
    if (error) throw new Error('Your current password is not correct.');
    ok(await sb.auth.updateUser({ password: next }));
  },
  async updateProfile(p: Partial<Profile>) { const s = await this.session(); return ok(await sb.from('profiles').update(p).eq('id', s!.user.id).select().single()) as Profile; },
  async uploadPhoto(blob: Blob) {
    const s = await this.session(); if (!s) throw new Error('Please sign in again.');
    const path = `${s.user.id}/avatar-${Date.now()}.jpg`;
    ok(await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
    const old = (await this.profile())?.photo_path;
    await this.updateProfile({ photo_path: path });
    if (old && old !== path) sb.storage.from('avatars').remove([old]);
    return path;
  },
  async photoUrl(path?: string | null) { if (!path) return null; const { data } = await sb.storage.from('avatars').createSignedUrl(path, 3600); return data?.signedUrl || null; },
  async logout() { await sb.auth.signOut({ scope: 'local' }); },
  async notifs(n = 80): Promise<Notif[]> { if (TEST) { const d = (h: number) => new Date(Date.now() - h * 6e4).toISOString(); return [{ id: 3, category: 'match', title: '⏰ Your match starts in 15 minutes', body: 'Mumbai Indians vs Sunrisers Hyderabad starts at 6:00 PM UAE / 7:30 PM IST. Be ready, Fadu!', url: 'index.html', priority: 'high', created_at: d(1), read: false }, { id: 2, category: 'match', title: '🏏 You have a match today!', body: 'Mumbai Indians vs Sunrisers Hyderabad at 6:00 PM UAE / 7:30 PM IST. Good luck, Fadu!', url: 'index.html', priority: 'high', created_at: d(570), read: false }, { id: 1, category: 'website', title: '✅ Player profile linked', body: 'Your account is now linked to Fadu. You’ll get a reminder on match days and 15 minutes before each match.', url: null, priority: 'normal', created_at: d(1440), read: true }]; } return (ok(await sb.rpc('my_notifications', { p_limit: n })) as Notif[]) || []; },
  async notifUnread(): Promise<number> { if (TEST) return 2; const { data, error } = await sb.rpc('notif_unread'); return error ? 0 : +data || 0; },
  async notifMark(ids: number[] | null, a: 'read' | 'unread' | 'delete') { ok(await sb.rpc('notif_mark', { p_ids: ids, p_action: a })); },
  async notifPrefs(): Promise<Record<string, boolean> | null> { return ok(await sb.rpc('my_notif_prefs')) as any; },
  async setNotifPrefs(p: Record<string, boolean>) { return ok(await sb.rpc('set_notif_prefs', { p })); },
  async wallet(): Promise<any> { const { data } = await sb.rpc('my_wallet'); return (data || [])[0] || null; },
  async scQueue(): Promise<any[]> { return (ok(await sb.rpc('scorecard_queue')) as any[]) || []; },
  async notifyOverview(): Promise<any> { return ok(await sb.rpc('admin_notify_overview')) || {}; },
  async notifySend(x: { title: string; body: string; category: string; url: string }) {
    return ok(await sb.rpc('admin_notify_send', { p_title: x.title, p_body: x.body, p_category: x.category, p_audience: 'all', p_users: null, p_url: x.url || null, p_priority: 'normal', p_send_at: null, p_popup: false }));
  },
  // player profile links: a fan links his account to his player; an admin approves it
  async myLink(): Promise<PlayerLink | null | undefined> { if (TEST) return tLink(); const { data, error } = await sb.rpc('my_player_link'); if (error) { if (/function|schema cache|does not exist/i.test(error.message)) return undefined; throw new Error(friendly(error.message)); } return data as any; },
  async linkTaken(): Promise<string[]> { if (TEST) return []; const { data } = await sb.rpc('player_links_taken'); return (data as any) || []; },
  async linkRequest(key: string, name: string, team: string | null) { if (TEST) { localStorage.setItem('t.link', JSON.stringify({ user_id: 't', player_key: key, player_name: name, team, status: 'pending', note: null, requested_at: new Date().toISOString(), decided_at: null })); return; } return ok(await sb.rpc('player_link_request', { p_key: key, p_name: name, p_team: team })); },
  async linkCancel() { ok(await sb.rpc('player_link_cancel')); },
  async adminLinks(): Promise<AdminLink[] | undefined> { if (TEST) { const l = tLink(); return l ? [{ ...l, full_name: 'Fahad Hameed', mobile: '+971 50 123 4567' }] : []; } const { data, error } = await sb.rpc('admin_player_links'); if (error) { if (/function|schema cache|does not exist/i.test(error.message)) return undefined; throw new Error(friendly(error.message)); } return (data as any) || []; },
  async adminLinkDecide(u: string, approve: boolean, note?: string) { if (TEST) { const l = tLink(); localStorage.setItem('t.link', JSON.stringify({ ...l, status: approve ? 'approved' : 'rejected' })); return; } ok(await sb.rpc('admin_player_link_decide', { p_user: u, p_approve: approve, p_team: null, p_note: note || null })); },
  // weekly backups kept inside Supabase (supabase/backup_weekly.sql)
  async backupStatus(): Promise<{ head: boolean; runs: { tag: string; taken_at: string; tables: number; rows: number }[] } | undefined> {
    if (TEST) return { head: true, runs: [{ tag: '20261227_0253', taken_at: '2026-12-26T21:23:00Z', tables: 118, rows: 23025 }] };
    const { data, error } = await sb.rpc('admin_backup_status'); if (error) { if (missing(error)) return undefined; throw new Error(friendly(error.message)); } return data as any; },
  async backupNow(): Promise<string> { return ok(await sb.rpc('admin_backup_now')) as any; },
  async backupDownload(tag: string): Promise<any> { if (TEST) return { tag, tables: {} }; return ok(await sb.rpc('admin_backup_download', { p_tag: tag })); },
  async adminLinkRemove(u: string) { ok(await sb.rpc('admin_player_link_remove', { p_user: u })); },
  // linked players update their photo and details; admins publish them
  async myEdits(): Promise<PlayerEdit[] | undefined> { if (TEST) return tGet('t.edits', []); const { data, error } = await sb.rpc('my_player_edits'); if (error) { if (missing(error)) return undefined; throw new Error(friendly(error.message)); } return (data as any) || []; },
  async uploadPlayerPhoto(blob: Blob): Promise<string> {
    if (TEST) return await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(blob); });
    const s = await this.session(); if (!s) throw new Error('Please sign in again.');
    const path = `${s.user.id}/${Date.now()}.jpg`;
    ok(await sb.storage.from(PB).upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
    return path;
  },
  async editSubmit(photo: string | null, info: PlayerInfo | null, priv: PrivateDates | null = null) {
    if (TEST) { const l = tLink(); const e = tGet('t.edits', []).map((x: any) => x.status === 'pending' ? { ...x, status: 'cancelled' } : x); tSet('t.edits', [{ id: Date.now(), user_id: 't', player_key: l.player_key, player_name: l.player_name, photo_path: photo, info, private: priv, status: 'pending', published: null, note: null, requested_at: new Date().toISOString(), decided_at: null }, ...e]); return; }
    const r = ok(await sb.rpc('player_edit_submit', { p_photo: photo, p_info: info, p_private: priv })) as any;
    if (r?.stale?.length) sb.storage.from(PB).remove(r.stale);
  },
  async editCancel(id: number) { if (TEST) { tSet('t.edits', tGet('t.edits', []).map((x: any) => x.id === id ? { ...x, status: 'cancelled' } : x)); return; } const ph = ok(await sb.rpc('player_edit_cancel', { p_id: id })); if (ph) sb.storage.from(PB).remove([ph]); },
  async publicPlayers(): Promise<PublicPlayer[]> { if (TEST) return tGet('t.pub', []); const { data, error } = await sb.rpc('player_public_profiles'); return error ? [] : (data as any) || []; },
  async playerPhotoUrls(paths: string[]): Promise<Record<string, string>> {
    const out: Record<string, string> = {}; const real = paths.filter(p => p && !p.startsWith('data:'));
    paths.filter(p => p && p.startsWith('data:')).forEach(p => { out[p] = p; });
    if (real.length) { const { data } = await sb.storage.from(PB).createSignedUrls(real, 7 * 86400); (data || []).forEach((d: any) => { if (d.signedUrl && d.path) out[d.path] = d.signedUrl; }); }
    return out;
  },
  async adminEdits(): Promise<AdminEdit[] | undefined> { if (TEST) { const pub = tGet('t.pub', []); return tGet('t.edits', []).filter((x: any) => x.status !== 'cancelled').map((x: any) => { const c = pub.find((y: any) => y.player_key === x.player_key); return { ...x, full_name: 'Vipin', mobile: '+971 50 123 4567', cur_photo: c?.photo_path || null, cur_info: c?.info || null }; }); } const { data, error } = await sb.rpc('admin_player_edits'); if (error) { if (missing(error)) return undefined; throw new Error(friendly(error.message)); } return (data as any) || []; },
  async adminEditDecide(id: number, photo: boolean, info: boolean, note?: string) {
    if (TEST) { const all = tGet('t.edits', []), e = all.find((x: any) => x.id === id); const pub = tGet('t.pub', []); if (photo || info) { const c = pub.find((y: any) => y.player_key === e.player_key) || { player_key: e.player_key, photo_path: null, info: {}, updated_at: '' }; if (photo && e.photo_path) c.photo_path = e.photo_path; if (info && e.info) c.info = { ...c.info, ...e.info }; tSet('t.pub', [...pub.filter((y: any) => y.player_key !== e.player_key), c]); } tSet('t.edits', all.map((x: any) => x.id === id ? { ...x, status: photo || info ? 'approved' : 'rejected', published: photo && info ? 'both' : photo ? 'photo' : info ? 'info' : null, note: note || null } : x)); return; }
    ok(await sb.rpc('admin_player_edit_decide', { p_id: id, p_photo: photo, p_info: info, p_note: note || null }));
  },
  // admin team (head admin adds/removes admins) and the log of admin changes
  async adminTeam(): Promise<{ me_head: boolean; admins: TeamAdmin[] } | undefined> { if (TEST) return { me_head: true, admins: [{ id: 't', name: 'Fahad Hameed', mobile: '+971500000000', head: true, blocked: false }, ...tGet('t.admins', [])] }; const { data, error } = await sb.rpc('admin_team'); if (error) { if (missing(error)) return undefined; throw new Error(friendly(error.message)); } return data as any; },
  async adminTeamSearch(q: string): Promise<{ id: string; name: string; mobile: string; role: string; player?: string }[]> { if (TEST) return [{ id: 'u1', name: 'Vipin', mobile: '+971501234567', role: 'user' }, { id: 'u2', name: 'Sabir', mobile: '+971559876543', role: 'team_owner' }].filter(x => x.name.toLowerCase().includes(q.toLowerCase())); return (ok(await sb.rpc('admin_team_search', { q })) as any) || []; },
  async adminTeamSet(id: string, admin: boolean, name = '') { if (TEST) { const a = tGet('t.admins', []).filter((x: any) => x.id !== id); if (admin) a.push({ id, name, mobile: '', head: false, blocked: false }); tSet('t.admins', a); return; } ok(await sb.rpc('admin_team_set', { p_user: id, p_admin: admin })); },
  async adminActivity(actor?: string): Promise<any[]> { if (TEST) return [{ at: new Date().toISOString(), actor: 't', actor_name: 'Sabir', area: 'lcl_player_edits', action: 'update', target: '12', detail: { status: { from: 'pending', to: 'approved' } } }, { at: new Date(Date.now() - 36e5).toISOString(), actor: 't', actor_name: 'Fahad Hameed', area: 'profiles', action: 'update', target: 'u2', target_name: 'Sabir', detail: { role: { from: 'user', to: 'admin' } } }, { at: new Date(Date.now() - 72e5).toISOString(), actor: 't', actor_name: 'Sabir', area: 'lcl_scorecard_uploads', action: 'insert', target: '88', detail: { file_name: 'Stumps_Match_Report.pdf' } }]; return (ok(await sb.rpc('admin_activity', { p_limit: 200, p_actor: actor || null })) as any) || []; },
  // names for yesterday / today / tomorrow (India date); each phone keeps its own date, so wishes last the member's whole day
  async celebrationsNear(): Promise<{ kind: string; name: string; md: string }[]> { if (TEST) return [];
    const r = await sb.rpc('celebrations_near'); if (!r.error) return (r.data as any) || [];
    const t = await sb.rpc('celebrations_today'); const md = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(5, 10); return t.error ? [] : ((t.data as any) || []).map((x: any) => ({ ...x, md })); },
  async celebrationsToday(): Promise<{ kind: string; name: string }[]> { if (TEST) return []; const { data, error } = await sb.rpc('celebrations_today'); return error ? [] : (data as any) || []; },
  async activity(): Promise<any> { const { data } = await sb.rpc('activity_stats'); return (data || [])[0] || null; }
};

// the signed-in user's id, without ever waiting for ever (falls back to the stored session)
export async function myUid(): Promise<string | undefined> {
  const quick = new Promise<null>(r => setTimeout(() => r(null), 6000));
  const s: any = await Promise.race([sb.auth.getSession().catch(() => null), quick]);
  const id = s?.data?.session?.user?.id; if (id) return id;
  try { for (const st of [localStorage, sessionStorage]) for (let i = 0; i < st.length; i++) { const k = st.key(i)!; if (/^sb-.*-auth-token$/.test(k)) { const v = JSON.parse(st.getItem(k) || 'null'); if (v?.user?.id) return v.user.id; } } } catch { /* */ }
  return undefined;
}

// Time-critical calls (live quiz): straight to the database with the saved sign-in, without waiting in the
// sign-in library's queue (which can stall for many seconds when the phone wakes up). 6 s limit per try.
// Falls back to the normal client if the saved sign-in is missing or expired.
export async function fastRpc<T = any>(fn: string, args: Record<string, any>, ms = 6000): Promise<{ data: T | null; error: { message: string } | null }> {
  let tok = '';
  try { const k = Object.keys(localStorage).concat(Object.keys(sessionStorage)).find(x => /^sb-.*-auth-token$/.test(x));
    const raw = k ? (localStorage.getItem(k) ?? sessionStorage.getItem(k)) : null; const s = raw ? JSON.parse(raw) : null;
    if (s?.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now() + 15000)) tok = s.access_token; } catch { /* */ }
  if (!tok) return sb.rpc(fn, args) as any;
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', signal: c.signal, headers: { apikey: SB_KEY, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    const txt = await r.text(); let body: any = null; try { body = txt ? JSON.parse(txt) : null; } catch { body = txt; }
    if (r.status === 401) return sb.rpc(fn, args) as any;
    if (!r.ok) return { data: null, error: { message: body?.message || `HTTP ${r.status}` } };
    return { data: body, error: null };
  } catch { return { data: null, error: { message: c.signal.aborted ? 'timeout' : 'network' } }; }
  finally { clearTimeout(t); }
}
