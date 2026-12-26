import { bubbleStyle, looks, metaOf, nameStyle, useCatalog } from '../lib/looks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, BellOff, CornerUpLeft, Flag, Loader2, Send, Smile, Trash2, X } from 'lucide-react';
import { arena, nice, REACTS, sticker, STICKERS, type Msg, type Opts, type Poll } from '../lib/arena';
import { P, useData } from '../lib/data';
import { useAuth } from '../lib/auth';
import { Avatar } from './ui';

// One chat room (general, a match, a team, or a challenge's discussion). Messages live in Supabase;
// new ones arrive by Realtime (with a 20-second refresh as a backup). Nothing is kept only on the phone.
const day = (s: string) => new Date(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const tm = (s: string) => new Date(s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function ArenaChat({ room, height = '62dvh', members, placeholder = 'Message…' }: { room: string; height?: string; members?: Opts['members']; placeholder?: string }) {
  const { M } = useData(); const { isAdmin, session, profile } = useAuth();
  const [people, setPeople] = useState<{ online: string[]; typing: string[] }>({ online: [], typing: [] }); const pres = useRef<{ typing: () => void; off: () => void } | null>(null);
  const [act, setAct] = useState<number | null>(null); const [msgs, setMsgs] = useState<Msg[] | null>(null), [err, setErr] = useState(''), [text, setText] = useState(''), [reply, setReply] = useState<Msg | null>(null);
  const [live, setLive] = useState('connecting'), [more, setMore] = useState(true), [busy, setBusy] = useState(false), [pick, setPick] = useState<number | null>(null);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [panel, setPanel] = useState<'' | 'stk' | 'poll'>(''), [show, setShow] = useState<number[]>([]);
  const box = useRef<HTMLDivElement>(null), stick = useRef(true), input = useRef<HTMLTextAreaElement>(null);
  const load = useCallback(async () => {
    try { const m = await arena.messages(room); setErr(''); setMsgs(old => { const pend = (old || []).filter(x => x.pending || x.failed); return [...m, ...pend.filter(p => !m.some(x => x.mine && x.body === p.body))]; }); setMore(m.length >= 40);
      const last = m[m.length - 1]; if (last) arena.read(room, last.id); }
    catch (e: any) { setErr(e.message); }
  }, [room]);
  useEffect(() => { setMsgs(null); stick.current = true; load(); const iv = setInterval(load, 20000); const off = arena.live(room, load, s => setLive(s));
    const on = () => { setOnline(true); load(); }, offl = () => setOnline(false); window.addEventListener('online', on); window.addEventListener('offline', offl);
    return () => { clearInterval(iv); off(); window.removeEventListener('online', on); window.removeEventListener('offline', offl); }; }, [room, load]);
  useEffect(() => { const b = box.current; if (b && stick.current) b.scrollTop = b.scrollHeight; }, [msgs]);
  useEffect(() => { const id = session?.user?.id; if (!id) return; const p = arena.presence(room, { id, name: nice(profile?.full_name || 'Member') }, (online, typing) => setPeople({ online, typing })); pres.current = p; return () => { p.off(); pres.current = null; }; }, [room, session?.user?.id]);
  const older = async () => { if (!msgs?.length) return; const b = box.current, h = b?.scrollHeight || 0; const m = await arena.messages(room, msgs[0].id); setMore(m.length >= 40); stick.current = false; setMsgs(x => [...m, ...(x || [])]); requestAnimationFrame(() => { if (b) b.scrollTop = b.scrollHeight - h; }); };
  const sendStk = async (k: string) => { setPanel(''); try { stick.current = true; await arena.send(room, ':stk:' + k, reply?.id); setReply(null); await load(); } catch (e: any) { setErr(e.message); } };
  const vote = async (p: Poll, i: number) => { try { await arena.pollVote(p.id, i); load(); } catch (e: any) { setErr(e.message); } };
  const muteUser = async (m: Msg) => { if (!confirm(`Mute ${nice(m.name)}? Their messages will be folded away and you won't get alerts from them. You can unmute later in the chat tab.`)) return; try { await arena.mute('user:' + m.user, true); load(); } catch (e: any) { setErr(e.message); } };
  const send = async () => {
    const body = text.trim(); if (!body || busy) return;
    const temp: Msg = { id: -Date.now(), user: 'me', name: 'You', key: null, body, deleted: false, at: new Date().toISOString(), mine: true, reply: reply ? { id: reply.id, name: reply.name, body: reply.body } : null, reacts: {}, my_reacts: [], pending: true };
    setBusy(true); stick.current = true; setMsgs(x => [...(x || []), temp]); setText(''); const rp = reply?.id; setReply(null);
    try { await arena.send(room, body, rp); setMsgs(x => (x || []).filter(m => m.id !== temp.id)); await load(); }
    catch (e: any) { setMsgs(x => (x || []).map(m => m.id === temp.id ? { ...m, pending: false, failed: true } : m)); setText(body); setErr(e.message); }
    setBusy(false); input.current?.focus();
  };
  const react = async (m: Msg, e: string) => { setPick(null); try { await arena.react(m.id, e); load(); } catch (x: any) { setErr(x.message); } };
  // shop looks: chat bubble, name colour and badge of each member in this chat
  const CAT = useCatalog(); const [LK, setLK] = useState<Record<string, any>>({});
  const uids = [...new Set((msgs || []).map(m => m.user).filter(Boolean))].sort().join(',');
  useEffect(() => { const ids = uids ? uids.split(',') : []; if (ids.length) looks.of(ids).then(setLK).catch(() => { }); }, [uids]);
  const lk = (u: string, kind: string) => metaOf(CAT, LK[u]?.[kind]);
  const del = async (m: Msg) => { if (!confirm(m.mine ? 'Delete your message?' : 'Remove this message (admin)?')) return; try { await arena.del(m.id); load(); } catch (x: any) { setErr(x.message); } };
  const report = async (m: Msg) => { const r = prompt('Why are you reporting this message? (admins will check it)'); if (r === null) return; try { await arena.report(m.id, r); alert('Thanks — the admins will look at it.'); } catch (x: any) { setErr(x.message); } };
  // @mention suggestions while typing
  const tag = /@([A-Za-z0-9._]*)$/.exec(text)?.[1];
  const sugg = useMemo(() => tag === undefined || !members ? [] : members.filter(m => m.name.toLowerCase().replace(/\s/g, '').startsWith(tag.toLowerCase())).slice(0, 5), [tag, members]);
  const person = (m: Msg) => m.key && M ? P(M, m.key) : null;
  let lastDay = '';
  return <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-card">
    {(!online || (live !== 'SUBSCRIBED' && live !== 'connecting')) && <div className="bg-gold/15 px-3 py-1.5 text-[12px] text-ink">{!online ? '📴 You are offline — messages will not send until you are back online.' : '🔄 Live updates paused — refreshing every 20 seconds.'}</div>}
    <div ref={box} onScroll={e => { const b = e.currentTarget; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }} className="flex-1 space-y-1 overflow-y-auto overscroll-contain px-2.5 py-3" style={{ height, minHeight: 220 }}>
      {msgs === null ? <div className="grid h-full place-items-center text-mute"><Loader2 className="animate-spin" /></div> : <>
        {more && msgs.length >= 40 && <button className="mx-auto mb-2 block rounded-full bg-card2 px-3 py-1 text-[12px] text-sub" onClick={older}>Load older messages</button>}
        {!msgs.length && <div className="grid h-full place-items-center text-center text-[13px] text-mute">No messages yet.<br />Say hello 👋</div>}
        {msgs.map(m => { const d = day(m.at), sep = d !== lastDay; lastDay = d; const rs = Object.entries(m.reacts || {});
          return <div key={m.id}>
            {sep && <div className="my-2 text-center"><span className="rounded-full bg-card2 px-2.5 py-0.5 text-[11px] text-mute">{d}</span></div>}
            {m.sys ? <div className="my-1.5 flex justify-center"><div className="max-w-[90%] rounded-xl border border-gold/40 bg-gold/10 px-3 py-1.5 text-center text-[12.5px] font-semibold">{m.body}<span className="ml-1.5 text-[10.5px] font-normal text-mute">{tm(m.at)}</span></div></div> : 
            <div className={`group flex items-end gap-2 ${m.mine ? 'flex-row-reverse' : ''}`}>
              {!m.mine && <Avatar p={person(m) || undefined} name={nice(m.name)} size={30} />}
              <div className={`relative max-w-[80%] rounded-2xl px-3 py-2 text-[14px] leading-snug ${m.mine ? 'rounded-br-md bg-gold/20' : 'rounded-bl-md bg-card2'} ${m.failed ? 'ring-1 ring-red' : ''}`} style={bubbleStyle(lk(m.user, 'bubble'))}>
                {!m.mine && <div className="mb-0.5 text-[11.5px] font-bold text-gold"><span style={nameStyle(lk(m.user, 'color'))}>{nice(m.name)}</span>{lk(m.user, 'badge')?.emoji ? ' ' + lk(m.user, 'badge').emoji : ''}</div>}
                {m.reply && <div className="mb-1 rounded-lg border-l-2 border-gold/60 bg-black/10 px-2 py-1 text-[12px] text-sub"><b>{nice(m.reply.name)}</b>: {m.reply.body || 'deleted message'}</div>}
                {m.deleted ? <i className="text-mute">Message deleted</i> : m.muted && !show.includes(m.id) ? <button className="text-[12.5px] italic text-mute" onClick={() => setShow(x => [...x, m.id])}>🔇 Muted member — tap to show</button>
                  : sticker(m.body) ? <StickerView s={sticker(m.body)!} /> : m.poll ? <PollView p={m.poll} onVote={i => vote(m.poll!, i)} /> : <span className="whitespace-pre-wrap break-words">{(m.body || '').split(/(@[A-Za-z][A-Za-z0-9._]+)/).map((x, i) => x.startsWith('@') ? <b key={i} className="text-blue">{x}</b> : x)}</span>}
                <div className="mt-0.5 flex items-center justify-end gap-1.5 text-[10.5px] text-mute">{m.pending ? 'sending…' : m.failed ? <span className="text-red">not sent</span> : tm(m.at)}</div>
                {rs.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{rs.map(([e, n]) => <button key={e} onClick={() => react(m, e)} className={`h-8 rounded-full px-2.5 text-[13px] ${m.my_reacts.includes(e) ? 'bg-gold/30' : 'bg-black/10'}`}>{e} {n}</button>)}</div>}
                {pick === m.id && <div className="absolute -top-12 z-10 flex gap-1 rounded-full border border-line bg-card px-2 py-1 shadow-lg" style={m.mine ? { right: 0 } : { left: 0 }}>{REACTS.map(e => <button key={e} className="grid h-9 w-9 place-items-center text-[20px] hover:scale-125" onClick={() => react(m, e)}>{e}</button>)}</div>}
              </div>
              {!m.deleted && !m.pending && m.id > 0 && <div className="relative shrink-0 self-center">
                <button aria-label="Message actions" aria-expanded={act === m.id} className="grid h-9 w-9 place-items-center rounded-full text-[18px] leading-none text-mute hover:bg-card2" onClick={() => setAct(act === m.id ? null : m.id)}>⋯</button>
                {act === m.id && <div className={`absolute top-10 z-20 flex gap-1 rounded-2xl border border-line bg-card p-1 shadow-lg ${m.mine ? 'left-0' : 'right-0'}`}>
                  <button aria-label="React" className="grid h-10 w-10 place-items-center rounded-xl text-[18px] hover:bg-card2" onClick={() => { setAct(null); setPick(pick === m.id ? null : m.id); }}>☺</button>
                  <button aria-label="Reply" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-card2" onClick={() => { setAct(null); setReply(m); input.current?.focus(); }}><CornerUpLeft size={18} /></button>
                  {(m.mine || isAdmin) ? <button aria-label="Delete" className="grid h-10 w-10 place-items-center rounded-xl text-red hover:bg-card2" onClick={() => { setAct(null); del(m); }}><Trash2 size={17} /></button> : <button aria-label="Report" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-card2" onClick={() => { setAct(null); report(m); }}><Flag size={17} /></button>}
                  {!m.mine && !m.muted && <button aria-label="Mute this member" title="Mute this member" className="grid h-10 w-10 place-items-center rounded-xl hover:bg-card2" onClick={() => { setAct(null); muteUser(m); }}><BellOff size={17} /></button>}
                </div>}
              </div>}
            </div>}
          </div>; })}
      </>}
    </div>
    {(people.typing.length > 0 || people.online.length > 1) && <div className="flex items-center gap-2 border-t border-line px-3 py-1 text-[11.5px] text-mute">{people.typing.length ? <span className="text-gold">✍️ {people.typing.slice(0, 2).join(', ')} {people.typing.length > 1 ? 'are' : 'is'} typing…</span> : <span title={people.online.join(', ')}><span className="mr-1 inline-block h-2 w-2 rounded-full bg-pitch" />{people.online.length} here now</span>}</div>}
    {err && <div className="flex items-start gap-2 bg-red/10 px-3 py-1.5 text-[12.5px] text-red"><span className="flex-1">{err}</span><button onClick={() => setErr('')}><X size={14} /></button></div>}
    {reply && <div className="flex items-center gap-2 border-t border-line bg-card2 px-3 py-1.5 text-[12px]"><CornerUpLeft size={13} className="text-gold" /><span className="min-w-0 flex-1 truncate">Replying to <b>{nice(reply.name)}</b>: {reply.body}</span><button onClick={() => setReply(null)}><X size={14} /></button></div>}
    {sugg.length > 0 && <div className="flex flex-wrap gap-1.5 border-t border-line px-3 py-1.5">{sugg.map(s => <button key={s.id} className="rounded-full bg-card2 px-2 py-0.5 text-[12px]" onClick={() => setText(text.replace(/@[A-Za-z0-9._]*$/, '@' + nice(s.name).replace(/\s/g, '') + ' '))}>@{nice(s.name)}</button>)}</div>}
    {panel === 'stk' && <div className="grid grid-cols-5 gap-1.5 border-t border-line p-2 sm:grid-cols-8">{Object.entries(STICKERS).map(([k, [ic, l]]) => <button key={k} onClick={() => sendStk(k)} className="rounded-xl bg-card2 p-1.5 text-center hover:bg-gold/20"><div className="text-[24px] leading-none">{ic}</div><div className="mt-0.5 text-[9.5px] font-extrabold">{l}</div></button>)}</div>}
    {panel === 'poll' && <PollMaker room={room} onDone={() => { setPanel(''); stick.current = true; load(); }} onErr={setErr} />}
    <div className="sticky bottom-0 flex items-end gap-2 border-t border-line bg-card p-2">
      <button aria-label="Stickers" title="Cricket stickers" onClick={() => setPanel(panel === 'stk' ? '' : 'stk')} className={`grid h-[42px] w-9 shrink-0 place-items-center rounded-full ${panel === 'stk' ? 'text-gold' : 'text-mute'}`}><Smile size={20} /></button>
      {!room.startsWith('ch:') && <button aria-label="Quick poll" title="Quick poll" onClick={() => setPanel(panel === 'poll' ? '' : 'poll')} className={`-ml-2 grid h-[42px] w-9 shrink-0 place-items-center rounded-full ${panel === 'poll' ? 'text-gold' : 'text-mute'}`}><BarChart3 size={19} /></button>}
      <textarea ref={input} rows={1} value={text} maxLength={500} onChange={e => { setText(e.target.value); pres.current?.typing(); }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
        placeholder={placeholder} className="input max-h-28 min-h-[42px] flex-1 resize-none py-2.5 text-[14px]" />
      <button aria-label="Send" disabled={!text.trim() || busy || !online} onClick={send} className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full bg-gold text-deep disabled:opacity-40">{busy ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}</button>
    </div>
  </div>;
}

function StickerView({ s }: { s: [string, string] }) {
  return <div className="px-1 py-0.5 text-center"><div className="text-[46px] leading-none drop-shadow">{s[0]}</div><div className="mt-1 rounded-full bg-gold px-2 py-0.5 text-[11px] font-black tracking-wide text-deep">{s[1]}</div></div>;
}

function PollView({ p, onVote }: { p: Poll; onVote: (i: number) => void }) {
  const tot = Object.values(p.counts || {}).reduce((a, b) => a + b, 0), closed = !!p.closes_at && Date.parse(p.closes_at) < Date.now(), seen = closed || p.mine !== null;
  return <div className="min-w-[210px] space-y-1.5">
    <b className="block text-[14px]">📊 {p.q}</b>
    {p.options.map((o, i) => { const n = p.counts?.[i] || 0, pc = tot ? Math.round(100 * n / tot) : 0;
      return <button key={i} disabled={closed} onClick={() => onVote(i)} className={`relative block w-full overflow-hidden rounded-lg border px-2.5 py-1.5 text-left text-[13px] ${p.mine === i ? 'border-gold' : 'border-line'}`}>
        {seen && <span className="absolute inset-y-0 left-0 bg-gold/20" style={{ width: `${pc}%` }} />}
        <span className="relative flex justify-between gap-2"><span>{p.mine === i ? '✓ ' : ''}{o}</span>{seen && <b>{pc}%</b>}</span></button>; })}
    <div className="text-[11px] text-mute">{tot} vote{tot === 1 ? '' : 's'} · {closed ? 'closed' : p.mine === null ? 'tap to vote' : 'tap another to change'}</div>
  </div>;
}

function PollMaker({ room, onDone, onErr }: { room: string; onDone: () => void; onErr: (e: string) => void }) {
  const [q, setQ] = useState(''), [o, setO] = useState(['', '']), [h, setH] = useState(24), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { await arena.pollCreate(room, q, o.filter(x => x.trim()), h); onDone(); } catch (e: any) { onErr(e.message); } setBusy(false); };
  return <div className="space-y-1.5 border-t border-line p-2.5">
    <input className="input" maxLength={140} placeholder="Poll question, e.g. Who wins tonight?" value={q} onChange={e => setQ(e.target.value)} />
    {o.map((x, i) => <input key={i} className="input" maxLength={60} placeholder={`Answer ${i + 1}`} value={x} onChange={e => setO(o.map((y, j) => j === i ? e.target.value : y))} />)}
    <div className="flex flex-wrap items-center gap-2">{o.length < 4 && <button className="btn-ghost btn-sm" onClick={() => setO([...o, ''])}>+ Answer</button>}
      <select className="select w-auto py-1 text-[12.5px]" value={h} onChange={e => setH(+e.target.value)}>{[[3, '3 hours'], [12, '12 hours'], [24, '1 day'], [72, '3 days']].map(([v, l]) => <option key={v} value={v}>Open {l}</option>)}</select>
      <button className="btn-gold btn-sm ml-auto" disabled={busy || q.trim().length < 4 || o.filter(x => x.trim()).length < 2} onClick={go}>Post poll</button></div>
  </div>;
}
