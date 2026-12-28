import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { quizPublic } from '../lib/quiz';

const MIN = 5;   // a comment is compulsory: at least a few words
// fans rate the last Quiz Night they played: stars + a compulsory comment
export function QuizRateForm({ highlight, onDone, onLater }: { highlight?: boolean; onDone?: () => void; onLater?: () => void }) {
  const [p, setP] = useState<{ night: string; quizzes: number } | null>(null), [stars, setStars] = useState(0), [c, setC] = useState(''), [done, setDone] = useState(false), [busy, setBusy] = useState(false), [e, setE] = useState('');
  useEffect(() => { quizPublic.fbPending().then(setP).catch(() => { }); }, []);
  if (done) return <div className="card card-pad text-center"><div className="text-[34px]">🙏</div><b className="block text-[16px]">Thank you for your feedback!</b><p className="mt-1 text-[13px] text-sub">The LCL team reads every comment.</p>{onDone && <button className="btn-gold mt-3" onClick={onDone}>Close</button>}</div>;
  if (!p) return null;
  const nightTxt = new Date(p.night + 'T12:00:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const short = c.trim().length < MIN;
  const send = async () => { if (!stars) { setE('Please pick 1 to 5 stars.'); return; } if (short) { setE('Please write a short comment — what you liked or what we should improve.'); return; }
    setBusy(true); setE(''); try { await quizPublic.fbSend(p.night, stars, c.trim()); setDone(true); } catch (x: any) { setE(x.message); } finally { setBusy(false); } };
  return <div className={`card card-pad space-y-3 ${highlight ? 'border-gold shadow-glow' : 'border-gold/40'}`}>
    <div><div className="eyebrow">⭐ Your feedback</div><b className="mt-1 block text-[17px]">How was Quiz Night on {nightTxt}?</b>
      <p className="mt-0.5 text-[13px] text-sub">You played {p.quizzes === 1 ? 'the quiz' : `${p.quizzes} quizzes`} — please rate it and tell us what to improve. It takes 20 seconds.</p></div>
    <div className="flex justify-center gap-1.5" role="radiogroup" aria-label="Stars">{[1, 2, 3, 4, 5].map(n => <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setStars(n)}
      className={`grid h-12 w-12 place-items-center rounded-xl text-[30px] transition ${n <= stars ? 'scale-105' : 'opacity-40 grayscale'}`}>⭐</button>)}</div>
    {stars > 0 && <p className="text-center text-[13px] font-semibold text-gold">{['', 'Poor', 'Not great', 'Okay', 'Good', 'Excellent!'][stars]}</p>}
    <label className="block"><span className="label">Your comment (required)</span>
      <textarea className="input min-h-[80px]" maxLength={600} value={c} onChange={x => setC(x.target.value)} placeholder="What did you like? What should we improve? (Malayalam is fine)" /></label>
    {e && <p className="text-[13px] text-red">{e}</p>}
    <button className="btn-gold w-full" disabled={busy || !stars || short} onClick={send}>{busy ? 'Sending…' : 'Send feedback'}</button>
    {onLater && <button className="w-full text-[12.5px] text-mute" onClick={onLater}>Later</button>}
  </div>;
}

// until a fan has sent one rating with a comment: from the next day (India date), when they open the website after a Quiz Night they played, the feedback form pops up (once per visit; "Later" hides it until next visit)
export function QuizRatePopup() {
  const loc = useLocation();
  const [show, setShow] = useState(false);
  useEffect(() => { let off = false; try { if (sessionStorage.getItem('lcl.rate.later')) return; } catch { /* */ }
    const t = setTimeout(async () => { if (await quizPublic.fbEver().catch(() => false)) return; quizPublic.fbPending().then(x => { const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); if (!off && x && x.night < today) setShow(true); }).catch(() => { }); }, 2500); return () => { off = true; clearTimeout(t); }; }, []);
  if (!show || loc.pathname.startsWith('/quiz')) return null;
  const later = () => { try { sessionStorage.setItem('lcl.rate.later', '1'); } catch { /* */ } setShow(false); };
  return <div className="fixed inset-0 z-[70] grid place-items-end bg-black/60 p-3 backdrop-blur-sm sm:place-items-center" onClick={later}>
    <div className="w-full max-w-md" onClick={x => x.stopPropagation()}><QuizRateForm highlight onDone={() => setShow(false)} onLater={later} /></div>
  </div>;
}
