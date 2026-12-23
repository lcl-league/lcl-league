import { sb } from './supabase';

// Campaigns (support pop-ups + floating buttons made on the Admin page) and Family Corner channels — see supabase/community.sql.
const TEST = import.meta.env.VITE_TEST_AUTH === '1';
const Z = '\u200c';

export type Campaign = {
  id: number; title: string; body: string; lang: 'en' | 'ml'; theme: Theme; icon: string; button_text: string; url: string;
  share_text: string; later_text: string; fab_label: string; popup: boolean; daily: boolean; sort: number; updated_at?: string; show_days?: number | null;
  active?: boolean; starts_at?: string; ends_at?: string | null; views?: number; clicks?: number; shares?: number;
};
export type Channel = { id: number; name: string; relation: 'player' | 'friend' | 'family'; player_name: string; team: string; note: string; about: string; url: string; sort: number; active?: boolean };
export type Theme = 'pink' | 'gold' | 'blue' | 'green';

// shown until community.sql has been run, so nothing disappears in between
const NAZRIYA_URL = 'https://youtube.com/@noufinesriscreationzz7206';
export const FALLBACK_CAMPAIGNS: Campaign[] = [{
  id: -1, lang: 'ml', theme: 'pink', icon: '❤️', url: NAZRIYA_URL, popup: true, daily: true, sort: 1, show_days: 7,
  title: 'ഒരു ചെറിയ സഹായം...\nവലിയൊരു പ്രതീക്ഷ!',
  body: `# പ്രിയപ്പെട്ട LCL കുടുംബാംഗങ്ങളേ, ❤️

ഇന്ന് ക്രിക്കറ്റിനപ്പുറം ഒരു നല്ല കാര്യത്തിനായി നമുക്ക് ഒരുമിക്കാം.

നമ്മുടെ പ്രിയ സുഹൃത്ത് ആൻസന്റെ സുഹൃത്തായ **നസ്രിയ അഷ്${Z}റഫ്** ജന്മനാ SMA (Spinal Muscular Atrophy) എന്ന രോഗം ബാധിച്ച് നടക്കാൻ സാധിക്കാത്ത അവസ്ഥയിലാണ്.

ജീവിതത്തിലെ പ്രതിസന്ധികൾക്കിടയിലും നസ്രിയ സ്വന്തമായി ഒരു യൂട്യൂബ് ചാനൽ ആരംഭിച്ചിട്ടുണ്ട്. ❤️

നമുക്ക് എല്ലാവർക്കും സാമ്പത്തികമായി സഹായിക്കാൻ കഴിഞ്ഞെന്നുവരില്ല.
പക്ഷേ, നമ്മുടെ വിലപ്പെട്ട സമയത്തിൽ നിന്ന് ഏതാനും മിനിറ്റുകൾ മാറ്റിവെച്ചാൽ നസ്രിയയ്ക്ക് വലിയൊരു പിന്തുണ നൽകാൻ സാധിക്കും.

- നസ്രിയയുടെ യൂട്യൂബ് ചാനൽ സബ്${Z}സ്${Z}ക്രൈബ് ചെയ്യുക.
- വീഡിയോകൾ കാണുകയും പ്രോത്സാഹിപ്പിക്കുകയും ചെയ്യുക.
- സുഹൃത്തുക്കൾക്കും കുടുംബാംഗങ്ങൾക്കും ചാനൽ ഷെയർ ചെയ്യുക.
- കൂടുതൽ ആളുകളിലേക്ക് ഈ സന്ദേശം എത്തിക്കുക.

നമ്മുടെ ഓരോരുത്തരുടെയും ചെറിയ പിന്തുണ നസ്രിയയുടെ ചാനൽ വളരാനും ഭാവിയിൽ അതിലൂടെ വരുമാനം നേടാനുമുള്ള അവസരങ്ങൾ സൃഷ്ടിക്കും.

> ക്രിക്കറ്റ് കളിക്കളത്തിൽ നമ്മൾ ഒരു ടീമാണ്...
> ജീവിതത്തിലും നമുക്ക് ഒരുമിച്ച് നിൽക്കാം! ❤️

~ നമ്മുടെ ഒരു സബ്${Z}സ്${Z}ക്രിപ്ഷൻ...
~ നസ്രിയയുടെ നാളെയിലേക്കുള്ള ഒരു പ്രതീക്ഷയാകട്ടെ! ❤️`,
  button_text: `സബ്${Z}സ്${Z}ക്രൈബ് ചെയ്ത് പിന്തുണയ്ക്കൂ ❤️`, share_text: 'സുഹൃത്തുക്കൾക്ക് ഷെയർ ചെയ്യൂ', later_text: 'പിന്നീട് നോക്കാം', fab_label: 'ഒരു സുഹൃത്തിനെ സഹായിക്കാം',
}];
export const FALLBACK_CHANNELS: Channel[] = [
  { id: -1, name: 'Gokul Subhash', relation: 'player', player_name: 'Gokul Subhash', team: 'KKR', note: '', about: 'Our own LCL player — please subscribe and support!', url: 'https://youtube.com/@gokulsubhash', sort: 1 },
  { id: -2, name: 'Nazriya Ashraf', relation: 'friend', player_name: '', team: '', note: 'Friend of Anson', about: 'Nazriya started her own YouTube channel. A subscribe, a view and a share mean a lot ❤️', url: NAZRIYA_URL, sort: 2 },
];

const missing = (m: string) => /function|schema cache|does not exist|relation/i.test(m);
const tGet = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const tSet = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
const okv = (r: { error: any; data?: any }) => { if (r.error) throw new Error(missing(r.error.message) ? 'Please run supabase/community.sql in Supabase first.' : r.error.message); return r.data; };

export const community = {
  async campaigns(): Promise<Campaign[]> {
    if (TEST) return tGet<Campaign[]>('t.cp', FALLBACK_CAMPAIGNS).filter(c => c.active !== false);
    const r = await sb.rpc('active_campaigns'); if (r.error) return missing(r.error.message) ? FALLBACK_CAMPAIGNS : []; return (r.data as any) || [];
  },
  hit(id: number, kind: 'view' | 'click' | 'share') { if (TEST || id < 0) return; sb.rpc('campaign_hit', { p_id: id, p_kind: kind }).then(() => { }, () => { }); },
  async channels(): Promise<Channel[]> {
    if (TEST) return tGet<Channel[]>('t.ch', FALLBACK_CHANNELS).filter(c => c.active !== false);
    const r = await sb.rpc('public_channels'); if (r.error) return missing(r.error.message) ? FALLBACK_CHANNELS : []; return (r.data as any) || [];
  },
  // admin
  async adminCampaigns(): Promise<Campaign[] | undefined> { if (TEST) return tGet('t.cp', FALLBACK_CAMPAIGNS.map(c => ({ ...c, id: 1, active: true, views: 120, clicks: 34, shares: 9 }))); const r = await sb.rpc('admin_campaigns'); if (r.error && missing(r.error.message)) return undefined; return okv(r) || []; },
  async saveCampaign(c: Partial<Campaign>) { const id = await community.saveCampaign0(c); if (!TEST && id && 'show_days' in c) { const r = await sb.rpc('admin_campaign_days', { p_id: id, p_days: c.show_days || null }); if (r.error && !missing(r.error.message)) throw new Error(r.error.message); } return id; },
  async saveCampaign0(c: Partial<Campaign>) { if (TEST) { const all = await community.adminCampaigns() || []; const id = c.id || Date.now(); tSet('t.cp', c.id ? all.map(x => x.id === c.id ? { ...x, ...c } : x) : [...all, { ...c, id, views: 0, clicks: 0, shares: 0 }]); return id; } return okv(await sb.rpc('admin_campaign_save', { p: c })) as number; },
  async deleteCampaign(id: number) { if (TEST) { tSet('t.cp', (await community.adminCampaigns() || []).filter(x => x.id !== id)); return; } okv(await sb.rpc('admin_campaign_delete', { p_id: id })); },
  async adminChannels(): Promise<Channel[] | undefined> { if (TEST) return tGet('t.ch', FALLBACK_CHANNELS.map((c, i) => ({ ...c, id: i + 1, active: true }))); const r = await sb.rpc('admin_channels'); if (r.error && missing(r.error.message)) return undefined; return okv(r) || []; },
  async saveChannel(c: Partial<Channel>) { if (TEST) { const all = await community.adminChannels() || []; const id = c.id || Date.now(); tSet('t.ch', c.id ? all.map(x => x.id === c.id ? { ...x, ...c } : x) : [...all, { ...c, id }]); return id; } return okv(await sb.rpc('admin_channel_save', { p: c })) as number; },
  async deleteChannel(id: number) { if (TEST) { tSet('t.ch', (await community.adminChannels() || []).filter(x => x.id !== id)); return; } okv(await sb.rpc('admin_channel_delete', { p_id: id })); },
};

// platform from a link
export const platformOf = (url: string) => /youtu\.?be/i.test(url) ? 'youtube' : /instagram\./i.test(url) ? 'instagram' : /facebook\.|fb\.com/i.test(url) ? 'facebook' : /tiktok\./i.test(url) ? 'tiktok' : /(x|twitter)\.com/i.test(url) ? 'x' : 'web';
export const PLATFORM: Record<string, { name: string; cta: string; bg: string }> = {
  youtube: { name: 'YouTube', cta: 'Subscribe on YouTube', bg: '#ff0000' }, instagram: { name: 'Instagram', cta: 'Follow on Instagram', bg: 'linear-gradient(45deg,#f9a825,#e1306c,#833ab4)' },
  facebook: { name: 'Facebook', cta: 'Follow on Facebook', bg: '#1877f2' }, tiktok: { name: 'TikTok', cta: 'Follow on TikTok', bg: '#111' }, x: { name: 'X', cta: 'Follow on X', bg: '#111' }, web: { name: 'Website', cta: 'Open', bg: '#334155' },
};
export const cleanUrl = (u: string) => { try { const x = new URL(u.trim()); x.searchParams.delete('si'); x.searchParams.delete('igsh'); x.searchParams.delete('utm_source'); return x.toString().replace(/\?$/, ''); } catch { return u.trim(); } };

// colour sets for the pop-up (CSS variables, so any theme works with the same markup)
export const THEMES: Record<Theme, { label: string; vars: Record<string, string> }> = {
  pink: { label: 'Pink & red', vars: { '--a': '#e11d48', '--ad': '#9f1239', '--s1': '#ffe4ec', '--s2': '#fff1f5', '--r': '#fecdd3', '--b': '#f472b6', '--h': '#fb7185', '--t': '#3b1220' } },
  gold: { label: 'LCL gold', vars: { '--a': '#d97706', '--ad': '#92400e', '--s1': '#fef3c7', '--s2': '#fffbeb', '--r': '#fde68a', '--b': '#f59e0b', '--h': '#fbbf24', '--t': '#3a2506' } },
  blue: { label: 'Blue', vars: { '--a': '#2563eb', '--ad': '#1e3a8a', '--s1': '#dbeafe', '--s2': '#eff6ff', '--r': '#bfdbfe', '--b': '#38bdf8', '--h': '#60a5fa', '--t': '#0f1e3d' } },
  green: { label: 'Green', vars: { '--a': '#059669', '--ad': '#065f46', '--s1': '#d1fae5', '--s2': '#ecfdf5', '--r': '#a7f3d0', '--b': '#34d399', '--h': '#34d399', '--t': '#05271c' } },
};
