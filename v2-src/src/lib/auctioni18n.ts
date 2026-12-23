import { useEffect, useState } from 'react';

// English / മലയാളം for the auction screens and the auctioneer's voice
export type Lang = 'en' | 'ml';
let lang: Lang = (() => { try { return localStorage.getItem('lcl.auc.lang') === 'ml' ? 'ml' : 'en'; } catch { return 'en'; } })();
const subs = new Set<(l: Lang) => void>();
export function setLang(l: Lang) { lang = l; try { localStorage.setItem('lcl.auc.lang', l); } catch { /* */ } subs.forEach(f => f(l)); }
export function useLang(): [Lang, (l: Lang) => void] { const [l, set] = useState(lang); useEffect(() => { subs.add(set); return () => { subs.delete(set); }; }, []); return [l, setLang]; }

const ML: Record<string, string> = {
  'Player on auction': 'ലേലത്തിലുള്ള താരം', 'Right to Match': 'റൈറ്റ് ടു മാച്ച്', 'Sold': 'വിറ്റു', 'Unsold': 'വിറ്റില്ല', 'Next up': 'അടുത്തത്',
  'Current bid': 'നിലവിലെ ബിഡ്', 'Starting price': 'അടിസ്ഥാന വില', 'Leading': 'മുന്നിൽ', 'No bids yet': 'ഇതുവരെ ബിഡ് ഇല്ല', 'Starts at': 'തുടക്ക വില',
  'SOLD!': 'വിറ്റു!', 'UNSOLD': 'വിറ്റില്ല', 'No team bid for this player.': 'ഈ താരത്തിനായി ആരും ബിഡ് ചെയ്തില്ല.',
  'BID': 'ബിഡ്', 'Leave bid': 'ബിഡ് വിടുക', '★ You lead': '★ നിങ്ങൾ മുന്നിൽ', 'Out of bidding': 'ബിഡിങ്ങിൽ നിന്ന് പുറത്ത്',
  'You can bid again on the next player.': 'അടുത്ത താരത്തിന് വീണ്ടും ബിഡ് ചെയ്യാം.', 'You can bid up to': 'പരമാവധി ബിഡ്',
  '⏸ Auction paused': '⏸ ലേലം താൽക്കാലികമായി നിർത്തി', 'Next set': 'അടുത്ത സെറ്റ്', 'Who will buy': 'ആര് വാങ്ങും',
  'Bidding war!': 'ബിഡിങ് പോരാട്ടം!', 'Steal!': 'ചുളുവിലയ്ക്ക്!', 'Big money!': 'വൻ തുക!', 'Last auction': 'കഴിഞ്ഞ ലേലം',
  'Waiting for the next player…': 'അടുത്ത താരത്തിനായി കാത്തിരിക്കുന്നു…', 'Bidding history': 'ബിഡ് ചരിത്രം', 'Paused': 'നിർത്തി',
};
export const tr = (s: string, l: Lang = lang) => l === 'ml' ? (ML[s] || s) : s;
export function useT() { const [l] = useLang(); return (s: string) => tr(s, l); }

// what the auctioneer says
export const voiceLines = {
  next: (n: string, p: number, u: string) => lang === 'ml' ? `അടുത്തത്: ${n}. അടിസ്ഥാന വില ${p} ${u}.` : `Next up: ${n}. Starting at ${p} ${u}.`,
  sold: (n: string, t: string, p: number, u: string, rtm?: boolean) => lang === 'ml' ? `വിറ്റു! ${n}, ${t} ടീമിലേക്ക്, ${p} ${u}${rtm ? ', റൈറ്റ് ടു മാച്ച് വഴി' : ''}!` : `Sold! ${n} goes to ${t} for ${p} ${u}${rtm ? ', with the Right to Match' : ''}!`,
  unsold: (n: string) => lang === 'ml' ? `${n} വിറ്റില്ല.` : `${n} is unsold.`,
  rtm: (t: string, n: string, p: number, u: string) => lang === 'ml' ? `റൈറ്റ് ടു മാച്ച്. ${t} ടീമിന് ${n}നെ ${p} ${u}ന് എടുക്കാം.` : `Right to Match. ${t} can take ${n} for ${p} ${u}.`,
  set: (s: string) => lang === 'ml' ? `അടുത്ത സെറ്റ്: ${s}` : s,
  war: () => lang === 'ml' ? 'ബിഡിങ് പോരാട്ടം!' : 'A bidding war!',
};
export function voiceLang() { return lang === 'ml' ? 'ml-IN' : 'en-IN'; }
export function hasMlVoice() { try { return speechSynthesis.getVoices().some(v => v.lang?.toLowerCase().startsWith('ml')); } catch { return false; } }
