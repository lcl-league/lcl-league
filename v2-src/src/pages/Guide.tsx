import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Empty, PageHead, Section } from '../components/ui';

// ---------------- What's new ----------------
// Bump WN_VERSION whenever an entry is added: members who haven't opened this page since see the dot and the Home card.
export const WN_VERSION = '2026-12-25b';
const WN_KEY = 'lcl.whatsnew.seen';
export const whatsNewUnseen = () => { try { return localStorage.getItem(WN_KEY) !== WN_VERSION; } catch { return false; } };
export const markWhatsNewSeen = () => { try { localStorage.setItem(WN_KEY, WN_VERSION); window.dispatchEvent(new Event('lcl:whatsnew')); } catch { /* */ } };

type Item = [string, string, string, string];   // emoji, title, what it does, link
const NEWS: [string, Item[]][] = [
  ['25 December 2026', [
    ['🔥', 'Challenge Arena', 'Chat with LCL members, challenge each other on real S09 matches, back a side and climb the table. Results come from the official scorecards — just for fun, no money.', '/arena'],
    ['🎯', 'Daily pick', 'One ready-made call for every match — agree or disagree before the start and see who calls it best.', '/arena?tab=feed'],
    ['🎲', 'Open challenges and double or nothing', 'Post a challenge anyone can accept, or ask for a rematch worth double points after a loss.', '/arena?tab=create'],
    ['👑', 'Monthly Arena season', 'The table starts again every month; the champion gets the 👑 badge and the top 3 get a Gold bonus. Plus 🛡️ fan wars by team.', '/arena?tab=board'],
    ['📊', 'Polls, stickers and mute in chat', 'Quick polls, 15 cricket stickers (Howzat! Six! Duck!) and mute for rooms or members.', '/arena?tab=chat'],
    ['🖼️', 'Result posters', 'Every finished challenge has a share poster for WhatsApp.', '/arena'],
    ['🎉', 'Your year in LCL', 'On every player page: matches, runs, wickets, best score and more for the year — with a share poster.', '/players'],
    ['🎉', 'LCL 2026 Wrapped', 'The whole league\'s year: most runs, wickets, sixes, best innings, best new players and more — every list with a share poster.', '/wrapped'],
    ['🗳️', 'S09 Fan Awards', 'Vote for the best batter, bowler, all-rounder, captain, emerging player and your favourite — one vote each for linked members.', '/awards'],
    ['🔔', 'Arena alert settings', 'Choose which Challenge Arena alerts you get (Arena → Rules).', '/arena?tab=rules'],
    ['🎁', 'First-challenge gift', 'Throw or accept your first challenge and get 2 Gold for the shop.', '/arena?tab=create'],
    ['⚔️', 'Head-to-head in the Arena', 'See your record against another member on their player page, and challenge any player from his page.', '/players'],
  ]],
  ['24 December 2026', [
    ['🦆', 'Duck club: pairs and filters', 'Ducks, golden ducks (out first ball) and pairs (a duck in both innings of a Test), with a year and format filter.', '/ducks'],
    ['🏆', 'Trophy cabinets', 'Every team\'s titles and runner-up finishes, and the prestige index — with a link to the Series trophies.', '/trophy-cabinets'],
    ['🎖️', 'Player trophy cabinet', 'On each player\'s Achievements tab: titles, runner-up, Player of the Tournament, Team of the Tournament, Player of the Match and finals.', '/players'],
    ['📖', 'Season guide', 'Every team of the season: captain, squad, last season\'s finish, where it stands now and the players to watch.', '/season-guide'],
    ['🏅', 'Fan of the Season', 'One ranking that combines predictions and fantasy — play both to climb.', '/play?tab=board'],
    ['📜', 'Team history', 'On every team page: each season\'s finish, captain, top run-scorer and top wicket-taker.', '/teams'],
    ['🧢', 'Player teams by season', 'Player pages now show each team with its seasons and years, like "KKR (LCL Season 4–9)".', '/players'],
    ['👥', 'Is this also you?', 'Linked players: if the scorecards have your name under another spelling, confirm it on your Profile and an admin merges it, so all your runs and wickets count together.', '/profile'],
    ['📈', 'Rankings show who climbed', 'Every player now shows how many places he moved since last week, his rating change and last week\'s rank, plus the biggest climbers and drops.', '/rankings'],
    ['🧢', 'Team of the Week', 'The best LCL XI from each ranking week, on the Rankings page, with a poster to share.', '/rankings'],
    ['🔔', '"You moved up" alerts', 'Linked players get a notification every Tuesday night with their new rankings.', '/settings'],
    ['🏆', 'Playoff picks', 'Pick the two finalists and the champion before the knockouts — up to 45 Gold.', '/playoff-picks'],
    ['🎯', 'Milestone watch', 'Who is close to 1,000 runs, 50 wickets, 100 matches and more. Match previews show it too.', '/milestone-watch'],
    ['⚔️', 'Batter v bowler', 'On Head to Head and every player page: who got whom out, and how.', '/compare'],
    ['👑', 'Captains', 'Every captain\'s record: wins, win %, titles, finals and longest winning run.', '/captains'],
    ['🧑‍⚖️', 'Umpire duties', 'Who umpires the next 7 days of matches, and a thank-you table by team.', '/umpires'],
    ['📊', 'Season in numbers', 'The season\'s totals on the Season Finale page, with share posters for the champions and awards.', '/finale'],
    ['🔥', 'Streaks, duck club and series trophies', 'Hot and cold runs, every duck, and who won each series.', '/streaks'],
    ['👥', 'Mini-leagues', 'Make a private predictions league with your friends or family.', '/leagues'],
    ['🗳️', "Fans' Player of the Match", 'Vote for your Player of the Match after each game.', '/matches'],
    ['🌙', 'Quiet hours', 'Choose hours when the website won\'t send notifications, and a daily limit. Malayalam menus are in Settings → Language.', '/settings'],
  ]],
  ['23 December 2026', [
    ['📅', 'Calendar', 'Every match day, results and umpire duty, with a team filter. Add the fixtures to your phone calendar.', '/calendar'],
    ['🛍️', 'Gold shop', 'Spend Gold on your team\'s support meter and on profile frames, titles and colours.', '/spend'],
    ['🏛️', 'Hall of Fame', 'The greatest LCL players, with each player\'s story.', '/hall-of-fame'],
    ['🗺️', 'Grounds', 'Every stadium the league has played at, with records for each.', '/grounds'],
    ['🙋', 'My Team', 'Your team\'s next matches, squad and availability in one place.', '/my-team'],
    ['🧠', 'Quiz in Malayalam', 'Every quiz question now comes in Malayalam too.', '/quiz'],
  ]],
];

export function WhatsNew() {
  useEffect(() => { markWhatsNewSeen(); }, []);
  return <div className="space-y-5">
    <PageHead eyebrow="More" title="What's new" sub="The latest additions to the LCL website. Tap any item to open it." />
    {NEWS.map(([d, items]) => <Section key={d} title={d}>
      <div className="grid gap-2 md:grid-cols-2">{items.map(([e, t, x, to]) => <Link key={t} to={to} className="card flex items-start gap-3 p-3.5 hover:border-gold/50">
        <span className="text-[24px] leading-none">{e}</span><span className="min-w-0"><b className="block">{t}</b><span className="text-[12.5px] text-sub">{x}</span></span>
      </Link>)}</div>
    </Section>)}
  </div>;
}
// small card for Home, until the member opens What's new
export function WhatsNewCard() {
  if (!whatsNewUnseen()) return null;
  const n = NEWS[0][1].length;
  return <Link to="/whats-new" className="card flex items-center gap-3 border-gold/50 p-3.5 hover:bg-card2"><span className="text-[26px]">✨</span>
    <span className="min-w-0 flex-1"><b className="block">New on the LCL website</b><span className="text-[12.5px] text-mute">{n} new things since {NEWS[0][0].replace(/ \d{4}$/, '')}: {NEWS[0][1].slice(0, 3).map(i => i[1].toLowerCase()).join(', ')} and more.</span></span>
    <span className="btn-gold btn-sm shrink-0">See what's new</span></Link>;
}

// ---------------- Admin guide ----------------
type Step = [string, string, string?];   // what to do, how, link
const GUIDE: [string, string, Step[]][] = [
  ['🏏 Match night', 'Before and after each match', [
    ['Share the match-day poster', 'Before the match: Admin → match-day posters makes a poster for each of today\'s games, ready for the WhatsApp group.', '/admin?go=posters'],
    ['Post a quick result', 'Admin → "Quick result": winner and margin, so fans see the result straight away. It doesn\'t pay prediction points — the scorecard does.', '/admin?go=quick'],
    ['Upload the scorecard', 'Upload the STUMPS match report PDF in Admin → Scorecards (on Android you can also share the PDF from WhatsApp straight to the installed app). It goes live after the automatic import, usually within a few minutes. Aim for the same night; it must be done within a week.', '/admin?go=games'],
    ['Check the import', 'Open the match on the website. Data check (Admin → "Run check") lists likely problems, such as a player appearing under two names.', '/admin?go=checks'],

  ]],
  ['📆 Every Tuesday', 'Weekly rankings day', [
    ['Rankings go live at 10 PM (India time)', 'Matches up to Saturday are counted. Nothing to do — but open the website once after 10 PM so the "you moved up" alerts go out to linked players.', '/admin?go=rankalerts'],
    ['Share the Rankings and Team of the Week', 'On the Rankings page: "Share top 10" and the Team of the Week "Share" button make WhatsApp posters.', '/rankings'],
    ['Congratulate the new #1s', 'The Ranking #1s card lists each table\'s top player for a quick message.', '/admin?go=ranktops'],
  ]],
  ['🗓️ Every week', 'Housekeeping', [
    ['Read the Monday summary', 'Admins get a summary notification every Monday: new members, Gold given and spent, scorecards still to upload, and player links, profile updates, quiz reports and feedback waiting for you.', '/notifications'],
    ['Approve player links', 'Members who say "this is me" on a player page wait for approval. Only approve people you know.', '/admin?go=links'],
    ['Approve "same player" answers', 'Linked players confirm whether a similar name is them. Check both profiles (teams, dates) and approve; "same" merges the names in a few minutes, "different" clears the warning.', '/admin?go=same'],
    ['Chase players who haven\'t linked', 'Admin → "Players not linked yet" lists this season\'s squad players without an account link, with a WhatsApp reminder to copy.', '/admin?go=notlinked'],
    ['Look at page usage', 'Admin → "Page usage" shows which pages members open (counts only). Pages nobody uses can be hidden from the menu.', '/admin?go=usage'],
    ['Add missing photos', 'Players without a photo are listed; ask them for one.', '/admin?go=photos'],
    ['Look at the automatic jobs', 'Admin → "Automatic jobs & backup": every job should be green. The head admin should download a backup now and then (no phone numbers or emails are in it).', '/admin?go=ops'],
    ['Feedback inbox', 'Reply to members\' feedback; they get your answer as a notification.', '/admin?go=games'],
  ]],
  ['🏆 End of the season', 'After the Final', [
    ['Upload the Final\'s scorecard', 'The Season Finale page turns into the Champions page by itself, and playoff picks pay out the next morning.', '/finale'],
    ['Share the champions posters', 'Season Finale → Share posters: Champions and Season awards. "Season in numbers" has its own Share button.', '/finale'],
    ['Pay the reward pools', 'Admin → Reward pools: pay the season prize pool to the leaderboard winners.', '/admin?go=games'],
    ['Lock the season', 'Season locks stop old scorecards being changed by accident. Only the head admin can unlock.', '/admin?go=locks'],
    ['Set the next season date', 'Home shows the off-season page and a countdown to this date.', '/admin?go=next'],
  ]],
  ['🔨 Auction day', 'Before and during the auction', [
    ['Practise first', 'A few days before, run a mock auction with the captains — mock auctions never change official records. Captains can also try "Captain training" on their own.', '/auction-center'],
    ['Create the auction', 'Auction Center → New: teams, purses, squad size, base price and bid steps.', '/auction-center/new'],
    ['Put it on the TV', 'Open the auction and press TV. The purse board shows by itself between players; "Purse board" keeps it on screen. Turn on the auctioneer voice if you like.', '/auction-center'],
    ['Share as you go', 'Each sold player has a poster; at the end, share every squad and the auction awards.', '/auction'],
  ]],
  ['🔒 Rules for admins', 'Always', [
    ['Private details stay private', 'Never post members\' dates of birth, phone numbers or emails anywhere public.'],
    ['Only the head admin adds or removes admins', 'Ask the head admin if someone needs admin access.'],
    ['Gold has no cash value', 'Gold is only for fun: no money prizes, no buying votes, no paid advantages.'],
    ['Database updates', 'New features sometimes need an SQL file run once in Supabase (SQL editor). Run them in the order given.'],
  ]],
];

export function AdminGuide() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Empty title="Administrators only" icon="🔒">This guide is for LCL administrators.</Empty>;
  return <div className="space-y-5">
    <PageHead eyebrow="Administrators only" title="Admin guide" sub="What to do and when. Each step links to the right place on the Admin page." />
    <div className="flex flex-wrap gap-2">{GUIDE.map(([t]) => <a key={t} href={'#g-' + t.slice(3)} onClick={e => { e.preventDefault(); document.getElementById('g-' + t.slice(3))?.scrollIntoView({ behavior: 'smooth' }); }} className="chip">{t}</a>)}</div>
    {GUIDE.map(([t, sub, steps]) => <div key={t} id={'g-' + t.slice(3)} className="scroll-mt-24"><Section title={t} eyebrow={sub}>
      <ol className="card divide-y divide-line/70">{steps.map(([w, how, to], i) => <li key={w} className="flex items-start gap-3 p-3.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gold/15 text-[13px] font-bold text-gold">{i + 1}</span>
        <span className="min-w-0 flex-1"><b className="block">{w}</b><span className="text-[13px] text-sub">{how}</span></span>
        {to && <Link to={to} className="btn-ghost btn-sm shrink-0">Open</Link>}
      </li>)}</ol>
    </Section></div>)}
  </div>;
}
