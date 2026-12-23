import { money, type ALot, type AState } from '../lib/auction';
import { TeamBadge } from './ui';

// Big-screen purse board for the auction TV: every team's money left, spend, squad slots and biggest buy, plus the top buys so far.
export default function PurseBoard({ s, lots }: { s: AState; lots: ALot[] | null }) {
  const u = s.auction.unit, sold = (lots || []).filter(l => l.status === 'sold' && l.price != null);
  const maxLeft = Math.max(1, ...s.teams.map(t => t.budget || t.left));
  const rows = [...s.teams].sort((a, b) => b.left - a.left);
  const top = [...sold].sort((a, b) => (b.price || 0) - (a.price || 0)).slice(0, 5);
  const tight = s.teams.length > 6;
  const code = (id: number | null) => s.teams.find(t => t.id === id)?.code || '';
  return <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
    <div className="rounded-3xl bg-card/60 p-5">
      <div className="mb-4 flex items-end justify-between"><div className="text-[26px] font-extrabold uppercase tracking-wider text-gold">💰 Purse board</div>
        <div className="text-[17px] text-sub">{s.counts.sold} sold · {s.counts.unsold} unsold · {s.counts.pending} to come</div></div>
      <div className={tight ? 'space-y-1.5' : 'space-y-2.5'}>{rows.map(t => { const big = sold.filter(l => l.team_id === t.id).sort((a, b) => (b.price || 0) - (a.price || 0))[0], slots = Math.max(0, s.auction.max_squad - t.players);
        return <div key={t.id} className={`flex items-center gap-4 rounded-2xl bg-card2/70 px-4 ${tight ? 'py-1.5' : 'py-3'}`}>
          <TeamBadge t={t as any} size={tight ? 42 : 52} />
          <div className="w-28 shrink-0"><div className="text-[24px] font-extrabold leading-none">{t.code}</div><div className="mt-1 text-[14px] text-mute">{t.players}/{s.auction.max_squad} players</div></div>
          <div className="min-w-0 flex-1"><div className="h-3 rounded-full bg-[#0b1530]"><div className="h-3 rounded-full bg-gold" style={{ width: `${Math.max(2, t.left / maxLeft * 100)}%` }} /></div>
            <div className="mt-1.5 truncate text-[15px] text-sub">Spent {money(t.spent, u)}{big ? ` · biggest buy: ${big.name} (${money(big.price, '')})` : ''}</div></div>
          <div className="w-44 shrink-0 text-right"><div className={`font-disp ${tight ? 'text-[30px]' : 'text-[36px]'} font-extrabold leading-none text-gold`}>{money(t.left, '')}</div>
            <div className="mt-1 text-[14px] text-mute">{slots ? `${slots} slot${slots === 1 ? '' : 's'} left` : 'Squad full'}{t.max_bid != null && slots ? ` · max bid ${money(t.max_bid, '')}` : ''}</div></div>
        </div>; })}</div>
    </div>
    <div className="rounded-3xl bg-card/60 p-5">
      <div className="mb-4 text-[22px] font-extrabold uppercase tracking-wider text-gold">🔥 Top buys</div>
      {top.length ? <div className="space-y-3">{top.map((l, i) => <div key={l.id} className="flex items-center gap-3 text-[19px]"><b className="w-7 text-gold">{i + 1}</b><span className="min-w-0 flex-1 truncate font-semibold">{l.name}</span><span className="text-[15px] text-mute">{code(l.team_id)}</span><b className="w-28 text-right">{money(l.price, '')}</b></div>)}</div>
        : <p className="text-[17px] text-mute">No players sold yet.</p>}
      <div className="mt-6 rounded-2xl bg-card2/70 p-4 text-[16px] text-sub">Total spent: <b className="text-ink">{money(s.counts.spent, u)}</b></div>
    </div>
  </div>;
}
