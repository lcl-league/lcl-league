import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { COLOR, FRAME, shop, type Board, type MyLooks } from '../lib/more';
import { Avatar, Empty, Loading, PageHead, Section, TeamBadge } from '../components/ui';

// Spend Gold: back your team on the support meter, and buy profile looks. Looks only — never an advantage in a game.
export default function Spend() {
  const { M, s09 } = useData(); const { profile, photo } = useAuth();
  const [B, setB] = useState<Board | null | undefined>(null), [L, setL] = useState<MyLooks | null | undefined>(null), [msg, setMsg] = useState(''), [busy, setBusy] = useState('');
  const [team, setTeam] = useState(''), [amt, setAmt] = useState(5);
  const load = () => { shop.board().then(setB).catch(e => setMsg(e.message)); shop.looks().then(setL).catch(e => setMsg(e.message)); };
  useEffect(load, []);
  const teams = useMemo(() => (s09?.teams || []).map((t: any) => t.name as string), [s09]);
  const tObj = (name: string) => M ? [...M.teams.values()].find((t: any) => String(t.raw || t.name).toUpperCase().replace('GAINTS', 'GIANTS') === name.toUpperCase().replace('GAINTS', 'GIANTS')) || null : null;
  const run = async (k: string, f: () => Promise<any>, ok: string) => { setBusy(k); setMsg(''); try { await f(); setMsg(ok); load(); window.dispatchEvent(new Event('lcl-wallet')); } catch (e: any) { setMsg(e.message); } setBusy(''); };
  if (!M) return <Loading />;
  if (B === undefined || L === undefined) return <Empty title="The Gold shop is not open yet" icon="🪙">An admin needs to run the latest database update first.</Empty>;
  const max = Math.max(1, ...(B?.teams || []).map(t => t.total)), worn = L?.worn || { frame: null, title: null, color: null };
  const title = L?.catalog.find(c => c.item === worn.title)?.name;
  return <div className="space-y-6">
    <PageHead eyebrow="Gold" title="Spend your Gold" sub="Back your team on the support meter and dress up your profile. Everything here is just for fun: it never gives an advantage in predictions, fantasy or battles, and Gold has no cash value." />
    {msg && <div className="card card-pad text-[13.5px]">{msg}</div>}

    <Section title="📣 Team support meter" eyebrow="This season · which team has the loudest fans?">
      <div className="card card-pad space-y-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <select className="select h-11" value={team} onChange={e => setTeam(e.target.value)} aria-label="Team"><option value="">Choose a team…</option>{teams.map((t: string) => <option key={t} value={t}>{tObj(t)?.name || t}</option>)}</select>
          <div className="flex items-center gap-1">{[1, 5, 10, 25].map(v => <button key={v} type="button" onClick={() => setAmt(v)} className={`chip !h-11 !px-3 ${amt === v ? '!border-gold !bg-gold/15 !text-gold' : ''}`}>🪙{v}</button>)}</div>
          <button className="btn-gold h-11" disabled={!team || !!busy} onClick={() => run('sup', () => shop.support(team, amt), `Thanks! You gave 🪙${amt} to ${tObj(team)?.name || team}.`)}>{busy === 'sup' ? <Loader2 size={15} className="animate-spin" /> : null}Back them</button>
        </div>
        <p className="text-[11.5px] text-mute">Up to 🪙100 a day{B ? ` · you gave 🪙${Number(B.today).toFixed(0)} today` : ''}.</p>
      </div>
      {B === null ? <div className="card card-pad"><Loader2 className="animate-spin" /></div> : !B.teams.length ? <div className="card card-pad text-[13px] text-mute">No support yet this season — be the first!</div>
        : <div className="card mt-3 divide-y divide-line/70">{B.teams.map((t, i) => { const T = tObj(t.team); return <div key={t.team} className="p-3">
          <div className="flex items-center gap-3"><span className="w-5 text-center text-[13px] font-bold text-mute">{i + 1}</span>{T && <TeamBadge t={T} size={32} />}<b className="min-w-0 flex-1 truncate text-[14px]">{T?.name || t.team}</b><span className="score text-[18px] text-gold">🪙{Number(t.total).toFixed(0)}</span></div>
          <div className="ml-8 mt-1.5 h-2 overflow-hidden rounded-full bg-card2"><div className="h-full rounded-full bg-gradient-to-r from-gold/70 to-gold" style={{ width: `${Math.max(3, t.total / max * 100)}%` }} /></div>
          <div className="ml-8 mt-1 text-[11.5px] text-mute">{t.fans} fan{t.fans === 1 ? '' : 's'} · top: {t.top.map((u, k) => `${['🥇', '🥈', '🥉'][k]} ${u.name} ${Number(u.amt).toFixed(0)}`).join('  ')}{B.mine[t.team] ? ` · you: 🪙${Number(B.mine[t.team]).toFixed(0)}` : ''}</div>
        </div>; })}</div>}
    </Section>

    <Section title="✨ Profile looks" eyebrow="Bought once, yours for good · shown on your profile and the support meter">
      <div className="card card-pad flex items-center gap-4">
        <Avatar src={photo} name={profile?.full_name || 'You'} size={72} className={worn.frame ? FRAME[worn.frame] : ''} />
        <div className="min-w-0"><b className={`block truncate text-[20px] ${worn.color ? COLOR[worn.color] : ''}`}>{profile?.full_name || 'You'}</b>{title && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-gold">{title}</span>}<div className="text-[11.5px] text-mute">Preview of how others see you</div></div>
      </div>
      {L === null ? <div className="card card-pad mt-3"><Loader2 className="animate-spin" /></div>
        : (['frame', 'title', 'color'] as const).map(kind => <div key={kind} className="mt-3">
          <div className="mb-1.5 text-[12px] font-bold uppercase tracking-wider text-mute">{kind === 'frame' ? 'Photo frames' : kind === 'title' ? 'Titles' : 'Name colours'}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{L!.catalog.filter(c => c.kind === kind).map(c => { const own = L!.owned.includes(c.item), on = worn[kind] === c.item;
            return <div key={c.item} className={`card flex flex-col items-center gap-1.5 p-3 text-center ${on ? 'border-gold' : ''}`}>
              {kind === 'frame' ? <Avatar src={photo} name={profile?.full_name || 'You'} size={44} className={FRAME[c.item]} /> : kind === 'color' ? <b className={`text-[16px] ${COLOR[c.item]}`}>Aa</b> : <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10.5px] font-bold uppercase text-gold">{c.name}</span>}
              <span className="text-[12.5px] font-semibold">{c.name}</span>
              {own ? <button className={`btn-sm w-full ${on ? 'btn-gold' : 'btn-ghost'}`} disabled={!!busy} onClick={() => run(c.item, () => shop.wear(kind, on ? null : c.item), on ? 'Taken off.' : 'Now wearing ' + c.name + '.')}>{on ? <><Check size={14} />Wearing</> : 'Wear'}</button>
                : <button className="btn-ghost btn-sm w-full" disabled={!!busy} onClick={() => { if (confirm(`Buy ${c.name} for 🪙${c.price}?`)) run(c.item, () => shop.buy(c.item), `You bought ${c.name}!`); }}>{busy === c.item ? <Loader2 size={14} className="animate-spin" /> : `🪙${c.price}`}</button>}
            </div>; })}</div>
        </div>)}
    </Section>
  </div>;
}
