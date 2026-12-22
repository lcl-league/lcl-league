import type { ReactNode } from 'react';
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
const plural = (n: number, w: string) => `${n} ${n === 1 ? w : w === 'six' ? 'sixes' : w + 's'}`;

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

function dismissal(e: any, rnd: () => number, pick: (a: string[]) => string, nm: (s: string) => string = x => x) {
  const dis = String(e.dis || ''); const v: Record<string, string> = { bat: e.name, bowler: e.bowler || '', dis: dis && !/^out$/i.test(dis) ? ` — ${dis}` : '' };
  let k: keyof typeof PH = 'generic';
  if (e.kind === 'bowled') k = 'bowled';
  else if (e.kind === 'caught') { const m = dis.match(/^c\s*(?:&|and)\s*b\s+(.+)$/i) || dis.match(/^c\s+(.+?)\s+b\s+(.+)$/i); if (/^c\s*(&|and)\s*b/i.test(dis)) { k = 'cab'; v.bowler = m?.[1] || v.bowler; } else { k = 'caught'; v.fielder = m?.[1] || 'the fielder'; v.bowler = m?.[2] || v.bowler; } }
  else if (e.kind === 'lbw') k = 'lbw';
  else if (e.kind === 'stumped') { const m = dis.match(/^st\s+(.+?)\s+b\s+(.+)$/i); k = 'stumped'; v.keeper = m?.[1] || 'the keeper'; v.bowler = m?.[2] || v.bowler; }
  else if (e.kind === 'hit wicket') k = 'hitwicket';
  else if (e.kind === 'retired') k = 'retired';
  if (!v.bowler && (k === 'bowled' || k === 'lbw')) k = 'generic';
  ['bowler', 'fielder', 'keeper'].forEach(x => { if (v[x]) v[x] = nm(v[x]); });
  let s = fill(pick(PH[k]), v);
  const bd = [e.f4 ? plural(e.f4, 'four') : '', e.s6 ? plural(e.s6, 'six') : ''].filter(Boolean).join(', ');
  const kv = { r: e.r, b: e.b, bd: bd ? ` (${bd})` : '' };
  const sr = e.b ? e.r / e.b * 100 : 0;
  if (e.r === 0) s += ' ' + (e.b <= 1 ? pick(PH.golden) : pick(PH.duck));
  else if (e.r >= 30 || (e.r >= 20 && rnd() < .5)) s += ' ' + fill(pick(PH.big), kv);
  else if (sr >= 180 && e.r >= 8) s += ' ' + fill(pick(PH.cameo), kv);
  else if (e.r >= 10) s += ' ' + fill(pick(PH.solid), kv);
  else s += ' ' + fill(pick(PH.short), kv);
  return s;
}

export function writeCommentary(M: Model, m: any) {
  const rnd = seeded(String(m.id)), pick = (a: string[]) => a[Math.floor(rnd() * a.length)];
  const lim = (m.oversLimit || 0) * 6;
  const out: { team: any; head: string; events: Ev[]; foot: string[] }[] = [];
  const known = new Map<string, string>(); m.innings.forEach((i: any) => { i.batting.forEach((e: any) => known.set(String(e.name).toLowerCase(), e.name)); i.bowling.forEach((e: any) => known.set(String(e.name).toLowerCase(), e.name)); });
  const nameFix = (x: string) => known.get(String(x).toLowerCase()) || (x === x.toUpperCase() ? x.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : x);
  m.innings.forEach((inn: any, k: number) => {
    const team = inn._team, tn = team?.name || inn.team, bats = inn.batting.filter((e: any) => !e.placeholder);
    const solo = !!inn.solo || inn.batting.some((e: any) => /^non striker/i.test(e.name || ''));   // one batter at a time
    const ev: Ev[] = [];
    const chase = k === 1 && m.innings.length === 2 && m.format !== 'Test';
    const tgt = chase ? m.innings[0].total + 1 : 0;
    const open = { team: tn, a: bats[0]?.name || '', b: bats[1]?.name || '' };
    const head = solo ? fill(pick(chase && lim ? PH.chaseSolo : PH.openSolo), { ...open, need: tgt, ov: m.oversLimit, rr: lim ? (tgt / m.oversLimit).toFixed(1) : '' }) : chase && lim ? fill(pick(PH.chaseOpen), { ...open, need: tgt, ov: m.oversLimit, rr: (tgt / m.oversLimit).toFixed(1) }) : bats.length > 1 ? fill(pick(PH.open), open) : `${tn} begin their innings.`;
    const fow = (inn.fow || []).slice().sort((a: any, b: any) => a.wkt - b.wkt);
    const byName = new Map(bats.map((e: any) => [String(e.name).toLowerCase(), e]));
    let lastScore = 0, lastBall = 0, recent: { b: number; s: number }[] = [];
    let atCrease = bats.slice(0, 2).map((e: any) => e.name);
    let next = 2;
    fow.forEach((f: any, i: number) => {
      const b = ball(f.over), part = f.score - lastScore;
      if (part >= 20 && i > 0 && !solo) { const [a, c] = atCrease; ev.push({ over: f.over, tag: 'P', text: fill(pick(PH.stand), { r: part, a: a || '', b: c || '' }) }); }
      const e: any = byName.get(String(f.name).toLowerCase()) || { name: f.name, r: 0, b: 0, kind: '', dis: 'out' };
      if (e.r >= 50) ev.push({ over: f.over, tag: '50', text: fill(pick(e.r >= 100 ? PH.hundred : PH.fifty), { bat: e.name }) });
      ev.push({ over: f.over, tag: 'W', text: `${dismissal(e, rnd, pick, nameFix)} ${tn} ${f.score}/${f.wkt}.` });
      if (e.s6 >= 3) ev.push({ over: f.over, tag: 'S', text: fill(pick(PH.sixes), { bat: e.name, s: e.s6 }) });
      recent.push({ b, s: f.score }); recent = recent.filter(x => b - x.b <= 9);
      if (recent.length >= 3) {
        const j = i - recent.length, r0 = j >= 0 ? fow[j].score : 0;
        if (f.score - r0 <= 12) { ev.push({ over: f.over, tag: 'E', text: fill(pick(PH.collapse), { n: recent.length, r: f.score - r0, team: tn }) }); recent = []; }
      }
      atCrease = atCrease.filter((n: any) => n !== e.name); if (bats[next]) atCrease.push(bats[next++].name);
      lastScore = f.score; lastBall = b;
    });
    // unbeaten batters
    bats.filter((e: any) => !e.out && e.b > 0).forEach((e: any) => {
      if (e.r >= 50) ev.push({ over: ovStr(inn.balls || lastBall), tag: '50', text: fill(pick(e.r >= 100 ? PH.hundred : PH.fifty), { bat: e.name }) });
      ev.push({ over: ovStr(inn.balls || lastBall), tag: 'R', text: `${e.name} finishes unbeaten on ${e.r} off ${e.b}${e.s6 ? `, with ${plural(e.s6, 'six')}` : ''}${e.r >= 25 ? ' — a match-shaping knock!' : '.'}` });
    });
    const foot: string[] = [];
    const reached = chase && inn.total >= tgt;
    const allOut = !reached && inn.wkts >= Math.max(1, bats.length - 1) && bats.length > 2;
    foot.push(fill(pick(reached ? PH.reached : allOut ? PH.allout : PH.end), { team: tn, score: `${inn.total}/${inn.wkts}`, total: inn.total, ov: inn.overs }));
    const tb = bats.slice().sort((a: any, b: any) => b.r - a.r || a.b - b.b)[0];
    if (tb && tb.r > 0) foot.push(fill(pick(PH.topBat), { bat: tb.name, r: tb.r + (tb.out ? '' : '*'), b: tb.b }));
    const tw = inn.bowling.slice().sort((a: any, b: any) => b.w - a.w || a.r - b.r)[0];
    if (tw && tw.w > 0) foot.push(fill(pick(PH.topBowl), { bowler: tw.name, w: tw.w, rc: tw.r, o: tw.o }));
    if (inn.extras >= 8) foot.push(`Extras gave away ${inn.extras} — ${inn.extrasText || 'wides and no-balls'}.`);
    out.push({ team, head, events: ev, foot });
  });
  // result
  const r = m.result || {}, w = m._winner, l = w ? m._teams.find((t: any) => t !== w) : null;
  let finale = '';
  if (w) {
    const margin = r.margin ? `${r.innings ? 'an innings and ' : ''}${plural(r.margin, r.type === 'runs' ? 'run' : 'wicket')}` : 'a clear margin';
    let how = '';
    const last = m.innings[m.innings.length - 1];
    if (r.type === 'wickets' && lim && last) { const left = lim - (last.balls || 0); if (left > 0) how = fill(pick(PH.chaseWon), { left: plural(left, 'ball') }); }
    else if (r.type === 'runs' && m.innings.length === 2) how = fill(pick(PH.defended), { w: w.name, l: l?.name || '', short: r.margin, t: m.innings[0].total });
    finale = fill(pick(PH.win), { w: w.name, l: l?.name || '', margin, how });
  } else if (r.type === 'tie') finale = pick(PH.tie);
  else if (m.resultText) finale = m.resultText + '.';
  const potm = m.potm ? fill(pick(PH.potm), { p: P(M, m.potm, m.date)?.name || m.potm }) : '';
  return { innings: out, finale, potm };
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

const TAG: Record<Ev['tag'], [string, string]> = { W: ['W', 'bg-red text-white'], P: ['🤝', 'bg-blue/20 text-blue'], '50': ['★', 'bg-gold text-[#1a1203]'], S: ['6', 'bg-gold/20 text-gold'], E: ['!', 'bg-red/20 text-red'], R: ['✓', 'bg-pitch/20 text-pitch'] };

export function Commentary({ m }: { m: any }) {
  const { M } = useData();
  if (!M) return null;
  const c = writeCommentary(M, m);
  return <div className="space-y-4">
    {c.innings.map((x, k) => <div key={k} className="card overflow-hidden">
      <div className="border-b border-line bg-card2/60 px-4 py-3"><div className="eyebrow">{k === 0 ? 'First innings' : k === 1 ? 'Second innings' : `Innings ${k + 1}`}</div><p className="mt-1 text-[14.5px]"><Rich text={x.head} M={M} m={m} /></p></div>
      <div className="divide-y divide-line/60">{x.events.map((e, i) => <div key={i} className="flex gap-3 px-4 py-3">
        <div className="w-11 shrink-0 text-center"><span className={`mx-auto grid h-7 w-7 place-items-center rounded-full text-[12px] font-bold ${TAG[e.tag][1]}`}>{TAG[e.tag][0]}</span><div className="mt-1 text-[11px] tabular-nums text-mute">{e.over}</div></div>
        <p className={`min-w-0 flex-1 text-[14px] leading-relaxed ${e.tag === 'W' ? '' : 'text-sub'}`}><Rich text={e.text} M={M} m={m} /></p>
      </div>)}{!x.events.length && <div className="px-4 py-3 text-[14px] text-sub">No wickets fell — a flawless batting display.</div>}</div>
      <div className="space-y-1 border-t border-line bg-card2/40 px-4 py-3 text-[13.5px]">{x.foot.map((f, i) => <p key={i} className={i ? 'text-sub' : 'font-semibold'}><Rich text={f} M={M} m={m} /></p>)}</div>
    </div>)}
    {(c.finale || c.potm) && <div className="card card-pad border-gold/40 bg-gold/10 text-center"><p className="font-disp text-[20px] font-bold leading-snug"><Rich text={c.finale} M={M} m={m} /></p>{c.potm && <p className="mt-1 text-[13.5px] text-sub">🏅 <Rich text={c.potm} M={M} m={m} /></p>}</div>}
    <p className="text-center text-[11.5px] text-mute">Commentary written from the match scorecard.</p>
  </div>;
}
