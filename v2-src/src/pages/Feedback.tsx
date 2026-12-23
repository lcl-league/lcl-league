import { useEffect, useState } from 'react';
import { MessageSquareHeart, Send } from 'lucide-react';
import { PageHead, Section } from '../components/ui';
import { feedback, SURVEY_Q, type FB } from '../lib/games';

// Feedback: a suggestion box open all year, plus the LCL survey when it is running.
const KINDS: [string, string][] = [['idea', '💡 Idea'], ['problem', '🐞 Problem'], ['praise', '👏 Praise'], ['other', '💬 Other']];
const SURVEY_FROM = Date.parse('2027-01-02T00:00:00+05:30'), SURVEY_TO = Date.parse('2027-01-12T00:00:00+05:30');
export default function Feedback() {
  const [kind, setKind] = useState('idea'), [text, setText] = useState(''), [stars, setStars] = useState(0), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const [mine, setMine] = useState<FB[] | null | undefined>(undefined), [n, setN] = useState(0);
  useEffect(() => { feedback.mine().then(setMine).catch(() => setMine([])); }, [n]);
  const send = async () => { setBusy(true); setMsg(null); try { await feedback.send(kind, text.trim(), stars || null); setText(''); setStars(0); setMsg({ t: 'Thank you! The LCL team will read it 🙏' }); setN(x => x + 1); } catch (e: any) { setMsg({ t: e.message, bad: true }); } setBusy(false); };
  const surveyOpen = Date.now() >= SURVEY_FROM && Date.now() < SURVEY_TO;
  return <div className="space-y-5">
    <PageHead eyebrow="Your voice" title="Feedback" sub="Tell us what you like, what’s broken and what you want next. The LCL team reads every message." />
    {mine === null ? <div className="card card-pad text-[13px] text-mute">The feedback box opens shortly.</div> : <>
      <div className="card card-pad space-y-3">
        <div className="flex flex-wrap gap-1.5">{KINDS.map(([k, l]) => <button key={k} onClick={() => setKind(k)} className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold ${kind === k ? 'border-gold bg-gold text-[#14100a]' : 'border-line bg-card2 text-sub'}`}>{l}</button>)}</div>
        <textarea className="input h-32 py-3" maxLength={2000} placeholder={kind === 'problem' ? 'What went wrong? Which page, and what did you tap?' : kind === 'praise' ? 'What do you enjoy most?' : 'Your idea or message…'} value={text} onChange={e => setText(e.target.value)} />
        <div className="flex items-center gap-1"><span className="mr-2 text-[12.5px] text-sub">Rate the website</span>{[1, 2, 3, 4, 5].map(s => <button key={s} onClick={() => setStars(s === stars ? 0 : s)} aria-label={`${s} star${s > 1 ? 's' : ''}`} className={`text-[24px] leading-none ${s <= stars ? '' : 'opacity-25 grayscale'}`}>⭐</button>)}</div>
        <button className="btn-gold w-full" disabled={busy || text.trim().length < 3} onClick={send}><Send size={16} /> {busy ? 'Sending…' : 'Send feedback'}</button>
        {msg && <p className={`text-center text-[13px] ${msg.bad ? 'text-red' : 'text-gold'}`}>{msg.t}</p>}
      </div>
      {mine && mine.length > 0 && <Section title="Your messages"><div className="space-y-2">{mine.map(f => <div key={f.id} className="card p-3">
        <div className="flex items-center justify-between text-[11.5px] text-mute"><span>{KINDS.find(k => k[0] === f.kind)?.[1]} · {new Date(f.created_at).toLocaleDateString([], { day: 'numeric', month: 'short' })}</span><span className={f.status === 'done' ? 'font-semibold text-pitch' : ''}>{f.status === 'done' ? '✓ Done' : f.status === 'seen' ? 'Seen' : 'Sent'}</span></div>
        <p className="mt-1 whitespace-pre-wrap text-[13.5px]">{f.message}</p>
        {f.reply && <div className="mt-2 rounded-lg border border-gold/30 bg-gold/10 p-2 text-[13px]"><b className="text-gold">LCL team:</b> {f.reply}</div>}
      </div>)}</div></Section>}
    </>}
    <Survey open={surveyOpen} />
  </div>;
}

function Survey({ open }: { open: boolean }) {
  const [a, setA] = useState<any>({}), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  useEffect(() => { if (open) feedback.surveyMine().then(p => setA(p || {})).catch(() => { }); }, [open]);
  if (!open) return <div className="card flex items-center gap-3 p-3.5 text-[13px] text-sub"><MessageSquareHeart size={22} className="shrink-0 text-gold" /><span>The <b className="text-ink">LCL Season survey</b> opens on <b className="text-ink">2 January</b> and runs until 11 January. It will appear here.</span></div>;
  const send = async () => { setBusy(true); setMsg(''); try { await feedback.surveySend({ ...a, suggestions: a.suggestions || '' }); setMsg('Thank you for your feedback! 🙏'); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  return <Section title="📝 LCL survey"><div className="card card-pad space-y-4">
    <p className="text-[12px] text-mute">Tap a number: 1 = poor, 10 = excellent. Everything is optional — about 1 minute.</p>
    {SURVEY_Q.map(([k, l]) => <fieldset key={k}><legend className="mb-1.5 text-[13.5px] font-semibold">{l}</legend><div className="grid grid-cols-10 gap-1">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => <button key={v} onClick={() => setA({ ...a, [k]: v })} className={`h-9 rounded-lg border text-[13px] font-bold ${a[k] === v ? 'border-gold bg-gold text-[#14100a]' : 'border-line bg-card2 text-sub'}`}>{v}</button>)}</div></fieldset>)}
    <label className="block"><span className="label">Favourite feature</span><input className="input" maxLength={200} value={a.fav || ''} onChange={e => setA({ ...a, fav: e.target.value })} placeholder="e.g. Fantasy contests" /></label>
    <label className="block"><span className="label">Feature you want next</span><input className="input" maxLength={300} value={a.req || ''} onChange={e => setA({ ...a, req: e.target.value })} placeholder="Your idea" /></label>
    <label className="block"><span className="label">Comments or suggestions</span><textarea className="input h-24 py-3" maxLength={1000} value={a.comments || ''} onChange={e => setA({ ...a, comments: e.target.value })} /></label>
    <button className="btn-gold w-full" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send survey ✓'}</button>
    {msg && <p className="text-center text-[13px] text-gold">{msg}</p>}
  </div></Section>;
}
