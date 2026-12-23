import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../lib/auth';

// Community support pop-up for Nazriya Ashraf (a friend of our member Anson) and her YouTube channel.
// Shows 3 s after sign-in, at most once a day per browser; the floating heart reopens it at any time.
const CHANNEL = 'https://youtube.com/@noufinesriscreationzz7206';
const DAY_KEY = 'lcl.support.nazriya.day';
const Z = '\u200c'; // zero-width non-joiner: keeps "സബ്‌സ്‌ക്രൈബ്" rendering the way Malayalam readers expect

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const seenToday = () => { try { return localStorage.getItem(DAY_KEY) === today(); } catch { return false; } };
const markToday = () => { try { localStorage.setItem(DAY_KEY, today()); } catch { /* private mode */ } };

const HEARTS = Array.from({ length: 14 }, (_, i) => ({ left: (i * 37) % 100, delay: (i * 0.73) % 6, dur: 6 + (i % 5), size: 10 + (i % 4) * 4 }));

export default function SupportFriend() {
  const { session } = useAuth();
  const [open, setOpen] = useState(false), [toast, setToast] = useState('');
  const closeBtn = useRef<HTMLButtonElement>(null);

  // once a day, 3 seconds after the member is signed in; wait politely if another pop-up is showing
  useEffect(() => {
    if (!session || seenToday()) return;
    let t = 0;
    const tryOpen = () => { if (document.querySelector('[role="dialog"][aria-modal="true"]')) { t = window.setTimeout(tryOpen, 2000); return; } markToday(); setOpen(true); };
    t = window.setTimeout(tryOpen, 3000);
    return () => clearTimeout(t);
  }, [session]);

  const close = useCallback(() => { markToday(); setOpen(false); }, []);

  // Escape closes; lock the page behind while open
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    setTimeout(() => closeBtn.current?.focus(), 50);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, close]);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2600); };
  const share = async () => {
    const text = `നസ്രിയ അഷ്${Z}റഫിന്റെ യൂട്യൂബ് ചാനൽ സബ്${Z}സ്${Z}ക്രൈബ് ചെയ്ത് പിന്തുണയ്ക്കൂ ❤️`;
    if (navigator.share) { try { await navigator.share({ title: 'നസ്രിയയെ പിന്തുണയ്ക്കാം ❤️', text, url: CHANNEL }); return; } catch (e: any) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${CHANNEL}`); flash('ലിങ്ക് കോപ്പി ചെയ്തു! സുഹൃത്തുക്കൾക്ക് അയയ്ക്കൂ ❤️'); }
    catch { flash('ലിങ്ക്: ' + CHANNEL); }
  };
  const subscribe = () => { window.open(CHANNEL, '_blank', 'noopener'); };

  return <>
    {/* permanent floating heart */}
    <button type="button" onClick={() => setOpen(true)} aria-label="ഒരു സുഹൃത്തിനെ സഹായിക്കാം — നസ്രിയയുടെ ചാനൽ"
      className="sf-fab fixed left-3 z-[45] flex items-center gap-2 rounded-full border border-white/60 bg-gradient-to-r from-[#e11d48] to-[#f472b6] py-1.5 pl-1.5 pr-3.5 text-white shadow-[0_8px_24px_-6px_rgba(225,29,72,.6)] transition hover:scale-[1.03] active:scale-95 lg:left-5">
      <span className="sf-beat grid h-8 w-8 place-items-center rounded-full bg-white text-[17px] leading-none">❤️</span>
      <span className="font-ml text-[12.5px] font-semibold leading-none">ഒരു സുഹൃത്തിനെ സഹായിക്കാം</span>
    </button>

    {open && createPortal(
      <div className="sf-overlay fixed inset-0 z-[90] grid place-items-center bg-black/70 p-3 backdrop-blur-[3px] sm:p-5" role="dialog" aria-modal="true" aria-labelledby="sf-title" onClick={e => { if (e.target === e.currentTarget) close(); }}>
        <div className="sf-card relative flex max-h-[min(90dvh,760px)] w-full max-w-[460px] flex-col overflow-hidden rounded-[26px] bg-white text-[#3b1220] shadow-[0_30px_80px_-20px_rgba(225,29,72,.55)]" lang="ml">
          {/* floating hearts */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {HEARTS.map((h, i) => <span key={i} className="sf-heart absolute bottom-[-20px]" style={{ left: `${h.left}%`, animationDelay: `${h.delay}s`, animationDuration: `${h.dur}s`, fontSize: h.size }}>{i % 3 ? '♥' : '❤️'}</span>)}
          </div>

          {/* header */}
          <div className="relative shrink-0 bg-gradient-to-br from-[#ffe4ec] via-[#fff1f5] to-white px-5 pb-4 pt-6 text-center">
            <button ref={closeBtn} type="button" onClick={close} aria-label="അടയ്ക്കുക" className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/80 text-[20px] leading-none text-[#9f1239] shadow-sm ring-1 ring-[#fecdd3] transition hover:bg-white">×</button>
            <div className="sf-beat mx-auto grid h-14 w-14 place-items-center rounded-full bg-white text-[28px] shadow-[0_6px_20px_-6px_rgba(225,29,72,.5)] ring-4 ring-[#fecdd3]/70">❤️</div>
            <h2 id="sf-title" className="font-mlh mt-3 text-[22px] font-bold leading-[1.45] text-[#be123c] sm:text-[24px]">ഒരു ചെറിയ സഹായം...<br />വലിയൊരു പ്രതീക്ഷ!</h2>
          </div>

          {/* message */}
          <div className="sf-scroll relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-2 pt-1 font-ml text-[15.5px] leading-[1.85] sm:px-7">
            <p className="font-semibold text-[#9f1239]">പ്രിയപ്പെട്ട LCL കുടുംബാംഗങ്ങളേ, ❤️</p>
            <p className="mt-2">ഇന്ന് ക്രിക്കറ്റിനപ്പുറം ഒരു നല്ല കാര്യത്തിനായി നമുക്ക് ഒരുമിക്കാം.</p>
            <p className="mt-3">നമ്മുടെ പ്രിയ സുഹൃത്ത് ആൻസന്റെ സുഹൃത്തായ <b className="text-[#be123c]">നസ്രിയ അഷ്{Z}റഫ്</b> ജന്മനാ SMA (Spinal Muscular Atrophy) എന്ന രോഗം ബാധിച്ച് നടക്കാൻ സാധിക്കാത്ത അവസ്ഥയിലാണ്.</p>
            <p className="mt-3">ജീവിതത്തിലെ പ്രതിസന്ധികൾക്കിടയിലും നസ്രിയ സ്വന്തമായി ഒരു യൂട്യൂബ് ചാനൽ ആരംഭിച്ചിട്ടുണ്ട്. ❤️</p>
            <p className="mt-3">നമുക്ക് എല്ലാവർക്കും സാമ്പത്തികമായി സഹായിക്കാൻ കഴിഞ്ഞെന്നുവരില്ല.</p>
            <p className="mt-1">പക്ഷേ, നമ്മുടെ വിലപ്പെട്ട സമയത്തിൽ നിന്ന് ഏതാനും മിനിറ്റുകൾ മാറ്റിവെച്ചാൽ നസ്രിയയ്ക്ക് വലിയൊരു പിന്തുണ നൽകാൻ സാധിക്കും.</p>
            <ul className="mt-3 space-y-2 rounded-2xl bg-[#fff1f5] p-4 ring-1 ring-[#fecdd3]">
              {[`നസ്രിയയുടെ യൂട്യൂബ് ചാനൽ സബ്${Z}സ്${Z}ക്രൈബ് ചെയ്യുക.`, 'വീഡിയോകൾ കാണുകയും പ്രോത്സാഹിപ്പിക്കുകയും ചെയ്യുക.', 'സുഹൃത്തുക്കൾക്കും കുടുംബാംഗങ്ങൾക്കും ചാനൽ ഷെയർ ചെയ്യുക.', 'കൂടുതൽ ആളുകളിലേക്ക് ഈ സന്ദേശം എത്തിക്കുക.'].map(t =>
                <li key={t} className="flex gap-2.5"><span className="mt-[3px] shrink-0 text-[14px]">❤️</span><span>{t}</span></li>)}
            </ul>
            <p className="mt-3">നമ്മുടെ ഓരോരുത്തരുടെയും ചെറിയ പിന്തുണ നസ്രിയയുടെ ചാനൽ വളരാനും ഭാവിയിൽ അതിലൂടെ വരുമാനം നേടാനുമുള്ള അവസരങ്ങൾ സൃഷ്ടിക്കും.</p>
            <blockquote className="font-mlh my-4 rounded-2xl border-l-4 border-[#e11d48] bg-gradient-to-r from-[#ffe4ec] to-transparent px-4 py-3 text-[17px] font-semibold leading-[1.7] text-[#9f1239]">
              ക്രിക്കറ്റ് കളിക്കളത്തിൽ നമ്മൾ ഒരു ടീമാണ്...<br />ജീവിതത്തിലും നമുക്ക് ഒരുമിച്ച് നിൽക്കാം! ❤️
            </blockquote>
            <p className="pb-2 text-center text-[15px] text-[#9f1239]">നമ്മുടെ ഒരു സബ്{Z}സ്{Z}ക്രിപ്ഷൻ...<br />നസ്രിയയുടെ നാളെയിലേക്കുള്ള ഒരു പ്രതീക്ഷയാകട്ടെ! ❤️</p>
          </div>

          {/* actions */}
          <div className="relative shrink-0 space-y-2 border-t border-[#fecdd3]/70 bg-white/95 px-5 pb-5 pt-3 font-ml sm:px-7">
            <button type="button" onClick={subscribe} className="sf-yt flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ff0000] px-4 py-3.5 text-[15.5px] font-bold text-white shadow-[0_10px_24px_-8px_rgba(255,0,0,.7)] transition hover:bg-[#e60000] active:scale-[.98]">
              <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8z" /><path fill="#ff0000" d="M9.6 15.6 15.8 12 9.6 8.4z" /></svg>
              സബ്{Z}സ്{Z}ക്രൈബ് ചെയ്ത് പിന്തുണയ്ക്കൂ ❤️
            </button>
            <div className="grid grid-cols-[1.4fr_1fr] gap-2">
              <button type="button" onClick={share} className="rounded-2xl bg-[#ffe4ec] px-3 py-2.5 text-[13.5px] font-semibold text-[#be123c] ring-1 ring-[#fda4af] transition hover:bg-[#fecdd3]">❤️ സുഹൃത്തുക്കൾക്ക് ഷെയർ ചെയ്യൂ</button>
              <button type="button" onClick={close} className="rounded-2xl px-3 py-2.5 text-[13.5px] font-semibold text-[#881337]/70 ring-1 ring-[#fecdd3] transition hover:bg-[#fff1f5]">പിന്നീട് നോക്കാം</button>
            </div>
          </div>

          {toast && <div role="status" className="sf-toast absolute inset-x-5 bottom-28 z-10 break-words [overflow-wrap:anywhere] rounded-xl bg-[#881337] px-4 py-2.5 text-center font-ml text-[13.5px] font-semibold text-white shadow-lg">{toast}</div>}
        </div>
      </div>, document.body)}
  </>;
}
