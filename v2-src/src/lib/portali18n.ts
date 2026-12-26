import { getLang, useLangSetting } from './lang';

// Match Room in Malayalam. Player and team names, numbers and the ball-by-ball commentary stay in English.
const ML: Record<string, string> = {
  'Net issue claimed for this turn.': 'ഈ ഊഴത്തിന് നെറ്റ് പ്രശ്നം അറിയിച്ചു.', 'Net issue? +30 seconds': 'നെറ്റ് പ്രശ്നമുണ്ടോ? +30 സെക്കൻഡ്',
  'Captain only, once per turn. If the website saw that player lose connection in the last 5 minutes, 30 more seconds are added (60 in all).': 'ക്യാപ്റ്റന് മാത്രം, ഒരു ഊഴത്തിൽ ഒരിക്കൽ. കഴിഞ്ഞ 5 മിനിറ്റിൽ ആ കളിക്കാരന്റെ കണക്ഷൻ പോയതായി വെബ്സൈറ്റ് കണ്ടാൽ 30 സെക്കൻഡ് കൂടി (ആകെ 60).',
  'Online in your team': 'നിങ്ങളുടെ ടീമിൽ ഓൺലൈൻ', 'nobody else right now': 'ഇപ്പോൾ ആരുമില്ല', 'Only your team sees this. 🟢 also shows next to names when the captain picks players.': 'നിങ്ങളുടെ ടീം മാത്രം കാണും. ക്യാപ്റ്റൻ കളിക്കാരെ തിരഞ്ഞെടുക്കുമ്പോൾ പേരിനടുത്തും 🟢 കാണാം.',
  'digits in': 'അക്കങ്ങൾ നൽകി', 'Bowling captain: 45 seconds to name the bowler': 'ബൗളിംഗ് ക്യാപ്റ്റൻ: ബൗളറെ തിരഞ്ഞെടുക്കാൻ 45 സെക്കൻഡ്', 'Batting captain: 45 seconds to name the batter': 'ബാറ്റിംഗ് ക്യാപ്റ്റൻ: ബാറ്ററെ തിരഞ്ഞെടുക്കാൻ 45 സെക്കൻഡ്',
  'Bowling': 'ബൗളിംഗ്', 'Batting': 'ബാറ്റിംഗ്',
  // live box (round 3)
  'Over': 'ഓവർ', 'Ball': 'ബോൾ', 'of': '/', 'No-ball over': 'നോ-ബോൾ ഓവർ', 'Free Hit ball (extra)': 'ഫ്രീ ഹിറ്റ് ബോൾ (അധികം)', 'Free Hit next ball': 'അടുത്ത ബോൾ ഫ്രീ ഹിറ്റ്',
  'Net-issue extra time': 'നെറ്റ് പ്രശ്നം — അധിക സമയം', 'At the crease': 'ക്രീസിൽ', 'Net issue claimed for this turn — 60 seconds added.': 'ഈ ഊഴത്തിന് നെറ്റ് പ്രശ്നം അറിയിച്ചു — 60 സെക്കൻഡ് കൂട്ടി.',
  'Net issue? Add 60 seconds': 'നെറ്റ് പ്രശ്നമുണ്ടോ? 60 സെക്കൻഡ് കൂട്ടുക', 'Captain only, once per turn. Admins can see every claim.': 'ക്യാപ്റ്റന് മാത്രം, ഒരു ഊഴത്തിൽ ഒരിക്കൽ. എല്ലാം അഡ്മിന്മാർ കാണും.',
  'bowling captain names the bowler': 'ബൗളിംഗ് ക്യാപ്റ്റൻ ബൗളറെ തിരഞ്ഞെടുക്കുന്നു', 'batting captain names the batter': 'ബാറ്റിംഗ് ക്യാപ്റ്റൻ ബാറ്ററെ തിരഞ്ഞെടുക്കുന്നു',
  // tabs, quick bar
  '🎙️ Live': '🎙️ ലൈവ്', '📋 Score': '📋 സ്കോർ', '💬 Chat': '💬 ചാറ്റ്', '🧢 Captain': '🧢 ക്യാപ്റ്റൻ', '🧑‍⚖️ Umpire': '🧑‍⚖️ അമ്പയർ', '👥 Teams': '👥 ടീമുകൾ', '📘 Rules': '📘 നിയമങ്ങൾ',
  '🔔 Phone alerts': '🔔 ഫോൺ അലർട്ട്', '"your turn" pop-ups': '"നിങ്ങളുടെ ഊഴം" പോപ്പ്-അപ്പ്', '📲 Live score pop-up': '📲 ലൈവ് സ്കോർ പോപ്പ്-അപ്പ്', 'on my phone': 'എന്റെ ഫോണിൽ',
  '✓ on — tap to stop': '✓ ഓൺ — നിർത്താൻ ടാപ്പ് ചെയ്യൂ', '📺 Pop-out score': '📺 ചെറിയ സ്കോർ വിൻഡോ', 'small window on top': 'മുകളിൽ ചെറിയ വിൻഡോ', 'Close pop-out': 'വിൻഡോ അടയ്ക്കുക',
  '🧑‍⚖️ Report': '🧑‍⚖️ പരാതി', 'to the umpire': 'അമ്പയറോട്', 'subs · hold · hand over': 'സബ് · ഹോൾഡ് · ചുമതല കൈമാറൽ',
  // status
  'Scheduled': 'ഷെഡ്യൂൾ ചെയ്തു', 'Toss': 'ടോസ്', 'Playing VI': 'പ്ലേയിംഗ് VI', 'Live': 'ലൈവ്', 'On hold': 'നിർത്തിവച്ചു', 'Innings break': 'ഇന്നിംഗ്സ് ഇടവേള', 'Finished': 'കഴിഞ്ഞു', 'Abandoned': 'ഉപേക്ഷിച്ചു',
  '1st call': 'ഒന്നാം വിളി', '2nd call': 'രണ്ടാം വിളി', 'Final call': 'അവസാന വിളി', '⚡ Powerplay': '⚡ പവർപ്ലേ', 'FREE HIT': 'ഫ്രീ ഹിറ്റ്',
  // keypad
  'Tap a box to change that ball.': 'ആ പന്ത് മാറ്റാൻ ബോക്സിൽ ടാപ്പ് ചെയ്യൂ.', '⌫ Delete': '⌫ മായ്ക്കുക', 'Bowl': 'ബൗൾ ചെയ്യൂ', 'Bat': 'ബാറ്റ് ചെയ്യൂ', 'Save': 'സേവ്', 'Cancel': 'റദ്ദാക്കുക',
  '🔒 Only you see these digits. Nobody else sees them until each ball is played.': '🔒 ഈ അക്കങ്ങൾ നിങ്ങൾക്ക് മാത്രമേ കാണൂ. ഓരോ പന്തും കളിക്കുന്നതുവരെ മറ്റാരും കാണില്ല.',
  'Same digit as the bowler on a ball = out. Any other digit = that many runs. 0 = a safe dot ball (no run).': 'ബൗളറുടെ അതേ അക്കം = ഔട്ട്. മറ്റേതെങ്കിലും അക്കം = അത്രയും റൺസ്. 0 = സുരക്ഷിത ഡോട്ട് ബോൾ (റൺ ഇല്ല).',
  '✅ Keep the same': '✅ അതേപടി നിലനിർത്തുക', '…or type new digits': '…അല്ലെങ്കിൽ പുതിയ അക്കങ്ങൾ', "If you don't answer in time, your earlier digits are used.": 'സമയത്ത് മറുപടി നൽകിയില്ലെങ്കിൽ, നിങ്ങളുടെ പഴയ അക്കങ്ങൾ ഉപയോഗിക്കും.',
  '✏️ Change my digits (until the batter plays)': '✏️ എന്റെ അക്കങ്ങൾ മാറ്റുക (ബാറ്റർ കളിക്കുന്നതുവരെ)',
  // toss
  'Heads': 'ഹെഡ്സ്', 'Tails': 'ടെയിൽസ്', '🏏 Bat first': '🏏 ആദ്യം ബാറ്റിംഗ്', '🎯 Bowl first': '🎯 ആദ്യം ബൗളിംഗ്',
  'Waiting for their captain to choose to bat or bowl…': 'ബാറ്റിംഗോ ബൗളിംഗോ തിരഞ്ഞെടുക്കാൻ അവരുടെ ക്യാപ്റ്റനെ കാത്തിരിക്കുന്നു…',
  // ready
  "✅ I'm ready": '✅ ഞാൻ തയ്യാർ', "Not ready after all": 'തയ്യാറല്ല', 'Check in for this match': 'ഈ മത്സരത്തിന് ചെക്ക്-ഇൻ ചെയ്യൂ',
  'Tap when you are online and ready to play, so your captain picks players who are here.': 'നിങ്ങൾ ഓൺലൈനിൽ കളിക്കാൻ തയ്യാറാകുമ്പോൾ ടാപ്പ് ചെയ്യൂ, അങ്ങനെ ക്യാപ്റ്റന് ഇവിടെയുള്ളവരെ തിരഞ്ഞെടുക്കാം.',
  "✅ You're checked in": '✅ നിങ്ങൾ ചെക്ക്-ഇൻ ചെയ്തു', 'ready': 'തയ്യാർ',
  // umpire / report
  '🧑‍⚖️ Report a problem to the umpire': '🧑‍⚖️ അമ്പയറോട് പ്രശ്നം അറിയിക്കുക', 'Send to the umpire': 'അമ്പയർക്ക് അയയ്ക്കുക', 'Decide': 'തീരുമാനിക്കുക',
  '⏳ waiting for the umpire': '⏳ അമ്പയറെ കാത്തിരിക്കുന്നു', '✅ decided': '✅ തീരുമാനിച്ചു',
  // POTM / poster
  '🏅 Player of the Match': '🏅 പ്ലെയർ ഓഫ് ദ മാച്ച്', 'Vote': 'വോട്ട്', '✓ your vote': '✓ നിങ്ങളുടെ വോട്ട്', '📸 Share the result poster': '📸 ഫല പോസ്റ്റർ ഷെയർ ചെയ്യൂ',
  // practice
  '🎓 Practice room': '🎓 പരിശീലന മുറി', 'Practise batting': 'ബാറ്റിംഗ് പരിശീലിക്കുക', 'Practise bowling': 'ബൗളിംഗ് പരിശീലിക്കുക', 'Try again': 'വീണ്ടും ശ്രമിക്കുക',
};
export const mtr = (s: string) => (getLang() === 'ml' && ML[s]) || s;
export function useMt() { const l = useLangSetting(); return (s: string) => (l === 'ml' && ML[s]) || s; }
export const isMl = () => getLang() === 'ml';
