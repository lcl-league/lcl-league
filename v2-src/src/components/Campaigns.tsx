import { busyPage } from '../lib/popups';
import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../lib/auth';
import { useLocation } from 'react-router-dom';
import { ADMIN_PAGES, useFabHidden } from '../lib/fab';
import { community, THEMES, type Campaign } from '../lib/community';

// Support campaigns made on the Admin page: a pop-up 3 s after sign-in (once a day, or once ever, per browser;
// at most one campaign pop-up per visit) and a floating button that reopens it at any time.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const key = (c: Campaign) => `lcl.cp.${c.id}.${c.updated_at || ''}`;
const seen = (c: Campaign) => { try { const v = localStorage.getItem(key(c)); return !!v && (!c.daily || v === today()); } catch { return false; } };
const mark = (c: Campaign) => { try { localStorage.setItem(key(c), today()); } catch { /* private mode */ } };
// older one-off key from the first Nazriya pop-up, so members who saw it today aren't shown it twice
// "N days per member": counted from the first visit (signed in) on which this member could see the campaign
const firstKey = (c: Campaign, uid: string) => `lcl.cp.first.${c.id}.${uid}`;
const dayMs = 864e5;
function withinDays(c: Campaign, uid: string | null) {
  if (!c.show_days) return true; if (!uid) return true;
  let first = 0; try { first = +(localStorage.getItem(firstKey(c, uid)) || 0); if (!first) { first = Date.now(); localStorage.setItem(firstKey(c, uid), String(first)); } } catch { return true; }
  return Date.now() - first < c.show_days * dayMs;
}
const legacySeen = (c: Campaign) => { try { return /noufinesri/.test(c.url) && localStorage.getItem('lcl.support.nazriya.day') === today(); } catch { return false; } };

export default function Campaigns() {
  const { session } = useAuth();
  const [list, setList] = useState<Campaign[]>([]), [open, setOpen] = useState<Campaign | null>(null);
  const [all, setAll] = useState<Campaign[]>([]);
  useEffect(() => { community.campaigns().then(setAll).catch(() => { }); }, []);
  const uid = session?.user?.id || null;
  useEffect(() => { setList(all.filter(c => withinDays(c, uid))); }, [all, uid]);
  useEffect(() => {
    if (!session || !list.length || sessionStorage.getItem('lcl.cp.shown') || ADMIN_PAGES.test(location.hash.replace(/^#/, '').split('?')[0])) return;
    const c = list.find(x => x.popup && !seen(x) && !legacySeen(x)); if (!c) return;
    let t = 0;
    const tryOpen = () => { if (busyPage() || document.querySelector('[role="dialog"][aria-modal="true"]')) { t = window.setTimeout(tryOpen, 2000); return; } sessionStorage.setItem('lcl.cp.shown', '1'); mark(c); setOpen(c); community.hit(c.id, 'view'); };
    t = window.setTimeout(tryOpen, 3000);
    return () => clearTimeout(t);
  }, [session, list]);
  const fabs = list.filter(c => c.fab_label).slice(0, 3);
  // the floating button shrinks to just its icon while the page is scrolled, so it never hides content for long
  const hid = useFabHidden(), loc = useLocation(), onAdmin = ADMIN_PAGES.test(loc.pathname);
  const mini = true;   // just the heart: a small round button instead of a long pill
  return <>
    {!onAdmin && fabs.map((c, i) => <button key={c.id} type="button" onClick={() => { setOpen(c); community.hit(c.id, 'view'); }} aria-label={c.fab_label}
      className={`cp-fab fixed left-3 z-[45] flex max-w-[calc(100vw-24px)] items-center rounded-full border border-white/60 p-1.5 text-white transition-all duration-300 hover:scale-[1.03] active:scale-95 lg:left-5 ${hid ? 'pointer-events-none translate-y-24 opacity-0' : ''} ${c.lang === 'ml' ? 'font-ml' : ''}`}
      style={{ ...(THEMES[c.theme] || THEMES.pink).vars, '--i': i, background: 'linear-gradient(90deg,var(--a),var(--b))', boxShadow: '0 8px 24px -6px color-mix(in srgb,var(--a) 60%,transparent)' } as CSSProperties}>
      <span className="cp-beat grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[17px] leading-none">{c.icon}</span>
      <span className={`overflow-hidden whitespace-nowrap text-[12.5px] font-semibold leading-none transition-all duration-300 ${mini ? 'max-w-0 opacity-0' : 'max-w-[260px] pl-2 pr-2 opacity-100'}`}>{c.fab_label}</span>
    </button>)}
    {open && <CampaignDialog c={open} onClose={() => { mark(open); setOpen(null); }} />}
  </>;
}

// lines: "# accent", "- list", "> highlight", "~ centred closing"; blank line = new paragraph; **bold**
function inline(s: string): ReactNode { return s.split(/(\*\*[^*]+\*\*)/).map((x, i) => x.startsWith('**') && x.endsWith('**') && x.length > 4 ? <b key={i} className="text-[color:var(--a)]">{x.slice(2, -2)}</b> : <Fragment key={i}>{x}</Fragment>); }
function Body({ text, icon }: { text: string; icon: string }) {
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.split('\n').filter(l => l.trim())).filter(b => b.length);
  const lines = (b: string[], cut: number) => b.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l.slice(cut).trim())}</Fragment>);
  return <>{blocks.map((b, i) => {
    const all = (p: string) => b.every(l => l.trimStart().startsWith(p));
    if (all('- ')) return <ul key={i} className="mt-3 space-y-2 rounded-2xl bg-[color:var(--s2)] p-4 ring-1 ring-[color:var(--r)]">{b.map((l, j) => <li key={j} className="flex gap-2.5"><span className="mt-[3px] shrink-0 text-[14px]">{icon}</span><span>{inline(l.trim().slice(2))}</span></li>)}</ul>;
    if (all('> ')) return <blockquote key={i} className="cp-head my-4 rounded-2xl border-l-4 border-[color:var(--a)] bg-gradient-to-r from-[color:var(--s1)] to-transparent px-4 py-3 text-[17px] font-semibold leading-[1.7] text-[color:var(--ad)]">{lines(b.map(l => l.trim()), 2)}</blockquote>;
    if (all('~ ')) return <p key={i} className="mt-3 pb-2 text-center text-[15px] text-[color:var(--ad)]">{lines(b.map(l => l.trim()), 2)}</p>;
    if (all('# ')) return <p key={i} className="mt-3 font-semibold text-[color:var(--ad)] first:mt-0">{lines(b.map(l => l.trim()), 2)}</p>;
    return <p key={i} className="mt-3 first:mt-0">{lines(b, 0)}</p>;
  })}</>;
}

const HEARTS = Array.from({ length: 14 }, (_, i) => ({ left: (i * 37) % 100, delay: (i * 0.73) % 6, dur: 6 + (i % 5), size: 10 + (i % 4) * 4 }));
const isYT = (u: string) => /youtu\.?be/i.test(u);

export function CampaignDialog({ c, onClose }: { c: Campaign; onClose: () => void }) {
  const [toast, setToast] = useState(''); const closeBtn = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => onClose(), [onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    setTimeout(() => closeBtn.current?.focus({ preventScroll: true }), 50);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [close]);
  const ml = c.lang === 'ml', plainTitle = c.title.replace(/\n/g, ' ');
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2600); };
  const share = async () => {
    community.hit(c.id, 'share');
    const text = `${c.icon} ${plainTitle}`;
    if (navigator.share) { try { await navigator.share({ title: plainTitle, text, url: c.url }); return; } catch (e: any) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${c.url}`); flash(ml ? 'ലിങ്ക് കോപ്പി ചെയ്തു! സുഹൃത്തുക്കൾക്ക് അയയ്ക്കൂ ❤️' : 'Link copied — paste it to your friends ❤️'); }
    catch { flash((ml ? 'ലിങ്ക്: ' : 'Link: ') + c.url); }
  };
  const go = () => { community.hit(c.id, 'click'); window.open(c.url, '_blank', 'noopener'); };
  const t = (THEMES[c.theme] || THEMES.pink).vars;
  return createPortal(
    <div className="cp-overlay fixed inset-0 z-[90] grid place-items-center bg-black/70 p-3 backdrop-blur-[3px] sm:p-5" role="dialog" aria-modal="true" aria-labelledby="cp-title" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className={`cp-card relative flex max-h-[min(90dvh,760px)] w-full max-w-[460px] flex-col overflow-hidden rounded-[26px] bg-white text-[color:var(--t)] ${ml ? 'cp-ml' : ''}`} lang={ml ? 'ml' : 'en'}
        style={{ ...t, boxShadow: '0 30px 80px -20px color-mix(in srgb,var(--a) 55%,transparent)' } as CSSProperties}>
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {HEARTS.map((h, i) => <span key={i} className="cp-float absolute bottom-[-20px] text-[color:var(--h)]" style={{ left: `${h.left}%`, animationDelay: `${h.delay}s`, animationDuration: `${h.dur}s`, fontSize: h.size }}>{c.icon === '❤️' ? (i % 3 ? '♥' : '❤️') : (i % 3 ? '✦' : c.icon)}</span>)}
        </div>
        <div className="relative shrink-0 bg-gradient-to-br from-[color:var(--s1)] via-[color:var(--s2)] to-white px-5 pb-4 pt-6 text-center">
          <button ref={closeBtn} type="button" onClick={close} aria-label={ml ? 'അടയ്ക്കുക' : 'Close'} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/80 text-[20px] leading-none text-[color:var(--ad)] shadow-sm outline-none ring-1 ring-[color:var(--r)] transition hover:bg-white focus-visible:ring-2 focus-visible:ring-[color:var(--a)]">×</button>
          <div className="cp-beat mx-auto grid h-14 w-14 place-items-center rounded-full bg-white text-[28px] shadow-md ring-4 ring-[color:var(--r)]">{c.icon}</div>
          <h2 id="cp-title" className="cp-head mt-3 text-[22px] font-bold leading-[1.45] text-[color:var(--a)] sm:text-[24px]">{c.title.split('\n').map((l, i) => <Fragment key={i}>{i > 0 && <br />}{l}</Fragment>)}</h2>
        </div>
        <div className="cp-scroll relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-3 pt-1 text-[15.5px] leading-[1.85] sm:px-7"><Body text={c.body} icon={c.icon} /></div>
        <div className="relative shrink-0 space-y-2 border-t border-[color:var(--r)] bg-white/95 px-5 pb-5 pt-3 sm:px-7">
          <button type="button" onClick={go} className="cp-cta flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-[15.5px] font-bold text-white transition hover:brightness-95 active:scale-[.98]" style={{ background: isYT(c.url) ? '#ff0000' : 'var(--a)' }}>
            {isYT(c.url) && <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true"><path fill="currentColor" d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8z" /><path fill="#ff0000" d="M9.6 15.6 15.8 12 9.6 8.4z" /></svg>}
            {c.button_text}
          </button>
          <div className={`grid gap-2 ${c.share_text ? 'grid-cols-[1.4fr_1fr]' : ''}`}>
            {c.share_text && <button type="button" onClick={share} className="rounded-2xl bg-[color:var(--s1)] px-3 py-2.5 text-[13.5px] font-semibold text-[color:var(--a)] ring-1 ring-[color:var(--r)] transition hover:brightness-95">{c.icon} {c.share_text}</button>}
            <button type="button" onClick={close} className="rounded-2xl px-3 py-2.5 text-[13.5px] font-semibold text-[color:var(--ad)] opacity-75 ring-1 ring-[color:var(--r)] transition hover:bg-[color:var(--s2)]">{c.later_text}</button>
          </div>
        </div>
        {toast && <div role="status" className="cp-toast absolute inset-x-5 bottom-28 z-10 rounded-xl bg-[color:var(--ad)] px-4 py-2.5 text-center text-[13.5px] font-semibold text-white shadow-lg [overflow-wrap:anywhere]">{toast}</div>}
      </div>
    </div>, document.body);
}
