import { useEffect, useState } from 'react';

// Website language: English or Malayalam for menus and page / section headings.
// Names, numbers, scorecards and long explanations stay in English.
export type Lang = 'en' | 'ml';
export const getLang = (): Lang => { try { return localStorage.getItem('lcl.lang') === 'ml' ? 'ml' : 'en'; } catch { return 'en'; } };
export const setLang = (l: Lang) => { try { localStorage.setItem('lcl.lang', l); } catch { /* */ } document.documentElement.lang = l; window.dispatchEvent(new Event('lcl-lang')); };
export function useLangSetting() { const [l, setL] = useState<Lang>(getLang); useEffect(() => { const f = () => setL(getLang()); addEventListener('lcl-lang', f); return () => removeEventListener('lcl-lang', f); }, []); return l; }

const ML: Record<string, string> = {
  // menu
  'Home': 'ഹോം', 'Match day': 'മത്സര ദിനം', 'Match Day': 'മത്സര ദിനം', 'Matches': 'മത്സരങ്ങൾ', 'Calendar': 'കലണ്ടർ', 'Tournaments': 'ടൂർണമെന്റുകൾ', 'Season Finale': 'സീസൺ ഫൈനൽ',
  'Weekly Roundup': 'ആഴ്ചയിലെ അവലോകനം', 'News': 'വാർത്തകൾ', 'Teams & players': 'ടീമുകളും കളിക്കാരും', 'My Team': 'എന്റെ ടീം', 'Teams': 'ടീമുകൾ', 'Players': 'കളിക്കാർ',
  'Head to Head': 'നേർക്കുനേർ', 'Stats & history': 'സ്ഥിതിവിവരവും ചരിത്രവും', 'Rankings': 'റാങ്കിംഗ്', 'Statistics': 'സ്ഥിതിവിവരക്കണക്കുകൾ', 'Stats': 'കണക്കുകൾ', 'Records': 'റെക്കോർഡുകൾ',
  'Streaks': 'തുടർച്ചകൾ', 'Grounds': 'ഗ്രൗണ്ടുകൾ', 'Hall of Fame': 'ഹാൾ ഓഫ് ഫെയിം', 'Series trophies': 'പരമ്പര ട്രോഫികൾ', 'Awards Race': 'അവാർഡ് മത്സരം', 'Duck club': 'ഡക്ക് ക്ലബ്',
  'Games & Gold': 'ഗെയിമുകളും ഗോൾഡും', 'Match Fantasy': 'മാച്ച് ഫാന്റസി', 'Predictions': 'പ്രവചനങ്ങൾ', 'Leaderboard': 'ലീഡർബോർഡ്', 'Mini-leagues': 'മിനി ലീഗുകൾ', 'Top 4 Pick': 'ടോപ് 4 തിരഞ്ഞെടുപ്പ്',
  'Quiz': 'ക്വിസ്', 'Gold & Rewards': 'ഗോൾഡും സമ്മാനങ്ങളും', 'Gold shop': 'ഗോൾഡ് ഷോപ്പ്', 'Auction & more': 'ലേലവും മറ്റും', 'Auction Center': 'ലേല കേന്ദ്രം', 'Auction recap': 'ലേല അവലോകനം',
  'Family Corner': 'ഫാമിലി കോർണർ', 'Rule Book': 'നിയമപുസ്തകം', 'You': 'നിങ്ങൾ', 'Search': 'തിരയുക', 'Notifications': 'അറിയിപ്പുകൾ', 'Profile': 'പ്രൊഫൈൽ', 'Settings': 'ക്രമീകരണങ്ങൾ',
  'Feedback': 'അഭിപ്രായം', 'Admin': 'അഡ്മിൻ', 'Management': 'മാനേജ്മെന്റ്',
  // page and section headings
  'Fixtures & results': 'ഫിക്സ്ചറുകളും ഫലങ്ങളും', 'Upcoming matches': 'വരാനിരിക്കുന്ന മത്സരങ്ങൾ', 'Recent results': 'സമീപകാല ഫലങ്ങൾ', 'Latest results': 'പുതിയ ഫലങ്ങൾ',
  'Points table': 'പോയിന്റ് പട്ടിക', 'Top run scorers': 'ഏറ്റവും കൂടുതൽ റൺസ്', 'Leading wicket-takers': 'ഏറ്റവും കൂടുതൽ വിക്കറ്റുകൾ', 'Trending players': 'ശ്രദ്ധേയ കളിക്കാർ',
  'Player milestones': 'കളിക്കാരുടെ നാഴികക്കല്ലുകൾ', 'Waiting for scorecards': 'സ്കോർകാർഡ് കാത്തിരിക്കുന്നു', 'Latest news': 'പുതിയ വാർത്തകൾ', 'Featured tournaments': 'പ്രധാന ടൂർണമെന്റുകൾ',
  'Cricket records': 'ക്രിക്കറ്റ് റെക്കോർഡുകൾ', 'Next match': 'അടുത്ത മത്സരം', 'Most runs': 'ഏറ്റവും കൂടുതൽ റൺസ്', 'Most wickets': 'ഏറ്റവും കൂടുതൽ വിക്കറ്റുകൾ', 'Batting': 'ബാറ്റിംഗ്', 'Bowling': 'ബൗളിംഗ്',
  'Milestones': 'നാഴികക്കല്ലുകൾ', 'History': 'ചരിത്രം', 'Games': 'ഗെയിമുകൾ', 'Record book': 'റെക്കോർഡ് ബുക്ക്', 'Race for the top 4': 'ടോപ് 4-നുള്ള മത്സരം', 'Road to the Final': 'ഫൈനലിലേക്കുള്ള വഴി',
  'Playoffs': 'പ്ലേഓഫ്', 'Season awards': 'സീസൺ അവാർഡുകൾ', 'Season Awards Race': 'സീസൺ അവാർഡ് മത്സരം', 'Team of the Week': 'ആഴ്ചയിലെ ടീം', 'Team of the Tournament': 'ടൂർണമെന്റിലെ ടീം',
  'What each team needs': 'ഓരോ ടീമിനും വേണ്ടത്', 'Our form': 'നമ്മുടെ ഫോം', 'Today’s matches': 'ഇന്നത്തെ മത്സരങ്ങൾ', 'Next match day': 'അടുത്ത മത്സര ദിനം', 'Phone notifications': 'ഫോൺ അറിയിപ്പുകൾ',
  'Notification preferences': 'അറിയിപ്പ് ക്രമീകരണങ്ങൾ', 'Edit profile': 'പ്രൊഫൈൽ മാറ്റുക', 'Appearance': 'രൂപം', 'Password': 'പാസ്‌വേഡ്', 'Your LCL games': 'നിങ്ങളുടെ LCL ഗെയിമുകൾ',
  'Spend your Gold': 'നിങ്ങളുടെ ഗോൾഡ് ചെലവഴിക്കൂ', 'Iconic moments': 'അവിസ്മരണീയ നിമിഷങ്ങൾ', 'Greatest captains': 'മികച്ച ക്യാപ്റ്റന്മാർ', 'Greatest rivalries': 'മികച്ച വൈരങ്ങൾ',
  'Dynasties': 'ആധിപത്യ കാലങ്ങൾ', 'Next in line': 'അടുത്തതായി', 'Badges': 'ബാഡ്ജുകൾ', 'How rankings work': 'റാങ്കിംഗ് എങ്ങനെ', 'LCL history': 'LCL ചരിത്രം', 'Language': 'ഭാഷ',
  'Umpire duties': 'അമ്പയർ ഡ്യൂട്ടി', 'Captains': 'ക്യാപ്റ്റന്മാർ', 'Milestone watch': 'നാഴികക്കല്ല് നിരീക്ഷണം', 'Playoff picks': 'പ്ലേഓഫ് പ്രവചനം', 'Next 7 days': 'അടുത്ത 7 ദിവസം', 'Duties by team': 'ടീം തിരിച്ചുള്ള ഡ്യൂട്ടി', 'Career milestones': 'കരിയർ നാഴികക്കല്ലുകൾ', 'Within reach on the scorecards': 'കൈയെത്തും ദൂരത്ത്', "Everyone's picks": 'എല്ലാവരുടെയും പ്രവചനങ്ങൾ', 'Who got whom out': 'ആര് ആരെ പുറത്താക്കി', 'Batter v bowler': 'ബാറ്റർ v ബൗളർ', 'Season in numbers': 'സീസൺ കണക്കുകളിൽ', 'Champion squad': 'ചാമ്പ്യൻ ടീം', 'Games champions': 'ഗെയിം ചാമ്പ്യന്മാർ', 'Current rankings': 'നിലവിലെ റാങ്കിംഗ്', 'Last 20 matches': 'അവസാന 20 മത്സരങ്ങൾ', 'Honours': 'ബഹുമതികൾ', 'Career feats': 'കരിയർ നേട്ടങ്ങൾ',
  "What's new": 'പുതിയവ', 'Admin guide': 'അഡ്മിൻ ഗൈഡ്', 'More': 'കൂടുതൽ', 'Auction': 'ലേലം',
  'Season guide': 'സീസൺ ഗൈഡ്', 'Fan of the Season': 'സീസണിലെ മികച്ച ആരാധകൻ', 'Page usage': 'പേജ് ഉപയോഗം',
  'Trophy cabinets': 'ട്രോഫി കാബിനറ്റുകൾ', 'Prestige index': 'പ്രസ്റ്റീജ് സൂചിക', 'Trophy cabinet': 'ട്രോഫി കാബിനറ്റ്',
  'Challenge Arena': 'ചലഞ്ച് അരീന', '💬 Chat': '💬 ചാറ്റ്', '⚔️ Challenges': '⚔️ ചലഞ്ചുകൾ', '➕ Create': '➕ ഉണ്ടാക്കുക', '🏆 Leaderboard': '🏆 ലീഡർബോർഡ്', '👥 Rivalries': '👥 വൈരങ്ങൾ', '📜 My history': '📜 എന്റെ ചരിത്രം', '📘 Rules': '📘 നിയമങ്ങൾ',
  'This month': 'ഈ മാസം', 'All time': 'എല്ലാ കാലത്തും', '🛡️ Fan wars': '🛡️ ഫാൻ വാർ', '👑 Champions': '👑 ചാമ്പ്യന്മാർ', '🎯 Open challenge': '🎯 ഓപ്പൺ ചലഞ്ച്', 'Accept challenge': 'ചലഞ്ച് സ്വീകരിക്കുക',
  'Back': 'പിന്തുണയ്ക്കുക', 'Rematch': 'റീമാച്ച്', 'Double or nothing': 'ഡബിൾ ഓർ നതിംഗ്', 'Result poster': 'ഫല പോസ്റ്റർ', 'Discussion': 'ചർച്ച', 'Quick poll': 'പെട്ടെന്നുള്ള വോട്ടെടുപ്പ്', 'Stickers': 'സ്റ്റിക്കറുകൾ',
  'Mute this room': 'ഈ റൂം നിശബ്ദമാക്കുക', 'Unmute this room': 'റൂം ശബ്ദം തിരികെ', 'Challenge of the match': 'മത്സരത്തിലെ ചലഞ്ച്', 'Challenge of the week': 'ആഴ്ചയിലെ ചലഞ്ച്', 'My badges': 'എന്റെ ബാഡ്ജുകൾ',
  'For you': 'നിങ്ങൾക്കായി', 'This week': 'ഈ ആഴ്ച', 'Coming up': 'വരാനിരിക്കുന്നവ', 'Season links': 'സീസൺ ലിങ്കുകൾ', 'Record watch': 'റെക്കോർഡ് നിരീക്ഷണം', 'On fire': 'മിന്നും ഫോമിൽ', 'Quick links': 'വേഗ ലിങ്കുകൾ', 'Fixtures': 'മത്സരക്രമം', 'Scorecards': 'സ്കോർകാർഡുകൾ', 'Finished': 'കഴിഞ്ഞവ', 'In form now': 'ഇപ്പോൾ ഫോമിൽ',
};
export const tr = (s: any, l: Lang = getLang()): any => typeof s === 'string' && l === 'ml' && ML[s] ? ML[s] : s;
export function useTr() { const l = useLangSetting(); return (s: any) => tr(s, l); }
document.documentElement.lang = getLang();
