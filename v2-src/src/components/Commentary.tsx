import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { P, useData, type Model } from '../lib/data';

// Written commentary for a match, built only from what the scorecard records:
// fall of wickets (over + score), each batter's runs/balls/4s/6s and how he got out, the bowling figures and the result.
// Wording varies by match (picked from the match id) so two games never read the same.

type Ev = { over: string; tag: 'W' | 'P' | '50' | 'S' | 'E' | 'R'; text: string };
const ball = (o: string) => { const [a, b] = String(o).split('.'); return (+a || 0) * 6 + (+b || 0); };
const ovStr = (b: number) => `${Math.floor(b / 6)}.${b % 6}`;
function seeded(id: string) { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; }; }
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
const plural = (n: number, w: string) => LANG === 'ml' ? `${n} ${(UNIT_ML[w] || [w, w])[n === 1 ? 0 : 1]}` : `${n} ${n === 1 ? w : w === 'six' ? 'sixes' : w + 's'}`;

const PH = {
  openSolo: ['{a} walks out to open for {team}.', 'Here we go! {a} takes guard for {team}.', '{a} gets {team} under way.'],
  chaseSolo: ['{team} need {need} from {ov} overs. {a} starts the chase.', 'Target {need} — {a} walks out for {team} needing {rr} an over.'],
  soloStand: ['{a} added {r} on his own before falling.', '{a} carried the score along by {r}.'],
  open: ['{team} walk out to bat, {a} and {b} taking guard.', 'Here we go! {a} and {b} open up for {team}.', '{team} get us under way — {a} and {b} at the crease.', 'The openers are out: {a} and {b} for {team}. Fielders spread, bowler at the top of his mark…'],
  chaseOpen: ['{team} need {need} to win from {ov} overs. {a} and {b} begin the chase.', 'Target {need}. {a} and {b} walk out with {team} needing {rr} an over.', 'The chase is on! {team} want {need} in {ov} overs — {a} and {b} to start.'],
  bowled: ['BOWLED HIM! {bowler} knocks back the stumps — {bat} has to go.', 'Timber! {bowler} hits the target and {bat} is on his way.', 'Through the gate! {bat} is cleaned up by {bowler}.', 'Clean bowled! {bowler} gets one past {bat} and the bails fly.', 'OUT! {bowler} beats {bat} all ends up — middle stump says goodbye.'],
  caught: ['CAUGHT! {bat} goes for it and {fielder} takes it — {bowler} strikes.', 'In the air… and taken! {fielder} holds on, {bat} departs off {bowler}.', '{bat} picks out {fielder}! {bowler} has his man.', 'Safe hands from {fielder} — {bat} falls to {bowler}.'],
  cab: ['Caught and bowled! {bowler} takes a sharp return catch to remove {bat}.', '{bowler} grabs it off his own bowling — {bat} is gone!'],
  lbw: ['Big appeal… GIVEN! {bat} is trapped in front by {bowler}.', 'LBW! {bowler} pins {bat} on the pads — that looked plumb.', 'Up goes the finger — {bat} leg before to {bowler}.'],
  stumped: ['STUMPED! {bat} dances down and {keeper} whips the bails off — {bowler} gets the wicket.', 'Lightning glovework from {keeper} — {bat} stumped off {bowler}.'],
  hitwicket: ['Oh dear! {bat} treads on his own stumps — hit wicket.', 'Hit wicket! {bat} knocks the bails off himself. Unlucky.'],
  retired: ['{bat} retires and walks off.'],
  generic: ['WICKET! {bat} is out{dis}.'],
  duck: ['Gone for a duck!', 'Nought for him today.', 'A duck — he won’t want to see that again.'],
  golden: ['First ball! A golden duck.', 'Golden duck — out first ball.'],
  short: ['Only {r} off {b}.', 'Just {r} from {b} balls.', 'Departs for {r} ({b}).'],
  cameo: ['A quick {r} off just {b} balls{bd} — short but sharp.', 'A lively cameo: {r} from {b}{bd}.', '{r} off {b}{bd} — he made them count.'],
  solid: ['A useful {r} off {b}{bd}.', '{r} from {b} balls{bd} — a handy knock.', 'Goes for {r} ({b}){bd}.'],
  big: ['What an innings — {r} off {b}{bd}! The crowd stands for him.', 'A superb {r} from {b} balls{bd} comes to an end.', 'A knock to remember: {r} ({b}){bd}.'],
  collapse: ['{n} wickets for {r} runs — {team} are in all sorts of trouble!', 'Collapse! {team} lose {n} wickets for just {r}.', 'Panic in the {team} camp: {n} down for {r} runs.'],
  stand: ['A partnership of {r} between {a} and {b} — they’re building something here.', '{a} and {b} add {r} together. Lovely stuff.', 'That stand was worth {r} — {a} and {b} took the game on.'],
  fifty: ['FIFTY for {bat}! Raises the bat to the dugout.', '{bat} brings up a brilliant half-century!'],
  hundred: ['HUNDRED for {bat}! An unforgettable day.'],
  sixes: ['{bat} cleared the rope {s} times today!', '{s} maximums from {bat} — huge hitting!'],
  end: ['{team} finish on {score} from {ov} overs.', 'That’s the innings: {team} {score} ({ov} ov).', 'End of the innings — {team} post {score}.'],
  reached: ['{team} reach {score} in {ov} overs — target done!', 'Job done: {team} {score} in {ov} overs.'],
  allout: ['{team} are bowled out for {total} in {ov} overs.', 'All out! {team} fold for {total}.'],
  topBat: ['{bat} top-scored with {r} off {b}.', 'Best with the bat: {bat}, {r} ({b}).'],
  topBowl: ['{bowler} was the pick of the bowlers, {w}/{rc} from {o} overs.', 'Star with the ball: {bowler}, {w} for {rc}.', '{bowler} led the attack with {w}/{rc}.'],
  win: ['{w} win by {margin}! {how}', 'And that’s it! {w} beat {l} by {margin}. {how}', '{w} take it by {margin}. {how}'],
  chaseWon: ['They got there with {left} to spare.', 'Done with {left} left.', 'The chase finished with {left} to spare.'],
  defended: ['{l} fall short — they finish {short} runs away.', 'The target proved too much for {l}.', '{w} defend {t} — the bowlers held their nerve.'],
  tie: ['Scores level! It’s a TIE.'],
  potm: ['Player of the Match: {p}.', '{p} is named Player of the Match.']
};

// Malayalam: same events, same keys. Player and team names stay in English, as in Malayalam TV commentary.
const PH_ML: typeof PH = {
  openSolo: ['{team}-നായി ഓപ്പൺ ചെയ്യാൻ {a} ക്രീസിലേക്ക്.', 'തുടങ്ങുകയാണ്! {team}-നായി {a} ഗാർഡ് എടുക്കുന്നു.', '{a} {team}-ന്റെ ഇന്നിംഗ്സിന് തുടക്കമിടുന്നു.'],
  chaseSolo: ['{ov} ഓവറിൽ {team}-ന് വേണ്ടത് {need} റൺസ്. {a} ചേസ് തുടങ്ങുന്നു.', 'ലക്ഷ്യം {need} — ഓവറിൽ {rr} റൺസ് വേണം, {team}-നായി {a} ഇറങ്ങുന്നു.'],
  soloStand: ['പുറത്താകും മുൻപ് {a} ഒറ്റയ്ക്ക് {r} റൺസ് ചേർത്തു.', '{a} സ്കോർ {r} റൺസ് മുന്നോട്ടു കൊണ്ടുപോയി.'],
  open: ['{team} ബാറ്റിംഗിനിറങ്ങുന്നു — {a}-ഉം {b}-ഉം ക്രീസിൽ.', 'തുടങ്ങുകയാണ്! {team}-നായി {a}-ഉം {b}-ഉം ഓപ്പൺ ചെയ്യുന്നു.', '{team} കളി തുടങ്ങുന്നു — {a}, {b} ക്രീസിൽ.', 'ഓപ്പണർമാർ ഇറങ്ങി: {team}-നായി {a}-ഉം {b}-ഉം. ഫീൽഡർമാർ നിരന്നു, ബൗളർ റൺ-അപ്പിന്റെ തുടക്കത്തിൽ…'],
  chaseOpen: ['ജയിക്കാൻ {ov} ഓവറിൽ {team}-ന് {need} റൺസ് വേണം. {a}-ഉം {b}-ഉം ചേസ് തുടങ്ങുന്നു.', 'ലക്ഷ്യം {need}. ഓവറിൽ {rr} റൺസ് വേണം — {a}-ഉം {b}-ഉം ക്രീസിലേക്ക്.', 'ചേസ് തുടങ്ങി! {ov} ഓവറിൽ {team}-ന് {need} — {a}-ഉം {b}-ഉം തുടക്കമിടുന്നു.'],
  bowled: ['ബൗൾഡ്! {bowler} സ്റ്റമ്പ് തെറിപ്പിച്ചു — {bat} പുറത്ത്.', 'സ്റ്റമ്പ് പറന്നു! {bowler} ലക്ഷ്യം കണ്ടു, {bat} മടങ്ങുന്നു.', 'ബാറ്റിനും പാഡിനും ഇടയിലൂടെ! {bowler} {bat}-നെ ക്ലീൻ ബൗൾഡാക്കി.', 'ക്ലീൻ ബൗൾഡ്! {bowler}-ന്റെ പന്ത് {bat}-നെ കടന്ന് ബെയിൽസ് പറത്തി.', 'ഔട്ട്! {bowler} {bat}-നെ പൂർണമായും കബളിപ്പിച്ചു — മിഡിൽ സ്റ്റമ്പ് വീണു.'],
  caught: ['ക്യാച്ച്! {bat} അടിച്ചു, {fielder} പിടിച്ചു — {bowler}-ന് വിക്കറ്റ്.', 'പന്ത് വായുവിൽ… പിടിച്ചു! {fielder}-ന്റെ ക്യാച്ച്, {bowler}-ന്റെ പന്തിൽ {bat} മടങ്ങുന്നു.', '{bat} നേരെ {fielder}-ന്റെ കയ്യിലേക്ക്! {bowler}-ന് ആളെ കിട്ടി.', '{fielder}-ന്റെ സുരക്ഷിതമായ കൈകൾ — {bowler}-ന് മുന്നിൽ {bat} വീണു.'],
  cab: ['ക്യാച്ച് ആൻഡ് ബൗൾഡ്! സ്വന്തം പന്തിൽ {bowler}-ന്റെ മിന്നൽ ക്യാച്ച് — {bat} പുറത്ത്.', 'സ്വന്തം ബൗളിംഗിൽ {bowler} പിടിച്ചെടുത്തു — {bat} മടങ്ങി!'],
  lbw: ['വലിയ അപ്പീൽ… ഔട്ട്! {bowler} {bat}-നെ വിക്കറ്റിനു മുന്നിൽ കുരുക്കി.', 'എൽബിഡബ്ല്യു! {bowler} {bat}-നെ പാഡിൽ പിടിച്ചു — നേരെ സ്റ്റമ്പിലേക്കായിരുന്നു.', 'അമ്പയറുടെ വിരൽ ഉയർന്നു — {bowler}-ന് മുന്നിൽ {bat} എൽബിഡബ്ല്യു.'],
  stumped: ['സ്റ്റമ്പ്ഡ്! {bat} ക്രീസ് വിട്ടിറങ്ങി, {keeper} ബെയിൽസ് തെറിപ്പിച്ചു — {bowler}-ന് വിക്കറ്റ്.', '{keeper}-ന്റെ മിന്നൽ വേഗം — {bowler}-ന്റെ പന്തിൽ {bat} സ്റ്റമ്പ്ഡ്.'],
  hitwicket: ['അയ്യോ! {bat} സ്വന്തം സ്റ്റമ്പിൽ ചവിട്ടി — ഹിറ്റ് വിക്കറ്റ്.', 'ഹിറ്റ് വിക്കറ്റ്! {bat} സ്വയം ബെയിൽസ് തട്ടിയിട്ടു. നിർഭാഗ്യം.'],
  retired: ['{bat} റിട്ടയർ ചെയ്ത് മടങ്ങുന്നു.'],
  generic: ['വിക്കറ്റ്! {bat} പുറത്ത്{dis}.'],
  duck: ['പൂജ്യത്തിന് പുറത്ത്!', 'ഇന്ന് അക്കൗണ്ട് തുറക്കാനായില്ല.', 'ഡക്ക് — ഇത് വീണ്ടും കാണാൻ അദ്ദേഹം ആഗ്രഹിക്കില്ല.'],
  golden: ['ആദ്യ പന്തിൽ തന്നെ! ഗോൾഡൻ ഡക്ക്.', 'ഗോൾഡൻ ഡക്ക് — ആദ്യ പന്തിൽ പുറത്ത്.'],
  short: ['{b} പന്തിൽ {r} മാത്രം.', '{b} പന്തിൽ വെറും {r} റൺസ്.', '{r} ({b}) റൺസുമായി മടക്കം.'],
  cameo: ['വെറും {b} പന്തിൽ {r}{bd} — ചെറുതെങ്കിലും തകർപ്പൻ.', 'ഒരു മിന്നൽ കാമിയോ: {b} പന്തിൽ {r}{bd}.', '{b} പന്തിൽ {r}{bd} — ഓരോ പന്തും മുതലാക്കി.'],
  solid: ['{b} പന്തിൽ ഉപകാരപ്രദമായ {r}{bd}.', '{b} പന്തിൽ {r}{bd} — നല്ലൊരു ഇന്നിംഗ്സ്.', '{r} ({b}){bd} റൺസുമായി മടങ്ങുന്നു.'],
  big: ['എന്തൊരു ഇന്നിംഗ്സ് — {b} പന്തിൽ {r}{bd}! കാണികൾ എഴുന്നേറ്റു നിന്ന് കയ്യടിക്കുന്നു.', '{b} പന്തിൽ {r}{bd} — ഗംഭീര ഇന്നിംഗ്സിന് അവസാനം.', 'ഓർമ്മിക്കാവുന്ന ഇന്നിംഗ്സ്: {r} ({b}){bd}.'],
  collapse: ['{r} റൺസിന് {n} വിക്കറ്റ് — {team} വലിയ പ്രതിസന്ധിയിൽ!', 'തകർച്ച! വെറും {r} റൺസിനിടെ {team}-ന് {n} വിക്കറ്റ് നഷ്ടം.', '{team} ക്യാമ്പിൽ പരിഭ്രാന്തി: {r} റൺസിനിടെ {n} വിക്കറ്റ് വീണു.'],
  stand: ['{a}-ഉം {b}-ഉം ചേർന്ന് {r} റൺസിന്റെ കൂട്ടുകെട്ട് — ഇവർ എന്തോ പണിയുകയാണ്.', '{a}-ഉം {b}-ഉം ചേർന്ന് {r} റൺസ്. മനോഹരം.', 'ആ കൂട്ടുകെട്ട് {r} റൺസിന്റേത് — {a}-ഉം {b}-ഉം കളി കയ്യിലെടുത്തു.'],
  fifty: ['{bat}-ന് അർധസെഞ്ചുറി! ഡഗൗട്ടിലേക്ക് ബാറ്റുയർത്തുന്നു.', '{bat}-ന്റെ ഉജ്ജ്വല അർധസെഞ്ചുറി!'],
  hundred: ['{bat}-ന് സെഞ്ചുറി! മറക്കാനാവാത്ത ദിവസം.'],
  sixes: ['{bat} ഇന്ന് {s} തവണ പന്ത് ബൗണ്ടറിക്കപ്പുറം പറത്തി!', '{bat}-ന്റെ {s} സിക്സറുകൾ — വമ്പൻ അടി!'],
  end: ['{ov} ഓവറിൽ {team} {score}.', 'ഇന്നിംഗ്സ് അവസാനിച്ചു: {team} {score} ({ov} ഓവർ).', 'ഇന്നിംഗ്സിന് അവസാനം — {team} നേടിയത് {score}.'],
  reached: ['{ov} ഓവറിൽ {team} {score} — ലക്ഷ്യം കണ്ടു!', 'ദൗത്യം പൂർത്തിയായി: {ov} ഓവറിൽ {team} {score}.'],
  allout: ['{ov} ഓവറിൽ {total} റൺസിന് {team} ഓൾഔട്ട്.', 'ഓൾഔട്ട്! {team} {total}-ൽ ഒതുങ്ങി.'],
  topBat: ['{b} പന്തിൽ {r} റൺസുമായി {bat} ടോപ് സ്കോറർ.', 'ബാറ്റിംഗിൽ മികച്ചത്: {bat}, {r} ({b}).'],
  topBowl: ['{o} ഓവറിൽ {w}/{rc} — ബൗളർമാരിൽ മികച്ചത് {bowler}.', 'ബോളിൽ താരം: {bowler}, {rc} റൺസിന് {w} വിക്കറ്റ്.', '{w}/{rc} നേട്ടവുമായി {bowler} ആക്രമണം നയിച്ചു.'],
  win: ['{w}-ന് {margin} ജയം! {how}', 'അതാ കഴിഞ്ഞു! {l}-നെ {margin} തോൽപ്പിച്ച് {w}. {how}', '{margin} {w} ജയിച്ചു. {how}'],
  chaseWon: ['{left} ബാക്കി നിൽക്കെ ലക്ഷ്യത്തിലെത്തി.', '{left} ബാക്കിയിരിക്കെ കളി തീർത്തു.', '{left} ശേഷിക്കെ ചേസ് പൂർത്തിയാക്കി.'],
  defended: ['{l} ലക്ഷ്യത്തിന് {short} റൺസ് അകലെ വീണു.', '{l}-ന് ലക്ഷ്യം വളരെ വലുതായി.', '{w} {t} റൺസ് പ്രതിരോധിച്ചു — ബൗളർമാർ സമ്മർദ്ദം അതിജീവിച്ചു.'],
  tie: ['സ്കോർ തുല്യം! മത്സരം ടൈ.'],
  potm: ['പ്ലെയർ ഓഫ് ദി മാച്ച്: {p}.', '{p} ആണ് പ്ലെയർ ഓഫ് ദി മാച്ച്.']
};
const UNIT_ML: Record<string, [string, string]> = { run: ['റൺ', 'റൺസ്'], wicket: ['വിക്കറ്റ്', 'വിക്കറ്റിന്'], ball: ['പന്ത്', 'പന്ത്'], four: ['ഫോർ', 'ഫോർ'], six: ['സിക്സ്', 'സിക്സ്'] };
export type Lang = 'en' | 'ml';
let LANG: Lang = 'en';
const T = () => LANG === 'ml' ? PH_ML : PH;

function dismissal(e: any, rnd: () => number, pick: (a: string[]) => string, nm: (s: string) => string = x => x) {
  const dis = String(e.dis || ''); const v: Record<string, string> = { bat: e.name, bowler: e.bowler || '', dis: dis && !/^out$/i.test(dis) ? ` — ${dis}` : '' };
  let k: keyof typeof PH = 'generic';
  if (e.kind === 'bowled') k = 'bowled';
  else if (e.kind === 'caught') { const m = dis.match(/^c\s*(?:&|and)\s*b\s+(.+)$/i) || dis.match(/^c\s+(.+?)\s+b\s+(.+)$/i); if (/^c\s*(&|and)\s*b/i.test(dis)) { k = 'cab'; v.bowler = m?.[1] || v.bowler; } else { k = 'caught'; v.fielder = m?.[1] || (LANG === 'ml' ? 'ഫീൽഡർ' : 'the fielder'); v.bowler = m?.[2] || v.bowler; } }
  else if (e.kind === 'lbw') k = 'lbw';
  else if (e.kind === 'stumped') { const m = dis.match(/^st\s+(.+?)\s+b\s+(.+)$/i); k = 'stumped'; v.keeper = m?.[1] || (LANG === 'ml' ? 'കീപ്പർ' : 'the keeper'); v.bowler = m?.[2] || v.bowler; }
  else if (e.kind === 'hit wicket') k = 'hitwicket';
  else if (e.kind === 'retired') k = 'retired';
  if (!v.bowler && (k === 'bowled' || k === 'lbw')) k = 'generic';
  ['bowler', 'fielder', 'keeper'].forEach(x => { if (v[x]) v[x] = nm(v[x]); });
  let s = fill(pick(T()[k]), v);
  const bd = [e.f4 ? plural(e.f4, 'four') : '', e.s6 ? plural(e.s6, 'six') : ''].filter(Boolean).join(', ');
  const kv = { r: e.r, b: e.b, bd: bd ? ` (${bd})` : '' };
  const sr = e.b ? e.r / e.b * 100 : 0;
  if (e.r === 0) s += ' ' + (e.b <= 1 ? pick(T().golden) : pick(T().duck));
  else if (e.r >= 30 || (e.r >= 20 && rnd() < .5)) s += ' ' + fill(pick(T().big), kv);
  else if (sr >= 180 && e.r >= 8) s += ' ' + fill(pick(T().cameo), kv);
  else if (e.r >= 10) s += ' ' + fill(pick(T().solid), kv);
  else s += ' ' + fill(pick(T().short), kv);
  return s;
}

export function writeCommentary(M: Model, m: any, lang: Lang = 'en') {
  LANG = lang;
  const rnd = seeded(String(m.id)), pick = (a: string[]) => a[Math.floor(rnd() * a.length)];
  const lim = (m.oversLimit || 0) * 6;
  const out: { team: any; head: string; events: Ev[]; foot: string[]; overs: Over[] | null }[] = [];
  const known = new Map<string, string>(); m.innings.forEach((i: any) => { i.batting.forEach((e: any) => known.set(String(e.name).toLowerCase(), e.name)); i.bowling.forEach((e: any) => known.set(String(e.name).toLowerCase(), e.name)); });
  const nameFix = (x: string) => known.get(String(x).toLowerCase()) || (x === x.toUpperCase() ? x.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : x);
  m.innings.forEach((inn: any, k: number) => {
    const team = inn._team, tn = team?.name || inn.team, bats = inn.batting.filter((e: any) => !e.placeholder);
    const solo = !!inn.solo || inn.batting.some((e: any) => /^non striker/i.test(e.name || ''));   // one batter at a time
    const ev: Ev[] = [];
    const chase = k === 1 && m.innings.length === 2 && m.format !== 'Test';
    const tgt = chase ? m.innings[0].total + 1 : 0;
    const open = { team: tn, a: bats[0]?.name || '', b: bats[1]?.name || '' };
    const head = solo ? fill(pick(chase && lim ? T().chaseSolo : T().openSolo), { ...open, need: tgt, ov: m.oversLimit, rr: lim ? (tgt / m.oversLimit).toFixed(1) : '' }) : chase && lim ? fill(pick(T().chaseOpen), { ...open, need: tgt, ov: m.oversLimit, rr: (tgt / m.oversLimit).toFixed(1) }) : bats.length > 1 ? fill(pick(T().open), open) : LANG === 'ml' ? `${tn} ഇന്നിംഗ്സ് തുടങ്ങുന്നു.` : `${tn} begin their innings.`;
    const fow = (inn.fow || []).slice().sort((a: any, b: any) => a.wkt - b.wkt);
    const byName = new Map(bats.map((e: any) => [String(e.name).toLowerCase(), e]));
    let lastScore = 0, lastBall = 0, recent: { b: number; s: number }[] = [];
    let atCrease = bats.slice(0, 2).map((e: any) => e.name);
    let next = 2;
    fow.forEach((f: any, i: number) => {
      const b = ball(f.over), part = f.score - lastScore;
      if (part >= 20 && i > 0 && !solo) { const [a, c] = atCrease; ev.push({ over: f.over, tag: 'P', text: fill(pick(T().stand), { r: part, a: a || '', b: c || '' }) }); }
      const e: any = byName.get(String(f.name).toLowerCase()) || { name: f.name, r: 0, b: 0, kind: '', dis: 'out' };
      if (e.r >= 50) ev.push({ over: f.over, tag: '50', text: fill(pick(e.r >= 100 ? T().hundred : T().fifty), { bat: e.name }) });
      ev.push({ over: f.over, tag: 'W', text: `${dismissal(e, rnd, pick, nameFix)} ${tn} ${f.score}/${f.wkt}.` });
      if (e.s6 >= 3) ev.push({ over: f.over, tag: 'S', text: fill(pick(T().sixes), { bat: e.name, s: e.s6 }) });
      recent.push({ b, s: f.score }); recent = recent.filter(x => b - x.b <= 9);
      if (recent.length >= 3) {
        const j = i - recent.length, r0 = j >= 0 ? fow[j].score : 0;
        if (f.score - r0 <= 12) { ev.push({ over: f.over, tag: 'E', text: fill(pick(T().collapse), { n: recent.length, r: f.score - r0, team: tn }) }); recent = []; }
      }
      atCrease = atCrease.filter((n: any) => n !== e.name); if (bats[next]) atCrease.push(bats[next++].name);
      lastScore = f.score; lastBall = b;
    });
    // unbeaten batters
    bats.filter((e: any) => !e.out && e.b > 0).forEach((e: any) => {
      if (e.r >= 50) ev.push({ over: ovStr(inn.balls || lastBall), tag: '50', text: fill(pick(e.r >= 100 ? T().hundred : T().fifty), { bat: e.name }) });
      ev.push({ over: ovStr(inn.balls || lastBall), tag: 'R', text: LANG === 'ml' ? `${e.b} പന്തിൽ ${e.r} റൺസുമായി ${e.name} പുറത്താകാതെ നിന്നു${e.s6 ? ` (${plural(e.s6, 'six')})` : ''}${e.r >= 25 ? ' — കളിയുടെ ഗതി മാറ്റിയ ഇന്നിംഗ്സ്!' : '.'}` : `${e.name} finishes unbeaten on ${e.r} off ${e.b}${e.s6 ? `, with ${plural(e.s6, 'six')}` : ''}${e.r >= 25 ? ' — a match-shaping knock!' : '.'}` });
    });
    const foot: string[] = [];
    const reached = chase && inn.total >= tgt;
    const allOut = !reached && inn.wkts >= Math.max(1, bats.length - 1) && bats.length > 2;
    foot.push(fill(pick(reached ? T().reached : allOut ? T().allout : T().end), { team: tn, score: `${inn.total}/${inn.wkts}`, total: inn.total, ov: inn.overs }));
    const tb = bats.slice().sort((a: any, b: any) => b.r - a.r || a.b - b.b)[0];
    if (tb && tb.r > 0) foot.push(fill(pick(T().topBat), { bat: tb.name, r: tb.r + (tb.out ? '' : '*'), b: tb.b }));
    const tw = inn.bowling.slice().sort((a: any, b: any) => b.w - a.w || a.r - b.r)[0];
    if (tw && tw.w > 0) foot.push(fill(pick(T().topBowl), { bowler: tw.name, w: tw.w, rc: tw.r, o: tw.o }));
    if (inn.extras >= 8) foot.push(LANG === 'ml' ? `എക്സ്ട്രാസ് വഴി ${inn.extras} റൺസ് വിട്ടുകൊടുത്തു.` : `Extras gave away ${inn.extras} — ${inn.extrasText || 'wides and no-balls'}.`);
    const overs = ballByBall(M, m, inn, rnd, pick, nameFix);
    out.push({ team, head, events: ev, foot, overs });
  });
  // result
  const r = m.result || {}, w = m._winner, l = w ? m._teams.find((t: any) => t !== w) : null;
  let finale = '';
  if (w) {
    const margin = r.margin ? `${r.innings ? (LANG === 'ml' ? 'ഇന്നിംഗ്സിനും ' : 'an innings and ') : ''}${LANG === 'ml' ? (r.type === 'runs' ? `${r.margin} ${r.margin === 1 ? 'റണ്ണിന്' : 'റൺസിന്'}` : `${r.margin} വിക്കറ്റിന്`) : plural(r.margin, r.type === 'runs' ? 'run' : 'wicket')}` : (LANG === 'ml' ? 'വ്യക്തമായ മാർജിനിൽ' : 'a clear margin');
    let how = '';
    const last = m.innings[m.innings.length - 1];
    if (r.type === 'wickets' && lim && last) { const left = lim - (last.balls || 0); if (left > 0) how = fill(pick(T().chaseWon), { left: plural(left, 'ball') }); }
    else if (r.type === 'runs' && m.innings.length === 2) how = fill(pick(T().defended), { w: w.name, l: l?.name || '', short: r.margin, t: m.innings[0].total });
    finale = fill(pick(T().win), { w: w.name, l: l?.name || '', margin, how });
  } else if (r.type === 'tie') finale = pick(T().tie);
  else if (m.resultText) finale = m.resultText + '.';
  const potm = m.potm ? fill(pick(T().potm), { p: P(M, m.potm, m.date)?.name || m.potm }) : '';
  return { innings: out, finale, potm };
}


// ---------------- ball-by-ball (from the scorecard's over-by-over section) ----------------
type Ball = { lbl: string; tok: string; text: string; kind: 'dot' | 'run' | 'four' | 'six' | 'wkt' | 'nb' };
type Over = { n: number; bowler: string; runs: number; score: string; balls: Ball[]; end: string };
const BB = {
  en: {
    dot: ['{bw} to {bt}, no run.', '{bw} to {bt}, dot ball — well bowled.', '{bw} to {bt}, beaten! Nothing there.', '{bw} to {bt}, defended back to the bowler.'],
    one: ['{bw} to {bt}, 1 run.', '{bw} to {bt}, pushed away for a single.', '{bw} to {bt}, worked into the gap for one.'],
    two: ['{bw} to {bt}, 2 runs — good running.', '{bw} to {bt}, placed into the gap, they come back for two.'],
    three: ['{bw} to {bt}, 3 runs — chased down just inside the rope.'],
    four: ['{bw} to {bt}, FOUR! Cracking shot to the fence.', '{bw} to {bt}, FOUR! Pierces the field.', '{bw} to {bt}, FOUR! No stopping that one.', '{bw} to {bt}, FOUR! Timed to perfection.'],
    six: ['{bw} to {bt}, SIX! Launched into the stands!', '{bw} to {bt}, SIX! That’s huge!', '{bw} to {bt}, SIX! Clean strike, all the way.', '{bw} to {bt}, SIX! Out of the ground!'],
    nb: ['{bw} to {bt}, NO-BALL! {r} off the bat and an extra run.', 'No-ball from {bw} — {bt} gets {r} plus one extra.'],
    over: 'End of over {n}: {runs} run{s} · {team} {score}',
    bat: '{bt} {r} ({b})', maiden: 'A maiden over from {bw}!', big: 'Expensive over — {runs} runs off {bw}!', batter: 'the batter', fifty: '{bt} brings up his FIFTY!', overT: 'Over {n}', by: 'bowled by {bw}',
    b2b: ['Back-to-back boundaries!', 'Another one! Two in a row.', 'Consecutive boundaries — {bw} under pressure.'],
    three6: ['Three sixes in the over — carnage!', 'That’s three maximums this over!'],
    hatBall: ['{bw} is on a HAT-TRICK! Two in two.', 'Two in two for {bw} — the hat-trick ball is next!'],
    hatTrick: ['HAT-TRICK! {bw} has done it — three in three!'],
    newBoundary: ['The new batter is off the mark in style!', 'What a way to get off the mark!'],
    revenge: ['{bw} has the last laugh after that boundary!', 'Revenge for {bw}!'],
    dots: ['Pressure building — {n} dot balls in a row.', '{n} dots on the trot. The batters need to break free.'],
    need: ['{team} need {need} off {left}.', 'Equation: {need} from {left}.'],
    win: ['AND THAT’S THE MATCH! {bt} finishes it in style.', 'That seals it! {team} get home — {bt} with the winning runs.'],
    winSix: ['FINISHED WITH A SIX! {bt} ends it in style — {team} win!'],
    lastOver: ['Last over: {team} need {need}. Here we go…', 'Final over — {need} needed. Tension!'],
    lastBallWin: ['Off the very last ball!'],
  },
  ml: {
    dot: ['{bw}-ന്റെ പന്തിൽ {bt}, റൺ ഇല്ല.', '{bw}-ന്റെ പന്തിൽ {bt}, ഡോട്ട് ബോൾ — മികച്ച പന്ത്.', '{bw}-ന്റെ പന്തിൽ {bt}, ബീറ്റൺ! ഒന്നും നടന്നില്ല.', '{bw}-ന്റെ പന്തിൽ {bt}, ബൗളറിലേക്ക് തന്നെ പ്രതിരോധിച്ചു.'],
    one: ['{bw}-ന്റെ പന്തിൽ {bt}, ഒരു റൺ.', '{bw}-ന്റെ പന്തിൽ {bt}, സിംഗിൾ എടുത്തു.', '{bw}-ന്റെ പന്തിൽ {bt}, ഗ്യാപ്പിലേക്ക് തട്ടി ഒരു റൺ.'],
    two: ['{bw}-ന്റെ പന്തിൽ {bt}, 2 റൺസ് — മികച്ച ഓട്ടം.', '{bw}-ന്റെ പന്തിൽ {bt}, ഗ്യാപ്പിലേക്ക്, രണ്ട് റൺസ് ഓടിയെടുത്തു.'],
    three: ['{bw}-ന്റെ പന്തിൽ {bt}, 3 റൺസ് — ബൗണ്ടറിക്ക് തൊട്ടുമുൻപ് തടഞ്ഞു.'],
    four: ['{bw}-ന്റെ പന്തിൽ {bt}, ഫോർ! ബൗണ്ടറിയിലേക്ക് ഉജ്ജ്വല ഷോട്ട്.', '{bw}-ന്റെ പന്തിൽ {bt}, ഫോർ! ഫീൽഡ് പിളർന്ന് പന്ത് ബൗണ്ടറിയിൽ.', '{bw}-ന്റെ പന്തിൽ {bt}, ഫോർ! തടയാനാകില്ല.', '{bw}-ന്റെ പന്തിൽ {bt}, ഫോർ! മനോഹരമായ ടൈമിംഗ്.'],
    six: ['{bw}-ന്റെ പന്തിൽ {bt}, സിക്സ്! പന്ത് ഗാലറിയിലേക്ക്!', '{bw}-ന്റെ പന്തിൽ {bt}, സിക്സ്! കൂറ്റൻ അടി!', '{bw}-ന്റെ പന്തിൽ {bt}, സിക്സ്! ക്ലീൻ ഹിറ്റ്, നേരെ പുറത്ത്.', '{bw}-ന്റെ പന്തിൽ {bt}, സിക്സ്! ഗ്രൗണ്ടിന് പുറത്തേക്ക്!'],
    nb: ['{bw}-ന്റെ പന്തിൽ {bt}, നോ-ബോൾ! ബാറ്റിൽ നിന്ന് {r}, ഒപ്പം ഒരു എക്സ്ട്രാ റൺ.', '{bw}-ന്റെ നോ-ബോൾ — {bt}-ന് {r} റൺസും ഒരു എക്സ്ട്രായും.'],
    over: 'ഓവർ {n} കഴിഞ്ഞു: {runs} റൺസ് · {team} {score}',
    bat: '{bt} {r} ({b})', maiden: '{bw}-ന്റെ മെയ്ഡൻ ഓവർ!', big: 'വിലയേറിയ ഓവർ — {bw} വഴങ്ങിയത് {runs} റൺസ്!', batter: 'ബാറ്റർ', fifty: '{bt}-ന് അർധസെഞ്ചുറി!', overT: 'ഓവർ {n}', by: 'ബൗളർ: {bw}',
    b2b: ['തുടർച്ചയായ ബൗണ്ടറികൾ!', 'വീണ്ടും! തുടർച്ചയായി രണ്ടാമത്തേത്.', 'തുടർ ബൗണ്ടറികൾ — {bw} സമ്മർദ്ദത്തിൽ.'],
    three6: ['ഓവറിൽ മൂന്ന് സിക്സറുകൾ — വെടിക്കെട്ട്!', 'ഈ ഓവറിൽ മൂന്നാമത്തെ സിക്സ്!'],
    hatBall: ['{bw} ഹാട്രിക്കിനരികെ! രണ്ട് പന്തിൽ രണ്ട് വിക്കറ്റ്.', 'രണ്ടിൽ രണ്ട് — അടുത്തത് ഹാട്രിക് ബോൾ!'],
    hatTrick: ['ഹാട്രിക്! {bw} അത് നേടി — മൂന്ന് പന്തിൽ മൂന്ന് വിക്കറ്റ്!'],
    newBoundary: ['പുതിയ ബാറ്റർ ബൗണ്ടറിയോടെ അക്കൗണ്ട് തുറന്നു!', 'എന്തൊരു തുടക്കം!'],
    revenge: ['ആ ബൗണ്ടറിക്ക് ശേഷം {bw}-ന്റെ മറുപടി!', '{bw}-ന്റെ പ്രതികാരം!'],
    dots: ['സമ്മർദ്ദം കൂടുന്നു — തുടർച്ചയായി {n} ഡോട്ട് ബോളുകൾ.', 'തുടർച്ചയായി {n} ഡോട്ടുകൾ. ബാറ്റർമാർക്ക് ഒരു റൺ വേണം.'],
    need: ['{team}-ന് {left}-ൽ {need} വേണം.', 'സമവാക്യം: {left}-ൽ {need}.'],
    win: ['കളി കഴിഞ്ഞു! {bt} ജയം ഉറപ്പിച്ചു.', 'അതോടെ ജയം! {team} ലക്ഷ്യത്തിലെത്തി — വിജയ റൺസ് {bt}-ന്റെ ബാറ്റിൽ നിന്ന്.'],
    winSix: ['സിക്സറോടെ ഫിനിഷ്! {bt} കളി തീർത്തു — {team}-ന് ജയം!'],
    lastOver: ['അവസാന ഓവർ: {team}-ന് {need} വേണം. ഇതാ…', 'അവസാന ഓവർ — {need} വേണം. ആകാംക്ഷ!'],
    lastBallWin: ['അവസാന പന്തിൽ!'],
  }
};
function ballByBall(M: Model, m: any, inn: any, rnd: () => number, pick: (a: string[]) => string, nm: (s: string) => string): Over[] | null {
  const pick0 = pick, used = new Map<string[], string>(); pick = (a: string[]) => { let x = pick0(a); for (let i = 0; i < 4 && a.length > 1 && x === used.get(a); i++) x = pick0(a); used.set(a, x); return x; };
  const L = BB[LANG], ov: any[] = inn.ov; if (!ov || !ov.length) return null;
  const bats = inn.batting.filter((e: any) => !e.placeholder), K = (x: string) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const solo = !!inn.solo || inn.batting.some((e: any) => /^non striker/i.test(e.name || ''));
  const fow = (inn.fow || []).slice().sort((a: any, b: any) => a.wkt - b.wkt);
  const toks: { tok: string; r: number; x: string; ov: number }[] = [];
  ov.forEach((o: any, i: number) => o.b.forEach((tok: string) => { const mm = /^(\d*)([A-Za-z]*)$/.exec(tok) || ['', '', '']; toks.push({ tok, r: +(mm[1] || 0), x: mm[2].toUpperCase(), ov: i }); }));
  const faced = (t: { x: string }) => t.x !== 'WD';
  // who faced each ball. One-batter format: each batter faces his balls in batting order. Pairs: rotate on odd runs and at the end of each over.
  const check = (who: (any | null)[]) => bats.every((b: any) => { let r = 0, n = 0; toks.forEach((t, k) => { if (who[k] === b) { r += t.r; if (faced(t)) n++; } }); return r === b.r && n === b.b; });
  const seq = (order: any[]) => { const who: any[] = []; let i = 0, u = 0; for (const t of toks) { let b = order[i]; while (b && !b.b) b = order[++i]; if (!b) return null; who.push(b); if (faced(t) && ++u >= b.b) { i++; u = 0; } } return who; };
  const rot = () => { if (bats.length < 2) return null; let s = 0, n = 1, nx = 2, wi = 0, last = 0; const who: any[] = [];
    for (const t of toks) { if (t.ov !== last) { [s, n] = [n, s]; last = t.ov; } const b = bats[s]; if (!b) return null; who.push(b);
      if (t.x === 'W') { const f = fow[wi++], outN = f && bats[n] && K(f.name) === K(bats[n].name); if (outN) n = nx++; else s = nx++; } else if (t.r % 2) [s, n] = [n, s]; }
    return who; };
  let who: any[] | null = null;
  if (solo) { const a = seq(bats); if (a && check(a)) who = a; else { const fo = fow.map((f: any) => bats.find((b: any) => K(b.name) === K(f.name))).filter(Boolean); const rest = bats.filter((b: any) => !fo.includes(b)); const c = seq([...fo, ...rest]); if (c && check(c)) who = c; } }
  else { const a = rot(); if (a && check(a)) who = a; }
  const out: Over[] = []; let k = 0; const runsOf = new Map<any, number>();
  // match situation, for the colour lines
  const ki = m.innings.indexOf(inn), chase = ki === 1 && m.innings.length === 2 && m.format !== 'Test', target = chase ? m.innings[0].total + 1 : 0, limit = (m.oversLimit || 0) * 6;
  const team = inn._team?.name || inn.team; let score = 0, legalAll = 0, dotRun = 0, prevBoundary = false, prevWktBowler = '', wktStreak = 0, ballsOfBat = new Map<any, number>(), done = false;
  const plB = (n: number) => LANG === 'ml' ? `${n} പന്ത്` : `${n} ball${n === 1 ? '' : 's'}`, plR = (n: number) => LANG === 'ml' ? `${n} റൺസ്` : `${n} run${n === 1 ? '' : 's'}`;
  ov.forEach((o: any, i: number) => {
    let legal = 0; const balls: Ball[] = []; const bw = nm(o.bw || '');
    o.b.forEach(() => {
      const t = toks[k], striker = who ? who[k] : null; k++;
      const isNb = t.x === 'N' || t.x === 'NB', isWd = t.x === 'WD', isW = t.x === 'W';
      if (!isNb && !isWd) legal++;
      const bt = striker ? striker.name : L.batter, lbl = `${i}.${Math.min(Math.max(legal, 1), 6)}`;
      let text = '', kind: Ball['kind'] = 'run';
      if (isW) { kind = 'wkt'; const f = !who ? fow.find((x: any) => x.over === `${i}.${legal}`) : null, gone = striker || (f && bats.find((b: any) => K(b.name) === K(f.name)));
        text = gone ? dismissal(gone, rnd, pick, nm) : fill(pick(T().generic), { bat: L.batter, dis: '' }); }
      else if (isNb) { text = fill(pick(L.nb), { bw, bt, r: t.r }); kind = 'nb'; }
      else { text = fill(pick(t.r === 0 ? L.dot : t.r === 4 ? L.four : t.r >= 6 ? L.six : t.r === 1 ? L.one : t.r === 2 ? L.two : L.three), { bw, bt }); kind = t.r === 0 ? 'dot' : t.r === 4 ? 'four' : t.r >= 6 ? 'six' : 'run'; }
      if (striker && !isW) { const before = runsOf.get(striker) || 0, now = before + t.r; runsOf.set(striker, now); if (before < 50 && now >= 50) text += ' ' + fill(L.fifty, { bt: striker.name }); }
      if (done) { balls.push({ lbl, tok: t.tok, text, kind }); return; }
      // colour from what really happened on this and the previous balls
      const add = t.r + (isNb || isWd ? 1 : 0); score += add; if (!isNb && !isWd) legalAll++;
      const bound = !isW && (t.r === 4 || t.r >= 6), extra: string[] = [];
      if (striker) { const fb = ballsOfBat.get(striker) || 0; ballsOfBat.set(striker, fb + 1); if (bound && fb === 0 && legalAll > 1) extra.push(pick(L.newBoundary)); }
      if (bound && prevBoundary) extra.push(fill(pick(L.b2b), { bw }));
      if (t.r >= 6 && balls.filter(x => x.kind === 'six').length === 2) extra.push(pick(L.three6));
      if (isW) { if (prevBoundary && rnd() < .8) extra.push(fill(pick(L.revenge), { bw })); wktStreak = prevWktBowler === bw ? wktStreak + 1 : 1; prevWktBowler = bw;
        if (wktStreak === 2) extra.push(fill(pick(L.hatBall), { bw })); if (wktStreak === 3) extra.push(fill(pick(L.hatTrick), { bw })); }
      else if (!isNb && !isWd) { wktStreak = 0; prevWktBowler = ''; }
      if (!isW && t.r === 0 && !isNb && !isWd) { dotRun++; if (dotRun === 4 || dotRun === 7) extra.push(fill(pick(L.dots), { n: dotRun })); } else dotRun = 0;
      if (chase && target) { const need = target - score, left = limit ? limit - legalAll : 0;
        if (need <= 0) { done = true; const last = limit && left === 0; extra.push(fill(pick(t.r >= 6 ? L.winSix : L.win), { bt: striker ? striker.name : L.batter, team }) + (last ? ' ' + pick(L.lastBallWin) : '')); }
        else if (limit && left > 0 && (bound || isW) && need <= 30 && left <= 18) extra.push(fill(pick(L.need), { team, need: plR(need), left: plB(left) })); }
      prevBoundary = bound;
      if (extra.length) text += ' ' + extra.join(' ');
      balls.push({ lbl, tok: t.tok, text, kind });
    });
    const tag = o.r === 0 && legal >= 6 ? ' ' + fill(L.maiden, { bw }) : o.r >= 18 ? ' ' + fill(L.big, { bw, runs: o.r }) : '';
    const batLine = (o.bt || []).map((b: any) => fill(L.bat, { bt: nm(b[0]), r: b[1], b: b[2] })).join(' · ');
    const startNeed = chase && target ? target - (o.s - o.r) : 0;
    if (chase && target && limit && i === Math.ceil(limit / 6) - 1 && startNeed > 0 && balls.length) balls[0] = { ...balls[0], text: fill(pick(L.lastOver), { team, need: plR(startNeed) }) + ' ' + balls[0].text };
    out.push({ n: i + 1, bowler: bw, runs: o.r, score: `${o.s}/${o.w}`, balls, end: fill(L.over, { n: i + 1, runs: o.r, s: o.r === 1 ? '' : 's', team: inn._team?.name || inn.team, score: `${o.s}/${o.w}` }) + (batLine ? ` · ${batLine}` : '') + tag });
  });
  return out;
}

// bold the player names in a line and link them
function Rich({ text, M, m }: { text: string; M: Model; m: any }) {
  const names = new Set<string>(); m.innings.forEach((i: any) => { i.batting.forEach((e: any) => names.add(e.name)); i.bowling.forEach((e: any) => names.add(e.name)); });
  const list = [...names].filter(n => n && n.length > 1).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!list.length) return <>{text}</>;
  const re = new RegExp(`(${list.join('|')})`, 'g'), parts: ReactNode[] = [];
  text.split(re).forEach((s, i) => { if (i % 2) { const p = P(M, s, m.date); parts.push(p ? <Link key={i} to={`/players/${p.slug}`} className="font-semibold text-ink hover:text-gold">{s}</Link> : <b key={i}>{s}</b>); } else parts.push(s); });
  return <>{parts}</>;
}

const BALLC: Record<Ball['kind'], string> = { dot: 'bg-card2 text-mute', run: 'bg-card2 text-ink', four: 'bg-blue text-white', six: 'bg-gold text-[#1a1203]', wkt: 'bg-red text-white', nb: 'bg-red/20 text-red' };
const TAG: Record<Ev['tag'], [string, string]> = { W: ['W', 'bg-red text-white'], P: ['🤝', 'bg-blue/20 text-blue'], '50': ['★', 'bg-gold text-[#1a1203]'], S: ['6', 'bg-gold/20 text-gold'], E: ['!', 'bg-red/20 text-red'], R: ['✓', 'bg-pitch/20 text-pitch'] };

export function Commentary({ m }: { m: any }) {
  const { M } = useData();
  const [lang, setLang] = useState<Lang>(() => { try { return (localStorage.getItem('lcl.cmLang') as Lang) || 'en'; } catch { return 'en'; } });
  if (!M) return null;
  const c = writeCommentary(M, m, lang), ml = lang === 'ml';
  const set = (l: Lang) => { setLang(l); try { localStorage.setItem('lcl.cmLang', l); } catch { /* */ } };
  const inn = (k: number) => ml ? (k === 0 ? 'ഒന്നാം ഇന്നിംഗ്സ്' : k === 1 ? 'രണ്ടാം ഇന്നിംഗ്സ്' : `ഇന്നിംഗ്സ് ${k + 1}`) : k === 0 ? 'First innings' : k === 1 ? 'Second innings' : `Innings ${k + 1}`;
  return <div className={`space-y-4 ${ml ? 'font-ml' : ''}`}>
    <div className="seg !flex max-w-[260px] font-sans">{([['en', 'English'], ['ml', 'മലയാളം']] as const).map(([k, l]) => <button key={k} aria-pressed={lang === k} className={`!flex-1 ${k === 'ml' ? 'font-ml' : ''}`} onClick={() => set(k)}>{l}</button>)}</div>
    {c.innings.map((x, k) => <div key={k} className="card overflow-hidden">
      <div className="border-b border-line bg-card2/60 px-4 py-3"><div className="eyebrow">{inn(k)}</div><p className="mt-1 text-[14.5px]"><Rich text={x.head} M={M} m={m} /></p></div>
      {x.overs ? <div>{x.overs.map(o => <div key={o.n} className="border-b border-line/60 last:border-0">
        <div className="flex items-center justify-between bg-card2/40 px-4 py-1.5 text-[11.5px] font-bold uppercase tracking-wider text-mute"><span>{BB[lang].overT.replace('{n}', String(o.n))} · <Rich text={BB[lang].by.replace('{bw}', o.bowler)} M={M} m={m} /></span><span className="flex gap-1">{o.balls.map((b, j) => <span key={j} className={`grid h-5 min-w-[20px] place-items-center rounded-full px-1 text-[10px] ${BALLC[b.kind]}`}>{b.tok}</span>)}</span></div>
        <div className="divide-y divide-line/40">{o.balls.slice().map((b, j) => <div key={j} className="flex gap-3 px-4 py-2">
          <div className="w-11 shrink-0 text-center"><span className={`mx-auto grid h-7 w-7 place-items-center rounded-full text-[12px] font-bold ${BALLC[b.kind]}`}>{b.tok}</span><div className="mt-0.5 text-[10.5px] tabular-nums text-mute">{b.lbl}</div></div>
          <p className={`min-w-0 flex-1 self-center text-[13.5px] leading-relaxed ${b.kind === 'wkt' || b.kind === 'six' || b.kind === 'four' ? '' : 'text-sub'}`}><Rich text={b.text} M={M} m={m} /></p></div>)}</div>
        <p className="bg-card2/30 px-4 py-2 text-[12px] font-semibold text-sub"><Rich text={o.end} M={M} m={m} /></p>
      </div>)}</div> :
      <div className="divide-y divide-line/60">{x.events.map((e, i) => <div key={i} className="flex gap-3 px-4 py-3">
        <div className="w-11 shrink-0 text-center"><span className={`mx-auto grid h-7 w-7 place-items-center rounded-full text-[12px] font-bold ${TAG[e.tag][1]}`}>{TAG[e.tag][0]}</span><div className="mt-1 text-[11px] tabular-nums text-mute">{e.over}</div></div>
        <p className={`min-w-0 flex-1 text-[14px] leading-relaxed ${e.tag === 'W' ? '' : 'text-sub'}`}><Rich text={e.text} M={M} m={m} /></p>
      </div>)}{!x.events.length && <div className="px-4 py-3 text-[14px] text-sub">{ml ? 'ഒരു വിക്കറ്റും വീണില്ല — കുറ്റമറ്റ ബാറ്റിംഗ്.' : 'No wickets fell — a flawless batting display.'}</div>}</div>}
      <div className="space-y-1 border-t border-line bg-card2/40 px-4 py-3 text-[13.5px]">{x.foot.map((f, i) => <p key={i} className={i ? 'text-sub' : 'font-semibold'}><Rich text={f} M={M} m={m} /></p>)}</div>
    </div>)}
    {(c.finale || c.potm) && <div className="card card-pad border-gold/40 bg-gold/10 text-center"><p className="font-disp text-[20px] font-bold leading-snug"><Rich text={c.finale} M={M} m={m} /></p>{c.potm && <p className="mt-1 text-[13.5px] text-sub">🏅 <Rich text={c.potm} M={M} m={m} /></p>}</div>}
    <p className="text-center text-[11.5px] text-mute">{c.innings.some(x => x.overs) ? (ml ? 'സ്കോർകാർഡിലെ ഓരോ പന്തിൽ നിന്നും എഴുതിയ ബോൾ-ബൈ-ബോൾ കമന്ററി.' : 'Ball-by-ball commentary written from every delivery in the scorecard.') : (ml ? 'മത്സരത്തിന്റെ സ്കോർകാർഡിൽ നിന്ന് എഴുതിയ കമന്ററി.' : 'Commentary written from the match scorecard.')}</p>
  </div>;
}
